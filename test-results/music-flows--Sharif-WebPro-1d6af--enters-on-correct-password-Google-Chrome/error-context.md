# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: music-flows.spec.ts >>  Sharif WebProg - Comprehensive Scenario & Responsive Tests >> 01 - Scenario: Login retries on failure and successfully enters on correct password
- Location: tests\e2e\music-flows.spec.ts:34:7

# Error details

```
Error: expect(page).toHaveURL(expected) failed

Expected pattern: /\/home$/
Received string:  "http://localhost:3000/login"
Timeout: 10000ms

Call log:
  - Expect "toHaveURL" with timeout 10000ms
    23 × unexpected value "http://localhost:3000/login"

```

```yaml
- main:
  - complementary:
    - heading "Music Streaming Service" [level=1]
    - img "Arash Band"
    - img "Nila Wave"
    - img "Sepehr Off"
    - strong: Join the movement
    - text: Connect with top artists & listeners worldwide.
  - button ""
  - button ""
  - button ""
  - text: Email
  - textbox: listener@example.com
  - text: Password
  - textbox: listener123
  - button "Enter the app"
  - button "Forgot password"
- alert
```

# Test source

```ts
  1   | import { expect, test, type Page } from '@playwright/test';
  2   | 
  3   | const APP_STORAGE_PREFIX = 'phase1-music-en:';
  4   | 
  5   | const accounts = {
  6   |   listener: { email: 'listener@example.com', password: 'listener123', userId: 'u-listener' },
  7   |   gold: { email: 'gold@example.com', password: 'gold123', userId: 'u-gold' }
  8   | } as const;
  9   | 
  10  | async function resetMockStorage(page: Page) {
  11  |   await page.goto('/login');
  12  |   await page.evaluate((prefix) => {
  13  |     for (const key of Object.keys(window.localStorage)) {
  14  |       if (key.startsWith(prefix)) window.localStorage.removeItem(key);
  15  |     }
  16  |   }, APP_STORAGE_PREFIX);
  17  | }
  18  | 
  19  | async function loginAs(page: Page, account: { email: string; password: string; userId: string }) {
  20  |   await page.goto('/login');
  21  |   await page.evaluate(
  22  |     ({ prefix, uId }) => { 
  23  |       window.localStorage.setItem(prefix + 'currentUserId', JSON.stringify(uId));
  24  |     },
  25  |     { prefix: APP_STORAGE_PREFIX, uId: account.userId } 
  26  |   );
  27  | 
  28  |   await page.goto('/home');
  29  |   await expect(page).toHaveURL(/\/home$/);
  30  | }
  31  | 
  32  | test.describe(' Sharif WebProg - Comprehensive Scenario & Responsive Tests', () => {
  33  | 
  34  |   test('01 - Scenario: Login retries on failure and successfully enters on correct password', async ({ page }) => {
  35  |     await page.goto('/login');
  36  | 
  37  |     await page.locator('input[name="email"]').fill(accounts.listener.email);
  38  |     await page.locator('input[name="password"]').fill('wrong-pass-1');
  39  | 
  40  |     await page.locator('button[type="submit"], button:has-text("Enter"), button:has-text("Sign in")').first().click();
  41  |     
  42  |     await expect(page.locator('body')).toContainText(/Invalid|password|خطا|اشتباه/i);
  43  | 
  44  |     await page.locator('input[name="password"]').fill('wrong-pass-2');
  45  |     await page.locator('button[type="submit"], button:has-text("Enter"), button:has-text("Sign in")').first().click();
  46  |     await expect(page.locator('body')).toContainText(/Invalid|password|خطا|اشتباه/i);
  47  | 
  48  |     await page.locator('input[name="password"]').fill(accounts.listener.password);
  49  |     await page.locator('button[type="submit"], button:has-text("Enter"), button:has-text("Sign in")').first().click();
> 50  |     await expect(page).toHaveURL(/\/home$/, { timeout: 10_000 });
      |                        ^ Error: expect(page).toHaveURL(expected) failed
  51  |   });
  52  | 
  53  |   test('02 - Scenario: Base user hits playlist creation boundaries at max 6 items', async ({ page }) => {
  54  |     await page.goto('/login');
  55  |     await page.evaluate(({ prefix, userId }) => {
  56  |       window.localStorage.setItem(prefix + 'currentUserId', JSON.stringify(userId));
  57  |     }, { prefix: APP_STORAGE_PREFIX, userId: accounts.listener.userId });
  58  |     
  59  |     await page.goto('/playlists');
  60  |     await page.evaluate((prefix) => {
  61  |       const existing = Array.from({ length: 6 }, (_, i) => ({
  62  |         id: `pl-${i}`, ownerId: 'u-listener', title: `My Playlist ${i + 1}`
  63  |       }));
  64  |       window.localStorage.setItem(prefix + 'playlists', JSON.stringify(existing));
  65  |     }, APP_STORAGE_PREFIX);
  66  |     await page.reload();
  67  |     const input = page.locator('input[name="title"]');
  68  |     if (await input.isVisible()) {
  69  |       await input.fill('Seventh Dangerous Playlist');
  70  |       const createBtn = page.locator('button:has-text("Create"), button:has-text("ایجاد")');
  71  |       if (await createBtn.isEnabled()) {
  72  |         await createBtn.click();
  73  |         await expect(page.locator('text=reached the playlist limit, حداکثر, اشتراک')).toBeVisible();
  74  |       } else {
  75  |         await expect(createBtn).toBeDisabled();
  76  |       }
  77  |     }
  78  |   });
  79  | 
  80  |   test('03 - Scenario: Audio player track navigation flow (Next and Previous)', async ({ page }) => {
  81  |     await page.goto('/login');
  82  |     await page.evaluate(({ prefix, userId }) => {
  83  |       window.localStorage.setItem(prefix + 'currentUserId', JSON.stringify(userId));
  84  |     }, { prefix: APP_STORAGE_PREFIX, userId: accounts.gold.userId });
  85  |     
  86  |     await page.goto('/library');
  87  | 
  88  |     const trackCard = page.locator('.premium-track-card, .track-row').first();
  89  |     await trackCard.click();
  90  | 
  91  |     const player = page.locator('.player-premium-container, .player');
  92  |     await expect(player).toBeVisible();
  93  | 
  94  |     const nextBtn = page.locator('.fa-step-forward, .fa-forward').first();
  95  |     if (await nextBtn.isVisible()) {
  96  |       await nextBtn.click();
  97  |     }
  98  |   });
  99  | 
  100 |   test('04 - Scenario: Search a track, navigate to album, and enter artist profile', async ({ page }) => {
  101 |     await page.goto('/login');
  102 |     await page.evaluate(({ prefix, userId }) => {
  103 |       window.localStorage.setItem(prefix + 'currentUserId', JSON.stringify(userId));
  104 |     }, { prefix: APP_STORAGE_PREFIX, userId: accounts.gold.userId });
  105 |     
  106 |     await page.goto('/library');
  107 | 
  108 |     const search = page.locator('input[placeholder*="Track, album"]');
  109 |     await search.fill('Cafe Rain');
  110 |     const albumLink = page.locator('.album-link-premium, .album-name-link').first();
  111 |     if (await albumLink.isVisible()) {
  112 |       await albumLink.click();
  113 |       await expect(page).toHaveURL(/.*albums.*/);
  114 |       const artistLink = page.locator('.premium-artist-link, .meta-link').first();
  115 |       await artistLink.click();
  116 |       await expect(page).toHaveURL(/.*artists.*/);
  117 |     }
  118 |   });
  119 | 
  120 |   test('05 - Scenario: Listener creates a support ticket and verifies dashboard push', async ({ page }) => {
  121 |     await page.goto('/login');
  122 |     await page.evaluate(({ prefix, uId }) => {
  123 |       window.localStorage.setItem(prefix + 'currentUserId', JSON.stringify(uId));
  124 |     }, { prefix: APP_STORAGE_PREFIX, uId: accounts.listener.userId });
  125 |     
  126 |     await page.goto('/support');
  127 |     await page.locator('input[name="subject"]').fill('Playback Issue on Mobile');
  128 |     await page.locator('textarea[name="message"]').first().fill('The stream cuts out when screen locks.');
  129 |     await page.locator('button:has-text("Send"), button:has-text("ارسال"), button[type="submit"]').first().click();
  130 |     await expect(page.locator('body')).toContainText('Playback Issue on Mobile', { timeout: 10_000 });
  131 |     await expect(page.locator('body')).toContainText(/Open|باز|Success|موفق/i);
  132 |   });
  133 | 
  134 |   test('06 - Responsive: Sidebar hides and hamburger button appears on mobile screens', async ({ page }) => {
  135 |     await page.goto('/login');
  136 |     await page.evaluate(({ prefix, userId }) => {
  137 |       window.localStorage.setItem(prefix + 'currentUserId', JSON.stringify(userId));
  138 |     }, { prefix: APP_STORAGE_PREFIX, userId: accounts.listener.userId });
  139 |     await page.goto('/home');
  140 | 
  141 |     await page.setViewportSize({ width: 1200, height: 800 });
  142 |     await expect(page.locator('.sidebar')).toBeVisible();
  143 | 
  144 |     await page.setViewportSize({ width: 375, height: 667 });
  145 |     await expect(page.locator('.sidebar')).not.toBeVisible();
  146 |     await expect(page.locator('.mobile-toggle-btn, .mobile-menu-btn')).toBeVisible();
  147 |   });
  148 | 
  149 |   test('07 - Responsive: Clicking mobile mini-player toggles full-screen expanded layout', async ({ page }) => {
  150 |     await page.goto('/login');
```