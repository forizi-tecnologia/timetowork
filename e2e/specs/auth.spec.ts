import { expect, test, type APIRequestContext } from '@playwright/test';
import { buildUniqueUser, type TestUserCredentials } from '../fixtures/test-data';
import { closeDbPool, deleteUserByEmail, findUserByEmail } from '../helpers/db';
import { e2eEnv } from '../helpers/env';
import { AuthPage } from '../pages/AuthPage';

async function registerViaApi(
  request: APIRequestContext,
  user: TestUserCredentials,
): Promise<void> {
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
}

test.describe('Authentication & Registration', () => {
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

  test.describe('Register (/register)', () => {
    test('blocks empty submission and does not call register API', async ({ page }) => {
      const authPage = new AuthPage(page);
      let registerCalled = false;

      await page.route('**/api/auth/register', async route => {
        registerCalled = true;
        await route.continue();
      });

      await authPage.gotoRegister();
      await authPage.submitRegister();

      await authPage.expectAlertText('Full name is required.');
      await authPage.expectAlertText('Email is required.');
      await authPage.expectAlertText('Password is required.');
      await authPage.expectAlertText('Please confirm your password.');
      await authPage.expectAlertText(
        'You must accept the Terms of Use and Privacy Policy to continue.',
      );
      expect(registerCalled).toBe(false);
    });

    test('shows validation errors for invalid email, weak password, mismatch, and unchecked terms', async ({
      page,
    }) => {
      const authPage = new AuthPage(page);
      await authPage.gotoRegister();

      await authPage.fillRegister({
        name: 'A',
        email: 'not-an-email',
        password: 'weakpassword',
        confirmPassword: 'differentpassword',
        acceptTerms: false,
      });
      await authPage.submitRegister();

      await authPage.expectAlertText('Name must be at least 2 characters.');
      await authPage.expectAlertText('Enter a valid email address.');
      await authPage.expectAlertText(
        'Password must include a letter, a number, and a special character.',
      );
      await authPage.expectAlertText('Passwords do not match.');
      await authPage.expectAlertText(
        'You must accept the Terms of Use and Privacy Policy to continue.',
      );
      await expect(page).toHaveURL(/\/register$/);
    });

    test('registers user, persists hashed password and default schedule in PostgreSQL, and survives reload', async ({
      page,
    }) => {
      const user = createTrackedUser('register-ok');
      const authPage = new AuthPage(page);
      await authPage.gotoRegister();

      const registerResponsePromise = page.waitForResponse(
        response =>
          response.url().includes('/api/auth/register') && response.request().method() === 'POST',
      );

      await authPage.fillRegister({
        name: user.name,
        email: user.email,
        password: user.password,
        confirmPassword: user.password,
        acceptTerms: true,
      });
      await authPage.submitRegister();

      const registerResponse = await registerResponsePromise;
      expect(registerResponse.status()).toBe(201);

      await expect(page).toHaveURL(/\/tracking$/);
      await authPage.expectNotification('Account created. Welcome to Time to Work.');
      await expect(page.getByText(user.email)).toBeVisible();

      const persistedUser = await findUserByEmail(user.email);
      expect(persistedUser).not.toBeNull();
      expect(persistedUser?.email).toBe(user.email.toLowerCase());
      expect(persistedUser?.name).toBe(user.name);
      expect(persistedUser?.rules).toBe(0);
      expect(persistedUser?.hasPassword).toBe(true);
      expect(persistedUser?.passwordHash).not.toBe(user.password);
      expect(persistedUser?.passwordHash).toMatch(/^\$2[aby]\$/);
      expect(persistedUser?.lastLoginAt).not.toBeNull();
      expect(persistedUser?.scheduleId).not.toBeNull();
      expect(persistedUser?.sessionCount).toBe(1);

      await page.reload();
      await expect(page).toHaveURL(/\/tracking$/);
      await expect(page.getByText(user.email)).toBeVisible();
    });

    test('rejects duplicate email registration with conflict alert', async ({ page, request }) => {
      const user = createTrackedUser('register-dup');
      await registerViaApi(request, user);

      const authPage = new AuthPage(page);
      await authPage.gotoRegister();

      const duplicateResponsePromise = page.waitForResponse(
        response =>
          response.url().includes('/api/auth/register') && response.request().method() === 'POST',
      );

      await authPage.fillRegister({
        name: 'Duplicate User',
        email: user.email.toUpperCase(),
        password: user.password,
        confirmPassword: user.password,
        acceptTerms: true,
      });
      await authPage.submitRegister();

      const duplicateResponse = await duplicateResponsePromise;
      expect(duplicateResponse.status()).toBe(409);

      await authPage.expectNotification('An account with this email already exists.');
      await expect(page).toHaveURL(/\/register$/);
    });
  });

  test.describe('Login (/login)', () => {
    test('blocks empty submission and does not call login API', async ({ page }) => {
      const authPage = new AuthPage(page);
      let loginCalled = false;

      await page.route('**/api/auth/login', async route => {
        loginCalled = true;
        await route.continue();
      });

      await authPage.gotoLogin();
      await authPage.submitLogin();

      await authPage.expectAlertText('Email is required.');
      await authPage.expectAlertText('Password is required.');
      expect(loginCalled).toBe(false);
    });

    test('shows error alert on invalid credentials and keeps login form usable', async ({
      page,
      request,
    }) => {
      const user = createTrackedUser('login-invalid');
      await registerViaApi(request, user);

      const authPage = new AuthPage(page);
      await authPage.gotoLogin();

      const failedResponsePromise = page.waitForResponse(
        response =>
          response.url().includes('/api/auth/login') && response.request().method() === 'POST',
      );

      await authPage.fillLogin(user.email, 'WrongP@ssword1');
      await authPage.submitLogin();

      const failedResponse = await failedResponsePromise;
      expect(failedResponse.status()).toBe(401);

      await authPage.expectNotification('Invalid email or password.');
      await expect(page).toHaveURL(/\/login$/);
      await expect(authPage.loginSubmitButton).toBeEnabled();
    });

    test('signs in with normalized email, creates session in PostgreSQL, and survives reload', async ({
      page,
      request,
    }) => {
      const user = createTrackedUser('login-ok');
      await registerViaApi(request, user);
      const beforeLogin = await findUserByEmail(user.email);

      const authPage = new AuthPage(page);
      await authPage.gotoLogin();

      const loginResponsePromise = page.waitForResponse(
        response =>
          response.url().includes('/api/auth/login') && response.request().method() === 'POST',
      );

      await authPage.fillLogin(`  ${user.email.toUpperCase()}  `, user.password);
      await authPage.submitLogin();

      const loginResponse = await loginResponsePromise;
      expect(loginResponse.status()).toBe(200);

      await expect(page).toHaveURL(/\/tracking$/);
      await authPage.expectNotification('Signed in.');
      await expect(page.getByText(user.email)).toBeVisible();

      const afterLogin = await findUserByEmail(user.email);
      expect(afterLogin?.sessionCount).toBe((beforeLogin?.sessionCount ?? 0) + 1);
      expect(afterLogin?.lastLoginAt).not.toBeNull();

      await page.reload();
      await expect(page).toHaveURL(/\/tracking$/);
      await expect(page.getByText(user.email)).toBeVisible();
    });
  });

  test.describe('Route Guards & Logout', () => {
    test('redirects unauthenticated access from protected route to login and returns after sign in', async ({
      page,
      request,
    }) => {
      const user = createTrackedUser('guard-redirect');
      await registerViaApi(request, user);

      await page.goto('/schedule');
      await expect(page).toHaveURL(/\/login$/);

      const authPage = new AuthPage(page);
      await authPage.fillLogin(user.email, user.password);
      await authPage.submitLogin();

      await expect(page).toHaveURL(/\/schedule$/);
    });

    test('redirects authenticated user away from public-only routes and blocks non-admin from /admin', async ({
      page,
    }) => {
      const user = createTrackedUser('guard-roles');
      const authPage = new AuthPage(page);

      await authPage.gotoRegister();
      await authPage.fillRegister({
        name: user.name,
        email: user.email,
        password: user.password,
        confirmPassword: user.password,
        acceptTerms: true,
      });
      await authPage.submitRegister();
      await expect(page).toHaveURL(/\/tracking$/);

      await page.goto('/login');
      await expect(page).toHaveURL(/\/tracking$/);

      await page.goto('/register');
      await expect(page).toHaveURL(/\/tracking$/);

      await page.goto('/admin');
      await expect(page).toHaveURL(/\/tracking$/);
    });

    test('logs out, deletes active session from PostgreSQL, and protects routes after reload', async ({
      page,
    }) => {
      const user = createTrackedUser('logout-ok');
      const authPage = new AuthPage(page);

      await authPage.gotoRegister();
      await authPage.fillRegister({
        name: user.name,
        email: user.email,
        password: user.password,
        confirmPassword: user.password,
        acceptTerms: true,
      });
      await authPage.submitRegister();
      await expect(page).toHaveURL(/\/tracking$/);

      const beforeLogout = await findUserByEmail(user.email);
      expect(beforeLogout?.sessionCount).toBe(1);

      const logoutResponsePromise = page.waitForResponse(
        response =>
          response.url().includes('/api/auth/logout') && response.request().method() === 'POST',
      );

      await authPage.signOut();
      const logoutResponse = await logoutResponsePromise;
      expect(logoutResponse.status()).toBe(204);

      await authPage.expectNotification('Signed out.');

      const afterLogout = await findUserByEmail(user.email);
      expect(afterLogout?.sessionCount).toBe(0);

      await page.goto('/tracking');
      await expect(page).toHaveURL(/\/login$/);
    });

    test('redirects returning unauthenticated users from / directly to /login', async ({
      page,
    }) => {
      const user = createTrackedUser('returning-user');
      const authPage = new AuthPage(page);

      await page.goto('/');
      await expect(
        page.getByRole('heading', { name: /Know your exact finish time/i }),
      ).toBeVisible();

      await authPage.gotoRegister();
      await authPage.fillRegister({
        name: user.name,
        email: user.email,
        password: user.password,
        confirmPassword: user.password,
        acceptTerms: true,
      });
      await authPage.submitRegister();
      await expect(page).toHaveURL(/\/tracking$/);

      await authPage.signOut();

      await page.goto('/');
      await expect(page).toHaveURL(/\/login$/);
      await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible();

      await page.getByRole('link', { name: /Time to Work/i }).first().click();
      await expect(
        page.getByRole('heading', { name: /Know your exact finish time/i }),
      ).toBeVisible();
    });
  });
});
