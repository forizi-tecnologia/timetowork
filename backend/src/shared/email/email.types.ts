export type SupportedLocale = 'pt-BR' | 'en-US';

export interface PasswordResetEmailInput {
  to: string;
  name: string;
  resetUrl: string;
  locale: SupportedLocale;
}

export interface GoogleLinkedEmailInput {
  to: string;
  name: string;
  googleEmail: string;
  previousEmail: string;
  emailChanged: boolean;
  locale: SupportedLocale;
}

export interface GoogleUnlinkedEmailInput {
  to: string;
  name: string;
  locale: SupportedLocale;
}

export interface SecondaryPasswordResetNoticeEmailInput {
  to: string;
  name: string;
  secondaryEmail: string;
  locale: SupportedLocale;
}

export interface IEmailSender {
  sendPasswordResetEmail(input: PasswordResetEmailInput): Promise<void>;
  sendGoogleLinkedEmail(input: GoogleLinkedEmailInput): Promise<void>;
  sendGoogleUnlinkedEmail(input: GoogleUnlinkedEmailInput): Promise<void>;
  sendSecondaryPasswordResetNoticeEmail(input: SecondaryPasswordResetNoticeEmailInput): Promise<void>;
}
