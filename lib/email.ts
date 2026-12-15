import nodemailer from "nodemailer"

const FROM_ADDRESS = process.env.GMAIL_USER || "hello.titheinpi@gmail.com"

export function appOrigin(): string {
  return (process.env.NEXT_PUBLIC_APP_URL || "https://tithe.pi").replace(/\/$/, "")
}

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    if (character === "&") return "&amp;"
    if (character === "<") return "&lt;"
    if (character === ">") return "&gt;"
    if (character === '"') return "&quot;"
    return "&#39;"
  })
}

function safeHeader(value: string): string {
  return value.replace(/[\r\n]+/g, " ").slice(0, 180)
}

export async function sendEmail(to: string, subject: string, text: string, html: string) {
  const password = process.env.GMAIL_APP_PASSWORD
  if (!password) {
    console.error("GMAIL_APP_PASSWORD is not configured")
    return false
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
    console.error("Refusing to send mail to an invalid address")
    return false
  }

  const transporter = nodemailer.createTransport({
    service: "gmail",
    auth: {
      user: FROM_ADDRESS,
      pass: password,
    },
  })

  try {
    await transporter.sendMail({
      from: FROM_ADDRESS,
      to,
      subject: safeHeader(subject),
      text,
      html,
    })
    return true
  } catch (error) {
    console.error("Email send failed", error instanceof Error ? error.name : "error")
    return false
  }
}

function shell(body: string) {
  return `<div style="font-family: 'DM Sans', sans-serif; max-width: 600px; margin: 0 auto;">
    <div style="background: linear-gradient(135deg, #C9A84C 0%, #d4b068 100%); padding: 32px; text-align: center; border-radius: 12px 12px 0 0;">
      <div style="font-size: 32px; margin-bottom: 12px;">✟</div>
      <h1 style="font-size: 28px; color: #1a1814; margin: 0;">Tithe in Pi</h1>
    </div>
    <div style="background: #f5f5f5; padding: 32px; border-radius: 0 0 12px 12px;">
      ${body}
    </div>
  </div>`
}

export function verificationEmail(churchName: string, link: string) {
  const safeName = escapeHtml(churchName)
  const safeLink = escapeHtml(link)
  const html = shell(`
    <p style="color: #333; font-size: 16px; margin-top: 0;">Hi ${safeName},</p>
    <p style="color: #666; font-size: 14px; line-height: 1.6;">
      Confirm this is your church email to finish registering with Tithe in Pi.
      The link expires in 48 hours and only works for this address.
    </p>
    <p style="text-align: center; margin: 24px 0;">
      <a href="${safeLink}" style="background: #C9A84C; color: #1a1814; text-decoration: none; padding: 12px 20px; border-radius: 8px; font-weight: 700;">Verify email</a>
    </p>
    <p style="color: #999; font-size: 12px; word-break: break-all;">${safeLink}</p>
  `)
  const text = `Verify ${churchName} for Tithe in Pi: ${link}`
  return { subject: "✟ Verify your Tithe in Pi email", text, html }
}

export function pinEmail(churchName: string, pin: string) {
  const safeName = escapeHtml(churchName)
  const safePin = escapeHtml(pin)
  const onboard = escapeHtml(`${appOrigin()}/onboard`)
  const html = shell(`
    <p style="color: #333; font-size: 16px; margin-top: 0;">Hi ${safeName},</p>
    <p style="color: #666; font-size: 14px; line-height: 1.6;">
      Use this PIN to add your Pi wallet and complete onboarding. It expires in 7 days.
    </p>
    <div style="background: white; border: 2px dashed #C9A84C; padding: 24px; text-align: center; border-radius: 8px; margin: 20px 0;">
      <div style="font-size: 36px; font-weight: bold; color: #C9A84C; letter-spacing: 4px; font-family: 'Courier New', monospace;">${safePin}</div>
    </div>
    <p style="color: #666; font-size: 14px; line-height: 1.6;">
      <strong>Onboarding page:</strong> <a href="${onboard}" style="color: #C9A84C; text-decoration: none;">${onboard}</a>
    </p>
    <p style="color: #999; font-size: 12px;">
      If you did not request this, you can ignore it. Questions: hello.titheinpi@gmail.com
    </p>
  `)
  const text = `Your Tithe in Pi onboarding PIN is ${pin}. It expires in 7 days. Open ${appOrigin()}/onboard`
  return { subject: "✟ Your Tithe in Pi onboarding PIN", text, html }
}

export function simplePage(title: string, body: string) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="referrer" content="no-referrer" />
  <title>${escapeHtml(title)}</title>
</head>
<body style="margin:0; font-family: system-ui, sans-serif; background:#f5f5f5; color:#1a1814;">
  <main style="max-width: 420px; margin: 48px auto; background: white; border-radius: 16px; padding: 32px; border: 1px solid #e6e0d4;">
    <div style="font-size: 28px; text-align: center;">✟</div>
    <h1 style="font-size: 22px; text-align: center;">${escapeHtml(title)}</h1>
    ${body}
  </main>
</body>
</html>`
}
