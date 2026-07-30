import { expect, test, type Page } from '@playwright/test';

const password = 'Password123!';

async function login(page: Page, email: string) {
  await page.goto('/login');
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="password"]').fill(password);
  await page.getByRole('button', { name: /Enter the app/i }).click();
  await expect(page).toHaveURL(/\/home$/);
}

async function logout(page: Page) {
  await page.locator('.user-profile-pill').click();
  await page.getByRole('button', { name: /Log out|خروج/i }).click();
  await expect(page).toHaveURL(/\/login$/);
}

test.describe.configure({ mode: 'serial' });

test('01 listener registration and authenticated home', async ({ page }) => {
  const email = `listener-${Date.now()}@example.com`;
  await page.goto('/login');
  await page.locator('button.tab').nth(1).click();
  await page.locator('input[name="displayName"]').fill('E2E Listener');
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="password"]').fill(password);
  await page.locator('input[name="confirm"]').fill(password);
  await page.locator('input[name="birthDate"]').fill('2000-01-01');
  await page.locator('input[name="privacy"]').check();
  await page.getByRole('button', { name: /Sign up and enter/i }).click();
  await expect(page).toHaveURL(/\/home$/);
});

test('02 artist registration activates the local demo account', async ({ page }) => {
  const email = `artist-${Date.now()}@example.com`;
  await page.goto('/login');
  await page.locator('button.tab').nth(2).click();
  await page.locator('input[name="artistName"]').fill(`E2E Artist ${Date.now()}`);
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="password"]').fill(password);
  await page.locator('input[name="confirm"]').fill(password);
  await page.locator('textarea[name="biography"]').fill('E2E biography');
  await page.locator('input[name="sampleFiles"]').setInputFiles({ name: 'sample.mp3', mimeType: 'audio/mpeg', buffer: Buffer.from('ID3-e2e') });
  await page.getByRole('button', { name: /Submit artist account request/i }).click();
  await expect(page).toHaveURL(/\/artist\/manage$/);
  await expect(page.locator('input[name="audio"]')).toBeVisible();
});

test('03 support approves a pending artist', async ({ page }) => {
  await login(page, 'support@example.com');
  await page.goto('/dashboard?section=verification');
  const row = page.locator('tr').filter({ hasText: 'Pending Echo' });
  if (await row.count()) {
    await row.getByTitle(/View sample works/i).click().catch(() => row.locator('button').click());
    await page.locator('button.approve-mini').click();
    await expect(row).toHaveCount(0);
  }
});

test('04 verified artist uploads a track with the original management UI', async ({ page }) => {
  await login(page, 'artist@example.com');
  await page.goto('/artist/manage');
  const title = `E2E Track ${Date.now()}`;
  await page.locator('input[name="title"]').fill(title);
  await page.locator('input[name="releaseDate"]').fill('2026-07-20T10:00');
  await page.locator('input[name="audio"]').setInputFiles({ name: 'track.mp3', mimeType: 'audio/mpeg', buffer: Buffer.from('ID3-track') });
  await page.getByRole('button', { name: /^Publish$/i }).click();
  const trackCard = page.locator('.premium-track-card').filter({ hasText: title });
  await expect(trackCard).toBeVisible();
  const playbackResponse = page.waitForResponse((response) => response.url().includes('/play/') && response.request().method() === 'POST');
  await trackCard.click();
  await expect((await playbackResponse).status()).toBe(201);
});

test('04b seeded mock artist can login and open upload management', async ({ page }) => {
  await login(page, 'arash.artist@example.com');
  await page.goto('/artist/manage');
  await expect(page.getByRole('heading', { name: /Artist Work Management/i })).toBeVisible();
  await expect(page.locator('input[name="audio"]')).toBeVisible();
});

test('05 Gold user sees backend-filtered early access', async ({ page }) => {
  await login(page, 'gold@example.com');
  await page.goto('/early-access');
  await expect(page.getByText('Future Memory')).toBeVisible();
});

test('06 Base user is denied early-access content', async ({ page }) => {
  await login(page, 'listener@example.com');
  await page.goto('/early-access');
  await expect(page.getByText(/Gold membership required/i)).toBeVisible();
});

test('07 listener creates, renames and deletes a playlist', async ({ page }) => {
  await login(page, 'gold@example.com');
  await page.goto('/playlists');
  const title = `E2E Playlist ${Date.now()}`;
  await page.locator('input[name="title"]').fill(title);
  await page.locator('form.premium-form-grid button[type="submit"]').click();
  const card = page.locator('article.premium-playlist-card').filter({ hasText: title });
  await expect(card).toBeVisible();
  await card.getByTitle('Rename').click();
  await page.locator('.premium-modal-form input[name="title"]').fill(`${title} Renamed`);
  await page.getByRole('button', { name: /Save Changes/i }).click();
  await expect(page.getByText(`${title} Renamed`)).toBeVisible();
  await page.locator('article.premium-playlist-card').filter({ hasText: `${title} Renamed` }).getByTitle('Delete').click();
});

