# Subscription upgrade rules

The settings UI and payment API enforce the following upgrade-only matrix:

| Current plan | Available paid choices |
|---|---|
| Base | Silver or Gold |
| Silver | Gold only |
| Gold | None (already highest plan) |

Every paid choice supports exactly 1, 3, 6, or 12 months. The backend repeats the same validation, so hidden buttons or direct API requests cannot purchase a same-level or lower plan.
