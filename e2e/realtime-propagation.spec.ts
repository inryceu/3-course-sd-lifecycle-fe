import type { Browser, BrowserContext, Page, TestInfo } from '@playwright/test';
import { expect, test, signIn } from './fixtures';
import type { Account, SeededBoard } from './fixtures';

/** The ticket's budget (T-52): a change made by A reaches B within 2 s of being committed. */
const PROPAGATION_BUDGET_MS = 2000;

/**
 * System test (T-52): two browser contexts (user A and user B) on the same board.
 * A moves a card / adds a comment, B sees it without a reload.
 *
 * The clock starts when A's request has resolved (the change is committed on the server) and stops
 * when B shows it, so the drag/typing time is not part of the measurement.
 * The card-move journey is also touched by realtime-move.spec.ts on KAN-61 (T-50); this file is the
 * one that records timing, so keep both until they are consolidated.
 */

interface Session {
  page: Page;
}

/** Two signed-in, isolated contexts on one board, both joined to the socket room ("Live"). */
async function withTwoUsers(
  browser: Browser,
  a: Account,
  b: Account,
  board: SeededBoard,
  body: (pageA: Page, pageB: Page) => Promise<void>
) {
  const contexts: BrowserContext[] = [];
  try {
    const open = async (user: Account): Promise<Session> => {
      const context = await browser.newContext();
      contexts.push(context);
      const page = await context.newPage();
      await signIn(page, user.token);
      await page.goto(`/boards/${board.id}`);
      await expect(page.getByRole('status').filter({ hasText: 'Live' })).toBeVisible();
      return { page };
    };
    const [sa, sb] = [await open(a), await open(b)];
    await body(sa.page, sb.page);
  } finally {
    await Promise.all(contexts.map((c) => c.close()));
  }
}

async function record(
  testInfo: TestInfo,
  browser: Browser,
  metric: string,
  action: string,
  propagationMs: number
) {
  testInfo.annotations.push({ type: metric, description: String(propagationMs) });
  await testInfo.attach('propagation-measurement.json', {
    body: JSON.stringify(
      {
        metric,
        durationMs: propagationMs,
        budgetMs: PROPAGATION_BUDGET_MS,
        action,
        project: testInfo.project.name,
        browser: `${browser.browserType().name()} ${browser.version()}`,
      },
      null,
      2
    ),
    contentType: 'application/json',
  });
}

test.describe('Real-time propagation (T-52)', () => {
  test('user B sees a card move by user A without reload, propagation measured', async ({
    browser,
    seed,
  }, testInfo) => {
    const userA = await seed.register('prop-a');
    const userB = await seed.register('prop-b');
    const board = await seed.createBoard(userA.token, `PropTest-${Date.now()}`);
    await seed.invite(userA.token, board.id, userB.email, 'MEMBER');
    const [source, target] = board.columns;
    await seed.addCard(userA.token, source.id, 'MoveTestCard');

    await withTwoUsers(browser, userA, userB, board, async (pageA, pageB) => {
      const sourceA = pageA.getByRole('region', { name: source.title });
      await expect(sourceA.getByText('MoveTestCard')).toBeVisible();
      await expect(
        pageB.getByRole('region', { name: source.title }).getByText('MoveTestCard')
      ).toBeVisible();

      const moved = pageA.waitForResponse(
        (r) => /\/cards\/[^/]+\/move$/.test(r.url()) && r.request().method() === 'PATCH'
      );
      await sourceA
        .getByText('MoveTestCard')
        .dragTo(pageA.getByRole('region', { name: target.title }));
      expect((await moved).ok()).toBe(true);

      // committed on A: from here on only the server -> B path is measured
      const start = Date.now();
      await expect(
        pageB.getByRole('region', { name: target.title }).getByText('MoveTestCard')
      ).toBeVisible({ timeout: PROPAGATION_BUDGET_MS });
      const propagationMs = Date.now() - start;

      await record(testInfo, browser, 'card-move-propagation-ms', 'card moved', propagationMs);
      expect(propagationMs).toBeLessThanOrEqual(PROPAGATION_BUDGET_MS);
    });
  });

  test('user B sees a comment by user A without reload, propagation measured', async ({
    browser,
    seed,
  }, testInfo) => {
    const userA = await seed.register('prop-c');
    const userB = await seed.register('prop-d');
    const board = await seed.createBoard(userA.token, `CommentProp-${Date.now()}`);
    await seed.invite(userA.token, board.id, userB.email, 'MEMBER');
    await seed.addCard(userA.token, board.columns[0].id, 'CommentTestCard');

    await withTwoUsers(browser, userA, userB, board, async (pageA, pageB) => {
      // open the card on both pages so the comment list is mounted
      await pageA.getByText('CommentTestCard').click();
      await pageB.getByText('CommentTestCard').click();
      const inputA = pageA.getByLabel('New comment');
      await expect(inputA).toBeVisible();
      await expect(pageB.getByLabel('New comment')).toBeVisible();

      const posted = pageA.waitForResponse(
        (r) => /\/cards\/[^/]+\/comments$/.test(r.url()) && r.request().method() === 'POST'
      );
      await inputA.fill('This is a test comment');
      await pageA.getByRole('button', { name: 'Add comment' }).click();
      expect((await posted).ok()).toBe(true);

      const start = Date.now();
      await expect(pageB.getByText('This is a test comment')).toBeVisible({
        timeout: PROPAGATION_BUDGET_MS,
      });
      const propagationMs = Date.now() - start;

      await record(
        testInfo,
        browser,
        'card-comment-propagation-ms',
        'comment added',
        propagationMs
      );
      expect(propagationMs).toBeLessThanOrEqual(PROPAGATION_BUDGET_MS);
    });
  });
});
