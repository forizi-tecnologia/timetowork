import type { SupportedLocale } from './email.types';

export interface RenderedEmailTemplate {
  subject: string;
  text: string;
  html: string;
}

interface LocaleTemplateCopy {
  subject: string;
  greeting: (name: string) => string;
  intro: string;
  ctaLabel: string;
  fallbackLinkLabel: string;
  expiryNotice: string;
  ignoreNotice: string;
  footer: string;
}

const RESET_EXPIRATION_MINUTES = 30;

const TEMPLATE_COPY: Record<SupportedLocale, LocaleTemplateCopy> = {
  'en-US': {
    subject: 'Reset your Time to Work password',
    greeting: name => `Hello, ${name}`,
    intro: 'We received a request to reset the password for your Time to Work account.',
    ctaLabel: 'Reset password',
    fallbackLinkLabel: 'If the button does not work, copy and paste this link into your browser:',
    expiryNotice: `This password reset link expires in ${RESET_EXPIRATION_MINUTES} minutes.`,
    ignoreNotice: 'If you did not request a password reset, you can safely ignore this email.',
    footer: 'Time to Work — Personal working-hours tracking',
  },
  'pt-BR': {
    subject: 'Redefina sua senha do Time to Work',
    greeting: name => `Olá, ${name}`,
    intro: 'Recebemos uma solicitação para redefinir a senha da sua conta no Time to Work.',
    ctaLabel: 'Redefinir senha',
    fallbackLinkLabel: 'Se o botão não funcionar, copie e cole este link no seu navegador:',
    expiryNotice: `Este link de redefinição de senha expira em ${RESET_EXPIRATION_MINUTES} minutos.`,
    ignoreNotice: 'Se você não solicitou a redefinição de senha, ignore este e-mail com segurança.',
    footer: 'Time to Work — Controle pessoal de jornada de trabalho',
  },
};

export function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildPasswordResetEmailTemplate(params: {
  name: string;
  resetUrl: string;
  locale: SupportedLocale;
}): RenderedEmailTemplate {
  const copy = TEMPLATE_COPY[params.locale];
  const safeGreeting = escapeHtml(copy.greeting(params.name));
  const safeUrl = escapeHtml(params.resetUrl);

  const text = [
    copy.greeting(params.name),
    '',
    copy.intro,
    '',
    `${copy.ctaLabel}: ${params.resetUrl}`,
    '',
    copy.expiryNotice,
    copy.ignoreNotice,
    '',
    copy.footer,
  ].join('\n');

  const html = `<!DOCTYPE html>
<html lang="${params.locale}">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(copy.subject)}</title>
  </head>
  <body style="margin:0;padding:24px;background-color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0f172a;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background-color:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
      <tr>
        <td style="padding:28px 32px;">
          <h1 style="margin:0 0 16px;font-size:20px;line-height:1.4;color:#0f172a;">${safeGreeting}</h1>
          <p style="margin:0 0 20px;font-size:15px;line-height:1.6;color:#334155;">${escapeHtml(copy.intro)}</p>
          <p style="margin:0 0 24px;">
            <a href="${safeUrl}" style="display:inline-block;padding:12px 24px;background-color:#2563eb;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:600;font-size:15px;">${escapeHtml(copy.ctaLabel)}</a>
          </p>
          <p style="margin:0 0 8px;font-size:13px;line-height:1.5;color:#64748b;">${escapeHtml(copy.fallbackLinkLabel)}</p>
          <p style="margin:0 0 20px;font-size:13px;line-height:1.5;word-break:break-all;color:#2563eb;">${safeUrl}</p>
          <p style="margin:0 0 10px;font-size:14px;line-height:1.5;color:#334155;"><strong>${escapeHtml(copy.expiryNotice)}</strong></p>
          <p style="margin:0 0 24px;font-size:14px;line-height:1.5;color:#64748b;">${escapeHtml(copy.ignoreNotice)}</p>
          <hr style="border:none;border-top:1px solid #e2e8f0;margin:20px 0;" />
          <p style="margin:0;font-size:12px;color:#94a3b8;">${escapeHtml(copy.footer)}</p>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  return {
    subject: copy.subject,
    text,
    html,
  };
}
