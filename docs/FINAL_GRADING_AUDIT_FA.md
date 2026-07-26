# ممیزی نهایی فاز دوم — نسخه v11 Audited

این گزارش بر اساس الزامات بخش‌های ۳.۱ تا ۳.۹ و چک‌لیست ۶.۲ مستند دانشگاه تهیه شده است. وضعیت `PASS (code)` یعنی پیاده‌سازی و شواهد سورس وجود دارد. وضعیت اجرای واقعی تست‌ها فقط پس از اجرای `AUDIT_WINDOWS.ps1` روی سیستم دارای Docker قطعی می‌شود.

## خلاصه نتیجه

- تعداد مدل‌های دامنه: ۱۹ مدل، بدون ذخیره شمارنده‌های قابل محاسبه و بدون مدل‌های CRUD بی‌معنی.
- تعداد تابع تست بک‌اند در سورس: **۸۱** (تعداد caseهای collected به علت parametrization بیشتر خواهد بود).
- تعداد سناریوی Playwright: **۱۵**.
- LocalStorage دامنه: **صفر**؛ فقط وضعیت موقت Player در `PlayerContext.tsx` ذخیره می‌شود.
- IndexedDB دامنه: **صفر**.
- درخواست مستقیم `fetch` خارج از API client مرکزی: **صفر**.
- Python compile/AST: **PASS برای ۴۹ فایل**.
- TypeScript/TSX parse: **PASS برای ۵۶ فایل**.
- JSON و Docker Compose parse: **PASS**.

## اصلاحات امنیتی و کیفیتی اعمال‌شده در ممیزی v11

1. مسیر مستقیم صوت دیگر قابل سوءاستفاده برای دور زدن محدودیت ۶۰ استریم نیست. `POST /tracks/{id}/play/` یک token امضاشده و کوتاه‌عمر صادر می‌کند و endpoint استریم بدون همان token پاسخ 403 می‌دهد.
2. `gateway + authority` در دیتابیس یکتا شد تا callback دقیقاً به یک تراکنش اشاره کند.
3. در هر لحظه فقط یک Subscription با وضعیت `active` برای هر کاربر قابل ثبت است.
4. اعلان نزدیک‌شدن به انقضا و اعلان انقضای اشتراک، به‌صورت idempotent به command مربوط به expiry اضافه شد.
5. توزیع Base/Silver/Gold در گزارش مدیر فقط کاربران عادی Listener را می‌شمارد و Support/Admin/Artist را اشتباهاً Base حساب نمی‌کند.
6. خرید Silver/Gold در بک‌اند فقط برای حساب Listener مجاز است؛ Support/Admin/Artist نمی‌توانند با درخواست مستقیم محدودیت UI را دور بزنند.
7. تست duplicate-follow که با رفتار واقعی endpoint ناسازگار بود اصلاح شد (`201` برای ایجاد و `200` برای درخواست تکراری).
8. تست E2E پرداخت از یک کاربر تازه و مستقل استفاده می‌کند و selector بخش Upgrade با UI نهایی هماهنگ شد.
9. logهای debug فرانت‌اند حذف شدند.

## جدول معیارهای نمره‌دهی

