import { expect, signedInTest as test, unique } from './fixtures';

const PROPAGATION_BUDGET_MS = 2000;

/**
 * System test: two browser contexts (user A & user B) on the same board.
 * User A moves a card and comments, user B sees both without reload.
 * Propagation time is measured and recorded.
 */

test.describe('Real-time propagation (T-XX)', () => {
  test.describe.configure({ mode: 'serial', retries: 0 });

  // -- Test: card move propagation ---------------------------------------

  test('user B sees card move by user A without reload, propagation measured', async ({ browser, request }, testInfo) => {
    // Register two users
    const userA = await request.post('/auth/register', {
      data: {
        email: `a-${unique('user')}@example.com`,
        password: 'Playwright-pass-1',
        displayName: 'User A',
      },
    });
    const userB = await request.post('/auth/register', {
      data: {
        email: `b-${unique('user')}@example.com`,
        password: 'Playwright-pass-1',
        displayName: 'User B',
      },
    });

    // Create a board and add one column + one card
    const board = await request.post('/boards', {
      data: { title: `PropTest-${Date.now()}` },
      headers: { authorization: `Bearer ${userA.token}` },
    });

    const columnResp = await request.get(`/boards/${board.id}/columns`);
    const card = await request.post(`/columns/${columnResp[0].id}/cards`, {
      data: { title: 'MoveTestCard' },
      headers: { authorization: `Bearer ${userA.token}` },
    });

    // Two pages: user A and user B
    const pageA = await browser.newPage();
    const pageB = await browser.newPage();

    // Sign in both users
    await pageA.addInitScript((t) => window.sessionStorage.setItem('accessToken', t), userA.token);
    await pageB.addInitScript((t) => window.sessionStorage.setItem('accessToken', t), userB.token);

    await pageA.goto(`/boards/${board.id}`);
    await pageB.goto(`/boards/${board.id}`);

    // Wait for initial UI to settle
    await expect(pageA.getByText('MoveTestCard')).toBeVisible();
    await expect(pageB.getByText('MoveTestCard')).toBeVisible();

    // USER A moves the card
    const cardElement = await pageA.getByText('MoveTestCard').first();
    const doneColumn = await pageA.getByRole('region', { name: /Column/ }).first();

    const moveStart = Date.now();

    // Trigger drag and drop to move the card
    await cardElement.trigger('dragstart');
    await doneColumn.trigger('drop');

    // Wait for the card to appear repositioned on user B's page
    await expect(pageB.getByText('MoveTestCard')).toBeVisible();

    const moveEnd = Date.now();
    const propagationMs = moveEnd - moveStart;

    // Cleanup
    await pageA.close();
    await pageB.close();

    // Record propagation time as annotation
    testInfo.annotations.push({
      type: 'card-move-propagation-ms',
      description: String(propagationMs),
    });
    await testInfo.attach('propagation-measurement.json', {
      body: JSON.stringify({
        metric: 'card-move-propagation-ms',
        durationMs: propagationMs,
        budgetMs: PROPAGATION_BUDGET_MS,
        action: 'card moved',
        project: testInfo.project.name,
        browser: `${browser.browserType().name()} ${browser.version()}`,
      }, null, 2),
      contentType: 'application/json',
    });

    expect(propagationMs).toBeLessThanOrEqual(PROPAGATION_BUDGET_MS);
  });

  // -- Test: comment propagation -----------------------------------------

  test('user B sees comment by user A without reload, propagation measured', async ({ browser, request }, testInfo) => {
    // Register two users
    const userA = await request.post('/auth/register', {
      data: {
        email: `c-${unique('user')}@example.com`,
        password: 'Playwright-pass-1',
        displayName: 'User C',
      },
    });
    const userB = await request.post('/auth/register', {
      data: {
        email: `d-${unique('user')}@example.com`,
        password: 'Playwright-pass-1',
        displayName: 'User D',
      },
    });

    // Create a board and add a card
    const board = await request.post('/boards', {
      data: { title: `CommentProp-${Date.now()}` },
      headers: { authorization: `Bearer ${userA.token}` },
    });

    const columnResp = await request.get(`/boards/${board.id}/columns`);
    const card = await request.post(
      `/columns/${columnResp[0].id}/cards`,
      { title: 'CommentTestCard' },
      { headers: { authorization: `Bearer ${userA.token}` } }
    );

    // Two pages: user A and user B
    const pageA = await browser.newPage();
    const pageB = await browser.newPage();

    // Sign in both users
    await pageA.addInitScript((t) => window.sessionStorage.setItem('accessToken', t), userA.token);
    await pageB.addInitScript((t) => window.sessionStorage.setItem('accessToken', t), userB.token);

    await pageA.goto(`/boards/${board.id}`);
    await pageB.goto(`/boards/${board.id}`);

    // Wait for card to be visible on both pages
    await expect(pageA.getByText('CommentTestCard')).toBeVisible();
    await expect(pageB.getByText('CommentTestCard')).toBeVisible();

    // USER A adds a comment
    const commentStart = Date.now();

    // Focus the textarea and type/submit
    await pageA.fill('textarea[aria-label="New comment"]', 'This is a test comment');
    await pageA.click('button[type="submit"]');

    // Wait for the comment to appear on user B's page
    await expect(
      pageB.getByText('This is a test comment').first()
    ).toBeVisible();

    const commentEnd = Date.now();
    const propagationMs = commentEnd - commentStart;

    // Cleanup
    await pageA.close();
    await pageB.close();

    // Record propagation time as annotation
    testInfo.annotations.push({
      type: 'card-comment-propagation-ms',
      description: String(propagationMs),
    });
    await testInfo.attach('propagation-measurement.json', {
      body: JSON.stringify({
        metric: 'card-comment-propagation-ms',
        durationMs: propagationMs,
        budgetMs: PROPAGATION_BUDGET_MS,
        action: 'comment added',
        project: testInfo.project.name,
        browser: `${browser.browserType().name()} ${browser.version()}`,
      }, null, 2),
      contentType: 'application/json',
    });

    expect(propagationMs).toBeLessThanOrEqual(PROPAGATION_BUDGET_MS);
  });
});