"use server";

import nodemailer from "nodemailer";
import { checkContact, type ContactPayload } from "@/lib/contact";

export type ContactResult = { ok: true } | { ok: false; error: string };

/**
 * Sends the "Special cases" form by email over SMTP.
 * Configure in .env.local (and in Vercel → Settings → Environment Variables):
 *   SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, CONTACT_TO
 * For Gmail: SMTP_HOST=smtp.gmail.com, SMTP_PORT=465, SMTP_USER=<gmail address>,
 * SMTP_PASS=<16-character App Password, not the normal password>.
 */
export async function sendContactMessage(data: ContactPayload): Promise<ContactResult> {
  if (Object.keys(checkContact(data)).length > 0) {
    return { ok: false, error: "Some fields are not valid. Please check the form." };
  }

  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, CONTACT_TO } = process.env;
  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS || !CONTACT_TO) {
    console.error("[contact] SMTP is not configured: set SMTP_HOST, SMTP_USER, SMTP_PASS and CONTACT_TO.");
    return { ok: false, error: "Email is not set up yet. Please call or email us directly." };
  }

  const port = Number(SMTP_PORT ?? 465);
  const transporter = nodemailer.createTransport({
    host: SMTP_HOST,
    port,
    secure: port === 465,
    auth: { user: SMTP_USER, pass: SMTP_PASS },
  });

  const name = data.name.replace(/[\r\n]+/g, " ").trim();
  const email = data.email.trim();
  const message = data.message.trim();
  const sentAt = new Date().toISOString();

  try {
    await transporter.sendMail({
      from: `"AFKO website" <${SMTP_USER}>`,
      to: CONTACT_TO,
      replyTo: `"${name.replace(/"/g, "")}" <${email}>`,
      subject: `[AFKO] ${data.subject}: ${name}`,
      text: `${data.subject}\n\nFrom: ${name} <${email}>\nSent: ${sentAt}\n\n${message}`,
      html: `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.6;color:#1e1e1e">
  <p style="margin:0 0 4px;font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:#54587b">${esc(data.subject)}</p>
  <p style="margin:0 0 16px"><strong>${esc(name)}</strong> &lt;${esc(email)}&gt;</p>
  <p style="margin:0;white-space:pre-wrap">${esc(message)}</p>
  <p style="margin:24px 0 0;font-size:12px;color:#54587b">Sent from the AFKO website · ${sentAt}</p>
</div>`,
    });
    return { ok: true };
  } catch (err) {
    console.error("[contact] send failed", err);
    return { ok: false, error: "We could not send your message. Please try again in a moment." };
  }
}

function esc(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}
