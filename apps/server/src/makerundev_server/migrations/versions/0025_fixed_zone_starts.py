import sqlalchemy as sa
from alembic import op

revision: str = "0025"
down_revision: str | None = "0024"
branch_labels: str | None = None
depends_on: str | None = None


def upgrade() -> None:
    op.add_column("athlete_settings", sa.Column("threshold_hr", sa.Integer(), nullable=True))
    op.add_column("athlete_settings", sa.Column("zone_floors_bpm", sa.JSON(), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table("athlete_settings") as batch:
        batch.drop_column("zone_floors_bpm")
        batch.drop_column("threshold_hr")
