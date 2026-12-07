import sqlalchemy as sa
from alembic import op

revision: str = "0015"
down_revision: str | None = "0014"
branch_labels: str | None = None
depends_on: str | None = None


def upgrade() -> None:
    with op.batch_alter_table("activities", schema=None) as batch_op:
        batch_op.add_column(sa.Column("garmin_id", sa.String(length=32), nullable=True))
        batch_op.create_unique_constraint("uq_activities_garmin_id", ["garmin_id"])
    with op.batch_alter_table("garmin_connection", schema=None) as batch_op:
        batch_op.add_column(
            sa.Column("ids_done", sa.Boolean(), nullable=False, server_default=sa.false())
        )
        batch_op.add_column(sa.Column("ids_before", sa.DateTime(), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table("garmin_connection", schema=None) as batch_op:
        batch_op.drop_column("ids_before")
        batch_op.drop_column("ids_done")
    with op.batch_alter_table("activities", schema=None) as batch_op:
        batch_op.drop_constraint("uq_activities_garmin_id", type_="unique")
        batch_op.drop_column("garmin_id")
