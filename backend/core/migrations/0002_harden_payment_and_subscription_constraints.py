"""Compatibility leaf retained for projects upgraded from earlier Phase 2 builds.

The current 0001 schema already contains these constraints, so this migration is
intentionally empty. Keeping the historical migration name lets Django reconcile
databases/folders that already recorded that branch.
"""

from django.db import migrations


class Migration(migrations.Migration):
    dependencies = [
        ("core", "0001_initial"),
    ]

    operations = []
