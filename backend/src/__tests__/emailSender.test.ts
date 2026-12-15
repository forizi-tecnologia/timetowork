import type { Transporter } from 'nodemailer';
import { SmtpEmailSender } from '../shared/email/smtpEmailSender';
import { logger } from '../shared/utils/logger';

describe('SmtpEmailSender', () => {
  it('should log a structured warning without sensitive token data and skip sending when SMTP credentials are missing', async () => {
    const warnSpy = jest.spyOn(logger, 'warn').mockImplementation(() => undefined);

    const sender = new SmtpEmailSender({
      host: 'smtp.gmail.com',
      port: 587,
      username: '',
      password: '',
      fromName: 'Time to Work',
    });

    await expect(
      sender.sendPasswordResetEmail({
        to: 'user@example.com',
        name: 'Alice',
        resetUrl: 'http://localhost:5173/reset-password?token=secret-token-123',
        locale: 'en-US',
      }),
    ).resolves.toBeUndefined();

    expect(warnSpy).toHaveBeenCalledTimes(1);
    const serializedCall = JSON.stringify(warnSpy.mock.calls[0]);

    expect(serializedCall).not.toContain('secret-token-123');
    expect(serializedCall).not.toContain('reset-password');
    warnSpy.mockRestore();
  });

  it('should render localized en-US and pt-BR password reset emails and escape HTML in user name', async () => {
    const sendMailMock = jest.fn().mockResolvedValue({ messageId: 'msg-1' });
    const fakeTransporter = {
      sendMail: sendMailMock,
    } as unknown as Transporter;

    const sender = new SmtpEmailSender(
      {
        host: 'smtp.gmail.com',
        port: 587,
        username: 'noreply@timetowork.app',
        password: 'app-password',
        fromName: 'Time to Work',
      },
      fakeTransporter,
    );

    const resetUrl = 'http://localhost:5173/reset-password?token=abc123';
    const xssName = '<script>alert("xss")</script>';

    await sender.sendPasswordResetEmail({
      to: 'alice@example.com',
      name: xssName,
      resetUrl,
      locale: 'en-US',
    });

    expect(sendMailMock).toHaveBeenCalledTimes(1);
    const enMail = sendMailMock.mock.calls[0][0] as {
      subject: string;
      text: string;
      html: string;
      to: string;
    };

    expect(enMail.to).toBe('alice@example.com');
    expect(enMail.subject).toBe('Reset your Time to Work password');
    expect(enMail.text).toContain('30 minutes');
    expect(enMail.text).toContain(resetUrl);
    expect(enMail.html).not.toContain('<script>');
    expect(enMail.html).toContain('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;');
    expect(enMail.html).toContain(resetUrl);

    await sender.sendPasswordResetEmail({
      to: 'alice@example.com',
      name: 'Maria & José',
      resetUrl,
      locale: 'pt-BR',
    });

    expect(sendMailMock).toHaveBeenCalledTimes(2);
    const ptMail = sendMailMock.mock.calls[1][0] as {
      subject: string;
      text: string;
      html: string;
    };

    expect(ptMail.subject).toBe('Redefina sua senha do Time to Work');
    expect(ptMail.text).toContain('30 minutos');
    expect(ptMail.text).toContain('ignore este e-mail');
    expect(ptMail.html).toContain('Maria &amp; José');
    expect(ptMail.html).toContain(resetUrl);
  });

  it('should render localized Google auth notice templates and escape HTML', async () => {
    const sendMailMock = jest.fn().mockResolvedValue({ messageId: 'msg-2' });
    const fakeTransporter = {
      sendMail: sendMailMock,
    } as unknown as Transporter;

    const sender = new SmtpEmailSender(
      {
        host: 'smtp.gmail.com',
        port: 587,
        username: 'noreply@timetowork.app',
        password: 'app-password',
        fromName: 'Time to Work',
      },
      fakeTransporter,
    );

    await sender.sendGoogleLinkedEmail({
      to: 'old@example.com',
      name: '<Alice>',
      googleEmail: 'new@example.com',
      previousEmail: 'old@example.com',
      emailChanged: true,
      locale: 'en-US',
    });

    await sender.sendGoogleUnlinkedEmail({
      to: 'new@example.com',
      name: 'Alice',
      locale: 'pt-BR',
    });

    await sender.sendSecondaryPasswordResetNoticeEmail({
      to: 'primary@example.com',
      name: 'Alice',
      secondaryEmail: 'secondary@example.com',
      locale: 'en-US',
    });

    expect(sendMailMock).toHaveBeenCalledTimes(3);

    const linkedMail = sendMailMock.mock.calls[0][0] as { subject: string; html: string };
    const unlinkedMail = sendMailMock.mock.calls[1][0] as { subject: string; text: string };
    const secondaryResetMail = sendMailMock.mock.calls[2][0] as {
      subject: string;
      text: string;
    };

    expect(linkedMail.subject).toBe('Google account linked to Time to Work');
    expect(linkedMail.html).toContain('&lt;Alice&gt;');
    expect(linkedMail.html).toContain('new@example.com');

    expect(unlinkedMail.subject).toBe('Conta Google desconectada do Time to Work');
    expect(unlinkedMail.text).toContain('desconectado');

    expect(secondaryResetMail.subject).toBe('Security notice: password reset requested');
    expect(secondaryResetMail.text).toContain('secondary@example.com');
    expect(secondaryResetMail.text).not.toContain('token=');
  });
});
