"""Adapter for Perun, the hackathon's OpenAI-compatible model gateway.

Model choice per request:
- PDF with a text layer -> text model (deepseek-v4.1-flash), the PDF is sent as text.
- Scanned PDF or image  -> vision model (glm-5.3-flash), the pages are sent as images.

The output is forced into ``req.output_schema`` with ``response_format: json_schema``.
If the gateway refuses the schema, the adapter retries once with plain JSON mode and
the schema in the prompt. Validation stays in ``app/ai/validate.py``.
"""

import asyncio
import base64
import json
from typing import Any

import httpx

from app.config import Settings
from app.services.pdf import extract_pdf_text, image_for_model, pdf_pages_for_model
from app.services.storage import get_storage

from ..envelope import AIRequest, AIResponse

MIN_TEXT_CHARS = 200  # less than this means a scanned PDF
MAX_TEXT_CHARS = 120_000
MAX_PDF_PAGES = 4
MAX_IMAGE_SIDE = 2560
# Reading room labels needs small text to be large enough (tested: names were misread at
# 778 px wide and read correctly at 2334 px).
MIN_IMAGE_SIDE: dict[str, int] = {"detect_rooms": 2400}
MAX_TOKENS = 16_000
RETRIES = 3
# Extra request options per task. Planning a room is open-ended: with thinking on, the
# model can spend the whole token budget thinking and never answer (tested on Perun:
# 16k reasoning tokens and no reply; with thinking off a valid plan in about 3 s).
TASK_OPTIONS: dict[str, dict[str, Any]] = {
    "suggest_room_layout": {"chat_template_kwargs": {"thinking": False}},
}

# Perun allows 4 parallel requests per key.
_slots = asyncio.Semaphore(4)


class PerunAdapter:
    name = "perun"

    def __init__(self, settings: Settings) -> None:
        self.base_url = settings.perun_base_url.rstrip("/")
        self.api_key = settings.perun_api_key
        self.text_model = settings.perun_text_model
        self.vision_model = settings.perun_vision_model
        self.timeout = settings.ai_timeout_seconds

    async def run(self, req: AIRequest) -> AIResponse:
        if not self.api_key:
            return AIResponse(
                status="error",
                error_code="ai_not_configured",
                error_detail="Set PERUN_API_KEY in backend/.env.",
                provider=self.name,
            )

        content, notes, needs_vision = await self._user_content(req)
        model = self.vision_model if needs_vision else self.text_model
        messages = [
            {"role": "system", "content": req.instructions},
            {"role": "user", "content": content},
        ]

        strict = {
            "type": "json_schema",
            "json_schema": {"name": req.task, "strict": True, "schema": req.output_schema},
        }
        options = TASK_OPTIONS.get(req.task, {})
        try:
            data = await self._post(model, messages, strict, options)
        except _SchemaRefused:
            data = await self._post(model, messages, {"type": "json_object"}, options)

        choice = data["choices"][0]
        text = choice["message"].get("content") or ""
        if not text and choice.get("finish_reason") == "length" and not options:
            # The model used the whole budget thinking. Ask once more, thinking less.
            notes.append("Retried with reasoning_effort=low after running out of tokens.")
            data = await self._post(model, messages, strict, {"reasoning_effort": "low"})
            choice = data["choices"][0]
            text = choice["message"].get("content") or ""
        usage = dict(data.get("usage") or {})
        if notes:
            usage["input_notes"] = notes
        try:
            output = parse_json(text)
        except ValueError as exc:
            return AIResponse(
                status="error",
                error_code="invalid_output",
                error_detail=f"{exc} (finish_reason: {choice.get('finish_reason')})",
                provider=self.name,
                model=model,
                usage=usage,
            )
        return AIResponse(
            status="ok", output=output, provider=self.name, model=model, usage=usage
        )

    async def _user_content(self, req: AIRequest) -> tuple[list[dict[str, Any]], list[str], bool]:
        """Turn inputs and attachments into chat content parts."""
        parts: list[dict[str, Any]] = [
            {
                "type": "text",
                "text": "inputs:\n" + json.dumps(req.inputs, ensure_ascii=False, indent=1)
                + "\n\nReturn JSON matching this schema:\n"
                + json.dumps(req.output_schema, ensure_ascii=False),
            }
        ]
        notes: list[str] = []
        needs_vision = False
        storage = get_storage()

        for attachment in req.attachments:
            raw = await storage.load(attachment.storage_key)
            if attachment.kind == "pdf":
                text = (await extract_pdf_text(raw)).strip()
                if len(text) >= MIN_TEXT_CHARS:
                    if len(text) > MAX_TEXT_CHARS:
                        notes.append(f"PDF text cut to {MAX_TEXT_CHARS} characters.")
                        text = text[:MAX_TEXT_CHARS]
                    parts.append(
                        {"type": "text", "text": "Attached PDF (text layer):\n<<<\n" + text + "\n>>>"}
                    )
                    continue
                pages = await pdf_pages_for_model(raw, MAX_PDF_PAGES, MAX_IMAGE_SIDE)
                notes.append(f"Scanned PDF: sent the first {len(pages)} page(s) as images.")
                parts.extend(_image_part(page) for page in pages)
                needs_vision = True
            else:
                min_side = MIN_IMAGE_SIDE.get(req.task, 0)
                parts.append(_image_part(await image_for_model(raw, MAX_IMAGE_SIDE, min_side)))
                needs_vision = True
        return parts, notes, needs_vision

    async def _post(
        self,
        model: str,
        messages: list[dict[str, Any]],
        response_format: dict[str, Any],
        options: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        body: dict[str, Any] = {
            "model": model,
            "messages": messages,
            "max_tokens": MAX_TOKENS,
            "temperature": 0,
            "response_format": response_format,
        }
        body.update(options or {})
        headers = {"Authorization": f"Bearer {self.api_key}"}
        async with _slots, httpx.AsyncClient(timeout=self.timeout) as client:
            for attempt in range(RETRIES):
                res = await client.post(
                    f"{self.base_url}/chat/completions", json=body, headers=headers
                )
                if res.status_code in (429, 503) and attempt < RETRIES - 1:
                    # 503 = the model is waking up, 429 = rate limit.
                    await asyncio.sleep(_retry_after(res))
                    continue
                if res.status_code == 400 and response_format["type"] == "json_schema":
                    raise _SchemaRefused(res.text)
                if res.status_code >= 400:
                    # Raised errors become provider_error in jobs._call_provider.
                    raise RuntimeError(f"Perun HTTP {res.status_code}: {res.text[:500]}")
                return res.json()
        raise RuntimeError("Perun kept returning 429/503.")


class _SchemaRefused(Exception):
    pass


def _retry_after(res: httpx.Response) -> float:
    try:
        return min(float(res.headers.get("Retry-After", 10)), 60)
    except ValueError:
        return 10


def _image_part(png: bytes) -> dict[str, Any]:
    url = "data:image/png;base64," + base64.b64encode(png).decode()
    return {"type": "image_url", "image_url": {"url": url}}


def parse_json(text: str) -> dict[str, Any]:
    """Read the model's JSON. Only strips a Markdown code fence; never repairs content."""
    text = text.strip()
    if text.startswith("```"):
        text = text.split("\n", 1)[1] if "\n" in text else ""
        text = text.rsplit("```", 1)[0]
    try:
        value = json.loads(text)
    except json.JSONDecodeError as exc:
        raise ValueError(f"The model did not return valid JSON: {exc}") from exc
    if not isinstance(value, dict):
        raise ValueError("The model returned JSON that is not an object.")
    return value
