// Owner request 2026-12-05: the daily e-mail of every paying member carries the new items of EVERY section that match him — tenders
// (government and semi-government), RFQs, project news, news, exhibitions / events, videos / interviews and retail offers.
// daily-mail.js memberReport / reportText, digest.js syncSeen (a kind the index did not carry before is a baseline of its own).
// Every provider call is mocked (no real e-mail leaves). Run: cd worker && npm test
import { test, describe, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { D1 } from "./helpers.mjs";
import { cairoToUtc } from "../src/meetings.js";
import { memberReportsCron, memberReport, reportText } from "../src/daily-mail.js";
import { items, syncSeen, newSince } from "../src/digest.js";

let sent, realFetch;
beforeEach(() => {
  realFetch = globalThis.fetch; sent = [];
  globalThis.fetch = async (url, init = {}) => {
    const u = String(url);
    if (u.startsWith("https://api.resend.com/")) { const b = JSON.parse(init.body); sent.push({ to: b.to[0], subject: b.subject, text: b.text, attachments: b.attachments || [] }); return new Response(JSON.stringify({ id: "re_" + sent.length }), { status: 200 }); }
    throw new Error("unexpected fetch " + u);
  };
});
afterEach(() => { globalThis.fetch = realFetch; });
const env0 = () => ({ DB: new D1(), ADVISOR_SECRET: "s3cret-test", RESEND_API_KEY: "re_test", MAIL_FROM: "noreply@madeinegyptgate.com", TEAM_EMAIL: "info@madeinegyptgate.com" });
const now = () => new Date().toISOString();
async function addMember(env, { id, email, plan = "basic", sector = "", products = "" }) {
  await env.DB.prepare("INSERT INTO members (id, company, email, plan, verified, created_at, updated_at, sector, products, email_verified_at, activated_at) VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?)")
    .bind(id, "Co " + id, email, plan, now(), now(), sector, products, now(), now()).run();
}

describe("the members' daily report covers every section (owner 2026-12-05)", () => {
  test("a new exhibition that matches reaches a paying member of any plan (public section); an ended retail offer is never listed", async () => {
    const env = env0(), day = "2026-12-05", list = items();
    const ev = list.find(x => x.kind === "event" && x.deadline > day && x.sector);
    const off = list.find(x => x.kind === "offer" && x.deadline && x.deadline < day);
    assert.ok(ev, "the bundled index has an upcoming event"); // an ended offer only while the bundled index holds one (the synthetic test below covers it always)
    await syncSeen(env, list.filter(x => x !== ev && x !== off), cairoToUtc("2026-12-04", "07:00")); // baseline
    await syncSeen(env, list, cairoToUtc(day, "07:00"));                                             // both appear today
    await addMember(env, { id: "e1", email: "events@member.test", plan: "profile", sector: ev.sector, products: off ? off.title.split(" — ")[0] : "" });
    const r = await memberReportsCron(env, cairoToUtc(day, "10:00"));
    assert.equal(r.sent, 1, JSON.stringify(r));
    const m = sent.find(s => s.to === "events@member.test");
    assert.match(m.text, /معارض وفعاليات في مجالك \(1\)/);
    assert.ok(m.text.includes(ev.title.slice(0, 40)), "the exhibition is listed");
    if (off) assert.ok(!m.text.includes(off.title.slice(0, 30)), "an offer that ended is not listed");
    assert.match(m.text, /Exhibitions and events in your field: 1/);
  });

  test("videos, current offers and events: listed with their links; ended ones and other members' fields are left out", async () => {
    const env = env0(), day = "2026-12-05", at = cairoToUtc(day, "10:00");
    const fresh = [
      { kind: "video", id: "AbCdEfGhIjK", date: "2026-12-04", sector: "مصانع وجولات", gov: "", title: "جولة داخل مصنع سيراميك وأدوات صحية في العاشر من رمضان", url: "videos.html", deadline: "", market: "local", entity: "قناة رسمية", src: "https://www.youtube.com/watch?v=AbCdEfGhIjK" },
      { kind: "offer", id: "store-ceramic-tiles-1", date: "2026-12-05", sector: "سيراميك وأدوات صحية", gov: "القاهرة", title: "بلاط سيراميك أرضيات 60×60 — متجر", url: "offer.html#store-ceramic-tiles-1", deadline: "2026-12-12", market: "local", entity: "متجر", src: "https://example-store.com/p/1" },
      { kind: "offer", id: "store-ceramic-old", date: "2026-11-20", sector: "سيراميك وأدوات صحية", gov: "القاهرة", title: "حوض سيراميك قديم — متجر", url: "offer.html#store-ceramic-old", deadline: "2026-12-01", market: "local", entity: "متجر", src: "https://example-store.com/p/2" },
      { kind: "event", id: "ceramics-expo-old", date: "2026-11-30", sector: "السيراميك ومواد البناء", gov: "القاهرة", title: "معرض السيراميك الذي انتهى", url: "event.html#ceramics-expo-old", deadline: "2026-11-30", market: "local", entity: "", src: "https://example.org/expo" },
      { kind: "video", id: "ZyXwVuTsRqP", date: "2026-12-04", sector: "تقارير اقتصادية", gov: "", title: "تقرير عن صناعة الغزل والنسيج", url: "videos.html", deadline: "", market: "local", entity: "قناة", src: "https://www.youtube.com/watch?v=ZyXwVuTsRqP" },
    ];
    const m = { id: "c1", plan: "basic", sector: "السيراميك", products: "سيراميك أدوات صحية بلاط", governorate: "" };
    const R = await memberReport(env, m, fresh, at);
    assert.deepEqual(R.videos.map(h => h.it.id), ["AbCdEfGhIjK"], "the matching video only");
    assert.deepEqual(R.offers.map(h => h.it.id), ["store-ceramic-tiles-1"], "the current offer only");
    assert.equal(R.events.length, 0, "an event that already started is not listed");
    assert.equal(R.opps.length, 0, "public sections are not opportunities");
    assert.equal(R.empty, false);
    const T = reportText(env, m, R, { day });
    assert.match(T.ar, /فيديوهات ولقاءات في مجالك \(1\):/);
    assert.ok(T.ar.includes("https://www.youtube.com/watch?v=AbCdEfGhIjK"), "the video's own link");
    assert.match(T.ar, /عروض تجزئة في مجالك \(1\):/);
    assert.ok(T.ar.includes("لحد 2026-12-12"));
    assert.ok(!T.ar.includes("حوض سيراميك قديم"));
    assert.match(T.subject, /— 2 جديد/);
    assert.match(T.en, /Videos and interviews in your field: 1/); assert.match(T.en, /Retail offers in your field: 1/);
  });

  test("an old-shaped report (no events / videos / offers arrays) still renders", () => {
    const T = reportText({}, { id: "x" }, { opps: [], news: [], locked: [], received: [], pending: [], market: {} }, { day: "2026-12-05" });
    assert.match(T.en, /Exhibitions and events in your field: 0/);
  });
});

describe("a kind the index did not carry before is a baseline of its own (the videos, 2026-12-05)", () => {
  test("the first sync of a new kind reports nothing as new; a later item of that kind is new", async () => {
    const env = env0(), base = items().filter(x => x.kind === "tender").slice(0, 5);
    const vid = (id, date) => ({ kind: "video", id, date, sector: "مصانع وجولات", gov: "", title: "فيديو " + id, url: "videos.html", deadline: "", market: "local", entity: "", src: "https://www.youtube.com/watch?v=" + id, aliases: [] });
    const r1 = await syncSeen(env, base, cairoToUtc("2026-12-03", "07:00"));
    assert.equal(r1.baseline, true);
    const old = [vid("AAAAAAAAAAA", "2026-11-01"), vid("BBBBBBBBBBB", "2026-11-20")];
    const r2 = await syncSeen(env, [...base, ...old], cairoToUtc("2026-12-04", "07:00"));
    assert.equal(r2.baseline, false); assert.equal(r2.added, 0, "the existing videos are not «new»"); assert.deepEqual(r2.baseline_kinds, ["video"]);
    const fresh = vid("CCCCCCCCCCC", "2026-12-05");
    const r3 = await syncSeen(env, [...base, ...old, fresh], cairoToUtc("2026-12-05", "07:00"));
    assert.equal(r3.added, 1); assert.equal(r3.baseline_kinds, undefined);
    const got = await newSince(env, new Date(cairoToUtc("2026-12-04", "08:00")).toISOString(), [...base, ...old, fresh]);
    assert.deepEqual(got.map(x => x.id), ["CCCCCCCCCCC"]);
  });
});
