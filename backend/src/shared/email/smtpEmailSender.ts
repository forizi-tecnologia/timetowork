import nodemailer, { type Transporter } from 'nodemailer';
import { env } from '../config/env';
import { logger } from '../utils/logger';
import type { IEmailSender, PasswordResetEmailInput } from './email.types';
import { buildPasswordResetEmailTemplate } from './passwordResetTemplates';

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

  async sendPasswordResetEmail(input: PasswordResetEmailInput): Promise<void> {
    if (!this.transporter) {
      logger.warn('SMTP credentials are not configured; skipping password reset email delivery.', {
        host: this.config.host,
        port: this.config.port,
        locale: input.locale,
      });
      return;
    }

    const template = buildPasswordResetEmailTemplate({
      name: input.name,
      resetUrl: input.resetUrl,
      locale: input.locale,
    });

    await this.transporter.sendMail({
      from: `"${this.config.fromName.replace(/"/g, '')}" <${this.config.username}>`,
      to: input.to,
      subject: template.subject,
      text: template.text,
      html: template.html,
    });
  }
}
