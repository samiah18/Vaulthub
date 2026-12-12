export function isResendConfigured(): boolean {
  const apiKey = (process.env.RESEND_API_KEY || '').trim();
  return Boolean(apiKey && !apiKey.includes('your_resend'));
}

export function isEmailDeliveryConfigured(): boolean {
  return isResendConfigured();
}

export interface SendPasswordResetEmailParams {
  toEmail: string;
  fullName: string;
  studentId: string;
  resetUrl: string;
  expiresMinutes: number;
}

/**
 * Sends a password reset link via Resend HTTPS Email API (port 443 — works on Render Free Tier).
 * When RESEND_API_KEY is omitted in local development, prints the reset URL to the server console ONLY.
 */
export async function sendPasswordResetEmail(
  params: SendPasswordResetEmailParams
): Promise<{ deliveredVia: 'resend_api' | 'dev_console' }> {
  const subject = 'VaultHub — Password Reset Request';
  const textBody = [
    `Hello ${params.fullName} (${params.studentId}),`,
    '',
    'We received a request to reset your VaultHub password.',
    `Open the link below within ${params.expiresMinutes} minutes to set a new password:`,
    '',
    params.resetUrl,
    '',
    'This link is single-use. If you did not request a password reset, you can safely ignore this email.',
    '',
    '— VaultHub Security',
  ].join('\n');

  const htmlBody = `
      <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; color: #0f172a;">
        <h2 style="color: #4f46e5;">VaultHub Password Reset</h2>
        <p>Hello <strong>${params.fullName}</strong> (${params.studentId}),</p>
        <p>We received a request to reset the password for your VaultHub student account. Click the button below within <strong>${params.expiresMinutes} minutes</strong> to choose a new password:</p>
        <p style="margin: 24px 0;">
          <a href="${params.resetUrl}" style="display: inline-block; padding: 12px 20px; background-color: #4f46e5; color: #ffffff; text-decoration: none; border-radius: 10px; font-weight: bold;">
            Reset My Password
          </a>
        </p>
        <p style="font-size: 12px; color: #64748b; word-break: break-all;">
          Or paste this link into your browser:<br />${params.resetUrl}
        </p>
        <p style="font-size: 12px; color: #64748b;">
          This link is single-use and expires automatically. If you did not request a password reset, you may safely ignore this email.
        </p>
      </div>
    `;

  if (!isResendConfigured()) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error(
        'Resend email delivery is not configured. Set RESEND_API_KEY in your environment variables.'
      );
    }

    console.log('\n====================================================================');
    console.log('[VaultHub Password Reset — Local Dev Delivery]');
    console.log(`Student: ${params.fullName} (${params.studentId}) <${params.toEmail}>`);
    console.log(`Expires in: ${params.expiresMinutes} minutes (single-use)`);
    console.log(`Reset Link: ${params.resetUrl}`);
    console.log('====================================================================\n');
    return { deliveredVia: 'dev_console' };
  }

  const apiKey = process.env.RESEND_API_KEY!.trim();
  const from = (process.env.RESEND_FROM || 'VaultHub Security <onboarding@resend.dev>')
    .replace(/[\r\n]+/g, ' ')
    .trim();

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      from,
      to: [params.toEmail],
      subject,
      text: textBody,
      html: htmlBody,
    }),
    signal: AbortSignal.timeout(15000),
  });

  if (!response.ok) {
    const errBody = await response.text().catch(() => '');
    throw new Error(`Resend API error (${response.status}): ${errBody || response.statusText}`);
  }

  return { deliveredVia: 'resend_api' };
}
