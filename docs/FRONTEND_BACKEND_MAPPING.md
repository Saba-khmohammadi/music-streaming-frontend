# Frontend / Backend Mapping

| Frontend surface | API modules/endpoints | Replaced Phase 1 source | Status |
|---|---|---|---|
| `AuthContext`, `/login` | auth register/login/refresh/logout/me; recovery emails a generated numeric replacement password | users/passwords in LocalStorage | Integrated |
| `/home` | `GET /home/` | client filtering/counting | Integrated aggregate |
| `/profile` | `/users/me/` | LocalStorage profile / IndexedDB avatar | Integrated multipart |
| `/users`, `/users/[id]` | users list/detail/follow | mock users/follows | Integrated |
| `/artists/[id]` | artists detail/follow + albums/tracks | mock artist stats | Integrated |
| `/library` | albums/tracks search/order + playlist add | mock arrays/search | Integrated |
| `/albums/[id]`, `/tracks/[id]` | album/track detail, protected play/download | mock metadata/media | Integrated |
| `PlayerContext`, `MiniPlayer` | track play authorisation + Range stream | local stream counter/data URL | Integrated |
| `/early-access` | backend-filtered home early access | client date/subscription check | Integrated |
| `/playlists` | CRUD/add/remove ordered tracks | LocalStorage playlists | Integrated |
| `/notifications` | list/read/read-all/delete | LocalStorage notifications | Integrated |
| `/settings` | preferences/plans/current/checkout/cancel | local settings and visual payment | Integrated |
| `/support` | private ticket CRUD/messages | mock tickets | Integrated |
| `/artist/manage` | owned album/track upload/delete + artist report | IndexedDB uploads/local stats | Integrated |
| `/dashboard` | pending review, support tickets/reports, admin reports/prices/payouts | mock dashboard/audit/pricing | Integrated |

The only remaining browser persistence is `music-player-state`, containing queue IDs, current track ID, volume, repeat and shuffle. There is no mock fallback when the API fails.
