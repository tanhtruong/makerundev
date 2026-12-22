import sqlalchemy as sa
from alembic import op

revision: str = "0021"
down_revision: str | None = "0020"
branch_labels: str | None = None
depends_on: str | None = None

COLUMNS = (
    "elevation_loss_m",
    "avg_power_w",
    "max_power_w",
    "avg_temperature_c",
    "avg_ground_contact_time_ms",
    "avg_vertical_oscillation_mm",
    "avg_step_length_m",
    "avg_vertical_ratio_percent",
    "avg_ground_contact_balance_percent",
    "avg_respiration_rate_breaths_per_min",
    "avg_cadence_spm",
    "avg_cadence_rpm",
    "max_cadence_spm",
    "max_cadence_rpm",
)


def upgrade() -> None:
    with op.batch_alter_table("activities", schema=None) as batch_op:
        for name in COLUMNS:
            batch_op.add_column(sa.Column(name, sa.Float(), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table("activities", schema=None) as batch_op:
        for name in reversed(COLUMNS):
            batch_op.drop_column(name)
