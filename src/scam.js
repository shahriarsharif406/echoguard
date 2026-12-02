// Rule-based scam-pressure analysis. Transparent on purpose: every flag shows the phrase that triggered it.
const RULES = [
  { cat: 'Urgency', w: 18, re: /\b(right now|immediately|urgent(ly)?|hurry|right away|no time|before it'?s too late|within (the )?(hour|minutes))\b/i },
  { cat: 'Secrecy', w: 22, re: /\b(don'?t tell|do not tell|keep (this|it) (a )?secret|between us|don'?t (call|talk to) (mom|dad|anyone|the police)|nobody (can|should) know)\b/i },
  { cat: 'Unusual payment', w: 26, re: /\b(gift ?cards?|wire (transfer|money)|western union|bitcoin|crypto(currency)?|zelle|cash app|venmo|courier|send (cash|money)|bail( money)?)\b/i },
  { cat: 'Emotional emergency', w: 20, re: /\b(accident|arrested|jail|kidnap(ped)?|hospital|in trouble|hurt|crash(ed)?|lawyer|ransom|they (have|took) (me|him|her))\b/i },
  { cat: 'Authority impersonation', w: 16, re: /\b(irs|police|officer|fbi|bank (security|fraud)|your account (has been|was)|social security|tax (office|department)|customs)\b/i },
  { cat: 'Avoiding verification', w: 20, re: /\b(my phone (is|was) (broken|dead|lost|stolen)|new number|don'?t call (me )?back|can'?t talk|lost my voice|bad (connection|signal)|text me (the|a) (code|number))\b/i },
  { cat: 'Secret code request', w: 14, re: /\b(verification code|one[- ]time (code|password)|otp|pin|password)\b/i }
];
export function analyseWords(text) {
  const hits = []; let score = 0; const seen = new Set();
  for (const r of RULES) {
    const m = text.match(new RegExp(r.re.source, 'gi'));
    if (m) { hits.push({ cat: r.cat, phrases: [...new Set(m.map(s => s.toLowerCase()))].slice(0, 3) }); if (!seen.has(r.cat)) { score += r.w; seen.add(r.cat); } }
  }
  if (hits.length >= 3) score += 12;
  return { score: Math.min(1, score / 70), hits };
}
export const SAMPLE = "Grandma, it's me, I'm in trouble. I was in an accident and they arrested me. Please don't tell mom or dad. I need bail money right now — buy gift cards and read me the numbers. My phone is broken so I'm using a new number, don't call me back.";
const A = ['Mango','Lantern','Cobalt','Saffron','Maple','Falcon','Pebble','Orchid','Comet','Walnut','Harbor','Tulip','Ember','Juniper','Pixel','Velvet'];
const B = ['river','window','bicycle','thunder','meadow','compass','pudding','lighthouse','marble','pocket','carpet','whistle','canyon','teapot','garden','rocket'];
export function newFamilyCode() {
  const r = n => crypto.getRandomValues(new Uint32Array(1))[0] % n;
  return `${A[r(A.length)]} ${B[r(B.length)]} ${r(90) + 10}`;
}
