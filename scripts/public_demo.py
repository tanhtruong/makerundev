import datetime as dt
import random
from collections.abc import AsyncIterator, Sequence
from contextlib import asynccontextmanager
from pathlib import Path
from tempfile import TemporaryDirectory

from demo import SEED, fill
from demo_plan import ZONE, catalogue
from demo_runs import Run
from makerundev_server.app import HERE, create_app
from makerundev_server.db import ActivityRow, connect
from sqlalchemy import update
from starlette.applications import Starlette
from starlette.responses import HTMLResponse
from starlette.routing import BaseRoute, Mount, Route
from starlette.staticfiles import StaticFiles

NOW = dt.datetime(2026, 10, 18, 18, tzinfo=ZONE)
PAGES = ("/", "/activities", "/activities/{activity_id:int}", "/load", "/trends", "/studio")
READS = (
    "/api/dashboard",
    "/api/activities",
    "/api/activities/{activity_id:int}",
    "/api/activities/{activity_id:int}/selection",
    "/api/activities/{activity_id:int}/studio",
    "/api/settings",
    "/api/training-load",
    "/api/trends",
    "/api/map-source",
)


def routes(root: Path, runs: Sequence[Run]) -> list[BaseRoute]:
    web = HERE / "web"
    index = web / "index.html"
    if not index.exists():
        raise RuntimeError("Run make build-web before starting the public demo.")
    html = index.read_text().replace("<html ", f'<html data-demo="{NOW.isoformat()}" ', 1)
    page = HTMLResponse(html, headers={"Cache-Control": "no-cache", "X-Robots-Tag": "noindex"})
    entries = fill(root, runs)
    engine = connect(root)
    with engine.begin() as connection:
        for entry in entries:
            connection.execute(
                update(ActivityRow)
                .where(ActivityRow.id == entry["activity_id"])
                .values(name=entry["name"])
            )
    engine.dispose()
    reader = create_app(data_dir=root, clock=lambda: NOW)
    return [
        Mount("/assets", StaticFiles(directory=web / "assets")),
        Mount("/static", StaticFiles(directory=HERE / "static")),
        *(Route(path, page, methods=["GET"]) for path in PAGES),
        *(Route(path, reader, methods=["GET"]) for path in READS),
    ]


def viewer(runs: Sequence[Run]) -> Starlette:
    @asynccontextmanager
    async def lifespan(app: Starlette) -> AsyncIterator[None]:
        with TemporaryDirectory(prefix="makerundev-demo-") as directory:
            app.routes.extend(routes(Path(directory), runs))
            try:
                yield
            finally:
                app.routes.clear()

    return Starlette(lifespan=lifespan)


def create() -> Starlette:
    runs = catalogue(NOW.date(), random.Random(SEED))
    return viewer([run for run in runs if run.slug != "three-formats"])
