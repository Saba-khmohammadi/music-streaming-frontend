# گزارش نهایی پروژه درس برنامه‌سازی وب

## سامانه استریم موسیقی

**دانشگاه صنعتی شریف - دانشکده مهندسی کامپیوتر**  
**نیم‌سال بهار ۱۴۰۵**  
**استاد درس: علی ابریشمی**

**اعضای گروه:** فاطیما تیمارچی - 402105802، صبا خانمحمدی - 402170924، آیه صابری - 402106145  

این گزارش خلاصه کاری است که در دو فاز پروژه انجام دادیم. سعی کرده‌ایم بیشتر درباره تصمیم‌هایی که در کد گرفتیم توضیح بدهیم و فقط لیست قابلیت‌ها را تکرار نکنیم. بخش‌های فنی گزارش هم بر اساس نسخه نهایی پروژه نوشته شده‌اند. تقسیم کار اعضای گروه در ادامه آمده است. در بخش هوش مصنوعی هم ابزارهایی که در طول توسعه استفاده کردیم و کاربردشان را توضیح داده‌ایم.

[[PAGEBREAK]]

# 1. معرفی کوتاه پروژه

هدف پروژه ساخت یک سرویس استریم موسیقی شبیه Spotify بود. در صورت پروژه چهار نوع کاربر در نظر گرفته شده بود: شنونده عادی، هنرمند، پشتیبان و مدیر سامانه. در فاز اول بیشتر روی رابط کاربری، مسیرهای مختلف برنامه و داده‌های mock کار کردیم. در فاز دوم بخش‌های اصلی به بک‌اند Django منتقل شدند و فرانت‌اند به API واقعی وصل شد.

در نسخه فعلی، فرانت‌اند با Next.js و React پیاده‌سازی شده و بک‌اند با Django REST Framework کار می‌کند. PostgreSQL دیتابیس اصلی در حالت Docker است و برای توسعه محلی امکان استفاده از SQLite هم وجود دارد. اجرای کل پروژه نیز با Docker Compose در نظر گرفته شده است.

چیزی که برای ما در فاز دوم مهم بود این بود که محدودیت‌های اشتراک، سطح دسترسی، پرداخت و آمارها فقط در فرانت‌اند باقی نمانند. به همین دلیل این منطق‌ها تا حد ممکن به بک‌اند منتقل شدند. فرانت‌اند بیشتر مسئول نمایش اطلاعات و گرفتن ورودی از کاربر است و تصمیم نهایی درباره دسترسی یا اعتبار یک درخواست در سرور انجام می‌شود.

## چند عدد از نسخه فعلی پروژه

| مورد | تعداد تقریبی |
|---|---:|
| مسیرهای صفحه در `src/app` | 17 |
| ماژول‌های API در `src/lib/api` | 13 |
| مدل‌های اصلی Django | 19 |
| فایل‌های Python در `backend/core` بدون migration | 44 |
| فایل‌های TypeScript/TSX/CSS در `src` | 56 |
| خطوط کد فرانت‌اند در `src` | حدود 10,300 |
| خطوط کد بک‌اند در `backend/core` | حدود 5,400 |
| توابع تست بک‌اند | 84 |
| تست‌های واحد فرانت‌اند | 17 |
| سناریوهای Playwright | 16 |

# 2. تقسیم کار اعضای گروه

## 2.1 اطلاعات اعضا

| عضو | شماره دانشجویی | شناسه GitHub | نقش اصلی در پروژه |
|---|---|---|---|
| فاطیما تیمارچی | 402105802 | `fatima6684` | بک‌اند، یکپارچه‌سازی و رفع اشکال حساب/مدیریت |
| صبا خانمحمدی | 402170924 | `Saba-khmohammadi` | جریان‌های موسیقی و سیستم پیشنهاددهنده |
| آیه صابری | 402106145 | `AyehSaberi84` | رابط کاربری، تست، PWA و پرداخت |

## 2.2 کار هر عضو در دو فاز

