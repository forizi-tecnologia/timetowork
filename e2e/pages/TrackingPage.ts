import { expect, type Locator, type Page } from '@playwright/test';

export type WorkStep = 'start' | 'lunch' | 'return' | 'end';

const STEP_LABEL: Record<WorkStep, string> = {
  start: 'Start',
  lunch: 'Lunch',
  return: 'Return',
  end: 'End',
};

export class TrackingPage {
  readonly page: Page;
  readonly notificationsRegion: Locator;

  constructor(page: Page) {
    this.page = page;
    this.notificationsRegion = page.getByLabel('Notifications');
  }

  async goto(): Promise<void> {
    await this.page.goto('/tracking');
    await expect(this.page.getByRole('heading', { name: 'Day Timeline' })).toBeVisible();
  }

  manualButton(step: WorkStep): Locator {
    return this.page.getByRole('button', { name: `Edit ${STEP_LABEL[step]} manually` });
  }

  scheduledButton(step: WorkStep): Locator {
    return this.page
      .getByRole('button', {
        name: new RegExp(`Record scheduled ${STEP_LABEL[step]}`, 'i'),
      })
      .first();
  }

  clearButton(step: WorkStep): Locator {
    return this.page.getByRole('button', { name: `Clear ${STEP_LABEL[step]}` });
  }

  stepModal(step: WorkStep): Locator {
    const label = STEP_LABEL[step];
    return this.page.getByRole('dialog', { name: new RegExp(`(Set|Edit) ${label} time`) });
  }

  async openStepModal(step: WorkStep): Promise<Locator> {
    await this.manualButton(step).click();
    const dialog = this.stepModal(step);
    await expect(dialog).toBeVisible();
    return dialog;
  }

  async saveStepTime(step: WorkStep, hour: string, minute: string): Promise<void> {
    const label = `${STEP_LABEL[step]} time`;
    const dialog = await this.openStepModal(step);
    await dialog.getByLabel(label, { exact: true }).fill(hour);
    await dialog.getByLabel(`Minutes (${label})`, { exact: true }).fill(minute);
    await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  }

  async clearStep(step: WorkStep, expectConfirmation = false): Promise<void> {
    await this.clearButton(step).click();

    if (!expectConfirmation) {
      await expect(this.clearButton(step)).toBeHidden();
      return;
    }

    const dialog = this.page.getByRole('dialog', { name: `Clear ${STEP_LABEL[step]} time` });
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Clear timers', exact: true }).click();
    await expect(dialog).toBeHidden();
  }

  async expectNotification(text: string | RegExp): Promise<void> {
    await expect(this.notificationsRegion).toContainText(text);
  }
}
