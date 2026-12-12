/* Ported unchanged (except imports) from madeinuaegate functions/_lib/rfq-engine.js (commit fe7009d) for the Egypt Worker: the same unified taxonomy
   v0.3-r6, read by src/taxonomy.js (GET /api/taxonomy/*). Tables: worker/migrations/0018_unified_taxonomy.sql. */
/* The rule-based classification engine of the master taxonomy (staging only). Owner review 2026-12-12 22:07 (Cairo), points 2 and 4 of
   the end-to-end test: fixed confidence criteria and thresholds, the evidence behind every proposed sector, one primary sector, related
   sectors only where the request's own words support them, and never a sector from a vague title.

   It is a set of fixed rules, not a learning model: it reads the request's own text, finds the words of each sector
   (functions/_lib/sector-terms.js), checks six criteria (CRITERIA), adds their points and names the band (BANDS). Its answer is a PROPOSAL:
   every classification stays «مقترح بانتظار المراجعة» until a person approves it; nothing here approves anything. */
import { SECTOR_TERMS, MATERIALS, APPLICATION, APPLICATION_SECTORS } from "./taxonomy-terms.js";

/* Arabic and English folded the same way for both the text and the word lists */
export function fold(s) {
  return String(s == null ? "" : s).toLowerCase()
    .replace(/[ً-ْٰـ]/g, "")
    .replace(/[أإآٱ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/ؤ/g, "و").replace(/ئ/g, "ي")
    .replace(/[^\p{L}\p{N}%°×x.,\-\s]/gu, " ").replace(/\s+/g, " ").trim();
}
const LATIN = /^[a-z0-9 .%-]+$/;
/* every term of every sector, the longest first: a phrase is taken before the single word inside it */
const TERMS = Object.entries(SECTOR_TERMS).flatMap(([id, ws]) => ws.map(w => ({ id, w: fold(w) }))).sort((a, b) => b.w.length - a.w.length);
const APP_TERMS = Object.entries(APPLICATION_SECTORS).flatMap(([id, ws]) => ws.map(w => ({ id, w: fold(w) }))).sort((a, b) => b.w.length - a.w.length);
const MAT = [...new Set(MATERIALS.map(fold))].sort((a, b) => b.length - a.length);
const APP = APPLICATION.map(fold).sort((a, b) => b.length - a.length);

function find(text, w) {
  if (!LATIN.test(w)) { const i = text.indexOf(w); return i < 0 ? null : [i, i + w.length]; }
  const m = new RegExp("(^|[^a-z0-9])(" + w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + ")(?=$|[^a-z0-9])").exec(text);
  return m ? [m.index + m[1].length, m.index + m[1].length + w.length] : null;
}
/* the terms found in a text, each span used once (longest first); returns [{id, term}] */
function hits(text, terms) {
  let t = " " + text + " ";
  const out = [];
  for (const x of terms) {
    let at;
    while ((at = find(t, x.w))) { out.push({ id: x.id, term: x.w }); t = t.slice(0, at[0]) + " ".repeat(at[1] - at[0]) + t.slice(at[1]); }
  }
  return out;
}
/* the text after the first application word is the application (what for / where), the rest names the goods */
function splitApp(text) {
  let best = -1, word = "";
  for (const w of APP) { const i = text.indexOf(w); if (i >= 0 && (best < 0 || i < best)) { best = i; word = w; } }
  if (best < 0) return { goods: text, app: "", word: "" };
  /* the stated use runs to the end of its sentence only: what follows it (another sentence, the items' names) is the goods again */
  const m = /\.\s/.exec(text.slice(best + word.length)), end = m ? best + word.length + m.index : text.length;
  return { goods: (text.slice(0, best) + " " + text.slice(end + 1)).trim(), app: text.slice(best, end).trim(), word };
}

export const CRITERIA = Object.freeze([
  { code: "C1", points: 35, ar: "المنتج مسمّى صراحة بكلمات قطاع واحد على الأقل", en: "The product is named with the words of at least one sector" },
  { code: "C2", points: 20, ar: "الخامة مذكورة في النص", en: "The material is stated" },
  { code: "C3", points: 15, ar: "مواصفات فنية قابلة للقياس: مقاس بوحدته، معيار، درجة أو رقم قطعة", en: "Measurable specifications: a size with its unit, a standard, a grade or a part number" },
  { code: "C4", points: 10, ar: "الكمية مذكورة برقم", en: "The quantity is stated as a number" },
  { code: "C5", points: 10, ar: "الاستخدام أو جهة التوريد مذكورة", en: "The use or the place of supply is stated" },
  { code: "C6", points: 10, ar: "عائلة منتج واحدة: لا قطاع آخر يطابق بالقوة نفسها", en: "One product family: no other sector matches as strongly" },
]);
export const BANDS = Object.freeze([
  { code: "HIGH", min: 80, max: 100, ar: "عالية", en: "High", meaning_ar: "المنتج والخامة والمواصفات واضحة في النص. يبقى مقترحاً حتى يعتمده مراجع." },
  { code: "MEDIUM", min: 60, max: 79, ar: "متوسطة", en: "Medium", meaning_ar: "المنتج واضح، وينقص جزء من الخامة أو المواصفات أو الكمية." },
  { code: "LOW", min: 40, max: 59, ar: "منخفضة", en: "Low", meaning_ar: "المنتج معروف تقريباً من اسمه فقط. يحتاج مراجعة قبل أي استخدام." },
  { code: "INSUFFICIENT", min: 0, max: 39, ar: "غير كافية", en: "Insufficient", meaning_ar: "النص لا يكفي لاختيار قطاع. يبقى «بانتظار التصنيف» ولا يُقترح له قطاع." },
]);
export const bandOf = s => BANDS.find(b => s >= b.min && s <= b.max) || BANDS[BANDS.length - 1];

const SPEC_RX = [
  /\d+(?:[.,]\d+)?\s*(?:مم|ملم|mm|سم|cm|بار|bar|psi|بوصه|inch|ميكرون|micron|%|°c|kw|كيلوواط|فولت)(?=$|[^a-z\p{L}])/giu,
  /\b(?:iso|astm|din|bs|en|api|iec|asme|ansi|saso)\s?-?\d{2,}/gi,
  /\b(?:pn|sdr)\s?\d+/gi, /\bpe\s?100\b|\bpe\s?80\b/gi, /\bss\s?3\d\d\b/gi, /الدرجه\s?\S+|درجه\s?\d+\S*/g,
  /\d+\s*[x×]\s*\d+/g, /\b\d{2,}-\d{2,}-\d{2,}\b/g, /\bdn\s?\d+/gi, /(?:رقم القطعه|برقم|رمز[اي]? المواد|part no\.?)\s*\d{4,}/g, /\b\d{2,}\s*°/g,
];
/* dates and request reference numbers («24-12-2025-0578») are not specifications */
const noDates = s => String(s).replace(/\b\d{1,2}-\d{1,2}-\d{4}(?:\s*-?\s*\d+)?/g, " ").replace(/\b\d{4}-\d{2}-\d{2}\b/g, " ");
function specsOf(text) {
  const found = []; text = noDates(text);
  for (const rx of SPEC_RX) for (const m of text.matchAll(rx)) { const s = m[0].trim(); if (s && !found.includes(s)) found.push(s); }
  return found.slice(0, 12);
}
const QTY_RX = /\d[\d,.]*\s*(?:قطعه|قطع|طن|متر|م|كجم|كغ|حبه|لتر|وحده|طقم|مقطوره|pcs|pieces|tons?|meters?|m|kg|units?|sets?)(?=$|[^a-z\p{L}])/iu;
function qtyOf(qty, text) {
  const q = fold(qty);
  if (q && /\d/.test(q) && !/غير محدد/.test(q)) return { met: true, value: String(qty).trim() };
  const m = QTY_RX.exec(text);
  return m ? { met: true, value: m[0] } : { met: false, value: String(qty || "").trim() };
}

/* r = {title, description, qty, items?:[{name, specs, qty, unit}], delivery?} → the engine's reading of the request */
export function classify(r) {
  const items = Array.isArray(r && r.items) ? r.items : [];
  const title = fold(r && r.title), desc = fold([r && r.description, ...items.map(i => [i.name, i.specs].filter(Boolean).join(" "))].filter(Boolean).join(" . "));
  const t = splitApp(title), d = splitApp(desc);
  const goods = [...hits(t.goods, TERMS).map(h => ({ ...h, where: "title" })), ...hits(d.goods, TERMS).map(h => ({ ...h, where: "description" }))];
  const appText = [t.app, d.app, fold(r && r.delivery)].filter(Boolean).join(" . ");
  const appHits = [...hits(appText, APP_TERMS), ...hits(appText, TERMS)];
  const scores = new Map();
  for (const h of goods) { const s = scores.get(h.id) || { id: h.id, score: 0, terms: [] }; s.score += h.where === "title" ? 2 : 1; if (!s.terms.some(x => x.term === h.term && x.where === h.where)) s.terms.push({ term: h.term, where: h.where }); scores.set(h.id, s); }
  const ranked = [...scores.values()].sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
  const top = ranked[0] || null, second = ranked[1] || null;
  const all = title + " . " + desc;
  const materials = hits(fold(t.goods + " " + d.goods), MAT.map(w => ({ id: "m", w }))).map(h => h.term);
  const specs = specsOf(all + " " + fold(r && r.qty) + " " + items.map(i => fold(i.qty + " " + (i.unit || ""))).join(" "));
  const qty = qtyOf(r && (r.qty || (items[0] && [items[0].qty, items[0].unit].filter(Boolean).join(" "))), all);
  const app = { stated: !!appText, text: appText.slice(0, 200), sectors: [...new Map(appHits.map(h => [h.id, h])).values()].map(h => ({ id: h.id, term: h.term })) };
  const met = {
    C1: !!top, C2: materials.length > 0, C3: specs.length > 0, C4: qty.met, C5: app.stated, C6: !!top && (!second || second.score < top.score),
  };
  const ev = {
    C1: top ? [...new Set(top.terms.map(x => x.term))].join("، ") : "لا كلمة منتج من كلمات أي قطاع",
    C2: [...new Set(materials)].join("، ") || "الخامة غير مذكورة",
    C3: specs.join("، ") || "لا مقاس ولا معيار ولا رقم قطعة",
    C4: qty.met ? qty.value : (qty.value ? `«${qty.value}»` : "الكمية غير مذكورة"),
    C5: app.stated ? app.text : "لا استخدام ولا جهة توريد",
    C6: !top ? "لا قطاع" : !second ? "قطاع واحد فقط طابق" : second.score < top.score ? `${second.id} طابق بدرجة أقل (${second.score} مقابل ${top.score})` : `${second.id} طابق بالقوة نفسها (${second.score})`,
  };
  const criteria = CRITERIA.map(c => ({ code: c.code, points: c.points, met: met[c.code], earned: met[c.code] ? c.points : 0, ar: c.ar, evidence: ev[c.code] }));
  const score = criteria.reduce((n, c) => n + c.earned, 0), band = bandOf(score);
  /* never a sector from a vague title: no product word, or too little evidence → pending */
  const decision = !top ? "PENDING_CLASSIFICATION" : band.code === "INSUFFICIENT" ? "PENDING_CLASSIFICATION" : "PROPOSED_PENDING_REVIEW";
  const reason = !top ? "لا يذكر النص منتجاً من كلمات أي قطاع، فلا يُقترح قطاع (لا تصنيف من عنوان مبهم)."
    : decision === "PENDING_CLASSIFICATION" ? `الدليل غير كافٍ (${score}/100): ${top.id} طابق بكلمة «${top.terms[0].term}» وحدها تقريباً. يبقى بانتظار التصنيف.`
      : `${top.id} لأن النص يسمّي المنتج بكلماته: ${[...new Set(top.terms.map(x => x.term))].map(t => "«" + t + "»").join("، ")}.`;
  /* related: another product sector whose words also name goods in the description (not the title alone) */
  const related = ranked.slice(1).filter(s => s.terms.some(x => x.where === "description")).map(s => ({ id: s.id, basis: "كلمات في وصف الطلب: " + s.terms.map(x => "«" + x.term + "»").join("، ") }));
  const titleOnly = ranked.slice(1).filter(s => !s.terms.some(x => x.where === "description")).map(s => ({ id: s.id, basis: "كلمة في العنوان فقط: " + s.terms.map(x => "«" + x.term + "»").join("، ") + " — لا تكفي للربط" }));
  return { engine: "rules-v1", primary: decision === "PROPOSED_PENDING_REVIEW" ? top.id : null, decision, reason, score, band: band.code, band_ar: band.ar, band_meaning: band.meaning_ar,
    criteria, sectors: ranked, related: decision === "PROPOSED_PENDING_REVIEW" ? related : [], not_linked: titleOnly, application: app, materials, specs, quantity: qty };
}

/* the engine's evidence for a sector a person proposed (the v0.3 review): which of the request's words name that sector */
export function evidenceFor(r, sectorId) {
  const c = classify(r), s = c.sectors.find(x => x.id === sectorId);
  return { ...c, proposed: sectorId || null, proposed_terms: s ? s.terms : [], agrees: !!sectorId && c.primary === sectorId,
    note: !sectorId ? "لا قطاع مقترح." : s ? (c.primary === sectorId ? "المحرك يختار القطاع نفسه." : c.primary ? `المحرك يختار ${c.primary}؛ القطاع المقترح ${sectorId} يطابق بدرجة أقل. يحتاج قرار المراجع.` : "الدليل غير كافٍ لاختيار أي قطاع آلياً.")
      : `لم يجد المحرك في النص كلمة تدعم ${sectorId}. الاقتراح من قراءة بشرية ويحتاج قرار المراجع.` };
}