| عضو | فاز اول | فاز دوم |
|---|---|---|
| فاطیما تیمارچی | رفع باگ‌های ورود و حساب کاربر، تکمیل قابلیت‌های پروفایل و هنرمند، توسعه داشبورد مدیر/پشتیبان و اصلاح بخش اعلان و صدای اعلان | شروع و پیاده‌سازی هسته فاز دوم شامل Django/DRF، مدل‌ها و APIها، احراز هویت، اشتراک‌ها، فایل و استریم محافظت‌شده، گزارش‌ها، پرداخت، Docker و بخش بزرگی از تست‌های بک‌اند؛ سپس رفع اشکال ارتباط بخش هنرمند |
| صبا خانمحمدی | کار روی مدیریت آثار هنرمند، ایجاد آلبوم، Player و Stream، نوار پیشرفت، صفحات Track/Album و چند مرحله رفع باگ اعلان‌ها | پیاده‌سازی قابلیت امتیازی پیشنهاد آهنگ با TF-IDF و Cosine Similarity، دستور آموزش مدل، منطق پیشنهاد بر اساس سابقه شنیدن و اتصال آن به API و Home |
| آیه صابری | اصلاح و یکدست‌سازی رابط کاربری، Login، Mini Player، واکنش‌گرایی، منوهای Support/Admin، دانلود و اطلاعات آلبوم، PWA و نوشتن/رفع اشکال تست‌های E2E فرانت‌اند | اتصال واقعی درگاه Zarinpal Sandbox، تست درخواست و Verify پرداخت، اصلاح وضعیت پرداخت و بخش قیمت‌گذاری داشبورد پشتیبان/مدیر؛ مشارکت در تست و ادغام نهایی |

چند نمونه از تغییرهایی که هر عضو در GitHub ثبت کرده است:

- **فاطیما:** `fix login and user bugs`، `admin fixed`، `backend_start`، `artist fixed`، `notification sound fixed` و `sound debugged`.
- **صبا:** `Finish artist upload improvements`، `Player audio fix`، `Album creation fix`، `Stream fix`، `fix bar`، `Notification fix` و `Add music recommender system with TF-IDF and cosine similarity`.
- **آیه:** `change login front`، `fix miniplayer fron`، `final touches for a good front`، `change support menu`، `add PWA`، `add tests full`، `Add Zarinpal sandbox payment integration` و `Fix payment status and support pricing dashboard`.

این اسم‌ها را همان‌طور که در Commitها و Pull Requestهای پروژه ثبت شده‌اند نگه داشتیم تا تقسیم کار با تاریخچه خود پروژه هماهنگ باشد.

# 3. روند توسعه و قراردادهایی که استفاده کردیم

در بک‌اند نام متغیرها و تابع‌ها به شکل `snake_case` نوشته شده و کلاس‌ها `PascalCase` هستند. در فرانت‌اند componentها و typeها `PascalCase` و تابع‌ها و متغیرها معمولاً `camelCase` هستند. این باعث شد کد هر دو بخش با convention رایج همان زبان هماهنگ باشد.

برای ارتباط API هم سعی کردیم شکل داده‌ای که به فرانت‌اند می‌رسد با TypeScript هماهنگ باشد. داخل Python همچنان naming استاندارد Django حفظ شده، ولی داده خروجی serializerها برای مصرف فرانت‌اند به شکل مناسب تبدیل می‌شود.

ابزارهایی که در پروژه برای کنترل کیفیت در نظر گرفته شده‌اند عبارت‌اند از:

- `Ruff` برای بررسی کد Python
- `ESLint` برای فرانت‌اند
- `pytest` برای تست بک‌اند
- `Vitest` برای تست واحد فرانت‌اند
- `Playwright` برای تست end-to-end

برای branchها از چند مدل نام‌گذاری استفاده کردیم؛ مثلاً `user_changes`، `admin_changes`، `notification-fix`، `tests`، `zarinpal` و `feature/artist-debug`. پیام commitها هم معمولاً کوتاه و مستقیم بودند، مثل `backend_start`، `artist fixed` و `sound debugged`. بیشتر تغییرات بعد از Pull Request وارد `main` شدند.

چیزی که می‌توانست بهتر باشد، یکدست بودن اسم branchها و commitها از همان اول پروژه بود. اگر بخواهیم پروژه را ادامه بدهیم، بهتر است برای branchها الگوی ثابتی مثل `feature/...` و `fix/...` داشته باشیم و پیام commitها را هم کمی دقیق‌تر بنویسیم.

# 4. ساختار کلی پروژه

![معماری کلی پروژه](Appendices/System_Architecture.png)

در طراحی فعلی، مسیر درخواست تقریباً به این شکل است: کاربر در Next.js با UI کار می‌کند، درخواست از ماژول‌های `src/lib/api` رد می‌شود و سپس به endpointهای `/api/v1/` در Django می‌رسد. بعد از validation و permission check، منطق اصلی در serviceها یا مدل‌ها اجرا می‌شود و نتیجه دوباره به فرانت‌اند برمی‌گردد.

این جداسازی برای ما مهم بود، چون اگر مثلاً قیمت اشتراک یا محدودیت تعداد playlist عوض شود، نباید مجبور باشیم همان قانون را در چند صفحه مختلف تغییر بدهیم.

