// Rule-based chatbot content and matching. Frontend only: no network calls, no AI service, no API keys.
// Facts (prices, contact details, FAQ wording, service descriptions) come from js/config.js so the site and the chat never disagree.
import { company, services, showcaseServices, packages, faqs, academicServices, processSteps, projects } from '../config.js';

export const UNKNOWN_TEXT = "Sorry, I couldn't understand your question. Please contact our team on WhatsApp.";
export const WA_GENERIC = "Hi Akash NextGen IT, I'd like to know more about your services.";
export const waUrl = text => `${company.whatsappUrl}?text=${encodeURIComponent(text)}`;

// Config strings contain a few HTML entities (for example &amp;). Decode them without the DOM so this module also runs in Node tests.
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
export const dec = s => String(s ?? '').replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
  if (e[0] === '#') return String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
  return ENT[e.toLowerCase()] ?? m;
});
const sv = title => dec(services.find(s => s[1] === title)?.[2]);
const show = key => dec(showcaseServices.find(s => s[0] === key)?.[2]);
const pkg = name => packages.find(p => p.name === name);
const faq = part => dec(faqs.find(([q]) => q.includes(part))?.[1]);

// Button order follows the brief. Labels match the Stage 5A quick replies exactly.
export const TOPICS = {
  website: { label: 'Website Development', icon: 'globe', wa: "Hi Akash NextGen IT, I'd like to discuss Website Development." },
  mobile: { label: 'Mobile App Development', icon: 'mobile', wa: "Hi Akash NextGen IT, I'd like to discuss Mobile App Development." },
  ai: { label: 'AI & ML Solutions', icon: 'spark', wa: "Hi Akash NextGen IT, I'd like to discuss AI & ML Solutions." },
  software: { label: 'Custom Software Development', icon: 'code', wa: "Hi Akash NextGen IT, I'd like to discuss Custom Software Development." },
  erp: { label: 'ERP & CRM Solutions', icon: 'database', wa: "Hi Akash NextGen IT, I'd like to discuss ERP & CRM Solutions." },
  academic: { label: 'Final Year Projects', icon: 'cap', wa: "Hi Akash NextGen IT, I'm interested in a final year project." },
  pricing: { label: 'Pricing & Packages', icon: 'tag', wa: "Hi Akash NextGen IT, I'd like a quote." },
  contact: { label: 'Contact Our Team', icon: 'headset', wa: WA_GENERIC }
};
export const MENU = Object.keys(TOPICS);
// The eight services offered in the enquiry form (the two non-service topics are excluded).
export const SERVICE_KEYS = ['website', 'mobile', 'ai', 'software', 'erp', 'academic'];
export const SERVICE_LABELS = Object.fromEntries(SERVICE_KEYS.map(k => [k, TOPICS[k].label]));

/* ---------- Normalisation and keyword rules (English + Hinglish, Roman script) ---------- */