| معیار | وزن | وضعیت ممیزی | شواهد اصلی | نتیجه |
|---|---:|---|---|---|
| طراحی صحیح مدل‌ها | ۵۰۰ | PASS (code) | `backend/core/models.py`, migrations `0001` و `0002`, `docs/ERD.md` | مدل‌های User/Artist/Plan/Subscription/Payment/Album/Track/Playlist/Follow/Stream/Notification/Ticket/Payout با constraint و relation مناسب وجود دارند. |
| رعایت قواعد REST | ۵۰۰ | PASS (code) | `backend/core/urls.py`, `backend/core/views.py`, `backend/core/serializers.py` | API نسخه‌بندی شده، router، pagination، filter/search/order، status code و error envelope مشترک دارد. |
| CRUD به اندازه | ۵۰۰ | PASS (code) | `http_method_names`, DRF mixins و actions | PUT عمومی حذف شده؛ eventها، اعلان تولیدشده، stream و payment CRUD بی‌معنی ندارند؛ Album/Track/Playlist فقط عملیات لازم را دارند. |
| ارسال و دریافت فایل | ۵۰۰ | PASS (code) | `validators.py`, `media.py`, `media_asset`, signals | نام امن UUID، مسیرهای سازمان‌یافته، MIME/extension/size/signature، پاک‌سازی فایل، HTTP Range، دانلود محافظت‌شده و token استریم وجود دارد. |
| ادغام کامل فرانت و بک‌اند | ۱۰۰۰ | PASS (code) / runtime pending | `src/lib/api/*`, AuthContext, PlayerContext و تمام صفحات اصلی | هیچ fallback دامنه‌ای به LocalStorage/IndexedDB نیست؛ اجرای نهایی ۱۵ E2E باید روی سیستم کاربر ثبت شود. |
| حداقل ۱۵ تست بک‌اند | ۱۵۰ | PASS | `backend/core/tests/*` | ۸۱ تابع تست؛ پوشش auth، permissions، subscriptions، files، payment، reports، notifications، tickets و REST. |
| اصول Django و DRF | ۱۰۰ | PASS (code) | custom User، serializers، viewsets/mixins، permissions، transactions | business logic در serviceها قرار دارد و viewها عمدتاً orchestration انجام می‌دهند. |
| الگوهای طراحی | ۲۰۰ | PASS (code) | `payments/gateways.py`, `services/*`, permissions/validators | Strategy برای پرداخت، Service Layer، policy/permission objects و query aggregation استفاده شده‌اند. |
| کد تمیز | ۴۰۰ | PASS (static) / runtime lint pending | type hints، naming، docs، no debug log | Python/TS parse سالم است؛ نتیجه رسمی Ruff/ESLint با `AUDIT_WINDOWS.ps1` ثبت شود. |
| تغییرپذیری | ۱۵۰ | PASS (code) | env settings، dynamic plans، central API client، central formula/rules | قیمت، gateway، email، limits، token lifetime و URLs بدون تغییر کد قابل تنظیم‌اند. |
| Docker هر دو پروژه | ۳۰۰ امتیازی | PASS (code) / health rerun required | دو Dockerfile، Compose، Postgres، volumes، healthchecks، migrations | با `docker compose ... up --build` بالا می‌آید؛ سلامت v11 باید یک بار روی سیستم کاربر ثبت شود. |

## طراحی مدل‌ها و علت وجود هر مدل

- `User` و `UserPreference`: هویت، نقش و تنظیمات همگام‌شده بین دستگاه‌ها.
- `ArtistProfile` و `ArtistSampleWork`: جداسازی مشخصات و چرخه احراز هنرمند از حساب عمومی.
- `SubscriptionPlan`, `Subscription`, `PaymentTransaction`: قیمت پویا، entitlement زمان‌دار و تاریخچه immutable تراکنش.
- `Album`, `Track`, `TrackCollaborator`: انتشار، فایل صوتی، metadata و رابطه واقعی همکاران.
- `Playlist`, `PlaylistTrack`: مالکیت و ترتیب پایدار آهنگ‌ها.
- `UserFollow`, `ArtistFollow`: دو نوع follow موردنیاز UI با unique/check constraints.
- `StreamEvent`: منبع حقیقت برای limit، listeners، streams و payout.
- `Notification`: اعلان‌های نقش‌محور و رویدادمحور.
- `Ticket`, `TicketMessage`: گفتگو و وضعیت تیکت بدون ذخیره آرایه در یک field.
- `MonthlyPayout`: snapshot حسابرسی ماهانه و وضعیت تسویه.

هیچ مدل جداگانه‌ای برای شمارنده‌های قابل محاسبه، وضعیت موقت Player یا داده‌های تکراری ایجاد نشده است.

