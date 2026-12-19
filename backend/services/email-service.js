import nodemailer from 'nodemailer';
import { env } from '../config/env.js';

const configured = () => Boolean(env.smtp.host && env.smtp.user && env.smtp.pass);
const transporter = () => nodemailer.createTransport({
  host: env.smtp.host,
  port: env.smtp.port,
  secure: env.smtp.port === 465,
  auth: { user: env.smtp.user, pass: env.smtp.pass }
});

export async function sendEmail({ to, subject, text }) {
  if (!configured()) throw new Error('SMTP is not configured. Add SMTP_HOST, SMTP_USER and SMTP_PASS.');
  const result = await transporter().sendMail({ from: env.smtp.from, to, subject, text });
  return { messageId: result.messageId || '', accepted: result.accepted || [] };
}

export const isEmailConfigured = configured;
export const mail = {
  contactAdmin: (e) => sendEmail({ to: env.adminNotificationEmail, subject: `New website enquiry: ${e.subject || 'No subject'}`, text: `Name: ${e.name}\nEmail: ${e.email}\n\n${e.message}` }),
  contactConfirmation: (e) => sendEmail({ to: e.email, subject: 'We received your enquiry', text: `Hello ${e.name},\n\nThank you for contacting Akash NextGen IT. We have received your message and will respond as soon as possible.` }),
  enquiryReply: (e, message) => sendEmail({ to: e.email, subject: `Re: ${e.subject || 'Your enquiry'}`, text: message }),
  newsletter: (email) => sendEmail({ to: email, subject: 'Newsletter subscription confirmed', text: 'You have been subscribed to Akash NextGen IT updates.' }),
  applicationAdmin: (a) => sendEmail({ to: env.adminNotificationEmail, subject: 'New job application', text: `${a.name} applied with ${a.email}.` }),
  passwordReset: (a, url) => sendEmail({ to: a.email, subject: 'Reset your password', text: `Use this link to reset your password: ${url}` })
};
