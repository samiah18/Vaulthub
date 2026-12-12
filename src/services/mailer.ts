import nodemailer from 'nodemailer';

export function isResendConfigured(): boolean {
  const apiKey = (process.env.RESEND_API_KEY || '').trim();
  return Boolean(apiKey && !apiKey.includes('your_resend'));
}

export function isBrevoConfigured(): boolean {
  const apiKey = (process.env.BREVO_API_KEY || '').trim();
  return Boolean(apiKey && !apiKey.includes('your_brevo'));
}

export function isSmtpConfigured(): boolean {
  const host = (process.env.SMTP_HOST || '').trim();
  const user = (process.env.SMTP_USER || '').trim();
  const pass = (process.env.SMTP_PASS || '').trim();
  return Boolean(host && user && pass && !pass.includes('your_smtp'));
}

export function isEmailDeliveryConfigured(): boolean {
  return isResendConfigured() || isBrevoConfigured() || isSmtpConfigured();
}

function parseSender(rawFrom: string, fallbackEmail: string): { name: string; email: string } {
  const cleaned = rawFrom.replace(/[\r\n]+/g, ' ').trim();
  const match = cleaned.match(/^(.*?)\s*<([^>]+)>$/);
  if (match) {
    const name = match[1].replace(/^["']|["']$/g, '').trim() || 'VaultHub Security';
    const email = match[2].trim();
    return { name, email };
  }
  if (cleaned && cleaned.includes('@')) {
    return { name: 'VaultHub Security', email: cleaned };
  }
  return { name: 'VaultHub Security', email: fallbackEmail };
}

export interface SendPasswordResetEmailParams {
  toEmail: string;
  fullName: string;
  studentId: string;
  resetUrl: string;
  expiresMinutes: number;
}

/**
 * Sends a password reset link via:
 * 1. Resend HTTPS Email API (port 443 — works on Render Free Tier)
 * 2. Brevo Transactional Email HTTPS API (port 443 — works on Render Free Tier)
 * 3. Standard SMTP via Nodemailer (local dev or hosts allowing ports 587/465)
 * 4. Local development console fallback (never exposed in HTTP response bodies)
 */
export async function sendPasswordResetEmail(
  params: SendPasswordResetEmailParams
): Promise<{ deliveredVia: 'resend_api' | 'brevo_api' | 'smtp' | 'dev_console' }> {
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

  // 1. Resend HTTPS API (recommended for Render Free Tier, sends over HTTPS port 443)
  if (isResendConfigured()) {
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

  // 2. Brevo HTTPS API (recommended for Render Free Tier, which blocks outbound SMTP ports)
  if (isBrevoConfigured()) {
    const apiKey = process.env.BREVO_API_KEY!.trim();
    const fallbackEmail = (process.env.BREVO_SENDER_EMAIL || process.env.SMTP_USER || '').trim();
    const sender = parseSender(process.env.SMTP_FROM || '', fallbackEmail);

    if (!sender.email) {
      throw new Error(
        'Brevo sender email is missing. Set SMTP_FROM (e.g. "VaultHub Security <you@gmail.com>") or BREVO_SENDER_EMAIL.'
      );
    }

    const response = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'api-key': apiKey,
      },
      body: JSON.stringify({
        sender,
        to: [{ email: params.toEmail, name: params.fullName }],
        subject,
        textContent: textBody,
        htmlContent: htmlBody,
      }),
      signal: AbortSignal.timeout(15000),
    });

    if (!response.ok) {
      const errBody = await response.text().catch(() => '');
      throw new Error(`Brevo API error (${response.status}): ${errBody || response.statusText}`);
    }

    return { deliveredVia: 'brevo_api' };
  }

  // 2. Standard SMTP via Nodemailer
  if (!isSmtpConfigured()) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error(
        'Email delivery is not configured. Set BREVO_API_KEY (recommended on Render) or SMTP_HOST/SMTP_USER/SMTP_PASS.'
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
  const secure = process.env.SMTP_SECURE === 'true' || port === 465;
  const user = process.env.SMTP_USER!.trim();
  const pass = process.env.SMTP_PASS!.trim();
  const from = (process.env.SMTP_FROM || `VaultHub Security <${user}>`)
    .replace(/[\r\n]+/g, ' ')
    .trim();

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure,
    auth: { user, pass },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
  });

  await transporter.sendMail({
    from,
    to: params.toEmail,
    subject,
    text: textBody,
    html: htmlBody,
  });

  return { deliveredVia: 'smtp' };
}
