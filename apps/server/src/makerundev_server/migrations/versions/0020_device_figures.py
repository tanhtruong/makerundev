import sqlalchemy as sa
from alembic import op

revision: str = "0020"
down_revision: str | None = "0019"
branch_labels: str | None = None
depends_on: str | None = None


def upgrade() -> None:
    with op.batch_alter_table("activities", schema=None) as batch_op:
        batch_op.add_column(sa.Column("device_aerobic_training_effect", sa.Float(), nullable=True))
        batch_op.add_column(
            sa.Column("device_anaerobic_training_effect", sa.Float(), nullable=True)
        )
        batch_op.add_column(sa.Column("device_exercise_load", sa.Float(), nullable=True))
        batch_op.add_column(sa.Column("device_calories_kcal", sa.Integer(), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table("activities", schema=None) as batch_op:
        batch_op.drop_column("device_anaerobic_training_effect")
        batch_op.drop_column("device_exercise_load")
        batch_op.drop_column("device_calories_kcal")
        batch_op.drop_column("device_aerobic_training_effect")
