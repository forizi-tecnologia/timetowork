export type SupportedLocale = 'pt-BR' | 'en-US';

export interface PasswordResetEmailInput {
  to: string;
  name: string;
  resetUrl: string;
  locale: SupportedLocale;
}

export interface IEmailSender {
  sendPasswordResetEmail(input: PasswordResetEmailInput): Promise<void>;
}
