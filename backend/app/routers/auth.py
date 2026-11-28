from typing import Annotated

from fastapi import APIRouter, Cookie, HTTPException, Response
from sqlalchemy import select

from app.config import get_settings
from app.deps import Db
from app.models import Manager
from app.schemas.admin import LoginIn, TokenOut
from app.security import DUMMY_HASH, create_token, decode_token, password_hasher

router = APIRouter(prefix="/api/auth", tags=["auth"])

_COOKIE = "refresh_token"
_COOKIE_PATH = "/api/auth"


def _issue(response: Response, manager: Manager) -> TokenOut:
    settings = get_settings()
    response.set_cookie(
        _COOKIE,
        create_token(manager.id, manager.token_version, "refresh"),
        max_age=settings.refresh_token_days * 86400,
        path=_COOKIE_PATH,
        httponly=True,
        secure=settings.cookie_secure,
        samesite="strict",
    )
    return TokenOut(
        access_token=create_token(manager.id, manager.token_version, "access"),
        email=manager.email,
    )


async def _manager_from_cookie(db: Db, token: str | None) -> Manager | None:
    claims = decode_token(token, "refresh") if token else None
    if claims is None:
        return None
    manager = await db.get(Manager, claims[0])
    if manager is None or manager.token_version != claims[1]:
        return None
    return manager


@router.post("/login", response_model=TokenOut)
async def login(body: LoginIn, db: Db, response: Response) -> TokenOut:
    manager = await db.scalar(select(Manager).where(Manager.email == body.email.lower()))
    valid = password_hasher.verify(
        body.password, manager.password_hash if manager else DUMMY_HASH
    )
    if manager is None or not valid:
        raise HTTPException(401, "Wrong email or password")
    return _issue(response, manager)


@router.post("/refresh", response_model=TokenOut)
async def refresh(
    db: Db, response: Response, refresh_token: Annotated[str | None, Cookie()] = None
) -> TokenOut:
    manager = await _manager_from_cookie(db, refresh_token)
    if manager is None:
        raise HTTPException(401, "Session expired. Log in again.")
    return _issue(response, manager)


@router.post("/logout", status_code=204)
async def logout(
    db: Db, response: Response, refresh_token: Annotated[str | None, Cookie()] = None
) -> None:
    """Revoke every token for this manager, on all devices."""
    manager = await _manager_from_cookie(db, refresh_token)
    if manager is not None:
        manager.token_version += 1
        await db.commit()
    response.delete_cookie(_COOKIE, path=_COOKIE_PATH)
