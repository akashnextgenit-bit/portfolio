import { Lead } from '../models/lead.js';
import { OutreachMessage } from '../models/outreach-message.js';
import { asyncHandler } from '../utils/async-handler.js';
import { AppError } from '../utils/app-error.js';
import { sendEmail } from '../services/email-service.js';
import { env } from '../config/env.js';

const clamp = n => Math.max(0, Math.min(100, n));
export function scoreLead(lead) {
  const reasons = [];
  let score = 0;
  const service = String(lead.requiredService || '').toLowerCase();
  const opportunity = String(lead.opportunity || lead.businessProblem || '').toLowerCase();
  const industry = String(lead.industry || '').toLowerCase();
  if (service) { score += 20; reasons.push('A service requirement is recorded (+20)'); }
  if (opportunity && !/no specific need|not confirmed|unknown/.test(opportunity)) { score += 25; reasons.push('An opportunity or business problem is documented (+25)'); }
  if (/hospital|clinic|doctor|college|education|manufacturer|hotel|restaurant|retail|real estate|startup/.test(industry)) { score += 15; reasons.push('Industry matches target sectors (+15)'); }
  if (lead.email) { score += 10; reasons.push('Public email is available (+10)'); }
  if (lead.phone || lead.whatsapp) { score += 10; reasons.push('Public phone/WhatsApp is available (+10)'); }
  if (lead.city && /nagpur|pune|mumbai/i.test(lead.city)) { score += 10; reasons.push('Preferred Maharashtra city (+10)'); }
  if (lead.sourceUrl || lead.website || lead.linkedin) { score += 5; reasons.push('A source or online profile is recorded (+5)'); }
  if (lead.status === 'interested' || lead.status === 'reply_received' || lead.status === 'meeting_scheduled') { score += 5; reasons.push('Engagement already recorded (+5)'); }
  score = clamp(score);
  return { score, priority: score >= 70 ? 'high' : score >= 40 ? 'medium' : 'low', category: score >= 70 ? 'High Priority' : score >= 40 ? 'Medium Priority' : 'Low Priority', reasons, method: 'Explainable rules-based scoring; not an external LLM prediction.' };
}
const safe = s => String(s || '').trim();
const nameFor = lead => safe(lead.contactPerson) || 'there';
function makeDrafts(lead) {
  const business = safe(lead.businessName) || 'your business';
  const contact = nameFor(lead);
  const city = safe(lead.city);
  const service = safe(lead.requiredService) || 'website and business technology solutions';
  const evidence = safe(lead.opportunity || lead.businessProblem);
  const context = evidence ? `I noticed this potential area to explore: ${evidence}.` : `I wanted to understand whether ${service.toLowerCase()} is currently relevant to your team.`;
  const subject = `Technology support for ${business}${city ? `, ${city}` : ''}`;
  const email = `Hello ${contact},\n\nI’m reaching out from Akash NextGen IT. We help businesses with website development, custom software, AI solutions and business automation.\n\n${context}\n\nIf this is something you are considering, I’d be happy to understand your requirements and share a practical approach. Would a brief discussion be convenient?\n\nRegards,\nAkash Chachere\nFounder, Akash NextGen IT\nakashnextgenit@gmail.com\nhttps://akashnextgenit.vercel.app/`;
  const whatsapp = `Hello ${contact}, Akash here from Akash NextGen IT. We work on ${service.toLowerCase()} and related digital solutions. ${context} Would it be okay if I shared a few ideas relevant to ${business}?`;
  const linkedin = `Hello ${contact}, I’m Akash, founder of Akash NextGen IT. We help businesses with web, software and AI solutions. I’d be glad to connect and learn about ${business}.`;
  const followUp = `Hello ${contact}, just following up on my earlier note about ${service.toLowerCase()}. If this is relevant to ${business}, I’d be happy to discuss your requirements. If not, no worries—please let me know and I won’t follow up further.`;
  const proposal = `Akash NextGen IT – Initial Proposal Discussion\n\nClient: ${business}${city ? ` (${city})` : ''}\nSuggested service: ${service}\nPotential requirement: ${evidence || 'To be confirmed during a discovery discussion.'}\n\nNext step: Confirm business goals, scope, users, integrations, timeline and budget. A detailed quotation will be shared only after requirements are validated.`;
  return { subject, email, whatsapp, linkedin, followUp, proposal, serviceRecommendation: service, evidenceNote: evidence || 'No specific requirement is verified yet. Ask discovery questions before proposing a solution.' };
}
export const scoreOneLead = asyncHandler(async (req,res) => {
  const lead = await Lead.findById(req.params.id);
  if (!lead) throw new AppError('Lead not found.',404);
  const result = scoreLead(lead);
  lead.priority = result.priority; await lead.save();
  res.json({ item: lead, scoring: result });
});
export const scoreAllLeads = asyncHandler(async (req,res) => {
  const leads = await Lead.find({ status: { $nin: ['won','lost','not_interested'] } });
  const bulk = leads.map(lead => { const s=scoreLead(lead); return { updateOne: { filter: { _id: lead._id }, update: { $set: { priority: s.priority } } } }; });
  if (bulk.length) await Lead.bulkWrite(bulk);
  res.json({ processed: leads.length, message: 'Priority fields refreshed using explainable rules.' });
});
export const generateDrafts = asyncHandler(async (req,res) => {
  const lead = await Lead.findById(req.params.id).lean();
  if (!lead) throw new AppError('Lead not found.',404);
  res.json({ lead: { _id: lead._id, businessName: lead.businessName }, scoring: scoreLead(lead), drafts: makeDrafts(lead) });
});
export const saveOutreachDraft = asyncHandler(async (req,res) => {
  const { channel, subject='', message='' } = req.body;
  if (!['email','whatsapp','linkedin','follow_up','proposal'].includes(channel)) throw new AppError('Invalid outreach channel.',400);
  if (!safe(message)) throw new AppError('Message cannot be empty.',400);
  if (message.length > 10000) throw new AppError('Message is too long.',400);
  const lead = await Lead.findById(req.params.id);
  if (!lead) throw new AppError('Lead not found.',404);
  const item = await OutreachMessage.create({ lead: lead._id, channel, subject: safe(subject), message: safe(message), createdBy: req.admin._id });
  res.status(201).json({ item });
});
export const listOutreachHistory = asyncHandler(async (req,res) => {
  const lead = await Lead.findById(req.params.id).select('_id');
  if (!lead) throw new AppError('Lead not found.',404);
  const items = await OutreachMessage.find({ lead: lead._id }).sort({ createdAt: -1 }).limit(100).lean();
  res.json({ items });
});
export const updateOutreachStatus = asyncHandler(async (req,res) => {
  const { status, notes='' } = req.body;
  if (!['draft','sent','replied','failed','cancelled'].includes(status)) throw new AppError('Invalid message status.',400);
  const item = await OutreachMessage.findOne({ _id: req.params.messageId, lead: req.params.id });
  if (!item) throw new AppError('Outreach record not found.',404);
  item.status = status; item.notes = safe(notes);
  if (status === 'sent' && !item.sentAt) item.sentAt = new Date();
  await item.save();
  if (status === 'sent') await Lead.findByIdAndUpdate(req.params.id, { status: 'contacted', contactDate: item.sentAt });
  if (status === 'replied') await Lead.findByIdAndUpdate(req.params.id, { status: 'reply_received' });
  res.json({ item });
});

