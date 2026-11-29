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


async def manager_id_for_seed(email: str) -> int:
    async with SessionLocal() as db:
        manager = await db.scalar(select(Manager).where(Manager.email == email))
        if manager is None:
            sys.exit(
                f"No manager account exists for {email}. Create one first with "
                "python -m app.cli create-manager."
            )
        from app.seed_demo import seed_demo

        summary = await seed_demo(db, manager.id)
        await db.commit()
        event = summary.pop("event")
    await engine.dispose()
    print(
        f"Seeded event '{event.name}' (id {event.id}, slug {event.slug})\n"
        f"  rooms: {summary['rooms']}, sessions: {summary['sessions']}, "
        f"materials: {summary['materials']}, speakers: {summary['speakers']}\n"
        + (
            f"  floor plan: {summary['floor_plan']}\n"
            if summary.get("floor_plan")
            else "  floor plan: (skipped)\n"
        )
        + (
            f"  interior: {summary['interior']} (seats {summary['seats']})\n"
            if summary.get("interior")
            else ""
        )
        + f"  public page: http://localhost:5173/e/{event.slug}"
    )
    return event.id


def main() -> None:
    parser = argparse.ArgumentParser(prog="app.cli")
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("create-manager").add_argument("email")
    seed = commands.add_parser("seed-demo")
    seed.add_argument("--manager", default="admin@gmail.com")
    args = parser.parse_args()

    if args.command == "create-manager":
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
        return
    try:
        manager_email = TypeAdapter(EmailStr).validate_python(args.manager).lower()
    except ValidationError:
        sys.exit("That is not a valid email address.")
    asyncio.run(manager_id_for_seed(manager_email))


if __name__ == "__main__":
    main()