## 4.1 فرانت‌اند

فرانت‌اند با Next.js 14 و React 18 نوشته شده است. بخش‌های مهم آن عبارت‌اند از:

- `src/app/` برای صفحه‌ها و routeها
- `src/components/` برای componentهای مشترک
- `src/context/AuthContext.tsx` برای وضعیت کاربر و session
- `src/context/PlayerContext.tsx` برای وضعیت player، queue، shuffle، repeat و volume
- `src/lib/api/` برای تمام تماس‌های HTTP
- `src/types/domain.ts` برای typeهای مشترک
- `src/lib/storage.ts` برای state موقت مورد نیاز UI

یکی از تصمیم‌هایی که از فاز اول حفظ شد این بود که بعضی تنظیمات کاملاً محلی player، مثل volume یا حالت repeat، می‌توانند در مرورگر بمانند. ولی اطلاعات اصلی مثل کاربر، playlist، قیمت‌ها، ticket و notification از بک‌اند دریافت می‌شوند. این کار باعث می‌شود اطلاعات کاربر بین دستگاه‌های مختلف سازگارتر باشد.

## 4.2 بک‌اند

بخش اصلی Django در app به نام `core` قرار دارد. با توجه به اندازه پروژه، به جای ساخت app جدا برای هر مدل، فایل‌ها داخل همین app بر اساس مسئولیت از هم جدا شده‌اند:

- `models.py` برای مدل‌ها و constraintها
- `serializers.py` برای validation و تبدیل داده
- `views.py` برای endpointها و مدیریت درخواست HTTP
- `permissions.py` برای permissionهای مشترک
- `services/` برای منطق‌هایی مثل اشتراک، پخش، گزارش، اعلان و تیکت
- `payments/` برای اتصال به درگاه پرداخت
- `validators.py` برای اعتبارسنجی فایل‌ها
- `management/commands/` برای کارهای دوره‌ای مثل انقضای اشتراک و payout
- `config/settings/` برای تنظیمات development و production

## 4.3 Docker

در `docker-compose.yml` سه سرویس اصلی داریم: دیتابیس PostgreSQL، بک‌اند و فرانت‌اند. برای دیتابیس و فایل‌های media/static volume در نظر گرفته شده و healthcheck هم وجود دارد. این ساختار باعث می‌شود اجرای پروژه روی یک سیستم جدید ساده‌تر باشد و وابستگی کمتری به تنظیمات دستی سیستم داشته باشیم.

# 5. پوشش نیازمندی‌های فاز اول

جدول زیر نشان می‌دهد هر بخش مهم فاز اول در نسخه فعلی تقریباً کجا پیاده‌سازی شده است.

| نیازمندی | محل اصلی در پروژه |
|---|---|
| ورود، ثبت‌نام و بازیابی رمز | `src/app/login/page.tsx` و APIهای auth |
| صفحه خانه | `src/app/home/page.tsx` و endpoint خانه |
| نمایه کاربر | `src/app/profile` و `src/app/users/[id]` |
| نمایه هنرمند | `src/app/artists/[id]` |
| تنظیمات | `src/app/settings` و API تنظیمات |
| اعلانات | `src/app/notifications` |
| پلی‌لیست | `src/app/playlists` و `PlaylistViewSet` |
| آلبوم و تک‌آهنگ | مسیرهای library، album و track |
| player | `MiniPlayer.tsx` و `PlayerContext.tsx` |
| مدیریت آثار هنرمند | `src/app/artist/manage` |
| تیکت و داشبورد | `src/app/support` و `src/app/dashboard` |
| PWA | manifest، service worker و install prompt |

در فاز دوم تلاش کردیم UI فاز اول را تا جایی که می‌شود نگه داریم و فقط منبع داده را از mock به API واقعی تغییر بدهیم. این باعث شد نیاز به بازنویسی کامل صفحه‌ها کمتر شود.

# 6. مدل‌های بک‌اند و دلیل وجود آن‌ها

![روابط اصلی مدل‌های بک‌اند](Appendices/ERD.png)

در نسخه فعلی 19 مدل اصلی داریم. مدل `TimeStampedModel` انتزاعی است و در این تعداد حساب نشده است.

