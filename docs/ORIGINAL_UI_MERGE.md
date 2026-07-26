# Original Phase 1 UI Preservation

This package uses the frontend supplied in `music-streaming-frontend-main (2).zip` as the visual source of truth.

- `src/app/globals.css` is byte-for-byte identical to the supplied frontend stylesheet.
- The original page layouts, dashboard structure, cards, forms, responsive classes, sidebar, mini-player and visual hierarchy are retained.
- Data handlers were replaced with the centralized Django API layer under `src/lib/api/`.
- Domain data is not persisted in LocalStorage or IndexedDB. LocalStorage is used only for transient player preferences and queue state.
- The English local payment simulator, payment history, SMTP password recovery, generated numeric recovery password, backend permissions and reports from the Phase 2 implementation remain enabled.

The compatibility cache in `src/lib/storage.ts` is memory-only and exists solely so original visual components can receive a coherent snapshot of API data. Django/PostgreSQL remain the only persistent source of truth.