## بررسی REST و کفایت endpointها

- User: list/retrieve public، `me` و preferences و follow؛ role/password/subscription قابل write از client نیست.
- Artist: public list/retrieve، own profile، pending/approve/reject و follow.
- Album/Track: GET عمومی و POST/PATCH/DELETE فقط برای هنرمند تأییدشده و مالک.
- Track events: `play` برای ثبت stream، `stream` برای bytes با signed token، `download` برای Silver/Gold.
- Playlist: CRUD مالک و actions اضافه/حذف آهنگ؛ PUT وجود ندارد.
- Notification: list، delete own، mark-one/mark-all؛ create/update عمومی وجود ندارد.
- Ticket: list/retrieve/create/message/close؛ PATCH/DELETE عمومی وجود ندارد.
- Payment: checkout، callback، own history/status؛ transaction update/delete عمومی وجود ندارد.
- Report/Payout: read aggregate و command `mark_paid`; raw data برای محاسبه به frontend ارسال نمی‌شود.

## اشتراک و دسترسی

- Base: روزانه ۶۰ stream، حداکثر ۶ playlist، بدون avatar سفارشی/download/early access/analytics.
- Silver: stream نامحدود، حداکثر ۱۰۰ playlist، avatar و download.
- Gold: stream و playlist نامحدود، avatar/download/early access/analytics.
- دوره‌های پرداخت: فقط ۱، ۳، ۶ و ۱۲ ماه در serializer، service و DB constraint.
- Base می‌تواند Silver یا Gold بخرد؛ Silver فقط Gold؛ Gold گزینه خرید ندارد و backend نیز checkout را رد می‌کند.
- مبلغ فقط از قیمت دیتابیس محاسبه می‌شود.
- فعال‌سازی فقط پس از verify موفق و idempotent callback انجام می‌شود.
- expiry و fallback به Base در backend است؛ warning/expiry notification نیز management command دارد.

## فایل و رسانه

- فرمت صوتی: MP3/WAV/FLAC.
- تصویر: JPEG/PNG/WebP.
- validation: extension، MIME، size، empty و signature صوت.
- مسیرها: `users/`, `artists/samples/`, `albums/covers/`, `playlists/covers/`, `tracks/covers/`, `tracks/audio/`.
- فایل قدیمی هنگام replace و فایل record هنگام delete پاک می‌شود.
- Early access و audio bytes با permission و signed authorization محافظت می‌شوند.

## گزارش‌گیری

تمام محاسبات در ORM انجام می‌شوند:

- Artist: monthly streams، unique listeners، per-track و reward.
- Support: pending verification و ticket status counts.
- Admin: subscription distribution، monthly revenue، payment counts، payout totals و plan prices.
- `Count`, `Sum`, `distinct`, `annotate`, `select_related`, `prefetch_related` استفاده شده‌اند.

## مواردی که برای تحویل باید اجرا و ضمیمه شوند

در PowerShell پوشه پروژه:

```powershell
Set-ExecutionPolicy -Scope Process Bypass
.\AUDIT_WINDOWS.ps1
```

این اسکریپت موارد زیر را اجرا می‌کند:

- Docker build/up و health
- `manage.py check`
- `makemigrations --check --dry-run`
- Ruff
- pytest همراه coverage
- frontend production build
- ESLint
- Vitest

برای E2E:

```powershell
npm ci
npx playwright install chromium
npm run test:e2e
```

## blocker باقی‌مانده

تنها مورد خارجی، اجرای واقعی Zarinpal Sandbox است که به Merchant ID معتبر و دسترسی شبکه نیاز دارد. Adapter واقعی، تنظیمات و test doubles موجود هستند؛ تا دریافت credential، پرداخت نمایشی محلی Fake برای demo استفاده می‌شود و نباید به‌عنوان پرداخت واقعی معرفی شود.