| مدل | کاربرد |
|---|---|
| `User` | کاربر اصلی سیستم و نگهداری role |
| `UserPreference` | تنظیمات زبان، اعلان و صدا برای هر کاربر |
| `ArtistProfile` | اطلاعات مخصوص هنرمند و وضعیت تایید |
| `ArtistSampleWork` | نمونه‌کارهای هنرمند برای فرایند تایید |
| `SubscriptionPlan` | تعریف پلن‌ها، قیمت و قابلیت‌های هر پلن |
| `PaymentTransaction` | ثبت تراکنش و وضعیت پرداخت |
| `Subscription` | اشتراک فعال یا قبلی کاربر و تاریخ انقضا |
| `Album` | اطلاعات آلبوم |
| `Track` | اطلاعات و فایل آهنگ |
| `TrackCollaborator` | رابطه بین آهنگ و هنرمندان همکار |
| `Playlist` | پلی‌لیست ساخته‌شده توسط کاربر |
| `PlaylistTrack` | آهنگ‌های هر پلی‌لیست و ترتیب آن‌ها |
| `UserFollow` | دنبال کردن یک کاربر توسط کاربر دیگر |
| `ArtistFollow` | دنبال کردن هنرمند |
| `StreamEvent` | ثبت رخداد پخش برای محدودیت و گزارش |
| `Notification` | اعلان‌های هر کاربر |
| `Ticket` | تیکت پشتیبانی |
| `TicketMessage` | پیام‌های هر تیکت |
| `MonthlyPayout` | نتیجه محاسبه درآمد ماهانه هنرمند |

چند مورد را عمداً به صورت مدل جدا نگه داشتیم. برای مثال `StreamEvent` فقط یک شمارنده ساده نیست. با نگه داشتن رخداد پخش می‌توان تعداد stream، شنونده یکتا و محدودیت روزانه را از داده واقعی حساب کرد. همین موضوع برای `MonthlyPayout` هم مفید است، چون نتیجه حسابرسی هر ماه قابل نگهداری و پیگیری می‌شود.

در بعضی رابطه‌ها constraint دیتابیس هم گذاشته شده است. نمونه‌های مهم آن جلوگیری از follow کردن خود، duplicate شدن یک آهنگ در یک موقعیت playlist، تکرار payout برای یک هنرمند در یک ماه و محدود بودن دوره‌های خرید اشتراک به 1، 3، 6 و 12 ماه است. دلیل استفاده از constraint این بود که فقط به validation سمت client تکیه نکنیم.

# 7. منطق اصلی بک‌اند

## 7.1 اشتراک‌ها

سه سطح اشتراک Base، Silver و Gold در سیستم وجود دارد. محدودیت‌هایی که در صورت پروژه آمده بودند به صورت داده و منطق سمت سرور پیاده شده‌اند. برای مثال Base روزانه حداکثر 60 stream و حداکثر 6 playlist دارد. Silver محدودیت stream ندارد و تا 100 playlist مجاز است. Gold محدودیت playlist ندارد و قابلیت‌هایی مثل early access و analytics را هم فعال می‌کند.

قیمت پلن‌ها از دیتابیس خوانده می‌شود. پس اگر مدیر قیمت Silver یا Gold را تغییر بدهد، لازم نیست مقدار hard-code شده‌ای در کد تغییر کند. هنگام خرید نیز مبلغ از اطلاعات خود سرور محاسبه می‌شود و amount ارسالی از فرانت‌اند مبنای نهایی نیست.

## 7.2 دسترسی کاربران

دسترسی‌ها دو بخش اصلی دارند: نقش کاربر و سطح اشتراک. برای نقش‌ها permissionهای قابل استفاده مجدد مثل `IsSupportOrAdmin`، `IsAdminRole` و `IsVerifiedArtist` نوشته شده‌اند. از طرف دیگر querysetها هم به مالک داده محدود می‌شوند. مثلاً یک کاربر نباید بتواند با عوض کردن id در URL، playlist یا notification شخص دیگری را تغییر بدهد.

احراز هویت با JWT انجام شده و tokenها در cookieهای HttpOnly قرار می‌گیرند. برای درخواست‌هایی که داده را تغییر می‌دهند CSRF هم بررسی می‌شود. API client فرانت‌اند نیز `credentials: include` را به صورت مرکزی اعمال می‌کند و اگر session منقضی شده باشد یک بار refresh انجام می‌دهد.

## 7.3 پرداخت

برای پرداخت یک interface مشترک ساخته شده است تا منطق subscription به یک درگاه خاص وابسته نباشد. در حال حاضر دو implementation وجود دارد: Zarinpal Sandbox و یک Fake Gateway برای توسعه و تست.

روند کلی این است که ابتدا تراکنش با وضعیت pending ساخته می‌شود. بعد از callback، تراکنش verify شده و در صورت موفق بودن، اشتراک کاربر فعال می‌شود. در کد برای جلوگیری از فعال شدن چندباره اشتراک در callback تکراری، وضعیت جداگانه‌ای نگهداری شده است. این مورد مخصوصاً در پرداخت مهم است چون ممکن است callback چند بار ارسال شود.

