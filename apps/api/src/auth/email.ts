interface PasswordResetEmailInput {
  to: string;
  resetUrl: string;
  expiresInMinutes: number;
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
    .replace(/\bBearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [redacted]');
  return withoutSensitiveValues.slice(0, 200);
}

export async function sendPasswordResetEmail(input: PasswordResetEmailInput): Promise<void> {
  const from = readConfig('EMAIL_FROM');
  const resendApiKey = readConfig('RESEND_API_KEY');
  const subject = 'Reset your MovieNote password';
  const text = [
    'You requested a password reset for your MovieNote account.',
    '',
    `Reset your password: ${input.resetUrl}`,
    '',
    `This link expires in ${input.expiresInMinutes} minutes and can be used only once.`,
    'If you did not request this, you can ignore this email.',
  ].join('\n');
  const html = `
    <div style="font-family:Arial,sans-serif;line-height:1.5;color:#111">
      <h2 style="margin:0 0 16px">Reset your MovieNote password</h2>
      <p>You requested a password reset for your MovieNote account.</p>
      <p>
        <a href="${input.resetUrl}" style="display:inline-block;padding:10px 16px;background:#f97316;color:#111;text-decoration:none;border-radius:8px;font-weight:600">
          Reset password
        </a>
      </p>
      <p>If the button does not work, open this link:</p>
      <p><a href="${input.resetUrl}">${input.resetUrl}</a></p>
      <p>This link expires in ${input.expiresInMinutes} minutes and can be used only once.</p>
      <p>If you did not request this, you can ignore this email.</p>
    </div>
  `.trim();

  if (resendApiKey && from) {
    let response: Response;
    try {
      response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from,
          to: [input.to],
          subject,
          text,
          html,
        }),
      });
    } catch (error) {
      const reason = error instanceof Error ? error.name : 'Error';
      throw new Error(`Password reset email delivery request failed (${reason})`);
    }

    if (!response.ok) {
      const detail = await response.text().catch(() => '');
      const safeDetail = sanitizeProviderDetail(detail);
      throw new Error(
        `Password reset email delivery failed (${response.status})${safeDetail ? `: ${safeDetail}` : ''}`,
      );
    }
    return;
  }

  // Local/dev fallback when no external mail transport is configured.
  // The link is logged so the flow can be tested without an email provider.
  console.info(`[auth] Password reset link for ${input.to}: ${input.resetUrl}`);
}