// Sending is an explicit, per-message owner-approved action. WhatsApp requires recorded opt-in
// and an approved template because business-initiated conversations must follow Meta policy.

export const updateWhatsAppConsent = asyncHandler(async (req, res) => {
  const { optedIn, source = '' } = req.body;
  const lead = await Lead.findById(req.params.id);
  if (!lead) throw new AppError('Lead not found.', 404);
  lead.whatsappOptIn = optedIn === true;
  lead.whatsappOptInAt = optedIn === true ? new Date() : null;
  lead.whatsappConsentSource = optedIn === true ? safe(source).slice(0, 300) : '';
  await lead.save();
  res.json({ item: { _id: lead._id, whatsappOptIn: lead.whatsappOptIn, whatsappOptInAt: lead.whatsappOptInAt, whatsappConsentSource: lead.whatsappConsentSource } });
});

export const sendApprovedOutreach = asyncHandler(async (req, res) => {
  const { channel, subject = '', message = '', ownerApproved, templateParams = [] } = req.body;
  if (ownerApproved !== true) throw new AppError('Owner approval is required before sending.', 400);
  if (!['email', 'whatsapp'].includes(channel)) throw new AppError('Only email and WhatsApp sending are supported here.', 400);
  if (!safe(message) || message.length > 10000) throw new AppError('A valid message is required.', 400);
  const lead = await Lead.findById(req.params.id);
  if (!lead) throw new AppError('Lead not found.', 404);
  if (['lost', 'not_interested'].includes(lead.status)) throw new AppError('This lead is marked not interested/lost. Sending is blocked.', 400);

  const log = await OutreachMessage.create({ lead: lead._id, channel, subject: safe(subject), message: safe(message), status: 'draft', createdBy: req.admin._id });
  try {
    let providerMessageId = '';
    if (channel === 'email') {
      if (!lead.email) throw new Error('Lead has no email address.');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(lead.email)) throw new Error('Lead email address is invalid.');
      const result = await sendEmail({ to: lead.email, subject: safe(subject) || `A message from Akash NextGen IT`, text: safe(message) });
      providerMessageId = result.messageId;
    } else {
      if (!lead.whatsappOptIn) throw new Error('Recorded WhatsApp opt-in is required before sending.');
      if (!env.whatsapp.token || !env.whatsapp.phoneNumberId || !env.whatsapp.templateName) throw new Error('WhatsApp Cloud API is not configured. Set access token, phone number ID and an approved template name.');
      const phone = safe(lead.whatsapp || lead.phone).replace(/\D/g, '');
      if (!/^\d{10,15}$/.test(phone)) throw new Error('A valid WhatsApp phone number in international format is required.');
      if (!Array.isArray(templateParams) || templateParams.length > 10 || templateParams.some(v => typeof v !== 'string' || v.length > 1024)) throw new Error('Template parameters must be an array of up to 10 strings.');
      const components = templateParams.length ? [{ type: 'body', parameters: templateParams.map(text => ({ type: 'text', text })) }] : [];
      const response = await fetch(`https://graph.facebook.com/${env.whatsapp.graphVersion}/${env.whatsapp.phoneNumberId}/messages`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${env.whatsapp.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ messaging_product: 'whatsapp', recipient_type: 'individual', to: phone, type: 'template', template: { name: env.whatsapp.templateName, language: { code: env.whatsapp.templateLanguage }, ...(components.length ? { components } : {}) } })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error?.message || `WhatsApp API returned HTTP ${response.status}`);
      providerMessageId = data.messages?.[0]?.id || '';
    }
    log.status = 'sent'; log.sentAt = new Date(); log.providerMessageId = providerMessageId; await log.save();
    await Lead.findByIdAndUpdate(lead._id, { status: 'contacted', contactDate: log.sentAt });
    res.status(200).json({ item: log, message: `${channel} accepted by the configured provider. Provider acceptance is not a guarantee of inbox delivery.` });
  } catch (error) {
    log.status = 'failed'; log.failureReason = safe(error.message).slice(0, 1000); log.notes = log.failureReason; await log.save();
    res.status(502).json({ error: { message: log.failureReason }, item: log });
  }
});
