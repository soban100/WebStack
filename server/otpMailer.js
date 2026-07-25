import nodemailer from 'nodemailer';

const EMAIL_USER = process.env.EMAIL_USER;
const EMAIL_PASS = process.env.EMAIL_PASS;

if (!EMAIL_USER || !EMAIL_PASS) {
  console.error('Nodemailer Config Error: EMAIL_USER and EMAIL_PASS must be set in .env');
  console.error('EMAIL_PASS must be a 16-character Google App Password (not your regular Gmail password).');
  console.error('Get one at: https://myaccount.google.com/apppasswords');
}

const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: EMAIL_USER,
    pass: EMAIL_PASS,
  },
});

// Verify transporter on startup
transporter.verify((err) => {
  if (err) {
    console.error('Nodemailer Transporter Verify Failed:', err);
  } else {
    console.log('Nodemailer transporter ready — Gmail SMTP connected');
  }
});

export function generateOtp() {
  return String(Math.floor(100000 + Math.random() * 900000));
}

export function getOtpHtml(otp) {
  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8" />
</head>
<body style="margin:0;padding:0;background-color:#050505;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif">
  <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#050505;padding:40px 20px">
    <tr>
      <td align="center">
        <table width="480" cellpadding="0" cellspacing="0" style="background-color:#0F0F0F;border:1px solid #1a1a1a;border-radius:16px;padding:40px 32px">
          <tr>
            <td align="center" style="padding-bottom:24px">
              <div style="width:56px;height:56px;border-radius:16px;background-color:#0a0a0a;border:1px solid rgba(201,168,76,0.3);display:flex;align-items:center;justify-content:center;margin:0 auto">
                <span style="font-size:24px">🔐</span>
              </div>
            </td>
          </tr>
          <tr>
            <td align="center" style="padding-bottom:8px">
              <h1 style="color:#ffffff;font-size:20px;font-weight:300;margin:0;letter-spacing:0.02em">Email Verification</h1>
            </td>
          </tr>
          <tr>
            <td align="center" style="padding-bottom:28px">
              <p style="color:#737373;font-size:13px;margin:0;line-height:1.5">Use the OTP below to complete your action. This code expires in 5 minutes.</p>
            </td>
          </tr>
          <tr>
            <td align="center" style="padding-bottom:32px">
              <div style="display:inline-block;background:#050505;border:1px solid #2a2a2a;border-radius:12px;padding:16px 40px">
                <span style="font-size:36px;font-weight:300;letter-spacing:12px;color:#C9A84C;font-family:monospace">${otp}</span>
              </div>
            </td>
          </tr>
          <tr>
            <td align="center">
              <p style="color:#525252;font-size:11px;margin:0;line-height:1.5">If you didn't request this, please ignore this email.<br />&copy; 2026 Ghost Portal. All rights reserved.</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export async function sendOtpEmail(email, otp, subject = 'Your OTP Code') {
  console.log(`Sending OTP email to ${email} via ${EMAIL_USER}...`);

  const mailOptions = {
    from: `"Ghost Portal" <${EMAIL_USER}>`,
    to: email,
    subject,
    html: getOtpHtml(otp),
  };

  try {
    const info = await transporter.sendMail(mailOptions);
    console.log('OTP email sent successfully:', info.messageId);
    return info;
  } catch (error) {
    console.error('Nodemailer Error:', error);
    throw error;
  }
}
