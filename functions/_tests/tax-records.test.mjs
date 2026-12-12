// The sector panel's records (khaled 2026-12-12 22:20): /tax-records.js is built from the public data files (records-index.part.py) and
// read by data/master-taxonomy.js. Links only: the builder writes no database row and carries no contact field.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const part = readFileSync(new URL("../../records-index.part.py", import.meta.url), "utf8");
const page = readFileSync(new URL("../../data/master-taxonomy.js", import.meta.url), "utf8");
const site = readFileSync(new URL("../../site.py", import.meta.url), "utf8");

test("the records index only reads: no SQL write, no D1, no contact field", () => {
  const code = part.split("\n").filter(l => !/^\s*#/.test(l)).join("\n");
  assert.doesNotMatch(code, /\b(UPDATE|DELETE|INSERT|REPLACE INTO|DROP)\b/);
  assert.doesNotMatch(code, /wrangler|d1 execute|migate-db/i);
  assert.doesNotMatch(code, /phone|email|mobile|whatsapp|contact_/i);
  assert.match(code, /match NOT IN \('none', 'excluded'\)/);
  assert.match(site, /seo_prepare\(OUT\)[^\n]*\nbuild_tax_records\(OUT\)/);
});

test("the sector panel loads the index once and links every record to its own page", () => {
  assert.match(page, /s\.src = "\/tax-records\.js"/);
  assert.match(page, /function recShow\(id\)/);
  assert.match(page, /recShow\(id\);\n/);
  assert.match(page, /href="\/' \+ esc\(r\[6\]\)/);
});
