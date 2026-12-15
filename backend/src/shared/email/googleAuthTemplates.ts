import type {
  GoogleLinkedEmailInput,
  GoogleUnlinkedEmailInput,
  SecondaryPasswordResetNoticeEmailInput,
  SupportedLocale,
} from './email.types';
import { escapeHtml, type RenderedEmailTemplate } from './passwordResetTemplates';

const FOOTER_BY_LOCALE: Record<SupportedLocale, string> = {
  'en-US': 'Time to Work — Personal working-hours tracking',
  'pt-BR': 'Time to Work — Controle pessoal de jornada de trabalho',
};

function renderNoticeHtml(params: {
  locale: SupportedLocale;
  subject: string;
  greeting: string;
  paragraphs: string[];
  securityNotice: string;
}): string {
  const footer = FOOTER_BY_LOCALE[params.locale];
  const bodyHtml = params.paragraphs
    .map(
      paragraph =>
        `<p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#334155;">${escapeHtml(paragraph)}</p>`,
    )
    .join('\n          ');

  return `<!DOCTYPE html>
<html lang="${params.locale}">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(params.subject)}</title>
  </head>
  <body style="margin:0;padding:24px;background-color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0f172a;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background-color:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
      <tr>
        <td style="padding:28px 32px;">
          <h1 style="margin:0 0 16px;font-size:20px;line-height:1.4;color:#0f172a;">${escapeHtml(params.greeting)}</h1>
          ${bodyHtml}
          <p style="margin:0 0 24px;font-size:14px;line-height:1.5;color:#64748b;">${escapeHtml(params.securityNotice)}</p>
          <hr style="border:none;border-top:1px solid #e2e8f0;margin:20px 0;" />
          <p style="margin:0;font-size:12px;color:#94a3b8;">${escapeHtml(footer)}</p>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

function renderNoticeText(params: {
  locale: SupportedLocale;
  greeting: string;
  paragraphs: string[];
  securityNotice: string;
}): string {
  return [
    params.greeting,
    '',
    ...params.paragraphs,
    '',
    params.securityNotice,
    '',
    FOOTER_BY_LOCALE[params.locale],
  ].join('\n');
}

export function buildGoogleLinkedEmailTemplate(
  params: Omit<GoogleLinkedEmailInput, 'to'>,
): RenderedEmailTemplate {
  const isPt = params.locale === 'pt-BR';
  const subject = isPt
    ? 'Conta Google vinculada ao Time to Work'
    : 'Google account linked to Time to Work';
  const greeting = isPt ? `Olá, ${params.name}` : `Hello, ${params.name}`;

  const paragraphs = isPt
    ? [
        `A conta Google ${params.googleEmail} foi vinculada ao seu perfil do Time to Work.`,
        ...(params.emailChanged
          ? [
              `Seu e-mail principal foi atualizado para ${params.googleEmail} e o endereço anterior (${params.previousEmail}) foi mantido como e-mail secundário.`,
            ]
          : []),
      ]
    : [
        `The Google account ${params.googleEmail} has been linked to your Time to Work profile.`,
        ...(params.emailChanged
          ? [
              `Your primary email was updated to ${params.googleEmail}, and your previous address (${params.previousEmail}) was kept as your secondary email.`,
            ]
          : []),
      ];

  const securityNotice = isPt
    ? 'Se você não realizou esta alteração, altere sua senha e revise sua conta imediatamente.'
    : 'If you did not make this change, please update your password and review your account immediately.';

  return {
    subject,
    text: renderNoticeText({ locale: params.locale, greeting, paragraphs, securityNotice }),
    html: renderNoticeHtml({ locale: params.locale, subject, greeting, paragraphs, securityNotice }),
  };
}

export function buildGoogleUnlinkedEmailTemplate(
  params: Omit<GoogleUnlinkedEmailInput, 'to'>,
): RenderedEmailTemplate {
  const isPt = params.locale === 'pt-BR';
  const subject = isPt
    ? 'Conta Google desconectada do Time to Work'
    : 'Google account disconnected from Time to Work';
  const greeting = isPt ? `Olá, ${params.name}` : `Hello, ${params.name}`;
  const paragraphs = isPt
    ? [
        'O acesso com Google foi desconectado da sua conta do Time to Work.',
        'Você pode continuar entrando com seu e-mail e senha normalmente.',
      ]
    : [
        'Google sign-in has been disconnected from your Time to Work account.',
        'You can continue signing in with your email and password as usual.',
      ];
  const securityNotice = isPt
    ? 'Se você não realizou esta alteração, altere sua senha imediatamente.'
    : 'If you did not make this change, please change your password immediately.';

  return {
    subject,
    text: renderNoticeText({ locale: params.locale, greeting, paragraphs, securityNotice }),
    html: renderNoticeHtml({ locale: params.locale, subject, greeting, paragraphs, securityNotice }),
  };
}

export function buildSecondaryPasswordResetNoticeEmailTemplate(
  params: Omit<SecondaryPasswordResetNoticeEmailInput, 'to'>,
): RenderedEmailTemplate {
  const isPt = params.locale === 'pt-BR';
  const subject = isPt
    ? 'Aviso de segurança: solicitação de redefinição de senha'
    : 'Security notice: password reset requested';
  const greeting = isPt ? `Olá, ${params.name}` : `Hello, ${params.name}`;
  const paragraphs = isPt
    ? [
        `Uma redefinição de senha foi solicitada usando seu e-mail secundário (${params.secondaryEmail}).`,
        'As instruções de redefinição foram enviadas apenas para esse endereço secundário.',
      ]
    : [
        `A password reset was requested using your secondary email (${params.secondaryEmail}).`,
        'The reset instructions were sent only to that secondary email address.',
      ];
  const securityNotice = isPt
    ? 'Se você não solicitou esta alteração, recomendamos atualizar sua senha e revisar sua conta.'
    : 'If you did not request this change, we recommend updating your password and reviewing your account.';

  return {
    subject,
    text: renderNoticeText({ locale: params.locale, greeting, paragraphs, securityNotice }),
    html: renderNoticeHtml({ locale: params.locale, subject, greeting, paragraphs, securityNotice }),
  };
}
