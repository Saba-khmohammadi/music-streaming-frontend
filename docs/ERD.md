# Entity Relationship Diagram

```mermaid
erDiagram
    USER ||--|| USER_PREFERENCE : has
    USER ||--o| ARTIST_PROFILE : owns
    ARTIST_PROFILE ||--o{ ARTIST_SAMPLE_WORK : submits
    USER ||--o{ SUBSCRIPTION : purchases
    SUBSCRIPTION_PLAN ||--o{ SUBSCRIPTION : defines
    USER ||--o{ PAYMENT_TRANSACTION : initiates
    SUBSCRIPTION_PLAN ||--o{ PAYMENT_TRANSACTION : prices
    PAYMENT_TRANSACTION ||--o| SUBSCRIPTION : activates
    ARTIST_PROFILE ||--o{ ALBUM : publishes
    ARTIST_PROFILE ||--o{ TRACK : owns
    ALBUM o|--o{ TRACK : contains
    TRACK ||--o{ TRACK_COLLABORATOR : links
    ARTIST_PROFILE ||--o{ TRACK_COLLABORATOR : collaborates
    USER ||--o{ PLAYLIST : owns
    PLAYLIST ||--o{ PLAYLIST_TRACK : orders
    TRACK ||--o{ PLAYLIST_TRACK : appears_in
    USER ||--o{ USER_FOLLOW : follower
    USER ||--o{ USER_FOLLOW : followed
    USER ||--o{ ARTIST_FOLLOW : follows
    ARTIST_PROFILE ||--o{ ARTIST_FOLLOW : followed_artist
    USER ||--o{ STREAM_EVENT : creates
    TRACK ||--o{ STREAM_EVENT : receives
    USER ||--o{ NOTIFICATION : receives
    USER ||--o{ TICKET : opens
    TICKET ||--o{ TICKET_MESSAGE : contains
    USER ||--o{ TICKET_MESSAGE : sends
    ARTIST_PROFILE ||--o{ MONTHLY_PAYOUT : earns
    USER o|--o{ MONTHLY_PAYOUT : settles
```

## Why each model exists

| Model | Justification |
|---|---|
| `User` | Custom role-aware identity and secure Django password lifecycle established before the first migration. |
| `UserPreference` | Cross-device notification/sound/language synchronisation without bloating identity fields. |
| `ArtistProfile`, `ArtistSampleWork` | Artist-only metadata, review lifecycle and multiple protected verification files. |
| `SubscriptionPlan` | Database-driven capabilities and prices; no code change is needed for pricing. |
| `PaymentTransaction`, `Subscription` | Separates gateway audit history from time-bounded access activation and supports idempotency. |
| `Album`, `Track`, `TrackCollaborator` | Release metadata, optional album membership and relational collaborators without comma-separated data. |
| `Playlist`, `PlaylistTrack` | User collection plus explicit stable track ordering. |
| `UserFollow`, `ArtistFollow` | Different follow targets with uniqueness/self-follow constraints and trusted counts. |
| `StreamEvent` | Immutable source for daily limits, streams, unique listeners, trends and payouts. |
| `Notification` | Per-recipient read state and event/time-driven messages. |
| `Ticket`, `TicketMessage` | Private support conversation with auditable senders and status. |
| `MonthlyPayout` | Idempotent monthly audit row and explicit settlement state. |

No separate counter, shopping-cart, download or report-table models were added: those values are derived, represented by an existing transaction, or do not need durable independent identity.