## 7.4 فایل آهنگ و تصویر

آپلود media فقط بر اساس extension بررسی نمی‌شود. نوع فایل، اندازه و بخشی از signature فایل هم اعتبارسنجی می‌شوند. برای فایل‌های صوتی فرمت‌هایی مثل MP3، WAV و FLAC و برای تصویر JPEG، PNG و WebP در نظر گرفته شده است.

نام فایل نهایی نیز با UUID ساخته می‌شود و مستقیماً از نامی که کاربر آپلود کرده استفاده نمی‌شود. فایل آهنگ از یک لینک عمومی ساده ارائه نشده و برای stream از endpoint محافظت‌شده استفاده می‌شود. پشتیبانی از HTTP Range هم وجود دارد تا seek در player کار کند.

## 7.5 گزارش‌ها و درآمد هنرمند

محاسبات گزارش‌گیری در بک‌اند انجام می‌شوند. مثلاً تعداد stream یا unique listener از سمت سرور حساب می‌شود و فرانت‌اند فقط خروجی نهایی را نمایش می‌دهد. برای این کار از aggregationهای Django ORM مثل `Count` و `Sum` استفاده شده است.

در نسخه فعلی فرمول payout به صورت زیر در service گزارش قرار گرفته است:

- برای هر شنونده یکتا: 30 IRR
- برای هر stream: 10 IRR

نتیجه هر ماه در `MonthlyPayout` ذخیره می‌شود تا وضعیت «در انتظار پرداخت» یا «تسویه شده» مشخص باشد.

# 8. نگهداری‌پذیری کد

سعی کردیم business ruleها در چند جای مختلف پخش نشوند. برای مثال قیمت و قابلیت‌های پلن داخل دیتابیس و منطق اصلی محدودیت‌ها در بک‌اند قرار دارند. در فرانت‌اند نیز به جای این‌که هر صفحه مستقیماً `fetch` بزند، درخواست‌ها از فایل‌های `src/lib/api` رد می‌شوند.

این ساختار چند مزیت داشت. اگر آدرس API، نحوه refresh کردن session یا شکل خطا تغییر کند، معمولاً لازم نیست چندین صفحه را جداگانه ویرایش کنیم. همین موضوع برای payment و report هم وجود دارد چون منطقشان در serviceهای جدا قرار گرفته است.

با این حال چند قسمت پروژه هنوز می‌تواند بهتر شود. فایل `views.py` و بعضی صفحه‌های فرانت‌اند، مخصوصاً dashboard، نسبتاً بزرگ شده‌اند و در ادامه می‌توان آن‌ها را به فایل‌های کوچک‌تر تقسیم کرد. در `src/lib/rules.ts` هم بخشی از قواعد پلن برای نمایش UI تکرار شده است. چون اعتبار نهایی در بک‌اند انجام می‌شود مشکل امنیتی مستقیم ایجاد نمی‌کند، ولی اگر قوانین عوض شوند ممکن است UI و بک‌اند از هم فاصله بگیرند.

# 9. تست و بررسی پروژه

## 9.1 تست‌های موجود

| نوع تست | تعداد در سورس فعلی | نمونه موارد |
|---|---:|---|
| `pytest` بک‌اند | 84 تابع | auth، subscription، access، media، payment، report، ticket |
| `Vitest` فرانت‌اند | 17 تست | قواعد پلن، search و sort |
| Playwright | 16 سناریو | registration، upload، playlist، payment، report و ... |

تعداد تست‌ها از حداقل‌های مشخص‌شده در صورت پروژه بیشتر است. البته وجود فایل تست به تنهایی به معنی pass شدن همه تست‌ها نیست و نتیجه واقعی باید روی سیستم تحویل اجرا شود.

## 9.2 چیزی که در این نسخه بررسی شده است

فایل‌های Python از نظر syntax با `compileall` بررسی شدند و خطای syntax دیده نشد. برای نتیجه نهایی بهتر است همه تست‌ها در محیطی که dependencyهای پروژه نصب هستند اجرا شوند.

روی Windows می‌توان audit موجود پروژه را اجرا کرد:

```powershell
Set-ExecutionPolicy -Scope Process Bypass
.\AUDIT_WINDOWS.ps1
```

برای تست‌های end-to-end نیز:

```powershell
npm ci
npx playwright install chromium
npm run test:e2e
```

پیشنهاد ما این است که قبل از تحویل، خروجی اصلی `pytest`، build فرانت‌اند، lint و Playwright در repository یا در یک فایل متنی نگه داشته شود تا اگر در جلسه تحویل سوال شد نتیجه واقعی قابل نشان دادن باشد.

