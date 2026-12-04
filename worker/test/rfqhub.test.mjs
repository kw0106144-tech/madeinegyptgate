// The RFQ Desk feed (src/rfqhub.js): key by SHA-256 only, read-only, rfq + basket requests only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { D1 } from "./helpers.mjs";
import { handleRfqHub, isHubPath, HUB_KEY_SHA256 } from "../src/rfqhub.js";

const KEY = "test-hub-key", SHA = createHash("sha256").update(KEY).digest("hex");
const r = (key, action = "list", method = "POST") => new Request("https://madeinegyptgate.com/api/inquiries/hub?action=" + action, { method, headers: key ? { "X-Hub-Key": key } : {} });

test("the stored value is a SHA-256, never a key", () => { assert.match(HUB_KEY_SHA256, /^[0-9a-f]{64}$/); assert.ok(isHubPath("/api/inquiries/hub")); assert.ok(!isHubPath("/api/inquiries/MIG-26-ABC")); });

test("refuses without the key, with a wrong key, and on GET", async () => {
  const env = { DB: new D1() };
  assert.equal((await handleRfqHub(r(""), env, SHA)).status, 403);
  assert.equal((await handleRfqHub(r("nope"), env, SHA)).status, 403);
  assert.equal((await handleRfqHub(r(KEY, "list", "GET"), env, SHA)).status, 405);
});

test("lists rfq and basket requests only, with their items, and writes nothing", async () => {
  const env = { DB: new D1() }, now = new Date().toISOString();
  const ins = (id, ref, kind, payload, items) => env.DB.prepare("INSERT INTO inquiries (id, ref, kind, name, company, email, phone, message, payload_json, items_json, status, created_at, updated_at) VALUES (?, ?, ?, 'مشتري', 'شركة', 'buyer@example.com', '', 'تفاصيل', ?, ?, 'received', ?, ?)").bind(id, ref, kind, JSON.stringify(payload), JSON.stringify(items), now, now).run();
  await ins("a", "MIG-26-AAAAAA", "rfq", { product: "كابلات", qty: "100 م" }, [{ name: "كابلات", qty: 100, unit: "م", specs: "4 مم" }]);
  await ins("b", "MIG-26-BBBBBB", "basket", {}, [{ name: "مواسير" }, { name: "محابس" }]);
  await ins("c", "MIG-26-CCCCCC", "contact", {}, []);
  const before = await env.DB.prepare("SELECT COUNT(*) n FROM inquiries").first("n");
  const res = await handleRfqHub(r(KEY), env, SHA), j = await res.json();
  assert.equal(res.status, 200); assert.equal(j.ok, true);
  assert.deepEqual(j.subs.map(x => x.id).sort(), ["MIG-26-AAAAAA", "MIG-26-BBBBBB"]);
  const a = j.subs.find(x => x.id === "MIG-26-AAAAAA");
  assert.equal(a.f.rtitle, "كابلات"); assert.match(a.f.details, /1\. كابلات — 100 م — 4 مم/);
  assert.equal(j.subs.find(x => x.id === "MIG-26-BBBBBB").f.rtitle, "طلب سلة منتجات");
  assert.equal(await env.DB.prepare("SELECT COUNT(*) n FROM inquiries").first("n"), before);
  assert.equal((await (await handleRfqHub(r(KEY, "publish"), env, SHA)).json()).error, "not_supported");
});
