from typing import Any, Literal

from pydantic import BaseModel

Task = Literal[
    "extract_event_details", "build_venue_model", "suggest_room_layout", "detect_rooms"
]


class Attachment(BaseModel):
    kind: Literal["pdf", "image"]
    media_type: str  # application/pdf, image/png
    storage_key: str  # resolved to bytes by the adapter, never stored inline in ai_jobs


class AIRequest(BaseModel):
    task: Task
    prompt_version: str  # e.g. "build_venue_v1"
    instructions: str  # rendered from app/ai/prompts/<prompt_version>.md
    inputs: dict[str, Any]  # structured, task-specific
    attachments: list[Attachment] = []
    output_schema: dict[str, Any]  # JSON Schema from the task's Pydantic output model
    metadata: dict[str, Any]  # job_id, event_id: for tracing only


class AIResponse(BaseModel):
    status: Literal["ok", "error"]
    output: dict[str, Any] | None = None
    error_code: str | None = None  # ai_not_configured, provider_error, invalid_output, timeout
    error_detail: str | None = None
    provider: str | None = None
    model: str | None = None
    usage: dict[str, Any] | None = None
