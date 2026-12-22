import sqlalchemy as sa
from alembic import op

revision: str = "0024"
down_revision: str | None = "0023"
branch_labels: str | None = None
depends_on: str | None = None


def upgrade() -> None:
    op.add_column("garmin_connection", sa.Column("health_progress", sa.JSON(), nullable=True))
    op.create_table(
        "health_days",
        sa.Column("day", sa.Date(), primary_key=True),
        sa.Column("sleep_s", sa.Integer()),
        sa.Column("hrv_ms", sa.Integer()),
        sa.Column("resting_heart_rate_bpm", sa.Integer()),
        sa.Column("body_battery_high", sa.Integer()),
        sa.Column("body_battery_low", sa.Integer()),
        sa.Column("average_stress", sa.Integer()),
        sa.Column("weight_kg", sa.Float()),
        sa.Column("vo2_max_ml_per_kg_min", sa.Float()),
    )


def downgrade() -> None:
    op.drop_table("health_days")
    with op.batch_alter_table("garmin_connection") as batch:
        batch.drop_column("health_progress")
