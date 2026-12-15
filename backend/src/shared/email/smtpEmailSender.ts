import nodemailer, { type Transporter } from 'nodemailer';
import { env } from '../config/env';
import { logger } from '../utils/logger';
import type {
  GoogleLinkedEmailInput,
  GoogleUnlinkedEmailInput,
  IEmailSender,
  PasswordResetEmailInput,
  SecondaryPasswordResetNoticeEmailInput,
  SupportedLocale,
} from './email.types';
import {
  buildGoogleLinkedEmailTemplate,
  buildGoogleUnlinkedEmailTemplate,
  buildSecondaryPasswordResetNoticeEmailTemplate,
} from './googleAuthTemplates';
import {
  buildPasswordResetEmailTemplate,
  type RenderedEmailTemplate,
} from './passwordResetTemplates';

export interface SmtpConfig {
  host: string;
  port: number;
  username: string;
  password: string;
  fromName: string;
}

export class SmtpEmailSender implements IEmailSender {
  private readonly transporter: Transporter | null;

  constructor(
    private readonly config: SmtpConfig = {
      host: env.emailHost,
      port: env.emailPort,
      username: env.emailUsername,
      password: env.emailPassword,
      fromName: env.emailFromName,
    },
    transporterOverride?: Transporter,
  ) {
    if (transporterOverride) {
      this.transporter = transporterOverride;
      return;
    }

    if (!this.hasCredentials()) {
      this.transporter = null;
      return;
    }

    this.transporter = nodemailer.createTransport({
      host: this.config.host,
      port: this.config.port,
      secure: this.config.port === 465,
      requireTLS: this.config.port === 587,
      auth: {
        user: this.config.username,
        pass: this.config.password,
      },
    });
  }

  private hasCredentials(): boolean {
    return this.config.username.trim().length > 0 && this.config.password.trim().length > 0;
  }

  private async deliverTemplate(
    to: string,
    locale: SupportedLocale,
    emailType: string,
    template: RenderedEmailTemplate,
  ): Promise<void> {
    if (!this.transporter) {
      logger.warn(`SMTP credentials are not configured; skipping ${emailType} email delivery.`, {
        host: this.config.host,
        port: this.config.port,
        locale,
      });
      return;
    }

    await this.transporter.sendMail({
      from: `"${this.config.fromName.replace(/"/g, '')}" <${this.config.username}>`,
      to,
      subject: template.subject,
      text: template.text,
      html: template.html,
    });
  }

  async sendPasswordResetEmail(input: PasswordResetEmailInput): Promise<void> {
    const template = buildPasswordResetEmailTemplate({
      name: input.name,
      resetUrl: input.resetUrl,
      locale: input.locale,
    });

    await this.deliverTemplate(input.to, input.locale, 'password reset', template);
  }

  async sendGoogleLinkedEmail(input: GoogleLinkedEmailInput): Promise<void> {
    const template = buildGoogleLinkedEmailTemplate({
      name: input.name,
      googleEmail: input.googleEmail,
      previousEmail: input.previousEmail,
      emailChanged: input.emailChanged,
      locale: input.locale,
    });

    await this.deliverTemplate(input.to, input.locale, 'Google linked notice', template);
  }

  async sendGoogleUnlinkedEmail(input: GoogleUnlinkedEmailInput): Promise<void> {
    const template = buildGoogleUnlinkedEmailTemplate({
      name: input.name,
      locale: input.locale,
    });

    await this.deliverTemplate(input.to, input.locale, 'Google unlinked notice', template);
  }

  async sendSecondaryPasswordResetNoticeEmail(
    input: SecondaryPasswordResetNoticeEmailInput,
  ): Promise<void> {
    const template = buildSecondaryPasswordResetNoticeEmailTemplate({
      name: input.name,
      secondaryEmail: input.secondaryEmail,
      locale: input.locale,
    });

    await this.deliverTemplate(
      input.to,
      input.locale,
      'secondary password reset notice',
      template,
    );
  }
}
