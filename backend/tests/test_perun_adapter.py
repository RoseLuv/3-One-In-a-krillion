import asyncio

import pytest

from app.ai.adapters.perun import PerunAdapter, parse_json
from app.ai.jobs import build_request
from app.ai.provider import get_provider
from app.config import get_settings


def test_perun_is_registered():
    settings = get_settings().model_copy(update={"ai_provider": "perun"})
    assert isinstance(get_provider(settings), PerunAdapter)


def test_missing_key_fails_without_calling_the_api():
    settings = get_settings().model_copy(update={"ai_provider": "perun", "perun_api_key": ""})
    request = build_request("extract_event_details", {"event_timezone_hint": None}, [], {})

    response = asyncio.run(get_provider(settings).run(request))

    assert response.status == "error"
    assert response.error_code == "ai_not_configured"
    assert response.output is None


def test_parse_json_accepts_plain_and_fenced_objects():
    assert parse_json('{"a": 1}') == {"a": 1}
    assert parse_json('```json\n{"a": 1}\n```') == {"a": 1}


@pytest.mark.parametrize("text", ["", "not json", "[1, 2]", '{"a": '])
def test_parse_json_rejects_anything_else(text):
    with pytest.raises(ValueError):
        parse_json(text)
