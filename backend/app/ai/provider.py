from typing import Protocol

from app.config import Settings

from .adapters.perun import PerunAdapter
from .envelope import AIRequest, AIResponse


class AIProvider(Protocol):
    name: str

    async def run(self, req: AIRequest) -> AIResponse: ...


class NotConfiguredProvider:
    name = "none"

    async def run(self, req: AIRequest) -> AIResponse:
        return AIResponse(
            status="error",
            error_code="ai_not_configured",
            error_detail="Set AI_PROVIDER and its credentials in config.",
        )


def get_provider(settings: Settings) -> AIProvider:
    # ── INTEGRATION POINT ──────────────────────────────────────────────────
    # Register real adapters here, e.g. {"anthropic": AnthropicAdapter, ...}.
    # See app/ai/adapters/__init__.py for what an adapter must do.
    registry: dict[str, type] = {"perun": PerunAdapter}
    cls = registry.get(settings.ai_provider)
    return cls(settings) if cls else NotConfiguredProvider()