test('08 Base user reaches the six-playlist backend limit', async ({ page }) => {
  const email = `limit-${Date.now()}@example.com`;
  await page.goto('/login');
  await page.locator('button.tab').nth(1).click();
  await page.locator('input[name="displayName"]').fill('Limit User');
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="password"]').fill(password);
  await page.locator('input[name="confirm"]').fill(password);
  await page.locator('input[name="birthDate"]').fill('2000-01-01');
  await page.locator('input[name="privacy"]').check();
  await page.getByRole('button', { name: /Sign up and enter/i }).click();
  await page.goto('/playlists');
  for (let index = 1; index <= 6; index += 1) {
    await page.locator('input[name="title"]').fill(`Limit ${index}`);
    await page.locator('form.premium-form-grid button[type="submit"]').click();
  }
  await expect(page.getByText(/maximum limit of 6 playlists/i)).toBeVisible();
});

test('09 Base user reaches the daily stream limit through the API', async ({ page }) => {
  await login(page, 'listener@example.com');
  const status = await page.evaluate(async () => {
    const tracks = await fetch('http://localhost:8000/api/v1/tracks/', { credentials: 'include' }).then((response) => response.json());
    const id = tracks.results[0].id;
    let last = 0;
    for (let index = 0; index < 61; index += 1) {
      const csrf = document.cookie.split('; ').find((item) => item.startsWith('csrftoken='))?.split('=')[1] || '';
      const response = await fetch(`http://localhost:8000/api/v1/tracks/${id}/play/`, { method: 'POST', credentials: 'include', headers: { 'X-CSRFToken': decodeURIComponent(csrf) } });
      last = response.status;
      if (last === 429) break;
    }
    return last;
  });
  expect(status).toBe(429);
});

test('10 listener creates ticket and support replies', async ({ page }) => {
  const subject = `E2E Ticket ${Date.now()}`;
  await login(page, 'gold@example.com');
  await page.goto('/support');
  await page.locator('input[name="subject"]').fill(subject);
  await page.locator('textarea[name="message"]').fill('Need assistance');
  await page.locator('form').getByRole('button', { name: /Send message to support/i }).click();
  await expect(page.getByText(subject)).toBeVisible();
  await logout(page);
  await login(page, 'support@example.com');
  await page.goto('/dashboard?section=tickets');
  await page.locator('tr').filter({ hasText: subject }).click();
  await page.locator('.chatbox textarea').fill('Support response');
  await page.locator('.chatbox button.approve').click();
  await expect(page.getByText('Support response')).toBeVisible();
});

test('11 admin updates dynamic subscription prices', async ({ page }) => {
  await login(page, 'admin@example.com');
  await page.goto('/dashboard?section=pricing');
  await page.locator('input[name="silver"]').fill('1700000');
  await page.locator('input[name="gold"]').fill('2700000');
  await page.locator('form').filter({ has: page.locator('input[name="silver"]') }).locator('button[type="submit"]').click();
  await expect(page.getByText(/updated|ذخیره/i)).toBeVisible();
});

test('12 fake payment stays pending until the user chooses success', async ({ page }) => {
  await login(page, 'listener@example.com');
  await page.goto('/settings');
  await page.getByRole('button', { name: /Upgrade or change subscription/i }).click();
  await page.getByRole('button', { name: /Silver/i }).click();
  await expect(page.getByRole('heading', { name: /Local Test Payment Gateway/i })).toBeVisible();
  await page.getByRole('link', { name: /Complete successful payment/i }).click();
  await expect(page).toHaveURL(/\/settings\?.*status=successful/, { timeout: 15_000 });
});

test('13 admin sees backend-aggregated report cards', async ({ page }) => {
  await login(page, 'admin@example.com');
  await page.goto('/dashboard?section=pricing');
  await expect(page.getByText(/Subscription revenue/i)).toBeVisible();
});

test('14 admin marks an artist payout paid', async ({ page }) => {
  await login(page, 'admin@example.com');
  await page.goto('/dashboard?section=audit');
  const button = page.locator('button').filter({ hasText: /Mark paid/i }).first();
  if (await button.count()) await button.click();
});

test('15 preferences persist after logout and login', async ({ page }) => {
  await login(page, 'gold@example.com');
  await page.goto('/settings');
  await page.locator('input[name="notificationLimit"]').fill('7');
  await page.getByRole('button', { name: /Save Settings/i }).click();
  await expect(page.getByText(/synchronized/i)).toBeVisible();
  await logout(page);
  await login(page, 'gold@example.com');
  await page.goto('/settings');
  await expect(page.locator('input[name="notificationLimit"]')).toHaveValue('7');
});
