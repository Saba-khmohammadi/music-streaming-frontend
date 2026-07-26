from __future__ import annotations

from django.db import transaction
from django.db.models.signals import post_delete
from django.dispatch import receiver

from core.models import Album, ArtistSampleWork, Playlist, Track, User


def _delete_after_commit(field) -> None:
    if not field or not getattr(field, "name", ""):
        return
    storage = field.storage
    name = field.name
    transaction.on_commit(lambda: storage.delete(name))


@receiver(post_delete, sender=User)
def delete_user_avatar(sender, instance: User, **kwargs) -> None:
    _delete_after_commit(instance.avatar)


@receiver(post_delete, sender=ArtistSampleWork)
def delete_artist_sample(sender, instance: ArtistSampleWork, **kwargs) -> None:
    _delete_after_commit(instance.file)


@receiver(post_delete, sender=Album)
def delete_album_cover(sender, instance: Album, **kwargs) -> None:
    _delete_after_commit(instance.cover)


@receiver(post_delete, sender=Track)
def delete_track_media(sender, instance: Track, **kwargs) -> None:
    _delete_after_commit(instance.audio_file)
    _delete_after_commit(instance.cover)


@receiver(post_delete, sender=Playlist)
def delete_playlist_cover(sender, instance: Playlist, **kwargs) -> None:
    _delete_after_commit(instance.cover)
