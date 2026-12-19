// Google Sheet auto-save for new enquiries. Skipped quietly when GOOGLE_SHEET_WEBHOOK_URL or GOOGLE_SHEET_SECRET is empty.
// Failures are thrown so the caller can log them; they never block the enquiry from being saved.
import { env } from '../config/env.js';

const clip = (v, n) => String(v ?? '').slice(0, n);

export async function appendToSheet(e) {
  const { webhookUrl, secret } = env.googleSheet;
  if (!webhookUrl || !secret) return false;
  const res = await fetch(webhookUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      secret,
      row: [new Date().toISOString(), clip(e.name, 100), clip(e.email, 254), clip(e.subject, 160), clip(e.message, 5000), String(e.id ?? '')]
    }),
    redirect: 'follow'
  });
  if (!res.ok) throw new Error(`Google Sheet sync failed with status ${res.status}`);
  return true;
}

export const alerts = {
  sheet: (e) => appendToSheet(e)
};