# 10. استفاده از هوش مصنوعی در توسعه

در طول پروژه از **ChatGPT، Claude و Gemini** استفاده کردیم. استفاده ما بیشتر برای سریع‌تر کردن کارهای تکراری یا پیدا کردن مسیر حل یک مشکل بود و معمولاً وقتی به خطا یا بخشی از کد گیر می‌کردیم سراغ این ابزارها می‌رفتیم.

| نوع استفاده | کاری که انجام می‌دادیم |
|---|---|
| Debug | خطا، log یا بخشی از کد را می‌دادیم تا علت احتمالی مشکل را پیدا کنیم؛ این مورد مخصوصاً در اتصال فرانت و بک‌اند، login، player و تنظیمات Docker کمک زیادی می‌کرد. |
| نوشتن تست | برای یک تابع یا endpoint حالت‌های مختلف را می‌گرفتیم و از AI می‌خواستیم test caseهای بیشتری پیشنهاد بدهد تا مسیرهای عادی، خطاها، محدودیت دسترسی و edge caseها بهتر پوشش داده شوند. |
| Refactor | برای بخش‌هایی که کد تکراری شده بود از AI برای پیشنهاد helper، ساده‌تر کردن شرط‌ها یا جدا کردن منطق از component استفاده می‌کردیم. |
| مستندسازی | برای مرتب کردن توضیح endpointها، خلاصه کردن flow بعضی قابلیت‌ها و نوشتن توضیح اولیه README از AI کمک گرفتیم. |

## 10.1 دو نمونه از فرانت‌اند

### نمونه اول: بازیابی امن وضعیت Player

در `PlayerContext` لازم بود وضعیت قبلی Player از `localStorage` خوانده شود، ولی این کار چند حالت دردسرساز داشت: در زمان render سمت سرور `window` وجود ندارد، ممکن است داده ذخیره‌شده ناقص باشد یا حتی JSON خراب داخل storage مانده باشد. برای جمع کردن این حالت‌ها و نوشتن تست برای مقدارهای ناقص و خراب از AI کمک گرفتیم.

```ts
function readSavedState(): SavedPlayerState {
  if (typeof window === 'undefined') {
    return { queueIds: [], volume: 75, repeatMode: 'off', shuffle: false };
  }

  try {
    const parsed = JSON.parse(
      window.localStorage.getItem(STORAGE_KEY) || '{}',
    ) as Partial<SavedPlayerState>;

    return {
      currentTrackId: parsed.currentTrackId,
      queueIds: Array.isArray(parsed.queueIds) ? parsed.queueIds : [],
      volume: typeof parsed.volume === 'number' ? parsed.volume : 75,
      repeatMode:
        parsed.repeatMode === 'all' || parsed.repeatMode === 'one'
          ? parsed.repeatMode
          : 'off',
      shuffle: Boolean(parsed.shuffle),
    };
  } catch {
    return { queueIds: [], volume: 75, repeatMode: 'off', shuffle: false };
  }
}
```

کمک AI در این قسمت بیشتر برای پیدا کردن حالت‌هایی بود که در اجرای عادی کمتر دیده می‌شوند؛ مثلاً خراب بودن JSON، نبودن `window` و ذخیره شدن مقدار نامعتبر برای `volume` یا `repeatMode`.

### نمونه دوم: Hook مشترک برای درخواست‌های Async

در چند صفحه الگوی `loading`، `error` و دوباره‌خوانی داده تکرار می‌شد. برای کم کردن این تکرار، منطق مشترک را داخل `useAsyncData` قرار دادیم. AI در refactor اولیه و همین‌طور پیشنهاد تست برای حالت موفق، خطای درخواست و اجرای دوباره `reload` کمک کرد.

```ts
export function useAsyncData<T>(
  loader: () => Promise<T>,
  dependencies: DependencyList,
  initialValue: T,
) {
  const [data, setData] = useState<T>(initialValue);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const reload = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setData(await loader());
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Request failed.');
    } finally {
      setLoading(false);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, dependencies);

  useEffect(() => { void reload(); }, [reload]);
  return { data, setData, loading, error, reload };
}
```

این Hook باعث شد صفحه‌هایی که فقط لازم است یک API را بخوانند، منطق مدیریت loading و error را دوباره از اول ننویسند.

## 10.2 دو نمونه از بک‌اند

### نمونه اول: ثبت پخش و اعمال محدودیت روزانه

