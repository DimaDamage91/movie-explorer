import { appendFile, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';

interface EmailContent {
  to: string;
  subject: string;
  text: string;
  html: string;
  devLink?: { label: string; url: string };
}

export interface VerificationEmailInput {
  to: string;
  verifyUrl: string;
  expiresInHours: number;
}

export interface PasswordResetEmailInput {
  to: string;
  resetUrl: string;
  expiresInMinutes: number;
}

export interface EmailChangeConfirmationInput {
  to: string;
  confirmUrl: string;
  expiresInHours: number;
}

export interface EmailChangeNoticeInput {
  to: string;
  newEmail: string;
}

function readConfig(name: string): string | undefined {
  const value = process.env[name];
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed === '' ? undefined : trimmed;
}

function sanitizeProviderDetail(detail: string): string {
  const trimmed = detail.trim();
  if (!trimmed) return '';
  const withoutSensitiveValues = trimmed
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[redacted-email]')
    .replace(/https?:\/\/[^\s)'"`]+/gi, '[redacted-url]')
    .replace(/\bBearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [redacted]')
    .replace(/\bapi-key["'':=\s]+[A-Za-z0-9._~+/=-]+/gi, 'api-key=[redacted]');
  return withoutSensitiveValues.slice(0, 200);
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function actionEmail(args: {
  title: string;
  intro: string;
  actionLabel: string;
  url: string;
  footer: string;
}): Pick<EmailContent, 'subject' | 'text' | 'html'> {
  const safeUrl = escapeHtml(args.url);
  const safeLabel = escapeHtml(args.actionLabel);
  return {
    subject: args.title,
    text: [
      args.title,
      '',
      args.intro,
      '',
      `${args.actionLabel}: ${args.url}`,
      '',
      args.footer,
    ].join('\n'),
    html: `
      <div style="font-family:Arial,sans-serif;line-height:1.5;color:#111">
        <h2 style="margin:0 0 16px">${escapeHtml(args.title)}</h2>
        <p>${escapeHtml(args.intro)}</p>
        <p>
          <a href="${safeUrl}" style="display:inline-block;padding:10px 16px;background:#f97316;color:#111;text-decoration:none;border-radius:8px;font-weight:600">
            ${safeLabel}
          </a>
        </p>
        <p>If the button does not work, open this link:</p>
        <p><a href="${safeUrl}">${safeUrl}</a></p>
        <p>${escapeHtml(args.footer)}</p>
      </div>
    `.trim(),
  };
}

async function sendEmail(content: EmailContent): Promise<void> {
  // Local/dev fallback: print the link so flows can be tested without Brevo.
  // Never log links in production. AUTH_DEV_LINK_LOG is only for local E2E runs.
  if (process.env.NODE_ENV !== 'production' && content.devLink) {
    const line = `[auth] ${content.devLink.label} for ${content.to}: ${content.devLink.url}`;
    console.info(line);
    const logPath = readConfig('AUTH_DEV_LINK_LOG');
    if (logPath) {
      try {
        await mkdir(dirname(logPath), { recursive: true });
        await appendFile(logPath, `${line}\n`);
      } catch {
        // The console link above remains available even if the file is unwritable.
      }
    }
  }

  const from = readConfig('EMAIL_FROM');
  const brevoApiKey = readConfig('BREVO_API_KEY');
  if (!from || !brevoApiKey) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('Brevo email delivery is not configured: set BREVO_API_KEY and EMAIL_FROM');
    }
    return;
  }

  let response: Response;
  try {
    response = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'api-key': brevoApiKey,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        sender: { name: 'MovieNote', email: from },
        to: [{ email: content.to }],
        subject: content.subject,
        textContent: content.text,
        htmlContent: content.html,
      }),
    });
  } catch (error) {
    const reason = error instanceof Error ? error.name : 'Error';
    throw new Error(`Brevo email delivery request failed (${reason})`, { cause: error });
  }

  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    const safeDetail = sanitizeProviderDetail(detail);
    throw new Error(
      `Brevo email delivery failed (${response.status})${safeDetail ? `: ${safeDetail}` : ''}`,
    );
  }
}

export async function sendVerificationEmail(input: VerificationEmailInput): Promise<void> {
  const content = actionEmail({
    title: 'Confirm your MovieNote email',
    intro: 'Confirm your email address to activate your MovieNote account.',
    actionLabel: 'Confirm email',
    url: input.verifyUrl,
    footer: `This link expires in ${input.expiresInHours} hours and can be used only once. If you did not create this account, you can ignore this email.`,
  });
  await sendEmail({
    to: input.to,
    ...content,
    devLink: { label: 'Verification link', url: input.verifyUrl },
  });
}

export async function sendPasswordResetEmail(input: PasswordResetEmailInput): Promise<void> {
  const content = actionEmail({
    title: 'Reset your MovieNote password',
    intro: 'You requested a password reset for your MovieNote account.',
    actionLabel: 'Reset password',
    url: input.resetUrl,
    footer: `This link expires in ${input.expiresInMinutes} minutes and can be used only once. If you did not request this, you can ignore this email.`,
  });
  await sendEmail({
    to: input.to,
    ...content,
    devLink: { label: 'Password reset link', url: input.resetUrl },
  });
}

export async function sendEmailChangeConfirmationEmail(
  input: EmailChangeConfirmationInput,
): Promise<void> {
  const content = actionEmail({
    title: 'Confirm your new MovieNote email address',
    intro: 'Confirm this address to complete the email change on your MovieNote account.',
    actionLabel: 'Confirm new email',
    url: input.confirmUrl,
    footer: `This link expires in ${input.expiresInHours} hours and can be used only once. Your current email address stays active until you confirm.`,
  });
  await sendEmail({
    to: input.to,
    ...content,
    devLink: { label: 'Email change confirmation link', url: input.confirmUrl },
  });
}

export async function sendEmailChangeNoticeEmail(input: EmailChangeNoticeInput): Promise<void> {
  const subject = 'Email change requested for your MovieNote account';
  const intro = `A request was made to change your MovieNote account email address to ${input.newEmail}.`;
  const footer =
    'Your current email address stays active until the new one is confirmed. If you did not request this change, you can ignore this message.';
  // The old-address notice carries no confirmation link or token.
  await sendEmail({
    to: input.to,
    subject,
    text: [subject, '', intro, '', footer].join('\n'),
    html: `
      <div style="font-family:Arial,sans-serif;line-height:1.5;color:#111">
        <h2 style="margin:0 0 16px">${escapeHtml(subject)}</h2>
        <p>${escapeHtml(intro)}</p>
        <p>${escapeHtml(footer)}</p>
      </div>
    `.trim(),
  });
}
