import sqlalchemy as sa
from alembic import op

revision: str = "0014"
down_revision: str | None = "0013"
branch_labels: str | None = None
depends_on: str | None = None


def upgrade() -> None:
    with op.batch_alter_table("activities", schema=None) as batch_op:
        batch_op.alter_column("elevation_gain_m", existing_type=sa.Float(), nullable=True)


def downgrade() -> None:
    op.execute("UPDATE activities SET elevation_gain_m = 0 WHERE elevation_gain_m IS NULL")
    with op.batch_alter_table("activities", schema=None) as batch_op:
        batch_op.alter_column("elevation_gain_m", existing_type=sa.Float(), nullable=False)
