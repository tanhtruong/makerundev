import json
import re
from pathlib import Path

import pytest
from makerundev import format

CASES = json.loads((Path(__file__).parent / "format_cases.json").read_text())
GLOSSARY = Path(__file__).parents[3] / "GLOSSARY.md"


def _arg(value):
    return format.Unit(value) if value in ("km", "mi") else value


@pytest.mark.parametrize(
    ("metric", "args", "shows"),
    [
        (metric, case["args"], case["shows"])
        for metric, row in CASES.items()
        for case in row["cases"] + row.get("python_cases", [])
    ],
)
def test_every_metric_shows_as_its_precision_rule_says(metric, args, shows):
    assert getattr(format, metric)(*[_arg(arg) for arg in args]) == shows


def test_the_precision_table_and_the_cases_name_the_same_metrics_and_units():
    section = GLOSSARY.read_text().split("## Precision", 1)[1].split("\n## ", 1)[0]
    rows = re.findall(r"^\| `(\w+)` \|[^|]*\| ([^|]+?) \|", section, flags=re.MULTILINE)
    assert {metric: unit for metric, unit in rows} == {
        metric: row["unit"] or "none" for metric, row in CASES.items()
    }
