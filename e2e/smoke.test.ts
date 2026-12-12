import { expect, test, type Page } from '@playwright/test';

// Any seed works; a fixed one keeps the Round identical run to run so a
// failure is reproducible.
const SEED = 20260905;

// A Round takes about ten seconds at the presentation pace; this is generous.
const POLL = { timeout: 60_000, intervals: [400] };

/** Every console error and uncaught exception the page produced. */
function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (error) => {
    errors.push(error.message);
  });
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  return errors;
}

test('plays a Round through the Show without console errors', async ({
  page,
}) => {
  const errors = watchErrors(page);
  // A broken page usually stalls the Round; report the error, not the stall.
  const failed = () =>
    errors.length > 0 ? `page errors: ${errors.join(' | ')}` : null;

  await page.goto(`/?seed=${String(SEED)}`);

  const status = page.getByRole('status');
  const you = page.getByRole('region', { name: 'You' });
  const hand = you.getByRole('button', { name: / of / });
  const continueButton = page.getByRole('button', { name: 'Continue' });

  // Any two cards are a legal Discard, so the first two will do.
  await expect(status).toHaveText('Choose your Discard for the Crib.');
  await expect(hand).toHaveCount(6);
  // Six cards fit one row on a phone, and nothing pushes the page sideways.
  const tops = await hand.evaluateAll((cards) =>
    cards.map((card) => card.getBoundingClientRect().top),
  );
  expect(new Set(tops).size).toBe(1);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
  await hand.nth(0).click();
  await hand.nth(1).click();
  await page.getByRole('button', { name: 'Send to crib' }).click();
  await expect(hand).toHaveCount(4);

  // Pegging: whenever it is our play, play any legal card, until the Show.
  await expect
    .poll(async () => {
      if (await continueButton.isVisible()) return 'show';
      const text = await status.textContent();
      if (text === 'Your play.') {
        const legal = hand.and(page.locator(':enabled'));
        if ((await legal.count()) > 0) await legal.first().click();
      }
      return failed() ?? 'pegging';
    }, POLL)
    .toBe('show');

  // The Show: Pone's Hand, Dealer's Hand, then the Crib, each behind Continue,
  // until the next Round deals.
  await expect
    .poll(async () => {
      if (await continueButton.isVisible()) {
        await continueButton.click();
        return 'show';
      }
      return failed() ?? status.textContent();
    }, POLL)
    .toBe('Choose your Discard for the Crib.');

  await expect(page.getByLabel('Scores')).toContainText('Round 2');
  expect(errors).toEqual([]);
});

test('follows the system colour scheme', async ({ page }, testInfo) => {
  const errors = watchErrors(page);
  await page.goto(`/?seed=${String(SEED)}`);
  const felt = () =>
    page.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue('--felt'),
    );
  const dark = testInfo.project.use.colorScheme === 'dark';
  expect(
    await page.evaluate(
      () => window.matchMedia('(prefers-color-scheme: dark)').matches,
    ),
  ).toBe(dark);
  const asIs = await felt();
  await page.emulateMedia({ colorScheme: dark ? 'light' : 'dark' });
  expect(await felt()).not.toBe(asIs);
  expect(errors).toEqual([]);
});

test('uses hints, pauses to review scoring, and restores the same hand on reload', async ({
  page,
}) => {
  const errors = watchErrors(page);
  await page.goto('/?seed=1');
  const button = (name: string) =>
    page.getByRole('button', { name, exact: true });
  await button('Settings').click();
  await button('Fast').click();
  await button('Midnight').click();
  await button('Close').click();
  await button('Hint').click();
  await expect(page.locator('.tip')).toContainText('46 possible starters');
  const picks = page.locator('button.card-lit');
  await expect(picks).toHaveCount(2);
  await picks.first().click();
  await picks.last().click();
  await button('Send to crib').click();
  for (let n = 0; n < 4; n++) {
    await button('Hint').click();
    await expect(picks).toHaveCount(1);
    await picks.first().click();
  }
  await expect(button('Continue')).toBeVisible();
  const before = await page.locator('.counting').innerText();
  const score = await page.getByLabel('Scores').innerText();
  await page.reload();
  await expect(button('Continue')).toBeVisible();
  expect(await page.locator('.counting').innerText()).toEqual(before);
  expect(await page.getByLabel('Scores').innerText()).toEqual(score);
  await expect(page.locator('.app')).toHaveClass(/night/);
  const combo = page.locator('.breakdown button').first();
  await combo.click();
  await expect(combo).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.show-cards .card-lit').first()).toBeVisible();
  await button('Continue').click();
  await expect(page.locator('.eyebrow')).toContainText('2 of 3');
  await button('Game log').click();
  await expect(page.locator('dialog ol li').first()).toContainText('Show');
  await page.keyboard.press('Escape');
  await button('New game').click();
  await button('Keep playing').click();
  await expect(page.locator('.eyebrow')).toContainText('2 of 3');
  await button('New game').click();
  await button('Deal new game').click();
  await expect(page.locator('.discarding button.card')).toHaveCount(6);
  await expect(page.locator('.player strong')).toHaveText(['0', '0']);
  expect(errors).toEqual([]);
});
