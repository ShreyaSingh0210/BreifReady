"""Launch one stateless API worker using the hosting environment."""

import os
from pathlib import Path

import uvicorn
from alembic import command
from alembic.config import Config

from app.config import settings
from app.routes.private import box

if __name__ == "__main__":
    if settings.app_env == "production" and os.getenv("DATABASE_URL"):
        # Refuse to create unreadable records when a deployment lacks its key.
        box()
        command.upgrade(
            Config(str(Path(__file__).resolve().parents[1] / "alembic.ini")), "head"
        )
    uvicorn.run(
        "app.main:app",
        host=settings.host,
        port=settings.port,
        access_log=False,
        server_header=False,
    )
