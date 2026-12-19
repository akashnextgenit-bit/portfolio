// Personalised drafts built only from fields that were found or observed. No claims
// about past clients, results, partnerships or awards are ever generated.
export const COMPANY = {
  name: 'Akash NextGen IT',
  signer: 'Akash Chachere',
  website: 'https://akashnextgenit.vercel.app/',
  email: 'akashnextgenit@gmail.com',
  phone: '+91 85303 93791'
};

const whatsappDigits = (value) => String(value || '').replace(/\D/g, '');

export function buildOutreach(lead) {
  const name = lead.businessName || 'your business';
  const city = lead.city ? ` in ${lead.city}` : '';
  const service = lead.recommendedService || 'a digital solution';
  const observation = (lead.reasons && lead.reasons[0]) || 'we could not find much about your online presence in public listings';
  const leadType = lead.leadType || 'business';

  let subject;
  let opening;
  if (leadType === 'college') {
    subject = `Final-year project support for ${name}`;
    opening = `We help students and faculty at colleges like ${name}${city} with final-year and technical project development.`;
  } else if (leadType === 'agency_partner') {
    subject = `Development partnership with ${name}`;
    opening = `We are looking for development partners and could support agencies like ${name}${city} on overflow or white-label work.`;
  } else {
    subject = `A quick idea for ${name}'s online presence`;
    opening = `I came across ${name}${city} while looking at public business listings.`;
  }

  const emailBody = [
    `Dear ${lead.contactPerson || `${name} team`},`,
    '',
    opening,
    `From the public information we could see: ${observation.replace(/\.$/, '')}. This may or may not match your situation, and we only want to share what we noticed.`,
    `Akash NextGen IT works on ${service.toLowerCase()}. If it would be useful, we can offer a short, free 15-minute review of what you have today.`,
    '',
    'Would you be open to a brief call this week?',
    '',
    'Regards,',
    COMPANY.signer,
    COMPANY.name,
    `${COMPANY.website} | ${COMPANY.phone}`
  ].join('\n');

  const whatsappText = `Hello${lead.contactPerson ? ` ${lead.contactPerson}` : ''}, this is ${COMPANY.signer} from ${COMPANY.name}. ${observation.replace(/\.$/, '')}. We can help with ${service.toLowerCase()}. Would a short free review call work for you?`;

  const linkedinConnection = `Hi ${lead.contactPerson || name}, I work with ${COMPANY.name} and noticed ${name}${city} in public listings. Would be glad to connect.`.slice(0, 295);
  const linkedinFollowUp = `Thanks for connecting. We help with ${service.toLowerCase()}. If it is ever useful, I can share a short, no-obligation review of your current setup.`;

  const digits = whatsappDigits(lead.whatsapp);
  return {
    email: { subject, body: emailBody, to: lead.email || '' },
    whatsapp: { text: whatsappText, link: digits.length >= 10 ? `https://wa.me/${digits}?text=${encodeURIComponent(whatsappText)}` : '' },
    linkedin: { connectionNote: linkedinConnection, followUp: linkedinFollowUp, link: lead.linkedin || '' },
    guardrails: 'Drafts are not sent automatically. Review each message before sending.'
  };
}
