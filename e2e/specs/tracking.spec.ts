import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { buildUniqueUser, type TestUserCredentials } from '../fixtures/test-data';
import {
  closeDbPool,
  deleteUserByEmail,
  findWorkSessionsByUserEmail,
} from '../helpers/db';
import { e2eEnv } from '../helpers/env';
import { AuthPage } from '../pages/AuthPage';
import { TrackingPage } from '../pages/TrackingPage';

async function registerAndLogin(
  page: Page,
  request: APIRequestContext,
  user: TestUserCredentials,
): Promise<TrackingPage> {
  const response = await request.post(`${e2eEnv.backendUrl}/api/auth/register`, {
    data: {
      name: user.name,
      email: user.email,
      password: user.password,
      confirmPassword: user.password,
      acceptedTerms: true,
    },
  });

  expect(response.status()).toBe(201);

  const authPage = new AuthPage(page);
  await authPage.gotoLogin();
  await authPage.fillLogin(user.email, user.password);
  await authPage.submitLogin();
  await expect(page).toHaveURL(/\/tracking$/);

  const trackingPage = new TrackingPage(page);
  await expect(page.getByRole('heading', { name: 'Day Timeline' })).toBeVisible();
  return trackingPage;
}

test.describe('Work Tracking', () => {
  const createdEmails: string[] = [];

  function createTrackedUser(prefix: string): TestUserCredentials {
    const user = buildUniqueUser(prefix);
    createdEmails.push(user.email);
    return user;
  }

  test.afterEach(async () => {
    while (createdEmails.length > 0) {
      const email = createdEmails.pop();

      if (email) await deleteUserByEmail(email);
    }
  });

  test.afterAll(async () => {
    await closeDbPool();
  });

  test('validates empty manual time entry without calling sessions PUT API', async ({
    page,
    request,
  }) => {
    const user = createTrackedUser('track-empty');
    const trackingPage = await registerAndLogin(page, request, user);

    let saveCalled = false;

    await page.route('**/api/sessions/*', async route => {
      if (route.request().method() === 'PUT') saveCalled = true;

      await route.continue();
    });

    const dialog = await trackingPage.openStepModal('start');
    const startHourInput = dialog.getByLabel('Start time', { exact: true });
    await dialog.getByRole('button', { name: 'Save', exact: true }).click();

    await expect(startHourInput).toHaveJSProperty('validity.valueMissing', true);
    await expect(dialog).toBeVisible();
    expect(saveCalled).toBe(false);

    await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
    await expect(dialog).toBeHidden();
  });

  test('disables out-of-order quick-punch buttons before Start is recorded', async ({
    page,
    request,
  }) => {
    const user = createTrackedUser('track-order');
    await registerAndLogin(page, request, user);

    await expect(page.getByRole('button', { name: 'Record Start now' })).toBeEnabled();

    const blockedLabels = [
      'Record Start before recording Lunch.',
      'Record Start before recording Return.',
      'Record Start before recording End.',
    ];

    for (const label of blockedLabels) {
      const buttons = page.getByRole('button', { name: label });
      await expect(buttons.first()).toBeVisible();
      const count = await buttons.count();
      expect(count).toBeGreaterThan(0);

      for (let i = 0; i < count; i++)
        await expect(buttons.nth(i)).toBeDisabled();
    }
  });

  test('records full workday manually, persists in PostgreSQL, and survives reload', async ({
    page,
    request,
  }) => {
    const user = createTrackedUser('track-full');
    const trackingPage = await registerAndLogin(page, request, user);

    await trackingPage.saveStepTime('start', '09', '00');
    await expect(trackingPage.stepModal('start')).toBeHidden();
    await expect(page.getByText('09:00', { exact: true }).first()).toBeVisible();

    await trackingPage.saveStepTime('lunch', '13', '00');
    await expect(trackingPage.stepModal('lunch')).toBeHidden();
    await expect(page.getByText('13:00', { exact: true }).first()).toBeVisible();

    await trackingPage.saveStepTime('return', '14', '00');
    await expect(trackingPage.stepModal('return')).toBeHidden();
    await expect(page.getByText('14:00', { exact: true }).first()).toBeVisible();

    await trackingPage.saveStepTime('end', '18', '00');
    await expect(trackingPage.stepModal('end')).toBeHidden();
    await expect(page.getByText('18:00', { exact: true }).first()).toBeVisible();

    const sessions = await findWorkSessionsByUserEmail(user.email);
    expect(sessions).toHaveLength(1);
    expect(sessions[0].startTime).not.toBeNull();
    expect(sessions[0].lunchTime).not.toBeNull();
    expect(sessions[0].returnTime).not.toBeNull();
    expect(sessions[0].endTime).not.toBeNull();
    expect(sessions[0].autoEnded).toBe(false);

    await page.reload();
    await expect(page.getByText('09:00', { exact: true }).first()).toBeVisible();
    await expect(page.getByText('13:00', { exact: true }).first()).toBeVisible();
    await expect(page.getByText('14:00', { exact: true }).first()).toBeVisible();
    await expect(page.getByText('18:00', { exact: true }).first()).toBeVisible();
  });

  test('enforces chronological sequence and 60-minute minimum lunch duration', async ({
    page,
    request,
  }) => {
    const user = createTrackedUser('track-rules');
    const trackingPage = await registerAndLogin(page, request, user);

    await trackingPage.saveStepTime('start', '09', '00');
    await expect(trackingPage.stepModal('start')).toBeHidden();

    await trackingPage.saveStepTime('lunch', '08', '30');
    await expect(trackingPage.stepModal('lunch').getByRole('alert')).toContainText(
      'Start time must be earlier than lunch time.',
    );
    await trackingPage.stepModal('lunch').getByRole('button', { name: 'Cancel', exact: true }).click();

    await trackingPage.saveStepTime('lunch', '13', '00');
    await expect(trackingPage.stepModal('lunch')).toBeHidden();

    await trackingPage.saveStepTime('return', '13', '30');
    await expect(trackingPage.stepModal('return').getByRole('alert')).toContainText(
      'Lunch duration must be at least 1h.',
    );
    await trackingPage.stepModal('return').getByRole('button', { name: 'Cancel', exact: true }).click();

    await trackingPage.saveStepTime('return', '14', '00');
    await expect(trackingPage.stepModal('return')).toBeHidden();

    await trackingPage.saveStepTime('end', '13', '50');
    await expect(trackingPage.stepModal('end').getByRole('alert')).toContainText(
      'Return time must be earlier than end time.',
    );

    const sessions = await findWorkSessionsByUserEmail(user.email);
    expect(sessions).toHaveLength(1);
    expect(sessions[0].startTime).not.toBeNull();
    expect(sessions[0].lunchTime).not.toBeNull();
    expect(sessions[0].returnTime).not.toBeNull();
    expect(sessions[0].endTime).toBeNull();
  });

  test('clears End and cascades clearing Start with confirmation dialog', async ({
    page,
    request,
  }) => {
    const user = createTrackedUser('track-clear');
    const trackingPage = await registerAndLogin(page, request, user);

    await trackingPage.scheduledButton('start').click();
    await expect(trackingPage.clearButton('start')).toBeVisible();

    await trackingPage.scheduledButton('lunch').click();
    await expect(trackingPage.clearButton('lunch')).toBeVisible();

    await trackingPage.scheduledButton('return').click();
    await expect(trackingPage.clearButton('return')).toBeVisible();

    await trackingPage.scheduledButton('end').click();
    await expect(trackingPage.clearButton('end')).toBeVisible();

    await trackingPage.clearStep('end');
    await trackingPage.expectNotification('Time entry cleared.');

    const afterClearEnd = await findWorkSessionsByUserEmail(user.email);
    expect(afterClearEnd).toHaveLength(1);
    expect(afterClearEnd[0].endTime).toBeNull();
    expect(afterClearEnd[0].returnTime).not.toBeNull();

    await page.reload();
    await expect(trackingPage.clearButton('end')).toBeHidden();
    await expect(trackingPage.clearButton('return')).toBeVisible();

    await trackingPage.clearStep('start', true);
    await trackingPage.expectNotification('Time entry cleared.');

    const afterClearStart = await findWorkSessionsByUserEmail(user.email);
    const hasRemainingTimestamps = afterClearStart.some(
      session =>
        session.startTime !== null ||
        session.lunchTime !== null ||
        session.returnTime !== null ||
        session.endTime !== null,
    );
    expect(hasRemainingTimestamps).toBe(false);
    await expect(page.getByRole('button', { name: 'Record Start now' })).toBeEnabled();
  });
});
