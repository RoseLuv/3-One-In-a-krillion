import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI

from app.ai.jobs import recover_interrupted_jobs
from app.routers import admin, auth, calendar, participants, public, qr

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    try:
        await recover_interrupted_jobs()
    except Exception:
        logger.exception("Could not recover interrupted jobs. Have migrations been run?")
    yield


app = FastAPI(title="Event Venue App", lifespan=lifespan)

# The frontend is served from the same origin (Vite proxies /api in development),
# so no CORS configuration is needed.
app.include_router(auth.router)
app.include_router(public.router)
app.include_router(participants.router)
app.include_router(calendar.router)
app.include_router(qr.router)
app.include_router(admin.router)


@app.get("/api/health")
async def health() -> dict[str, str]:
    return {"status": "ok"}
