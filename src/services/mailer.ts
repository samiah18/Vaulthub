import nodemailer from 'nodemailer';

export function isSmtpConfigured(): boolean {
  const host = (process.env.SMTP_HOST || '').trim();
  const user = (process.env.SMTP_USER || '').trim();
  const pass = (process.env.SMTP_PASS || '').trim();
  return Boolean(host && user && pass && !pass.includes('your_smtp'));
}

export interface SendPasswordResetEmailParams {
  toEmail: string;
  fullName: string;
  studentId: string;
  resetUrl: string;
  expiresMinutes: number;
}

/**
 * Sends a password reset link via configured SMTP server (e.g., Gmail App Password,
 * Brevo, Mailtrap). When SMTP is not configured in local development, prints the
 * reset URL to the server console ONLY (never in the HTTP response body).
 */
export async function sendPasswordResetEmail(
  params: SendPasswordResetEmailParams
): Promise<{ deliveredVia: 'smtp' | 'dev_console' }> {
  if (!isSmtpConfigured()) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error(
        'SMTP email delivery is not configured. Set SMTP_HOST, SMTP_USER, and SMTP_PASS in the environment.'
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

  const host = process.env.SMTP_HOST!.trim();
  const port = Number(process.env.SMTP_PORT || 587);
  const secure =
    process.env.SMTP_SECURE === 'true' || port === 465;
  const user = process.env.SMTP_USER!.trim();
  const pass = process.env.SMTP_PASS!.trim();
  const from = (process.env.SMTP_FROM || `VaultHub Security <${user}>`).trim();

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure,
    auth: { user, pass },
  });

  await transporter.sendMail({
    from,
    to: params.toEmail,
    subject: 'VaultHub — Password Reset Request',
    text: [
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
    ].join('\n'),
    html: `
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
    `,
  });

  return { deliveredVia: 'smtp' };
}
