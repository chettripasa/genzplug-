/**
 * GenZPlug — Mailer Configuration
 * Uses Nodemailer with SendGrid SMTP (swap transport for SES/Mailgun)
 */

const nodemailer = require("nodemailer");

let transporter;

const getTransporter = () => {
  if (transporter) return transporter;

  if (process.env.NODE_ENV === "production") {
    transporter = nodemailer.createTransport({
      host:   "smtp.sendgrid.net",
      port:   587,
      secure: false,
      auth: {
        user: "apikey",
        pass: process.env.SENDGRID_API_KEY,
      },
    });
  } else {
    // Ethereal test account for development
    transporter = nodemailer.createTransport({
      host: "smtp.ethereal.email",
      port: 587,
      auth: {
        user: process.env.ETHEREAL_USER || "test@ethereal.email",
        pass: process.env.ETHEREAL_PASS || "testpassword",
      },
    });
  }
  return transporter;
};

const sendEmail = async ({ to, subject, html, text, from, attachments }) => {
  const transport = getTransporter();
  const info = await transport.sendMail({
    from:        from || `"GenZPlug" <noreply@genzplug.com>`,
    to,
    subject,
    html,
    text:        text || html?.replace(/<[^>]+>/g, ""),
    attachments: attachments || [],
  });

  if (process.env.NODE_ENV !== "production") {
    console.log("📧 Email preview:", nodemailer.getTestMessageUrl(info));
  }
  return info;
};

// ─── Email Templates ──────────────────────────────────────────────────────────
const templates = {
  welcome: (displayName) => ({
    subject: "Welcome to GenZPlug! ⚡",
    html: `
      <div style="font-family:sans-serif;max-width:600px;margin:0 auto;background:#06060f;color:#e2e8f0;padding:40px;border-radius:16px">
        <h1 style="font-size:28px;background:linear-gradient(135deg,#00f5c8,#a855f7);-webkit-background-clip:text;-webkit-text-fill-color:transparent;margin-bottom:20px">
          GenZPlug
        </h1>
        <h2 style="color:#e2e8f0">Hey ${displayName}! 👋</h2>
        <p style="color:rgba(226,232,240,.8);line-height:1.6">
          Welcome to GenZPlug — where you connect, play, create, and monetize.<br>
          Your account is ready to go. Start exploring!
        </p>
        <a href="${process.env.CLIENT_URL}" style="display:inline-block;margin-top:24px;padding:12px 28px;border-radius:10px;background:linear-gradient(135deg,#00f5c8,#a855f7);color:#fff;text-decoration:none;font-weight:700">
          Enter GenZPlug ⚡
        </a>
        <p style="margin-top:40px;color:rgba(226,232,240,.4);font-size:12px">
          You're receiving this because you signed up at genzplug.com
        </p>
      </div>
    `,
  }),

  passwordReset: (token) => ({
    subject: "Reset your GenZPlug password",
    html: `
      <div style="font-family:sans-serif;max-width:600px;margin:0 auto;background:#06060f;color:#e2e8f0;padding:40px;border-radius:16px">
        <h1 style="font-size:28px;color:#00f5c8">Password Reset</h1>
        <p style="color:rgba(226,232,240,.8)">
          Click the button below to reset your password. This link expires in <strong>30 minutes</strong>.
        </p>
        <a href="${process.env.CLIENT_URL}/reset-password/${token}" style="display:inline-block;margin-top:20px;padding:12px 28px;border-radius:10px;background:#00f5c8;color:#06060f;text-decoration:none;font-weight:700">
          Reset Password
        </a>
        <p style="margin-top:20px;color:rgba(226,232,240,.4);font-size:12px">
          If you didn't request this, ignore this email. Your password won't change.
        </p>
      </div>
    `,
  }),

  saleNotification: (displayName, amount, productName) => ({
    subject: `💰 You sold "${productName}" on GenZPlug!`,
    html: `
      <div style="font-family:sans-serif;max-width:600px;margin:0 auto;background:#06060f;color:#e2e8f0;padding:40px;border-radius:16px">
        <h1 style="color:#22c55e">Sale Alert 🎉</h1>
        <p style="color:rgba(226,232,240,.8)">
          Hey ${displayName}, you just sold <strong>${productName}</strong> and earned <strong>$${amount}</strong>!
        </p>
        <a href="${process.env.CLIENT_URL}/creator/sales" style="display:inline-block;margin-top:20px;padding:12px 28px;border-radius:10px;background:#22c55e;color:#fff;text-decoration:none;font-weight:700">
          View Sales
        </a>
      </div>
    `,
  }),
};

module.exports = { sendEmail, templates };
