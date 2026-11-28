from fastapi import APIRouter, Depends

from app.deps import get_current_manager

from . import ai_jobs, events, extraction, floor_plans, materials, rooms, sessions

# Authentication is required at router level as well as by each ownership
# dependency, so a new route cannot be left open by accident.
router = APIRouter(prefix="/api/admin", dependencies=[Depends(get_current_manager)])

for module in (events, extraction, rooms, sessions, floor_plans, ai_jobs, materials):
    router.include_router(module.router)
