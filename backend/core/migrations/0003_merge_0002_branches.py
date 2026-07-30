from django.db import migrations


class Migration(migrations.Migration):
    dependencies = [
        ("core", "0002_harden_payment_and_subscription_constraints"),
        ("core", "0002_require_manual_artist_verification"),
    ]

    operations = []
