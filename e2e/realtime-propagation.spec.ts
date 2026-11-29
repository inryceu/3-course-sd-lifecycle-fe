import { expect, test, signIn } from './fixtures';

const PROPAGATION_BUDGET_MS = 2000;

/**
 * System test: two browser contexts (user A & user B) on the same board.
 * User A moves a card and comments, user B sees both without reload.
 * Propagation time is measured and recorded.
 */

test.describe('Real-time propagation (T-XX)', () => {
  test.describe.configure({ mode: 'serial', retries: 0 });

  // -- Test: card move propagation ---------------------------------------

  test('user B sees card move by user A without reload, propagation measured', async ({
    browser,
    seed,
  }, testInfo) => {
    // 1. Register two users via seeder (uses /api/v1 under the hood)
    const userA = await seed.register('prop-a');
    const userB = await seed.register('prop-b');

    // 2. Create a board, invite user B, and add a card to the first column
    const board = await seed.createBoard(userA.token, `PropTest-${Date.now()}`);
    await seed.invite(userA.token, board.id, userB.email, 'MEMBER');

    const firstColumn = board.columns[0];
    const targetColumn = board.columns[1] ?? board.columns[0];
    await seed.addCard(userA.token, firstColumn.id, 'MoveTestCard');

    // 3. Create two isolated browser contexts so sessionStorage does not collide
    const contextA = await browser.newContext();
    const contextB = await browser.newContext();
    const pageA = await contextA.newPage();
    const pageB = await contextB.newPage();

    await signIn(pageA, userA.token);
    await signIn(pageB, userB.token);

    await pageA.goto(`/boards/${board.id}`);
    await pageB.goto(`/boards/${board.id}`);

    // Wait for initial UI to settle
    await expect(pageA.getByText('MoveTestCard')).toBeVisible();
    await expect(pageB.getByText('MoveTestCard')).toBeVisible();

    // 4. USER A moves the card to the second column
    const cardElement = pageA.getByText('MoveTestCard').first();
    const destinationColumn = pageA.getByRole('region', { name: targetColumn.title });

    const moveStart = Date.now();
    await cardElement.dragTo(destinationColumn);

    // Wait for the card to appear inside targetColumn on user B's page
    const userBDestinationColumn = pageB.getByRole('region', { name: targetColumn.title });
    await expect(userBDestinationColumn.getByText('MoveTestCard')).toBeVisible();

    const moveEnd = Date.now();
    const propagationMs = moveEnd - moveStart;

    // Cleanup
    await contextA.close();
    await contextB.close();

    // Record propagation time as annotation
    testInfo.annotations.push({
      type: 'card-move-propagation-ms',
      description: String(propagationMs),
    });
    await testInfo.attach('propagation-measurement.json', {
      body: JSON.stringify(
        {
          metric: 'card-move-propagation-ms',
          durationMs: propagationMs,
          budgetMs: PROPAGATION_BUDGET_MS,
          action: 'card moved',
          project: testInfo.project.name,
          browser: `${browser.browserType().name()} ${browser.version()}`,
        },
        null,
        2
      ),
      contentType: 'application/json',
    });

    expect(propagationMs).toBeLessThanOrEqual(PROPAGATION_BUDGET_MS);
  });

  // -- Test: comment propagation -----------------------------------------

  test('user B sees comment by user A without reload, propagation measured', async ({
    browser,
    seed,
  }, testInfo) => {
    // 1. Register two users via seeder
    const userA = await seed.register('prop-c');
    const userB = await seed.register('prop-d');

    // 2. Create a board, invite user B, and add a card
    const board = await seed.createBoard(userA.token, `CommentProp-${Date.now()}`);
    await seed.invite(userA.token, board.id, userB.email, 'MEMBER');
    await seed.addCard(userA.token, board.columns[0].id, 'CommentTestCard');

    // 3. Two isolated browser contexts: user A and user B
    const contextA = await browser.newContext();
    const contextB = await browser.newContext();
    const pageA = await contextA.newPage();
    const pageB = await contextB.newPage();

    await signIn(pageA, userA.token);
    await signIn(pageB, userB.token);

    await pageA.goto(`/boards/${board.id}`);
    await pageB.goto(`/boards/${board.id}`);

    // Open the card modal on both pages so comments are visible
    await pageA.getByText('CommentTestCard').click();
    await pageB.getByText('CommentTestCard').click();

    await expect(pageA.locator('textarea[aria-label="New comment"]')).toBeVisible();

    // 4. USER A adds a comment
    const commentStart = Date.now();

    const commentInputA = pageA.locator('textarea[aria-label="New comment"]');
    const commentFormA = pageA.locator('form').filter({ has: commentInputA });

    await commentInputA.fill('This is a test comment');
    await commentFormA.locator('button[type="submit"]').click();

    // Wait for the comment to appear on user B's page
    await expect(pageB.getByText('This is a test comment').first()).toBeVisible();

    const commentEnd = Date.now();
    const propagationMs = commentEnd - commentStart;

    // Cleanup
    await contextA.close();
    await contextB.close();

    // Record propagation time as annotation
    testInfo.annotations.push({
      type: 'card-comment-propagation-ms',
      description: String(propagationMs),
    });
    await testInfo.attach('propagation-measurement.json', {
      body: JSON.stringify(
        {
          metric: 'card-comment-propagation-ms',
          durationMs: propagationMs,
          budgetMs: PROPAGATION_BUDGET_MS,
          action: 'comment added',
          project: testInfo.project.name,
          browser: `${browser.browserType().name()} ${browser.version()}`,
        },
        null,
        2
      ),
      contentType: 'application/json',
    });

    expect(propagationMs).toBeLessThanOrEqual(PROPAGATION_BUDGET_MS);
  });
});
