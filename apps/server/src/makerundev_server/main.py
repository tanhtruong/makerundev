import copy
from typing import Any

import uvicorn
from uvicorn.config import LOGGING_CONFIG

from makerundev_server.config import env


def run() -> None:
    uvicorn.run(
        "makerundev_server.app:create_app",
        factory=True,
        host=env("HOST", "127.0.0.1"),
        port=int(env("PORT", "8000")),
        log_config=log_config(),
    )


def log_config() -> dict[str, Any]:
    config = copy.deepcopy(LOGGING_CONFIG)
    config["loggers"]["makerundev_server"] = {
        "handlers": ["default"],
        "level": "INFO",
        "propagate": False,
    }
    return config