export function normalize(input) {
  return String(input ?? '')
    .toLowerCase()
    .normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9+@.\-\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Each rule is [pattern, weight]. A topic's score is the sum of weights of the patterns that match (each pattern counts once).
const RULES = {
  website: [
    [/\b(websites?|web ?sites?|landing ?pages?|web ?pages?|webpages?|seo|wordpress|hosting|domain|portfolio ?sites?|business ?sites?)\b/, 3],
    [/\b(web ?development|web ?dev|web)\b/, 2]
  ],
  mobile: [
    [/\b(mobile|apps?|applications?|android|ios|iphone|flutter|play ?store|app ?store|react ?native|apk)\b/, 3]
  ],
  ai: [
    [/\b(ai|a i|artificial intelligence|machine learning|ml|deep learning|chat ?bots?|neural|nlp|gpt|llm|data science|prediction|predictive|computer vision|automation|automate|automatic)\b/, 3]
  ],
  software: [
    [/\b(custom|software|saas|apis?|backend|dashboard|portal|web ?apps?|system|platform)\b/, 2]
  ],
  erp: [
    [/\b(erp|crm|hrms?|inventory|stock|billing|invoices?|accounting|accounts|payroll|attendance|lead management|customer management|sales (software|system|tracking))\b/, 3]
  ],
  academic: [
    [/\b(final ?year|major project|mini project|project report|viva|ppt|students?|college|university|b ?tech|bca|mca|mba|diploma|semester|thesis|academic|degree)\b/, 3],
    [/\b(projects?)\b/, 1]
  ],
  pricing: [
    [/\b(price|prices|pricing|priced|cost|costs|costing|charges?|fees?|quote|quotations?|budget|packages?|plans?|how much|kitna|kitne|kitni|kharcha|kharch|paisa|paise|rates?|affordable|cheap|expensive|payment|emi|discount)\b/, 3]
  ],
  contact: [
    [/\b(contact|call|phone|number|whatsapp|email|reach|talk|speak|team|human|agent|address|office|location|where|timings?|hours|baat|milna|kahan)\b/, 2]
  ]
};
const LEAD = /\b(enquir\w*|inquir\w*|quote me|book|hire|order|start (a |an |my )?(project|website|app)|want to (start|hire|order|get)|interested|shuru|karwana|karwani|karwao)\b/;
const GREET = /^(hi+|hello+|hey+|hii+|hola|namaste|namaskar|good (morning|afternoon|evening)|kaise ho|kya haal)\b/;
const THANKS = /\b(thanks?|thank you|thx|shukriya|dhanyavaad|dhanyavad|dhanywad|dhanyawad)\b/;
const MENU_INTENT = /\b(menu|options|services|what do you (do|offer)|kya kar sakte|kya karte|kya karoge|help)\b/;

export function classify(input) {
  const text = normalize(input);
  const scores = {};
  for (const [key, rules] of Object.entries(RULES)) {
    scores[key] = rules.reduce((sum, [rx, w]) => (rx.test(text) ? sum + w : sum), 0);
  }
  return { text, scores, lead: LEAD.test(text) };
}

// Which topic is the message about? Returns a topic key, 'pricing', 'contact', or null (not understood).
// Ties between service topics go to the earlier item in SERVICE_KEYS; pricing wins only when it outscores the service.
export function pickTopic(scores) {
  const ranked = SERVICE_KEYS.map(k => [k, scores[k] || 0]).sort((a, b) => b[1] - a[1] || SERVICE_KEYS.indexOf(a[0]) - SERVICE_KEYS.indexOf(b[0]));
  const [best, bestScore] = ranked[0];
  const pricing = scores.pricing || 0, contact = scores.contact || 0;
  if (bestScore >= 2) return pricing > bestScore ? 'pricing' : best;
  if (pricing >= 2) return 'pricing';
  if (contact >= 2) return 'contact';
  return null;
}

/* ---------- Reply content ---------- */

const P = text => (text ? { t: 'p', text } : null);
const chips = (...keys) => keys.map(topic => ({ topic }));
const allChips = () => chips(...MENU);
const wa = key => ({ kind: 'wa', label: 'Chat on WhatsApp', text: TOPICS[key].wa });
const lead = (key = null) => ({ kind: 'lead', label: 'Send an enquiry', service: SERVICE_LABELS[key] ? key : null });
const mail = subject => ({ kind: 'mail', label: 'Email us', subject });
const row = p => (p ? [p.name, `From ${p.price}`, dec(p.description)] : null);
const prices = (...names) => ({ t: 'price', rows: names.map(n => row(pkg(n))).filter(Boolean) });
const done = (topic, blocks, extra) => ({ topic, blocks: blocks.filter(Boolean), ...extra });

const leadflow = projects.find(p => p.name === 'LeadFlow AI');

const REPLIES = {
  website: () => done('website', [
    P(show('webdev')),
    prices('Starter Website', 'Business Growth Website'),
    P(faq('How long'))
  ], { actions: [wa('website'), lead('website')], chips: chips('pricing', 'software', 'contact') }),

  mobile: () => done('mobile', [
    P(show('mobiledev')),
    P('For cross-platform apps we also use Flutter, which lets us build for several platforms from one codebase.'),
    P('App pricing depends on the features you need. We agree the scope and price first, then confirm it in writing before work starts.')
  ], { actions: [wa('mobile'), lead('mobile')], chips: chips('pricing', 'ai', 'contact') }),

  ai: () => done('ai', [
    P(show('aiml')),
    { t: 'list', items: [sv('AI Solutions').replace(/\.$/, ''), 'Chatbot development', show('automation').replace(/\.$/, '')].filter(Boolean) },
    P('Tell us the problem you want to solve and we will talk through a practical starting point.')
  ], { actions: [wa('ai'), lead('ai')], chips: chips('software', 'academic', 'contact') }),

  software: () => done('software', [
    P(sv('Custom Software Development')),
    { t: 'list', items: ['APIs that connect your systems and products', 'Web interfaces with React and server-side logic with Node.js', 'MongoDB database solutions', 'Cloud-ready architecture and deployment support'] },
    P(`Every project follows the same path: ${processSteps.map(s => s[0]).join(', ')}.`)
  ], { actions: [wa('software'), lead('software')], chips: chips('erp', 'pricing', 'contact') }),

  erp: () => done('erp', [
    P('We build ERP and CRM solutions for businesses that need their sales, leads, billing and operations in one place.'),
    P(`Every project starts with discovery. ${dec(processSteps[0]?.[1])}`),
    leadflow && { t: 'note', text: `Our own product, ${leadflow.name}, is currently ${leadflow.type.toLowerCase()}. ${dec(leadflow.description)}` },
    P('Pricing depends on the scope. We agree it with you in writing before work starts.')
  ], { actions: [wa('erp'), lead('erp')], chips: chips('software', 'pricing', 'contact') }),

  academic: () => done('academic', [
    P('We mentor students from idea to viva, and we teach every module so you can explain your project with confidence.'),
    { t: 'list', items: academicServices.map(a => dec(a[1])) },
    P('Our student support covers source code, a project report, a PPT, documentation and deployment. Package details are below.'),
    prices('Student Project Package'),
    P("Students are responsible for following their institution's rules.")
  ], { actions: [wa('academic'), lead('academic')], chips: chips('pricing', 'ai', 'contact') }),

  pricing: () => done('pricing', [
    P('Here are our starting prices.'),
    prices('Starter Website', 'Business Growth Website', 'Student Project Package'),
    P('The final price depends on the pages and features you need, and we confirm it in writing before starting. Apps, AI and custom software are quoted once we understand your requirements.'),
    P('A part payment starts the work and the balance is due on delivery.')
  ], { actions: [wa('pricing'), lead(null)], chips: chips('website', 'academic', 'contact') }),

  contact: () => done('contact', [
    P('Our team is online and ready to help. You can reach us in any of these ways.'),
    { t: 'list', items: ['WhatsApp: +91 85303 93791', `Email: ${company.email}`, `Office: ${company.address}`, 'Website enquiry form: we reply within one business day'] },
    P(faq('work with me remotely'))
  ], { actions: [wa('contact'), mail('Enquiry from the website')], chips: chips('pricing', 'website') })
};

export function unknownReply() {
  return {
    blocks: [{ t: 'p', text: UNKNOWN_TEXT }],
    actions: [{ kind: 'wa', label: 'Chat on WhatsApp', text: WA_GENERIC }],
    chips: allChips()
  };
}
export const topicReply = key => (REPLIES[key] ? REPLIES[key]() : unknownReply());

export const welcomeReply = () => ({
  blocks: [
    { t: 'lead', text: 'Hello! 👋 Welcome to Akash NextGen IT.' },
    { t: 'p', text: 'We help businesses and students with modern IT solutions.' },
    { t: 'p', text: 'How can we help you today?' }
  ],
  chips: allChips()
});
export const menuReply = () => ({ blocks: [{ t: 'p', text: "Here's the main menu. What would you like to know about?" }], chips: allChips() });

export const leadIntroReply = service => ({
  blocks: [
    { t: 'p', text: service ? `Great, I can take your enquiry about ${SERVICE_LABELS[service]} here.` : 'Great, I can take your enquiry here.' },
    { t: 'p', text: "It takes about a minute. I'll ask for your name, email, WhatsApp number, the service you need and a short project description. Nothing is sent until you confirm." }
  ]
});

// Respond to a free-text message. { lead: true } asks the widget to start the enquiry flow.
export function respond(input) {
  const { text, scores, lead: leadIntent } = classify(input);
  if (!text) return null;
  const topic = pickTopic(scores);
  if (leadIntent) {
    const service = SERVICE_KEYS.includes(topic) ? topic : null;
    return { lead: true, service, ...leadIntroReply(service) };
  }
  if (topic) return topicReply(topic);
  if (GREET.test(text) && text.split(' ').length <= 4) return { blocks: [{ t: 'p', text: 'Hello! How can I help you today?' }], chips: allChips() };
  if (THANKS.test(text)) return { blocks: [{ t: 'p', text: "You're welcome! Is there anything else you'd like to know?" }], chips: chips('pricing', 'contact') };
  if (MENU_INTENT.test(text)) return menuReply();
  return unknownReply();
}
