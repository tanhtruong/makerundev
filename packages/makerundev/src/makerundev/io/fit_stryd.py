import math
from typing import Any

APPLICATION_ID = tuple(bytes.fromhex("18fb2cf01a4b430dad66988c847421f4"))
FIELDS = {
    (0, "Power", "Watts", "uint16"): "stryd_power",
    (8, "Form Power", "Watts", "uint16"): "stryd_form_power",
    (9, "Leg Spring Stiffness", "kN/m", "float32"): "stryd_leg_spring_stiffness",
    (2, "Cadence", "RPM", "uint8"): "stryd_cadence",
    (3, "Ground Time", "Milliseconds", "uint16"): "stryd_ground_contact_time",
    (4, "Vertical Oscillation", "Centimeters", "float32"): "stryd_vertical_oscillation",
    (11, "Air Power", "Watts", "uint8"): "stryd_air_power",
    (15, "Stryd Humidity", "%", "uint8"): "stryd_humidity",
    (16, "Stryd Temperature", "c", "sint8"): "stryd_temperature",
}
NATIVE = ("power", "ground_contact_time", "vertical_oscillation", "temperature")


def read_stryd(frame: Any, indices: set[int], row: dict[str, Any]) -> None:
    for field in frame.fields:
        if getattr(field.field, "dev_data_index", None) not in indices:
            continue
        key = (field.def_num, field.name, field.units, field.field.type.name)
        column = FIELDS.get(key)
        value = field.value
        if not column or not isinstance(value, (int, float)) or not math.isfinite(value):
            continue
        if column == "stryd_vertical_oscillation":
            value *= 10
        row[column] = value
    for native in NATIVE:
        if row[native] is None:
            row[native] = row.get(f"stryd_{native}")
