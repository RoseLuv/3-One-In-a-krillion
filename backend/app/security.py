import hashlib
import secrets
from datetime import UTC, datetime, timedelta
from typing import Literal

import jwt
from pwdlib import PasswordHash

from app.config import get_settings

password_hasher = PasswordHash.recommended()  # argon2
# Verified against when an email is unknown, so both login failures take similar time.
DUMMY_HASH = password_hasher.hash(secrets.token_urlsafe(32))

TokenType = Literal["access", "refresh"]
_ALGORITHM = "HS256"


def create_token(manager_id: int, token_version: int, kind: TokenType) -> str:
    settings = get_settings()
    lifetime = (
        timedelta(minutes=settings.access_token_minutes)
        if kind == "access"
        else timedelta(days=settings.refresh_token_days)
    )
    payload = {
        "sub": str(manager_id),
        "ver": token_version,
        "type": kind,
        "exp": datetime.now(UTC) + lifetime,
    }
    return jwt.encode(payload, settings.jwt_secret, algorithm=_ALGORITHM)


def decode_token(token: str, kind: TokenType) -> tuple[int, int] | None:
    """Return (manager_id, token_version), or None if the token is not acceptable."""
    try:
        payload = jwt.decode(
            token,
            get_settings().jwt_secret,
            algorithms=[_ALGORITHM],
            options={"require": ["exp", "sub", "type", "ver"]},
        )
        if payload["type"] != kind:
            return None
        return int(payload["sub"]), int(payload["ver"])
    except (jwt.InvalidTokenError, ValueError, TypeError):
        return None


def new_participant_token() -> str:
    return secrets.token_urlsafe(32)


def hash_participant_token(token: str) -> str:
    # The token is high-entropy random data, so a fast hash is sufficient.
    return hashlib.sha256(token.encode()).hexdigest()
