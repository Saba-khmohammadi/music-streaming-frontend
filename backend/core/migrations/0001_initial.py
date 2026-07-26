# Generated manually for the custom user model and initial Phase 2 schema.

import core.models
import core.validators
import django.contrib.auth.models
import django.contrib.auth.validators
import django.db.models.deletion
import django.core.validators
import django.utils.timezone
import uuid
from django.conf import settings
from django.db import migrations, models


class Migration(migrations.Migration):
    initial = True

    dependencies = [
        ("auth", "0012_alter_user_first_name_max_length"),
    ]

    operations = [
        migrations.CreateModel(
            name="User",
            fields=[
                ("password", models.CharField(max_length=128, verbose_name="password")),
                ("last_login", models.DateTimeField(blank=True, null=True, verbose_name="last login")),
                ("is_superuser", models.BooleanField(default=False, help_text="Designates that this user has all permissions without explicitly assigning them.", verbose_name="superuser status")),
                ("username", models.CharField(error_messages={"unique": "A user with that username already exists."}, help_text="Required. 150 characters or fewer. Letters, digits and @/./+/-/_ only.", max_length=150, unique=True, validators=[django.contrib.auth.validators.UnicodeUsernameValidator()], verbose_name="username")),
                ("first_name", models.CharField(blank=True, max_length=150, verbose_name="first name")),
                ("last_name", models.CharField(blank=True, max_length=150, verbose_name="last name")),
                ("is_staff", models.BooleanField(default=False, help_text="Designates whether the user can log into this admin site.", verbose_name="staff status")),
                ("is_active", models.BooleanField(default=True, help_text="Designates whether this user should be treated as active. Unselect this instead of deleting accounts.", verbose_name="active")),
                ("date_joined", models.DateTimeField(default=django.utils.timezone.now, verbose_name="date joined")),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("email", models.EmailField(max_length=254, unique=True)),
                ("display_name", models.CharField(max_length=120)),
                ("role", models.CharField(choices=[("listener", "Listener"), ("artist", "Artist"), ("support", "Support"), ("admin", "Admin")], default="listener", max_length=16)),
                ("birth_date", models.DateField(blank=True, null=True)),
                ("gender", models.CharField(blank=True, max_length=32)),
                ("avatar", models.ImageField(blank=True, null=True, upload_to=core.validators.user_avatar_upload_to, validators=[core.validators.validate_image])),
                ("privacy_accepted", models.BooleanField(default=False)),
                ("is_deleted", models.BooleanField(default=False)),
                ("groups", models.ManyToManyField(blank=True, help_text="The groups this user belongs to. A user will get all permissions granted to each of their groups.", related_name="user_set", related_query_name="user", to="auth.group", verbose_name="groups")),
                ("user_permissions", models.ManyToManyField(blank=True, help_text="Specific permissions for this user.", related_name="user_set", related_query_name="user", to="auth.permission", verbose_name="user permissions")),
            ],
            options={
                "ordering": ["display_name", "email"],
                "indexes": [models.Index(fields=["role"], name="core_user_role_99b443_idx"), models.Index(fields=["email"], name="core_user_email_736e3a_idx")],
                "constraints": [models.UniqueConstraint(condition=models.Q(("is_deleted", False), ("role", "admin")), fields=("role",), name="single_effective_admin")],
            },
            managers=[("objects", core.models.EmailUserManager())],
        ),
        migrations.CreateModel(
            name="SubscriptionPlan",
            fields=[
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("code", models.CharField(choices=[("base", "Base"), ("silver", "Silver"), ("gold", "Gold")], max_length=16, primary_key=True, serialize=False)),
                ("name", models.CharField(max_length=64)),
                ("monthly_price_irr", models.PositiveBigIntegerField(default=0)),
                ("daily_stream_limit", models.PositiveIntegerField(blank=True, null=True)),
                ("playlist_limit", models.PositiveIntegerField(blank=True, null=True)),
                ("can_upload_avatar", models.BooleanField(default=False)),
                ("can_download", models.BooleanField(default=False)),
                ("can_early_access", models.BooleanField(default=False)),
                ("can_analytics", models.BooleanField(default=False)),
                ("is_active", models.BooleanField(default=True)),
            ],
            options={"ordering": ["monthly_price_irr"]},
        ),
        migrations.CreateModel(
            name="ArtistProfile",
            fields=[
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("stage_name", models.CharField(max_length=150, unique=True)),
                ("biography", models.TextField(blank=True)),
                ("status", models.CharField(choices=[("pending", "Pending"), ("approved", "Approved"), ("rejected", "Rejected")], default="pending", max_length=16)),
                ("rejection_reason", models.TextField(blank=True)),
                ("verified_at", models.DateTimeField(blank=True, null=True)),
                ("reviewed_by", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="reviewed_artist_profiles", to=settings.AUTH_USER_MODEL)),
                ("user", models.OneToOneField(on_delete=django.db.models.deletion.CASCADE, related_name="artist_profile", to=settings.AUTH_USER_MODEL)),
            ],
            options={
                "ordering": ["stage_name"],
                "indexes": [models.Index(fields=["status"], name="core_artist_status_2352f0_idx")],
            },
        ),
        migrations.CreateModel(
            name="ArtistSampleWork",
            fields=[
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("file", models.FileField(upload_to=core.validators.artist_sample_upload_to, validators=[core.validators.validate_artist_sample])),
                ("display_name", models.CharField(blank=True, max_length=255)),
                ("artist", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="sample_works", to="core.artistprofile")),
            ],
        ),
        migrations.CreateModel(
            name="UserPreference",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("notification_limit", models.PositiveSmallIntegerField(default=20, validators=[django.core.validators.MinValueValidator(0)])),
                ("system_sound", models.CharField(choices=[("soft", "Soft"), ("classic", "Classic"), ("off", "Off")], default="soft", max_length=16)),
                ("language", models.CharField(choices=[("fa", "Persian"), ("en", "English")], default="en", max_length=4)),
                ("user", models.OneToOneField(on_delete=django.db.models.deletion.CASCADE, related_name="preferences", to=settings.AUTH_USER_MODEL)),
            ],
        ),
        migrations.CreateModel(
            name="PaymentTransaction",
            fields=[
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("duration_months", models.PositiveSmallIntegerField()),
                ("amount_irr", models.PositiveBigIntegerField()),
                ("gateway", models.CharField(max_length=32)),
                ("gateway_authority", models.CharField(blank=True, db_index=True, max_length=128)),
                ("reference_id", models.CharField(blank=True, max_length=128)),
                ("status", models.CharField(choices=[("pending", "Pending"), ("successful", "Successful"), ("failed", "Failed"), ("cancelled", "Cancelled")], default="pending", max_length=16)),
                ("request_metadata", models.JSONField(blank=True, default=dict)),
                ("verification_metadata", models.JSONField(blank=True, default=dict)),
                ("verified_at", models.DateTimeField(blank=True, null=True)),
                ("activation_applied_at", models.DateTimeField(blank=True, null=True)),
                ("plan", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="transactions", to="core.subscriptionplan")),
                ("user", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="payment_transactions", to=settings.AUTH_USER_MODEL)),
            ],
            options={
                "ordering": ["-created_at"],
                "constraints": [models.CheckConstraint(condition=models.Q(("duration_months__in", [1, 3, 6, 12])), name="payment_valid_duration")],
            },
        ),
        migrations.CreateModel(
            name="Subscription",
            fields=[
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("start_at", models.DateTimeField()),
                ("end_at", models.DateTimeField(blank=True, null=True)),
                ("status", models.CharField(choices=[("active", "Active"), ("expired", "Expired"), ("cancelled", "Cancelled")], default="active", max_length=16)),
                ("duration_months", models.PositiveSmallIntegerField(default=1)),
                ("plan", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="subscriptions", to="core.subscriptionplan")),
                ("transaction", models.OneToOneField(blank=True, null=True, on_delete=django.db.models.deletion.PROTECT, related_name="subscription", to="core.paymenttransaction")),
                ("user", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="subscriptions", to=settings.AUTH_USER_MODEL)),
            ],
            options={
                "ordering": ["-end_at", "-created_at"],
                "indexes": [models.Index(fields=["user", "status", "end_at"], name="core_subscr_user_id_7ecffe_idx")],
            },
        ),
        migrations.CreateModel(
            name="Album",
            fields=[
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("title", models.CharField(max_length=200)),
                ("cover", models.ImageField(blank=True, null=True, upload_to=core.validators.album_cover_upload_to, validators=[core.validators.validate_image])),
                ("genre", models.CharField(blank=True, max_length=80)),
                ("release_type", models.CharField(choices=[("album", "Album"), ("single", "Single")], default="album", max_length=16)),
                ("release_at", models.DateTimeField()),
                ("publication_state", models.CharField(choices=[("draft", "Draft"), ("published", "Published")], default="draft", max_length=16)),
                ("artist", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="albums", to="core.artistprofile")),
            ],
            options={
                "ordering": ["-release_at"],
                "indexes": [models.Index(fields=["publication_state", "release_at"], name="core_album_publica_f40ddd_idx")],
                "constraints": [models.UniqueConstraint(fields=("artist", "title", "release_at"), name="unique_album_release")],
            },
        ),
        migrations.CreateModel(
            name="Track",
            fields=[
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("title", models.CharField(max_length=200)),
                ("audio_file", models.FileField(upload_to=core.validators.track_audio_upload_to, validators=[core.validators.validate_audio])),
                ("cover", models.ImageField(blank=True, null=True, upload_to=core.validators.track_cover_upload_to, validators=[core.validators.validate_image])),
                ("duration_seconds", models.PositiveIntegerField(default=0)),
                ("lyrics", models.TextField(blank=True)),
                ("genre", models.CharField(blank=True, max_length=80)),
                ("release_at", models.DateTimeField()),
                ("publication_state", models.CharField(choices=[("draft", "Draft"), ("published", "Published")], default="draft", max_length=16)),
                ("early_access_at", models.DateTimeField(blank=True, null=True)),
                ("release_notified_at", models.DateTimeField(blank=True, editable=False, null=True)),
                ("album", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="tracks", to="core.album")),
                ("artist", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="tracks", to="core.artistprofile")),
            ],
            options={
                "ordering": ["-release_at"],
                "indexes": [models.Index(fields=["publication_state", "release_at", "early_access_at"], name="core_track_publica_83123c_idx")],
                "constraints": [models.UniqueConstraint(fields=("artist", "title", "release_at"), name="unique_track_release")],
            },
        ),
        migrations.CreateModel(
            name="TrackCollaborator",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("position", models.PositiveSmallIntegerField(default=0)),
                ("artist", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, to="core.artistprofile")),
                ("track", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, to="core.track")),
            ],
            options={
                "ordering": ["position", "id"],
                "constraints": [models.UniqueConstraint(fields=("track", "artist"), name="unique_track_collaborator")],
            },
        ),
        migrations.AddField(
            model_name="track",
            name="collaborators",
            field=models.ManyToManyField(related_name="collaborations", through="core.TrackCollaborator", to="core.artistprofile"),
        ),
        migrations.CreateModel(
            name="Playlist",
            fields=[
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("title", models.CharField(max_length=160)),
                ("cover", models.ImageField(blank=True, null=True, upload_to=core.validators.playlist_cover_upload_to, validators=[core.validators.validate_image])),
                ("owner", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="playlists", to=settings.AUTH_USER_MODEL)),
            ],
            options={
                "ordering": ["-updated_at"],
                "constraints": [models.UniqueConstraint(fields=("owner", "title"), name="unique_playlist_title_per_owner")],
            },
        ),
        migrations.CreateModel(
            name="PlaylistTrack",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("position", models.PositiveIntegerField(default=0)),
                ("added_at", models.DateTimeField(auto_now_add=True)),
                ("playlist", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="playlist_tracks", to="core.playlist")),
                ("track", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="playlist_entries", to="core.track")),
            ],
            options={
                "ordering": ["position", "added_at"],
                "constraints": [
                    models.UniqueConstraint(fields=("playlist", "track"), name="unique_track_in_playlist"),
                    models.UniqueConstraint(fields=("playlist", "position"), name="unique_playlist_position"),
                ],
            },
        ),
        migrations.AddField(
            model_name="playlist",
            name="tracks",
            field=models.ManyToManyField(related_name="playlists", through="core.PlaylistTrack", to="core.track"),
        ),
        migrations.CreateModel(
            name="UserFollow",
            fields=[
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("followed", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="follower_user_links", to=settings.AUTH_USER_MODEL)),
                ("follower", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="following_user_links", to=settings.AUTH_USER_MODEL)),
            ],
            options={
                "constraints": [
                    models.UniqueConstraint(fields=("follower", "followed"), name="unique_user_follow"),
                    models.CheckConstraint(condition=models.Q(("follower", models.F("followed")), _negated=True), name="prevent_self_user_follow"),
                ],
            },
        ),
        migrations.CreateModel(
            name="ArtistFollow",
            fields=[
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("artist", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="follower_links", to="core.artistprofile")),
                ("follower", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="following_artist_links", to=settings.AUTH_USER_MODEL)),
            ],
            options={
                "constraints": [models.UniqueConstraint(fields=("follower", "artist"), name="unique_artist_follow")],
            },
        ),
        migrations.CreateModel(
            name="StreamEvent",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("streamed_at", models.DateTimeField(auto_now_add=True, db_index=True)),
                ("stream_date", models.DateField(db_index=True, default=django.utils.timezone.localdate)),
                ("stream_month", models.DateField(db_index=True)),
                ("track", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="stream_events", to="core.track")),
                ("user", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="stream_events", to=settings.AUTH_USER_MODEL)),
            ],
            options={
                "ordering": ["-streamed_at"],
                "indexes": [
                    models.Index(fields=["user", "stream_date"], name="core_stream_user_id_2fcd96_idx"),
                    models.Index(fields=["track", "stream_month"], name="core_stream_track_i_c27588_idx"),
                ],
            },
        ),
        migrations.CreateModel(
            name="Notification",
            fields=[
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("title", models.CharField(max_length=200)),
                ("message", models.TextField()),
                ("link", models.CharField(blank=True, max_length=500)),
                ("notification_type", models.CharField(choices=[("general", "General"), ("subscription", "Subscription"), ("release", "Release"), ("verification", "Verification"), ("payout", "Payout"), ("ticket", "Ticket"), ("payment", "Payment")], default="general", max_length=24)),
                ("is_read", models.BooleanField(default=False)),
                ("recipient", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="notifications", to=settings.AUTH_USER_MODEL)),
            ],
            options={
                "ordering": ["-created_at"],
                "indexes": [models.Index(fields=["recipient", "is_read", "created_at"], name="core_notifi_recipie_d239b6_idx")],
            },
        ),
        migrations.CreateModel(
            name="Ticket",
            fields=[
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("subject", models.CharField(max_length=200)),
                ("status", models.CharField(choices=[("open", "Open"), ("answered", "Answered"), ("closed", "Closed")], default="open", max_length=16)),
                ("owner", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="tickets", to=settings.AUTH_USER_MODEL)),
            ],
            options={
                "ordering": ["-updated_at"],
                "indexes": [models.Index(fields=["status", "updated_at"], name="core_ticket_status_a1db1d_idx")],
            },
        ),
        migrations.CreateModel(
            name="TicketMessage",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("body", models.TextField()),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("sender", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="ticket_messages", to=settings.AUTH_USER_MODEL)),
                ("ticket", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="messages", to="core.ticket")),
            ],
            options={"ordering": ["created_at"]},
        ),
        migrations.CreateModel(
            name="MonthlyPayout",
            fields=[
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("month", models.DateField()),
                ("unique_listeners", models.PositiveIntegerField(default=0)),
                ("streams", models.PositiveIntegerField(default=0)),
                ("reward_irr", models.PositiveBigIntegerField(default=0)),
                ("status", models.CharField(choices=[("pending", "Pending"), ("paid", "Paid")], default="pending", max_length=16)),
                ("paid_at", models.DateTimeField(blank=True, null=True)),
                ("artist", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="monthly_payouts", to="core.artistprofile")),
                ("paid_by", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="settled_payouts", to=settings.AUTH_USER_MODEL)),
            ],
            options={
                "ordering": ["-month", "artist__stage_name"],
                "indexes": [models.Index(fields=["month", "status"], name="core_monthl_month_90c6b6_idx")],
                "constraints": [models.UniqueConstraint(fields=("artist", "month"), name="unique_artist_monthly_payout")],
            },
        ),
    ]
