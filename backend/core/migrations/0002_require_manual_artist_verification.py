from django.db import migrations


def reset_unreviewed_approvals(apps, schema_editor):
    ArtistProfile = apps.get_model("core", "ArtistProfile")
    ArtistProfile.objects.filter(
        status="approved",
        reviewed_by__isnull=True,
    ).update(
        status="pending",
        verified_at=None,
        rejection_reason="",
    )


class Migration(migrations.Migration):
    dependencies = [
        ("core", "0001_initial"),
    ]

    operations = [
        migrations.RunPython(reset_unreviewed_approvals, migrations.RunPython.noop),
    ]
