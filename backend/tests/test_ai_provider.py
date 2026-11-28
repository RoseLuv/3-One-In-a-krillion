import asyncio

from app.ai.jobs import build_request
from app.ai.provider import NotConfiguredProvider, get_provider
from app.config import get_settings


def test_unconfigured_provider_fails_without_inventing_output():
    provider = get_provider(get_settings().model_copy(update={"ai_provider": ""}))
    request = build_request("extract_event_details", {"event_timezone_hint": None}, [], {})

    response = asyncio.run(provider.run(request))

    assert isinstance(provider, NotConfiguredProvider)
    assert response.status == "error"
    assert response.error_code == "ai_not_configured"
    assert response.output is None


def test_requests_carry_instructions_and_an_output_schema():
    for task in ("extract_event_details", "build_venue_model"):
        request = build_request(task, {}, [], {})

        assert request.instructions.strip()
        assert request.output_schema["type"] == "object"
