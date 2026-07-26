from django.db import migrations, models
from django.db.models import Count, Q


def normalize_existing_rows(apps, schema_editor):
    Subscription = apps.get_model("core", "Subscription")
    PaymentTransaction = apps.get_model("core", "PaymentTransaction")

    duplicate_users = (
        Subscription.objects.filter(status="active")
        .values("user_id")
        .annotate(total=Count("id"))
        .filter(total__gt=1)
    )
    for row in duplicate_users.iterator():
        active = list(
            Subscription.objects.filter(user_id=row["user_id"], status="active")
            .order_by("-end_at", "-created_at", "-id")
            .values_list("id", flat=True)
        )
        Subscription.objects.filter(id__in=active[1:]).update(status="expired")

    duplicates = (
        PaymentTransaction.objects.exclude(gateway_authority="")
        .values("gateway", "gateway_authority")
        .annotate(total=Count("id"))
        .filter(total__gt=1)
    )
    for row in duplicates.iterator():
        transaction_ids = list(
            PaymentTransaction.objects.filter(
                gateway=row["gateway"],
                gateway_authority=row["gateway_authority"],
            )
            .order_by("created_at", "id")
            .values_list("id", flat=True)
        )
        for transaction_id in transaction_ids[1:]:
            PaymentTransaction.objects.filter(id=transaction_id).update(
                gateway_authority=f"{row['gateway_authority']}-duplicate-{transaction_id}"
            )


class Migration(migrations.Migration):
    dependencies = [("core", "0001_initial")]

    operations = [
        migrations.RunPython(normalize_existing_rows, migrations.RunPython.noop),
        migrations.AddConstraint(
            model_name="paymenttransaction",
            constraint=models.UniqueConstraint(
                fields=("gateway", "gateway_authority"),
                condition=~Q(gateway_authority=""),
                name="unique_gateway_authority",
            ),
        ),
        migrations.AddConstraint(
            model_name="subscription",
            constraint=models.UniqueConstraint(
                fields=("user",),
                condition=Q(status="active"),
                name="one_active_subscription_per_user",
            ),
        ),
    ]
