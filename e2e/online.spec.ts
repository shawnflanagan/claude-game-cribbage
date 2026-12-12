import { test, expect, type Page } from '@playwright/test';

const button = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true });
const click = (page: Page, name: string) => button(page, name).click();
const hand = (page: Page) => page.locator('.seat-human button.card');
const faces = (page: Page) =>
  hand(page).evaluateAll((cards) =>
    cards.map((el) => el.getAttribute('aria-label')),
  );

async function enter(page: Page) {
  await page.goto('/');
  await click(page, 'Settings');
  await click(page, 'Fast');
  await click(page, 'Close');
  await expect(hand(page).first()).toBeEnabled();
  await click(page, 'Play online');
}

async function waitForSeat(page: Page) {
  await expect(button(page, 'Table options')).toBeVisible();
  await expect(hand(page)).toHaveCount(6);
  await expect(hand(page).first()).toBeEnabled();
  await expect(button(page, 'Hint')).toHaveCount(0);
  await expect(page.getByLabel('Scores')).toContainText('Opponent');
}

async function discard(page: Page) {
  await hand(page).nth(0).click();
  await hand(page).nth(1).click();
  await click(page, 'Send to crib');
}

test('matches two independent browsers, keeps their hands separate and resumes play', async ({
  page,
  browser,
  baseURL,
}) => {
  const guest = await browser.newPage({
    baseURL: baseURL ?? 'http://localhost:4173',
    viewport: { width: 390, height: 844 },
    reducedMotion: 'reduce',
  });
  try {
    await Promise.all([enter(page), enter(guest)]);
    const original = await faces(page);
    await click(page, 'Find a match');
    await expect(page.getByText('Looking for a player…')).toBeVisible();
    await click(page, 'Cancel search');
    await expect(page.getByRole('dialog')).not.toBeVisible();
    await click(page, 'Play online');
    await click(page, 'Find a match');
    await expect(page.getByText('Looking for a player…')).toBeVisible();
    await click(page, 'Play computer while waiting');
    await expect(button(page, 'Match search')).toBeVisible();
    await expect(button(page, 'Hint')).toBeEnabled();
    await click(guest, 'Find a match');
    await Promise.all([waitForSeat(page), waitForSeat(guest)]);
    const mine = await faces(page);
    const theirs = await faces(guest);
    expect(new Set([...mine, ...theirs]).size).toBe(12);
    await guest.reload();
    await waitForSeat(guest);
    expect(await faces(guest)).toEqual(theirs);
    await Promise.all([discard(page), discard(guest)]);
    // Each player advances through the Show at their own pace.
    async function playRound(p: Page) {
      await expect
        .poll(
          async () => {
            if (
              await p
                .getByLabel('Scores')
                .getByText('Round 2', { exact: false })
                .isVisible()
            )
              return true;
            if (await button(p, 'Continue').isVisible())
              await click(p, 'Continue');
            else {
              const card = p
                .locator('main.pegging .seat-human button.card:enabled')
                .first();
              if (await card.isVisible()) await card.click();
            }
            return false;
          },
          { timeout: 55_000, intervals: [220] },
        )
        .toBe(true);
    }
    await Promise.all([playRound(page), playRound(guest)]);
    const scores = (p: Page) => p.locator('.player strong').allTextContents();
    expect(await scores(page)).toEqual((await scores(guest)).reverse());
    await click(guest, 'Table options');
    await click(guest, 'Leave table');
    await expect(
      page.getByText('Your opponent left', { exact: true }),
    ).toBeVisible();
    await click(page, 'Back to computer game');
    await expect(button(page, 'Hint')).toBeVisible();
    expect(await faces(page)).toEqual(original);
  } finally {
    await guest.close();
  }
});

test('requires a deliberate join, rejects a third player and reconnects after a network interruption', async ({
  page,
  browser,
}) => {
  const guest = await browser.newPage({
    viewport: { width: 375, height: 780 },
  });
  const other = await browser.newPage();
  try {
    await enter(page);
    await click(page, 'Invite a friend');
    const url = await page.getByLabel('Private invite link').inputValue();
    expect(new URL(url).hash).toMatch(/^#join=[0-9a-f]{64}$/);
    await guest.goto(url);
    await expect(button(guest, 'Join game')).toBeVisible();
    await expect(page.getByText('Waiting for your friend…')).toBeVisible();
    await click(guest, 'Join game');
    await Promise.all([waitForSeat(page), waitForSeat(guest)]);
    expect(new URL(guest.url()).hash).toBe('');
    await other.goto(url);
    await click(other, 'Join game');
    await expect(
      other.getByText('This seat is taken or the link expired'),
    ).toBeVisible();
    await guest.context().setOffline(true);
    await discard(guest);
    await expect(guest.locator('.connection')).toHaveText('Reconnecting…');
    for (const viewport of [
      { width: 320, height: 568 },
      { width: 844, height: 390 },
    ]) {
      await guest.setViewportSize(viewport);
      const notice = await guest.locator('.connection').boundingBox();
      const board = await guest.locator('.board').boundingBox();
      expect(notice && board && notice.y + notice.height <= board.y).toBe(true);
    }
    await guest.context().setOffline(false);
    await expect(guest.locator('.connection')).toHaveCount(0);
    await expect(page.locator('.seat-computer .card')).toHaveCount(4);
    await discard(page);
    await expect(guest.locator('.table.pegging')).toBeVisible();
    await click(page, 'Game log');
    await expect(
      page.getByRole('log').or(page.locator('dialog ol')),
    ).toContainText('Opponent sends a Discard');
    await click(page, 'Close');
    await click(page, 'Table options');
    await click(page, 'Leave table');
    await expect(
      guest.getByText('Your opponent left', { exact: true }),
    ).toBeVisible();
  } finally {
    await guest.close();
    await other.close();
  }
});
