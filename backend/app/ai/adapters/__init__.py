"""INTEGRATION POINT: one module per AI provider. Empty until a provider is chosen.

An adapter implements the ``AIProvider`` protocol in ``app/ai/provider.py``:

    class MyAdapter:
        name = "my-provider"

        def __init__(self, settings: Settings) -> None: ...

        async def run(self, req: AIRequest) -> AIResponse: ...

``run`` must:

1. Load each attachment's bytes with
   ``await get_storage().load(attachment.storage_key)``.
2. Send ``req.instructions``, ``req.inputs`` (as JSON) and the attachments.
3. Ask for JSON that matches ``req.output_schema``, using the provider's
   structured-output or tool feature if it has one.
4. Return the parsed object in ``AIResponse(status="ok", output=...)`` along
   with ``provider``, ``model`` and ``usage``. On failure, return
   ``status="error"`` with ``error_code="provider_error"``.

An adapter must not post-process the output or fill gaps. Validation happens in
``app/ai/validate.py``.

Then register the class in ``get_provider`` and set ``AI_PROVIDER``. Add any
credential settings to ``app/config.py``.
"""
