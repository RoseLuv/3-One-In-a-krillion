"""Manager accounts are created from the command line; there is no public sign-up.

    python -m app.cli create-manager you@example.org
"""

import argparse
import asyncio
import getpass
import sys

from pydantic import EmailStr, TypeAdapter, ValidationError
from sqlalchemy import select

from app.db import SessionLocal, engine
from app.models import Manager
from app.security import password_hasher

MIN_PASSWORD = 10


async def create_manager(email: str, password: str) -> None:
    async with SessionLocal() as db:
        if await db.scalar(select(Manager).where(Manager.email == email)):
            sys.exit("A manager with that email already exists.")
        db.add(Manager(email=email, password_hash=password_hasher.hash(password)))
        await db.commit()
    await engine.dispose()
    print(f"Created manager {email}")


def main() -> None:
    parser = argparse.ArgumentParser(prog="app.cli")
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("create-manager").add_argument("email")
    args = parser.parse_args()

    try:
        email = TypeAdapter(EmailStr).validate_python(args.email).lower()
    except ValidationError:
        sys.exit("That is not a valid email address.")
    password = getpass.getpass("Password: ")
    if len(password) < MIN_PASSWORD:
        sys.exit(f"Use at least {MIN_PASSWORD} characters.")
    if getpass.getpass("Repeat password: ") != password:
        sys.exit("The passwords do not match.")
    asyncio.run(create_manager(email, password))


if __name__ == "__main__":
    main()
