import sqlalchemy as sa
from alembic import op

revision: str = "0023"
down_revision: str | None = "0022"
branch_labels: str | None = None
depends_on: str | None = None


def upgrade() -> None:
    with op.batch_alter_table("activities", schema=None) as batch_op:
        batch_op.drop_constraint("uq_activities_garmin_id", type_="unique")
        batch_op.create_index("ix_activities_garmin_id", ["garmin_id"])


def downgrade() -> None:
    connection = op.get_bind()
    duplicate = connection.scalar(
        sa.text(
            "SELECT garmin_id FROM activities WHERE garmin_id IS NOT NULL "
            "GROUP BY garmin_id HAVING COUNT(*) > 1 LIMIT 1"
        )
    )
    if duplicate is not None:
        raise RuntimeError("The previous schema cannot store multiple legs for one Garmin activity")
    with op.batch_alter_table("activities", schema=None) as batch_op:
        batch_op.drop_index("ix_activities_garmin_id")
        batch_op.create_unique_constraint("uq_activities_garmin_id", ["garmin_id"])