یکی از قسمت‌هایی که برای نوشتن تست‌های کامل‌تر از AI کمک گرفتیم، منطق ثبت Stream بود. این تابع باید هم دسترسی آهنگ را بررسی کند، هم محدودیت روزانه پلن را اعمال کند و در نهایت فقط برای پخش معتبر `StreamEvent` بسازد. برای تست این قسمت حالت‌هایی مثل آهنگ غیرقابل‌دسترسی، رسیدن کاربر Base به سقف روزانه، پلن بدون محدودیت و ثبت درست تاریخ پخش را بررسی کردیم.

```py
@transaction.atomic
def register_playback(*, user: User, track: Track, now=None) -> StreamEvent:
    now = now or timezone.now()
    locked_user = User.objects.select_for_update().get(pk=user.pk)

    if not track_is_available(track, locked_user, now=now):
        raise PermissionDenied(
            "This track is not available for your role or subscription."
        )

    effective = get_effective_subscription(locked_user, now=now)
    today = timezone.localdate(now)

    if effective.plan.daily_stream_limit is not None:
        count = StreamEvent.objects.filter(
            user=locked_user,
            stream_date=today,
        ).count()
        if count >= effective.plan.daily_stream_limit:
            exc = Throttled(detail="Daily stream limit reached.")
            exc.wait = None
            raise exc

    return StreamEvent.objects.create(
        user=locked_user,
        track=track,
        stream_date=today,
        stream_month=today.replace(day=1),
    )
```

وجود `transaction.atomic` و `select_for_update` هم مهم بود، چون اگر دو درخواست پخش تقریباً هم‌زمان برسند نباید محدودیت روزانه به‌سادگی دور زده شود.

### نمونه دوم: فعال‌سازی اشتراک بعد از پرداخت

نمونه دیگر تابع فعال‌سازی اشتراک بعد از پرداخت است. اینجا چند edge case وجود داشت: تراکنش باید واقعاً موفق باشد، callback تکراری نباید اشتراک را دوباره فعال کند و اگر کاربر همان پلن را دوباره خرید، زمان اشتراک باید از انتهای اشتراک فعلی ادامه پیدا کند. از AI برای استخراج این حالت‌ها و نوشتن تست‌های مربوط به idempotency و تمدید اشتراک استفاده کردیم.

```py
@transaction.atomic
def activate_paid_subscription(
    transaction_record: PaymentTransaction,
    *,
    now: datetime | None = None,
) -> Subscription:
    now = now or timezone.now()
    locked = (
        PaymentTransaction.objects.select_for_update()
        .select_related("user", "plan")
        .get(pk=transaction_record.pk)
    )

    if locked.status != PaymentTransaction.Status.SUCCESSFUL:
        raise ValueError(
            "Only verified successful transactions may activate a subscription."
        )

    if locked.activation_applied_at:
        return Subscription.objects.get(transaction=locked)

    active_subscriptions = Subscription.objects.select_for_update().filter(
        user=locked.user,
        status=Subscription.Status.ACTIVE,
    )
    current = (
        active_subscriptions.filter(plan=locked.plan)
        .filter(models_q_end_after(now))
        .order_by("-end_at")
        .first()
    )

    start_from = max(now, current.end_at) if current and current.end_at else now
    end_at = start_from + relativedelta(months=locked.duration_months)
    active_subscriptions.update(status=Subscription.Status.EXPIRED)

    subscription = Subscription.objects.create(
        user=locked.user,
        plan=locked.plan,
        start_at=now,
        end_at=end_at,
        status=Subscription.Status.ACTIVE,
        duration_months=locked.duration_months,
        transaction=locked,
    )

    locked.activation_applied_at = now
    locked.save(update_fields=["activation_applied_at", "updated_at"])
    return subscription
```

این نمونه برای ما کاربرد AI در تست بک‌اند را بهتر نشان می‌دهد، چون بخش سخت کار خود syntax تابع نبود، بلکه پیدا کردن حالت‌هایی بود که ممکن است فقط در callback تکراری یا چند درخواست نزدیک به هم دیده شوند.

## 10.3 نقاط قوت و ضعف AI در تجربه ما

در فرانت‌اند برای منطق‌های ساده، ساخت نسخه اولیه component و نوشتن تست سرعت کار را بالا می‌برد. ولی برای مشکل‌های کاملاً ظاهری همیشه خوب جواب نمی‌دهد. مثلاً چند بار دو آیکن روی هم افتاده بودند یا فاصله و layout یک قسمت به‌هم ریخته بود و توضیح دقیق چیزی که روی صفحه می‌دیدیم برای AI سخت بود. بعضی وقت‌ها چند بار باید عکس یا کد همان قسمت را می‌دادیم تا متوجه مشکل شود.

