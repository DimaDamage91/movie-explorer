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
    const response = await fetch('https://api.resend.com/emails', {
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

    if (!response.ok) {
      const detail = await response.text().catch(() => '');
      throw new Error(`Password reset email delivery failed (${response.status})${detail ? `: ${detail}` : ''}`);
    }
    return;
  }

  // Local/dev fallback when no external mail transport is configured.
  // The link is logged so the flow can be tested without an email provider.
  console.info(`[auth] Password reset link for ${input.to}: ${input.resetUrl}`);
}
