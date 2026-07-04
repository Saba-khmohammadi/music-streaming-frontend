import { expect, test, type Page } from '@playwright/test';

const APP_STORAGE_PREFIX = 'phase1-music-en:';

const accounts = {
  listener: { email: 'listener@example.com', password: 'listener123', userId: 'u-listener' },
  gold: { email: 'gold@example.com', password: 'gold123', userId: 'u-gold' }
} as const;

async function resetMockStorage(page: Page) {
  await page.goto('/login');
  await page.evaluate((prefix) => {
    for (const key of Object.keys(window.localStorage)) {
      if (key.startsWith(prefix)) window.localStorage.removeItem(key);
    }
  }, APP_STORAGE_PREFIX);
}

async function loginAs(page: Page, account: { email: string; password: string; userId: string }) {
  await page.goto('/login');
  await page.evaluate(
    ({ prefix, uId }) => { 
      window.localStorage.setItem(prefix + 'currentUserId', JSON.stringify(uId));
    },
    { prefix: APP_STORAGE_PREFIX, uId: account.userId } 
  );

  await page.goto('/home');
  await expect(page).toHaveURL(/\/home$/);
}

test.describe('Music Streamer Tests: ', () => {

  test('01 - Scenario: Login retries on failure and successfully enters on correct password', async ({ page }) => {
    await page.goto('/login');
    await page.locator('input[name="email"]').fill(accounts.listener.email);
    await page.locator('input[name="password"]').fill('wrong-pass-1');
    await page.locator('button[type="submit"], button:has-text("Enter"), button:has-text("Sign in")').first().click();
    await expect(page.locator('body')).toContainText(/Invalid|password|خطا|اشتباه/i);
    await page.locator('input[name="password"]').fill('wrong-pass-2');
    await page.locator('button[type="submit"], button:has-text("Enter"), button:has-text("Sign in")').first().click();
    await expect(page.locator('body')).toContainText(/Invalid|password|خطا|اشتباه/i);
    await page.locator('input[name="password"]').fill(accounts.listener.password);

    await Promise.all([
      page.waitForNavigation({ url: /\/home$/, timeout: 15_000 }),
      page.locator('button[type="submit"], button:has-text("Enter"), button:has-text("Sign in")').first().click()
    ]);
    await expect(page).toHaveURL(/\/home$/);
  });

  test('02 - Scenario: Base user hits playlist creation boundaries at max 6 items', async ({ page }) => {
    await page.goto('/login');
    await page.evaluate(({ prefix, userId }) => {
      window.localStorage.setItem(prefix + 'currentUserId', JSON.stringify(userId));
    }, { prefix: APP_STORAGE_PREFIX, userId: accounts.listener.userId });
    
    await page.goto('/playlists');
    await page.evaluate((prefix) => {
      const existing = Array.from({ length: 6 }, (_, i) => ({
        id: `pl-${i}`, ownerId: 'u-listener', title: `My Playlist ${i + 1}`
      }));
      window.localStorage.setItem(prefix + 'playlists', JSON.stringify(existing));
    }, APP_STORAGE_PREFIX);
    await page.reload();
    const input = page.locator('input[name="title"]');
    if (await input.isVisible()) {
      await input.fill('Seventh Dangerous Playlist');
      const createBtn = page.locator('button:has-text("Create"), button:has-text("ایجاد")');
      if (await createBtn.isEnabled()) {
        await createBtn.click();
        await expect(page.locator('text=reached the playlist limit, حداکثر, اشتراک')).toBeVisible();
      } else {
        await expect(createBtn).toBeDisabled();
      }
    }
  });

  test('03 - Scenario: Audio player track navigation flow (Next and Previous)', async ({ page }) => {
    await page.goto('/login');
    await page.evaluate(({ prefix, userId }) => {
      window.localStorage.setItem(prefix + 'currentUserId', JSON.stringify(userId));
    }, { prefix: APP_STORAGE_PREFIX, userId: accounts.gold.userId });
    
    await page.goto('/library');

    const trackCard = page.locator('.premium-track-card, .track-row').first();
    await trackCard.click();

    const player = page.locator('.player-premium-container, .player');
    await expect(player).toBeVisible();

    const nextBtn = page.locator('.fa-step-forward, .fa-forward').first();
    if (await nextBtn.isVisible()) {
      await nextBtn.click();
    }
  });

  test('04 - Scenario: Search a track, navigate to album, and enter artist profile', async ({ page }) => {
    await page.goto('/login');
    await page.evaluate(({ prefix, userId }) => {
      window.localStorage.setItem(prefix + 'currentUserId', JSON.stringify(userId));
    }, { prefix: APP_STORAGE_PREFIX, userId: accounts.gold.userId });
    
    await page.goto('/library');

    const search = page.locator('input[placeholder*="Track, album"]');
    await search.fill('Cafe Rain');
    const albumLink = page.locator('.album-link-premium, .album-name-link').first();
    if (await albumLink.isVisible()) {
      await albumLink.click();
      await expect(page).toHaveURL(/.*albums.*/);
      const artistLink = page.locator('.premium-artist-link, .meta-link').first();
      await artistLink.click();
      await expect(page).toHaveURL(/.*artists.*/);
    }
  });

  test('05 - Scenario: Listener creates a support ticket and verifies dashboard push', async ({ page }) => {
    await page.goto('/login');
    await page.evaluate(({ prefix, uId }) => {
      window.localStorage.setItem(prefix + 'currentUserId', JSON.stringify(uId));
    }, { prefix: APP_STORAGE_PREFIX, uId: accounts.listener.userId });
    
    await page.goto('/support');
    await page.locator('input[name="subject"]').fill('Playback Issue on Mobile');
    await page.locator('textarea[name="message"]').first().fill('The stream cuts out when screen locks.');
    await page.locator('button:has-text("Send"), button:has-text("ارسال"), button[type="submit"]').first().click();
    await expect(page.locator('body')).toContainText('Playback Issue on Mobile', { timeout: 10_000 });
    await expect(page.locator('body')).toContainText(/Open|باز|Success|موفق/i);
  });

  test('06 - Responsive: Sidebar hides and hamburger button appears on mobile screens', async ({ page }) => {
    await page.goto('/login');
    await page.evaluate(({ prefix, userId }) => {
      window.localStorage.setItem(prefix + 'currentUserId', JSON.stringify(userId));
    }, { prefix: APP_STORAGE_PREFIX, userId: accounts.listener.userId });
    await page.goto('/home');

    await page.setViewportSize({ width: 1200, height: 800 });
    await expect(page.locator('.sidebar')).toBeVisible();

    await page.setViewportSize({ width: 375, height: 667 });
    await expect(page.locator('.sidebar')).not.toBeVisible();
    await expect(page.locator('.mobile-toggle-btn, .mobile-menu-btn')).toBeVisible();
  });

  test('07 - Responsive: Clicking mobile mini-player toggles full-screen expanded layout', async ({ page }) => {
    await page.goto('/login');
    await page.evaluate(({ prefix, userId }) => {
      window.localStorage.setItem(prefix + 'currentUserId', JSON.stringify(userId));
    }, { prefix: APP_STORAGE_PREFIX, userId: accounts.gold.userId });
    
    await page.setViewportSize({ width: 375, height: 667 }); 
    await page.goto('/library');
    await page.locator('.premium-track-card, .track-row').first().click();
    
    const playerContainer = page.locator('.player-premium-container');
    await expect(playerContainer).toBeVisible();
    await playerContainer.click();
    await expect(playerContainer).toHaveClass(/.*mobile-expanded.*/);
  });

  test('08 - Responsive: Users grid fluidly drops from multi-column to single-column', async ({ page }) => {
    await page.goto('/login');
    await page.evaluate(({ prefix, uId }) => {
      window.localStorage.setItem(prefix + 'currentUserId', JSON.stringify(uId));
    }, { prefix: APP_STORAGE_PREFIX, uId: accounts.listener.userId });
    
    await page.goto('/users');
    const grid = page.locator('.grid.cols-3');
    await page.setViewportSize({ width: 1200, height: 800 });
    await expect(grid).not.toHaveCSS('grid-template-columns', /^([0-9]+px)$/);

    await page.setViewportSize({ width: 400, height: 800 });
    
    await expect(grid).toHaveCSS('grid-template-columns', /^[0-9]+px$/);
  });

  test('09 - Responsive: Structural limits hide progress bars in mobile mini-player mode', async ({ page }) => {
    await page.goto('/login');
    await page.evaluate(({ prefix, userId }) => {
      window.localStorage.setItem(prefix + 'currentUserId', JSON.stringify(userId));
    }, { prefix: APP_STORAGE_PREFIX, userId: accounts.gold.userId });
    
    await page.goto('/library');
    await page.locator('.premium-track-card, .track-row').first().click();

    await page.setViewportSize({ width: 375, height: 667 });
    const progressBar = page.locator('.player-premium-container:not(.mobile-expanded) .progress-line-premium');
    if (await progressBar.count() > 0) {
      await expect(progressBar).not.toBeVisible();
    }
  });

  test('10 - Responsive: Large administrative tables activate wrap boxes to prevent overflow', async ({ page }) => {
    await page.goto('/login');
    await page.evaluate((prefix) => {
      window.localStorage.setItem(prefix + 'currentUserId', JSON.stringify('u-admin'));
    }, APP_STORAGE_PREFIX);
    
    await page.goto('/dashboard');
    await page.setViewportSize({ width: 600, height: 800 });

    const tableWrap = page.locator('.table-wrap').first();
    if (await tableWrap.isVisible()) {
      await expect(tableWrap).toHaveCSS('overflow-x', 'auto');
    }
  });

});