مشکل دیگر این بود که AI همیشه همه فایل‌های پروژه را هم‌زمان نمی‌بیند. ممکن است یک component یا تابع را تغییر بدهد و همان تغییر در صفحه یا فایل دیگری باعث خراب شدن رفتار قبلی شود. این موضوع در فرانت بیشتر خودش را در layout، state و componentهای مشترک نشان می‌داد.

در بک‌اند، AI برای debug و نوشتن test case خیلی مفیدتر بود، مخصوصاً وقتی می‌خواستیم حالت‌های خطا و edge caseها را پیدا کنیم. در عوض اگر context کامل مدل‌ها، serializerها و serviceهای مرتبط را نداشته باشد، ممکن است یک تغییر موضعی پیشنهاد بدهد و جایی که همان تابع صدا زده می‌شود را در نظر نگیرد. برای کارهای چندفایلی معمولاً لازم بود فایل‌های مرتبط را با هم به ابزار بدهیم.
# 11. قابلیت پیشنهاددهنده آهنگ

در سورس یک بخش recommendation وجود دارد که از TF-IDF و cosine similarity استفاده می‌کند. برای ساخت recommendation از اطلاعاتی مثل عنوان، ژانر، هنرمند و آلبوم استفاده شده و history کاربر هم در ساخت profile تاثیر دارد. command جداگانه‌ای به نام `train_recommender` برای ساخت artifactهای مورد نیاز نوشته شده است.

در همین نسخه ZIP، artifactهای train‌شده همراه پروژه نبودند. در نتیجه قبل از این‌که این قابلیت به عنوان بخش امتیازی نهایی معرفی شود، بهتر است train command اجرا و مسیر کامل آن تست شود. همچنین در یکی از routeها تکرار `/api/v1/` دیده می‌شود که باید قبل از تحویل اصلاح شود.

اگر این دو مورد هنوز حل نشده‌اند، بهتر است در جلسه تحویل این قابلیت را «در حال تکمیل» معرفی کنیم تا چیزی که runtime آن تست نشده به عنوان قابلیت کامل ادعا نشود.


# 12. جمع‌بندی

پروژه از یک فرانت‌اند mock شروع شد و در نسخه فعلی بیشتر بخش‌های اصلی آن به یک سیستم full-stack وصل شده‌اند. Next.js مسئول رابط کاربری است و Django بخش اصلی داده، permission، subscription، media، payment و report را مدیریت می‌کند. برای اجرای یکپارچه نیز Docker Compose در پروژه وجود دارد.

از نظر ما مهم‌ترین بخش فاز دوم انتقال قانون‌های اصلی از UI به سرور بود. به این ترتیب محدودیت پلن، کنترل دسترسی و مبلغ پرداخت فقط به چیزی که کاربر در مرورگر می‌بیند وابسته نیست. در کنار آن، تست‌های بک‌اند، فرانت‌اند و E2E برای قسمت‌های مختلف نوشته شده‌اند.

در مجموع فاز دوم باعث شد پروژه از یک رابط کاربری مبتنی بر داده‌های mock به یک سیستم full-stack واقعی‌تر تبدیل شود. علاوه بر پیاده‌سازی قابلیت‌ها، بخش قابل توجهی از زمان پروژه صرف رفع باگ، تست مسیرهای مختلف و هماهنگ کردن رفتار فرانت‌اند و بک‌اند شد.

# پیوست A. خلاصه endpointهای اصلی

| endpoint | کاربرد |
|---|---|
| `/auth/*` | ثبت‌نام، ورود، refresh، logout و بازیابی رمز |
| `/users/*` | اطلاعات کاربر، تنظیمات و follow |
| `/artists/*` | نمایه هنرمند، تایید هنرمند و follow |
| `/home/` | اطلاعات صفحه خانه |
| `/albums/*` | مشاهده و مدیریت آلبوم |
| `/tracks/*` | مدیریت track، play، stream و download |
| `/playlists/*` | ایجاد و مدیریت پلی‌لیست |
| `/notifications/*` | مشاهده و خوانده‌شدن اعلان‌ها |
| `/tickets/*` | تیکت و پیام‌های پشتیبانی |
| `/plans/*` | مشاهده پلن‌ها و تغییر قیمت توسط admin |
| `/subscriptions/current/` | اشتراک فعلی کاربر |
| `/payments/*` | checkout، callback و وضعیت پرداخت |
| `/reports/artist/` | گزارش هنرمند |
| `/reports/support/` | گزارش پشتیبانی |
| `/reports/admin/` | گزارش مدیریتی و مالی |
| `/payouts/*` | پرداخت ماهانه هنرمندان |
