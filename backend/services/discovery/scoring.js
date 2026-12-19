// Rule-based lead scoring (0-100). This is a prioritisation score built from
// observed evidence. It is NOT a probability that the business will buy.
import { CATEGORIES, isValidEmail } from './util.js';

const NAME_HINTS = /(tech|software|digital|solutions|infotech|web|it services|agency|systems)/i;

export function leadTypeFor(lead) {
  const cat = CATEGORIES[lead.category];
  if (cat?.group === 'education') return 'college';
  if (lead.category === 'professional' && NAME_HINTS.test(lead.name || '')) return 'agency_partner';
  return 'business';
}

export function siteStateOf(lead, site) {
  if (!lead.website) return 'missing';
  if (!site) return 'unchecked';
  return site.status;
}

export function scoreLead(lead, site = null) {
  const cat = CATEGORIES[lead.category] || {};
  const state = siteStateOf(lead, site);
  const leadType = leadTypeFor(lead);
  const reasons = [];
  const evidence = [];
  let score = 20; // category relevance (every category here is a target segment)

  if (state === 'missing') {
    score += 25;
    reasons.push('No website is listed for this business in public directory data.');
    evidence.push('OpenStreetMap listing: no website tag');
  } else if (state === 'broken' || state === 'unreachable') {
    score += 22;
    reasons.push(`The listed website did not work during our check (${site?.error || state}).`);
    evidence.push(`Website check: ${site?.error || state}`);
  } else if (state === 'ok') {
    if (site.outdated) {
      score += 12;
      reasons.push(`The site footer shows copyright ${site.copyrightYear}, which may mean it is out of date.`);
      evidence.push(`Website footer year: ${site.copyrightYear}`);
    }
    if (site.mobileReady !== 'yes') {
      score += 10;
      reasons.push('The homepage has no mobile viewport tag, so it may not display well on phones.');
      evidence.push('Website check: no viewport meta tag');
    }
    if (!site.hasEnquiryForm) {
      score += 8;
      reasons.push('No contact form, enquiry or booking wording was found on the homepage.');
      evidence.push('Website check: no form or enquiry wording');
    }
  }

  let contact = 0;
  if (lead.email && isValidEmail(lead.email)) contact += 6;
  if (lead.phone) contact += 6;
  if (lead.whatsapp) contact += 2;
  if (lead.linkedin || lead.instagram) contact += 2;
  score += Math.min(12, contact);

  if (lead.city) score += 3;

  const needsBooking = Boolean(cat.booking && (state === 'missing' || state === 'broken' || state === 'unreachable' || (state === 'ok' && !site.hasEnquiryForm)));
  if (needsBooking) {
    score += 5;
    reasons.push('Appointment or booking-type business where an online booking option may help. This is a potential opportunity, not a confirmed need.');
  }

  const siteKnown = state !== 'unchecked';
  const aiPotential = Boolean(cat.support && siteKnown && (state === 'missing' || !site?.hasEnquiryForm) && (lead.phone || lead.email));
  if (aiPotential) {
    score += 4;
    reasons.push('Handles public enquiries that could be partly automated (potential AI chatbot or FAQ assistant; not confirmed).');
  }

  let recommendedService;
  let opportunityType;
  if (state === 'missing') { recommendedService = 'Website Development'; opportunityType = 'no_website'; }
  else if (state === 'broken' || state === 'unreachable') { recommendedService = 'Website Redevelopment'; opportunityType = 'website_issue'; }
  else if (needsBooking && cat.booking) { recommendedService = 'Online Appointment / Booking System'; opportunityType = 'software_gap'; }
  else if (cat.admission) { recommendedService = 'Admission / Enquiry CRM'; opportunityType = 'software_gap'; }
  else if (cat.erp) { recommendedService = 'ERP / CRM or Business Automation'; opportunityType = 'software_gap'; }
  else if (state === 'ok' && (site.outdated || site.mobileReady !== 'yes')) { recommendedService = 'Website Redevelopment'; opportunityType = 'website_issue'; }
  else { recommendedService = 'Business Automation review'; opportunityType = 'review'; }
  if (aiPotential) recommendedService += ' + AI chatbot (potential)';

  if (leadType === 'college') recommendedService = 'Final-year project development support';
  if (leadType === 'agency_partner') { recommendedService = 'Development partnership (white-label or subcontracting)'; opportunityType = 'partner'; }

  const approach = leadType === 'college'
    ? 'Offer project guidance for students and faculty. Ask whether the department has a current project-support contact before sending anything further.'
    : leadType === 'agency_partner'
      ? 'Propose a small pilot partnership on one client project. Ask what development capacity they are short of.'
      : reasons.length
        ? `Lead with the observation "${reasons[0].replace(/\.$/, '')}". Offer a short free review call and avoid assuming their needs.`
        : 'No clear gap was observed. Keep as a low-priority contact for general outreach.';

  score = Math.min(100, score);
  return {
    score,
    reasons,
    evidence,
    recommendedService,
    opportunityType,
    approach,
    aiPotential,
    leadType,
    websiteStatus: state,
    opportunity: reasons.length ? reasons[0] : 'No specific gap observed from public data.'
  };
}
