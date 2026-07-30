# Role and Subscription Permission Matrix

Backend checks are authoritative; hidden frontend controls are convenience only.

## Roles

| Capability | Listener | Artist | Support | Admin |
|---|---:|---:|---:|---:|
| Public music/artist/user discovery | ✓ | ✓ | ✓ | ✓ |
| Own profile/preferences/playlists/notifications/tickets | ✓ | ✓ | ✓ | ✓ |
| Follow users/artists | ✓ | ✓ | ✓ | ✓ |
| Manage own releases | — | Verified only | — | — |
| View own artist report | — | Own profile only | — | — |
| Review artist applications | — | — | ✓ | ✓ |
| View/reply/close all tickets | — | — | ✓ | ✓ |
| Support aggregate report | — | — | ✓ | ✓ |
| Update plan prices | — | — | — | ✓ |
| Admin financial report | — | — | — | ✓ |
| List/settle payouts | — | — | — | ✓ |

Object rules: a user cannot edit another user, playlist, notification or private ticket; an artist cannot alter another artist's album/track; follows derive the actor from authentication; client-provided roles, prices, ownership, counters and report values are ignored.

## Subscription capabilities

| Capability | Base | Silver | Gold |
|---|---:|---:|---:|
| Daily playback events | 60 | Unlimited | Unlimited |
| Playlists | 6 | 100 | Unlimited |
| Custom avatar | No | Yes | Yes |
| Original audio download | No | Yes | Yes |
| Early access | No | No | Yes |
| Listener-facing analytics | No | No | Yes |

The owning artist may inspect analytics and its unreleased/draft work regardless of listener subscription. Paid capability starts only after server-side gateway verification. Expired/cancelled subscriptions resolve to Base.
