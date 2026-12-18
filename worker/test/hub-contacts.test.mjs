// The SEO hub's company contacts → the profiles board (owner 2026-12-19), service binding host only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { handleHubContacts, profileIdOf, HUB_HOST } from "../src/hub-contacts.js";

function env(rows) {
  return { DB: { prepare: () => ({ bind: (id) => ({ first: async () => rows[id] || null }) }) } };
}
const req = (body, host = HUB_HOST, method = "PUT") => new Request("https://" + host + "/contacts", { method, headers: { "Content-Type": "application/json" }, body: method === "GET" ? undefined : JSON.stringify(body) });

test("profileIdOf: /factories/<slug>-<8>/ (encoded, /en/) only", () => {
  assert.equal(profileIdOf("/factories/%D9%83%D8%B1%D9%8A%D8%A8%D8%AA%D9%88%D9%86-83gs9sxf/"), "c-83gs9sxf");
  assert.equal(profileIdOf("/en/factories/acme-nsqmckdb"), "c-nsqmckdb");
  assert.equal(profileIdOf("/products/x-83gs9sxf/"), "");
  assert.equal(profileIdOf("/factories/"), "");
});

test("only the binding host, PUT, a profiles company; saves through profileSave with an audit", async () => {
  const calls = [], CC = { content: { profileSave: async (e, item, o) => { calls.push([item, o.id, o.any, typeof o.audit]); return { id: o.id, state: "published", item: { phones: item.phones, whatsapp: item.whatsapp, emails: item.emails } }; } } };
  const E = env({ "c-83gs9sxf": { source: "profiles", deleted: 0 }, "c-aaaaaaaa": { source: "admin", deleted: 0 } });
  assert.equal((await handleHubContacts(req({}, "madeinegyptgate.com"), E, CC)).status, 404);
  assert.equal((await handleHubContacts(req({}, HUB_HOST, "GET"), E, CC)).status, 405);
  assert.equal((await handleHubContacts(req({ path: "/about/" }), E, CC)).status, 422);
  assert.equal((await handleHubContacts(req({ path: "/factories/x-aaaaaaaa/" }), E, CC)).status, 404);
  const r = await handleHubContacts(req({ path: "/factories/x-83gs9sxf/", phones: "0225551234\n01001234567", whatsapp: ["01001234567"], emails: "sales@acme.com, info@acme.com", by: "mostafa@x.com" }), E, CC);
  const j = await r.json();
  assert.equal(r.status, 200);
  assert.deepEqual(j.phones, ["0225551234", "01001234567"]);
  assert.deepEqual(calls[0], [{ phones: ["0225551234", "01001234567"], whatsapp: ["01001234567"], emails: ["sales@acme.com", "info@acme.com"] }, "c-83gs9sxf", true, "function"]);
  const bad = { content: { profileSave: async () => { throw Object.assign(new Error("رقم غلط"), { status: 422, code: "invalid_phone" }); } } };
  const b = await handleHubContacts(req({ path: "/factories/x-83gs9sxf/", phones: ["x"] }), E, bad);
  assert.deepEqual([b.status, (await b.json()).code], [422, "invalid_phone"]);
});
