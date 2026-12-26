import random

from demo import SEED
from demo_plan import showcase
from public_demo import NOW, viewer
from starlette.applications import Starlette


def create() -> Starlette:
    return viewer(
        [r for r in showcase(NOW.date(), random.Random(SEED)) if r.slug == "intervals-6x800"]
    )
