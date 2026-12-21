import { expect, type Locator, type Page } from '@playwright/test';

export interface RegisterFormValues {
  name?: string;
  email?: string;
  password?: string;
  confirmPassword?: string;
  acceptTerms?: boolean;
}

export class AuthPage {
  readonly page: Page;
  readonly nameInput: Locator;
  readonly emailInput: Locator;
  readonly passwordInput: Locator;
  readonly confirmPasswordInput: Locator;
  readonly termsCheckbox: Locator;
  readonly loginSubmitButton: Locator;
  readonly registerSubmitButton: Locator;
  readonly signOutButton: Locator;
  readonly notificationsRegion: Locator;

  constructor(page: Page) {
    this.page = page;
    this.nameInput = page.getByLabel(/^Name\s*\*?$/i);
    this.emailInput = page.getByLabel(/^Email\s*\*?$/i);
    this.passwordInput = page.getByLabel(/^Password\s*\*?$/i);
    this.confirmPasswordInput = page.getByLabel(/^Confirm password\s*\*?$/i);
    this.termsCheckbox = page.getByRole('checkbox');
    this.loginSubmitButton = page.getByRole('button', { name: 'Sign in', exact: true });
    this.registerSubmitButton = page.getByRole('button', { name: 'Create account', exact: true });
    this.signOutButton = page.getByRole('button', { name: 'Sign out', exact: true });
    this.notificationsRegion = page.getByLabel('Notifications');
  }

  async gotoLogin(): Promise<void> {
    await this.page.goto('/login');
    await expect(this.page.getByRole('heading', { name: 'Welcome back' })).toBeVisible();
  }

  async gotoRegister(): Promise<void> {
    await this.page.goto('/register');
    await expect(this.page.getByRole('heading', { name: 'Create your account' })).toBeVisible();
  }

  async fillLogin(email: string, password: string): Promise<void> {
    await this.emailInput.fill(email);
    await this.passwordInput.fill(password);
  }

  async fillRegister(values: RegisterFormValues): Promise<void> {
    if (values.name !== undefined) await this.nameInput.fill(values.name);

    if (values.email !== undefined) await this.emailInput.fill(values.email);

    if (values.password !== undefined) await this.passwordInput.fill(values.password);

    if (values.confirmPassword !== undefined)
      await this.confirmPasswordInput.fill(values.confirmPassword);

    if (values.acceptTerms) await this.termsCheckbox.check();
  }

  async submitLogin(): Promise<void> {
    await this.loginSubmitButton.click();
  }

  async submitRegister(): Promise<void> {
    await this.registerSubmitButton.click();
  }

  async signOut(): Promise<void> {
    await this.signOutButton.click();
    await expect(this.page).toHaveURL(/\/login$/);
  }

  async expectAlertText(text: string | RegExp): Promise<void> {
    await expect(this.page.getByRole('alert').filter({ hasText: text }).first()).toBeVisible();
  }

  async expectNotification(text: string | RegExp): Promise<void> {
    await expect(this.notificationsRegion).toContainText(text);
  }
}
