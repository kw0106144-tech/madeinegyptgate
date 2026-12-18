# master-taxonomy.html: «التصنيف الموحد لمنصات Made in» v0.3-r9 — one reference for sectors, activities, products and services, and
# where the old categories of the six Made in platforms map to it. Ported from madeinuaegate master-taxonomy.part.py (commit fe7009d,
# where it is live): the same tree, search, rules and change log, in the Egypt platform's colours (var(--green) etc.) and shell (HERO,
# the site menu under «طلبات الأسعار»). data/master-taxonomy.js (ES5) reads GET /api/taxonomy/* through window.MIGAPI (the Worker
# janna-lookup, worker/src/taxonomy.js) and writes nothing; until migration 0019_unified_taxonomy.sql runs on migate-db the API answers
# 503 taxonomy_off and the page says so. Not paid-gated (not in GATES). noindex (seo/config.json noindex_static), as on the UAE platform:
# a working reference, never in a sitemap. #txVer and #txBox are written by the script in the page language (translate="no").
# A visitor sees the level tiles, the tree and search only; #txVer (the version line) is removed for a visitor and shown to staff only.
# Redesign 2026-12-18 (khaled «الديزاين بتاعها وحش جدا», every Made in site): same as madeinuaegate r9, with the counts as one card under the
# HERO (Egypt keeps its photo hero), a toolbar, a calm tree with its own scroll and a readable details panel; data, ids and API unchanged.
HEROS['master-taxonomy'] = ('m3.jpg', '<a href="rfqs.html">طلبات الأسعار</a> › التصنيف الموحد', 'التصنيف الموحد لمنصات Made in',
                            'المرجع الواحد للقطاعات والأنشطة والمنتجات والخدمات.', '')
PAGES['master-taxonomy'] = ('التصنيف الموحد لمنصات Made in – صنع في مصر', 'rfq', COMMON_CSS + '''
.tx { padding-block: 22px 70px; display: flex; flex-direction: column; gap: 14px; }
/* redesign 2026-12-18 (khaled «الديزاين بتاعها وحش جدا» on every Made in site): one hero with the counts, one toolbar, a calm tree and a
   readable details panel. Colours come from the site's own variables (--green, --green-deep, --green-soft), so each platform keeps its brand. */
.tx-warn { background: #FFF4DB; color: #7A4B00; border-radius: 12px; padding: 10px 12px; font-size: .88rem; font-weight: 700; }
.tx-ts { display: flex; flex-wrap: wrap; gap: 10px 0; margin: 0; padding: 14px 18px; list-style: none; background: var(--surface); border: 1px solid var(--line); border-radius: 16px; box-shadow: 0 2px 10px rgba(60, 0, 12, .04); }
.tx-ts[hidden] { display: none; }
.tx-t { display: flex; flex-direction: column; padding-inline: 18px; border-inline-start: 1px solid var(--line); min-width: 0; }
.tx-t:first-child { padding-inline-start: 0; border-inline-start: 0; }
.tx-t b { font-size: 1.35rem; line-height: 1.2; color: var(--green); font-variant-numeric: tabular-nums; } .tx-t span { font-size: .8rem; color: var(--muted); }
.tx-tabs { display: inline-flex; gap: 4px; padding: 4px; background: var(--sunken); border: 1px solid var(--line); border-radius: 12px; align-self: flex-start; max-width: 100%; overflow-x: auto; }
.tx-tabs button { font: inherit; font-size: .9rem; font-weight: 700; border: 0; background: transparent; color: var(--muted); border-radius: 9px; padding: 6px 16px; cursor: pointer; white-space: nowrap; min-height: 36px; }
.tx-tabs button:hover { color: var(--fg); } .tx-tabs button[aria-selected="true"] { background: var(--surface); color: var(--green); box-shadow: 0 1px 3px rgba(15, 23, 42, .12); }
#txIn { min-width: 0; }
.tx-bar { display: flex; gap: 8px; flex-wrap: wrap; } .tx-bar input, .tx-bar select { font: inherit; border: 1px solid var(--line); border-radius: 10px; padding: 8px 10px; background: var(--surface); color: var(--fg); flex: 1 1 160px; }
.tx-n { background: var(--surface); border: 1px solid var(--line); border-radius: 14px; padding: 12px 14px; display: flex; flex-direction: column; gap: 6px; }
.tx-n h3 { margin: 0; font-size: 1rem; } .tx-path { color: var(--muted); font-size: .82rem; } .tx-path a, .tx-l a { color: var(--green); cursor: pointer; text-decoration: underline; }
.tx-l { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 4px; } .tx-l li { border-bottom: 1px dashed var(--line); padding-block: 4px; font-size: .9rem; }
.tx-k { display: inline-block; border-radius: 99px; padding: 0 8px; font-size: .74rem; font-weight: 800; background: var(--sunken); color: var(--muted); margin-inline-start: 4px; }
.tx-k.w { background: #FFF4DB; color: #A16207; } .tx-k.x { background: #FDECEC; color: #B42318; } .tx-k.ok { background: var(--green-soft); color: var(--green); }
.tx-tw { overflow-x: auto; } .tx-tb { border-collapse: collapse; width: 100%; font-size: .84rem; } .tx-tb th, .tx-tb td { border-bottom: 1px solid var(--line); padding: 6px; text-align: start; vertical-align: top; }
.tx-m { color: var(--muted); margin: 0; } .tx-er { color: #B42318; font-weight: 700; margin: 0; }
.tx-k { white-space: nowrap; margin-inline-start: 0; } .tx-bs { display: flex; flex-wrap: wrap; gap: 4px; margin-block: 4px; } .tx-sum { align-items: center; font-size: .88rem; }
.tx-sub { display: block; color: var(--muted); font-size: .8rem; margin-top: 2px; } .tx-tech { display: block; font-size: .74rem; color: #7A4B00; background: #FFF4DB; border-radius: 6px; padding: 1px 6px; margin-top: 3px; direction: ltr; text-align: left; }
.tx-code { display: inline-flex; flex-direction: column; gap: 1px; text-decoration: none; } .tx-code code, code.tx-id { direction: ltr; unicode-bidi: isolate; font-size: .8rem; background: var(--sunken); border-radius: 6px; padding: 0 6px; align-self: flex-start; color: var(--fg); }
.tx-code span { color: var(--green); text-decoration: underline; }
.tx-cards { display: flex; flex-direction: column; gap: 10px; } .tx-desk { display: none; }
.tx-rc { background: var(--surface); border: 1px solid var(--line); border-radius: 14px; padding: 12px; display: flex; flex-direction: column; gap: 6px; min-width: 0; overflow-wrap: anywhere; }
.tx-rc h3 { margin: 0; font-size: .98rem; line-height: 1.5; } .tx-rh { display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; }
.tx-dl { display: grid; grid-template-columns: 1fr; gap: 2px; margin: 0; font-size: .88rem; } .tx-dl dt { color: var(--muted); font-size: .78rem; font-weight: 700; margin-top: 6px; } .tx-dl dd { margin: 0; }
.tx-rc details, .tx-more details { font-size: .85rem; } .tx-rc summary, .tx-more summary { cursor: pointer; color: var(--green); font-weight: 700; } .tx-rc details p, .tx-more details p { margin: 6px 0 0; }
.tx-rt { table-layout: fixed; min-width: 1180px; } .tx-rt td { overflow-wrap: anywhere; } .tx-rt td .tx-sub { display: block; } .tx-more td { background: var(--sunken); padding-block: 2px; }
.tx-rt col.c-req { width: 17%; } .tx-rt col.c-st { width: 11%; } .tx-rt col.c-dt { width: 13%; } .tx-rt col.c-sec { width: 17%; } .tx-rt col.c-cf { width: 15%; } .tx-rt col.c-by { width: 14%; } .tx-rt col.c-src { width: 13%; }
.tx-tws { max-height: 78vh; overflow: auto; border: 1px solid var(--line); border-radius: 12px; } .tx-rt thead th { position: sticky; top: 0; z-index: 1; background: var(--surface); box-shadow: 0 1px 0 var(--line); font-size: .8rem; white-space: normal; }
.tx-filt { display: flex; flex-wrap: wrap; gap: 8px; align-items: flex-end; margin: 10px 0; padding: 10px; background: var(--surface); border: 1px solid var(--line); border-radius: 12px; }
.tx-fl { display: flex; flex-direction: column; gap: 2px; font-size: .78rem; color: var(--muted); min-width: 140px; flex: 1 1 140px; } .tx-fq { flex: 2 1 220px; }
.tx-fl select, .tx-fl input { font: inherit; font-size: .88rem; padding: 6px 8px; border: 1px solid var(--line); border-radius: 8px; background: var(--bg, #fff); color: inherit; min-height: 36px; }
.tx-btn { font: inherit; font-size: .85rem; padding: 7px 14px; border: 1px solid var(--line); border-radius: 8px; background: var(--sunken); cursor: pointer; min-height: 36px; }
.tx-wn { color: #9A5B00; } .tx-sc { font-variant-numeric: tabular-nums; } .tx-key { margin: 8px 0; font-size: .86rem; } .tx-key summary { cursor: pointer; color: var(--green); font-weight: 700; }
.tx-crit td, .tx-crit th { font-size: .8rem; } .tx-crit td:nth-child(3) { white-space: nowrap; }
@media (min-width: 960px) { .tx-cards { display: none; } .tx-desk { display: block; } }
/* the sector tree */
.tt { display: flex; flex-direction: column; gap: 12px; }
.tt-sum:empty, #ttMsg:empty, .tt-crumb:empty { display: none; }
.tt-tiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(76px, 1fr)); background: var(--sunken); border-radius: 12px; padding: 4px; gap: 4px; }
.tt-tile { background: var(--surface); border-radius: 9px; padding: 8px 12px; min-width: 0; display: flex; flex-direction: column; }
.tt-tile b { font-size: 1.15rem; line-height: 1.3; color: var(--fg); font-variant-numeric: tabular-nums; } .tt-tile span { color: var(--muted); font-size: .78rem; line-height: 1.4; }
.tt-tile.g b { color: var(--green); } .tt-tile.w { background: #FFF8E8; } .tt-tile.w b { color: #A16207; }
.tt-bar { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; position: sticky; top: 0; z-index: 3; background: var(--surface); border: 1px solid var(--line); border-radius: 16px; padding: 8px; box-shadow: 0 2px 10px rgba(60, 0, 12, .04); }
.tt-q { flex: 1 1 280px; display: flex; position: relative; min-width: 0; }
.tt-q svg { position: absolute; inset-inline-start: 12px; top: 50%; transform: translateY(-50%); color: var(--muted); pointer-events: none; }
.tt-q input { font: inherit; width: 100%; min-height: 44px; border: 1px solid transparent; border-radius: 11px; padding: 8px 40px; background: var(--sunken); color: var(--fg); }
.tt-q input::placeholder { color: var(--muted); } .tt-q input::-webkit-search-cancel-button { display: none; }
.tt-q input:focus { outline: 2px solid var(--green); outline-offset: 0; background: var(--surface); }
.tt-q .tt-x { position: absolute; inset-inline-end: 6px; top: 50%; transform: translateY(-50%); width: 32px; height: 32px; border: 0; border-radius: 8px; background: transparent; color: var(--muted); font-size: 1.15rem; line-height: 1; cursor: pointer; display: none; }
.tt-q input:not(:placeholder-shown) ~ .tt-x { display: block; } .tt-q .tt-x:hover { background: var(--line); color: var(--fg); }
.tt-vh { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
.tt-acts { display: flex; gap: 4px; flex: 0 0 auto; }
.tt-bar .tx-btn { min-height: 40px; border-radius: 10px; border: 0; background: transparent; color: var(--green); font-weight: 700; font-size: .85rem; padding: 6px 12px; white-space: nowrap; }
.tt-bar .tx-btn:hover { background: var(--green-soft); }
#ttMsg { margin: 0; font-size: .85rem; }
.tt-crumb { font-size: .82rem; margin-bottom: 8px; } .tt-bc { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 2px 0; color: var(--muted); }
.tt-bc li { display: inline-flex; align-items: center; } .tt-bc li + li::before { content: "›"; color: var(--muted); padding-inline: 6px; }
html[dir="rtl"] .tt-bc li + li::before { content: "‹"; } .tt-bc a { color: var(--muted); text-decoration: none; } .tt-bc a:hover { color: var(--green); text-decoration: underline; } .tt-bc [aria-current] { color: var(--fg); font-weight: 700; }
.tt-main { display: block; }
.tt-tree { background: var(--surface); border: 1px solid var(--line); border-radius: 16px; overflow: hidden; }
.tt-row { display: flex; align-items: center; gap: 4px 8px; padding: 8px 12px; padding-inline-start: calc(6px + var(--d, 0) * 22px); min-height: 52px; border-top: 1px solid var(--line);
  cursor: pointer; border-inline-start: 3px solid transparent; outline: none; flex-wrap: wrap; position: relative; }
.tt-row:first-child { border-top: 0; } .tt-row:hover { background: var(--sunken); }
.tt-row:focus-visible { box-shadow: inset 0 0 0 2px var(--green); }
.tt-row[aria-selected="true"], .tt-row[aria-selected="true"]:hover { background: var(--green-soft); border-inline-start-color: var(--green); }
.tt-row[aria-level="1"] { min-height: 58px; } .tt-row[aria-level="1"] .tt-ar { font-size: 1.02rem; font-weight: 800; color: var(--fg); }
.tt-row[aria-level="1"][aria-expanded="true"] { background: var(--sunken); border-bottom: 1px solid var(--line); }
.tt-row[aria-level="1"][aria-expanded="true"][aria-selected="true"] { background: var(--green-soft); }
.tt-row:not([aria-level="1"]):not([aria-level="2"]) .tt-ar { font-weight: 600; }
.tt-row:not([aria-level="1"])::after { content: ""; position: absolute; inset-block: 0; inset-inline-start: calc(21px + (var(--d, 1) - 1) * 22px); border-inline-start: 1px dashed var(--line); pointer-events: none; }
.tt-tog { flex: 0 0 32px; width: 32px; height: 32px; display: inline-flex; align-items: center; justify-content: center; border: 0; border-radius: 8px; background: transparent; color: var(--muted); cursor: pointer; padding: 0; position: relative; z-index: 1; }
.tt-tog:hover { background: var(--green-soft); color: var(--green); } .tt-row[aria-expanded="true"] > .tt-tog { color: var(--green); } .tt-tog svg { transition: transform .15s ease; }
html[dir="rtl"] .tt-tog svg { transform: scaleX(-1); } .tt-row[aria-expanded="true"] > .tt-tog svg, html[dir="rtl"] .tt-row[aria-expanded="true"] > .tt-tog svg { transform: rotate(90deg); }
.tt-leaf::before { content: ""; width: 6px; height: 6px; border-radius: 50%; background: var(--muted); opacity: .45; }
.tt-nm { flex: 1 1 200px; min-width: 0; display: flex; flex-direction: column; overflow-wrap: anywhere; }
.tt-ar { font-weight: 700; line-height: 1.5; } .tt-en { color: var(--muted); font-size: .78rem; line-height: 1.4; unicode-bidi: isolate; }
html[dir="rtl"] .tt-en { text-align: right; }
.tt-meta { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; margin-inline-start: auto; justify-content: flex-end; font-size: .78rem; color: var(--muted); }
.tt-code { direction: ltr; unicode-bidi: isolate; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: .74rem; color: var(--muted); white-space: nowrap; letter-spacing: .02em; }
.tt-det code { direction: ltr; unicode-bidi: isolate; font-size: .76rem; background: var(--sunken); color: var(--fg); border-radius: 6px; padding: 0 6px; white-space: nowrap; }
.tt-det .tt-code { background: none; padding: 0; color: var(--muted); }
.tt-c { font-size: .74rem; font-weight: 700; color: var(--muted); white-space: nowrap; font-variant-numeric: tabular-nums; }
.tt-c.tt-g, .tt-c.tt-w, .tt-c.tt-st { border-radius: 99px; padding: 1px 9px; }
.tt-c.tt-g { color: var(--green); background: var(--green-soft); } .tt-c.tt-w { color: #A16207; background: #FFF4DB; } .tt-c.tt-st { background: var(--sunken); }
.tt-dep .tt-ar { text-decoration: line-through; color: var(--muted); }
mark.tt-hl { background: var(--green-soft); color: inherit; border-radius: 3px; padding: 0 1px; box-shadow: inset 0 -2px 0 var(--green); } .tt-hit { background: var(--surface); }
.tt-empty { padding: 16px; }
.tt-det { display: none; } .tt-back { display: none; }
.tt-det.open { display: block; position: fixed; inset-inline: 0; bottom: 0; z-index: 2147483000; max-height: 90vh; overflow: auto; background: var(--surface); color: var(--fg);
  border-radius: 22px 22px 0 0; box-shadow: 0 -10px 40px rgba(15, 23, 42, .25); padding: 0 18px calc(22px + env(safe-area-inset-bottom, 0px)); overscroll-behavior: contain; }
.tt-back.open { display: block; position: fixed; inset: 0; z-index: 2147482999; background: rgba(15, 23, 42, .45); }
html.tt-lock, html.tt-lock body { overflow: hidden; }
.tt-sh { position: sticky; top: 0; background: var(--surface); display: flex; justify-content: space-between; align-items: center; padding-block: 10px 6px; z-index: 2; }
.tt-grab { width: 44px; height: 5px; border-radius: 99px; background: var(--line); margin-inline: auto; }
.tt-close { min-height: 36px; border-radius: 99px; }
.tt-hint { display: flex; flex-direction: column; align-items: center; text-align: center; gap: 8px; padding: 40px 16px; color: var(--muted); }
.tt-hint svg { color: var(--green); opacity: .6; } .tt-hint p { margin: 0; max-width: 32ch; }
.tt-dh { display: flex; flex-direction: column; gap: 2px; padding-bottom: 14px; margin-bottom: 14px; border-bottom: 1px solid var(--line); }
.tt-lv { margin: 0 0 4px; align-self: flex-start; color: var(--green); background: var(--green-soft); font-size: .74rem; font-weight: 800; border-radius: 99px; padding: 1px 10px; }
.tt-dt { margin: 0; font-size: 1.35rem; line-height: 1.4; color: var(--fg); overflow-wrap: anywhere; }
.tt-de { margin: 0; color: var(--muted); unicode-bidi: isolate; overflow-wrap: anywhere; font-size: .9rem; } html[dir="rtl"] .tt-de { text-align: right; }
.tt-dh .tx-bs { margin: 6px 0 0; align-items: center; }
.tt-sec { padding-block: 14px; border-top: 1px solid var(--line); } .tt-tiles + #ttRec { margin-top: 4px; }
.tt-sec h3 { margin: 0 0 8px; font-size: .95rem; display: flex; align-items: center; gap: 6px; } .tt-sec p { margin: 0; }
.tt-sec h3 .tt-n { font-size: .74rem; font-weight: 800; color: var(--muted); background: var(--sunken); border-radius: 99px; padding: 0 8px; }
.tt-ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 2px; font-size: .9rem; } .tt-ul li { overflow-wrap: anywhere; }
.tt-chips { flex-direction: row; flex-wrap: wrap; gap: 6px; }
.tt-chips li a { display: inline-flex; align-items: baseline; gap: 6px; border: 1px solid var(--line); border-radius: 10px; padding: 5px 10px; color: var(--fg); background: var(--surface); line-height: 1.4; }
.tt-chips li a:hover { border-color: var(--green); color: var(--green); text-decoration: none; } .tt-chips li a .tt-code { font-size: .7rem; }
.tt-recs { display: flex; flex-direction: column; gap: 0; }
.tt-rh { margin: 14px 0 6px; font-size: .85rem; color: var(--fg); display: flex; align-items: center; gap: 6px; } .tt-rh:first-child { margin-top: 0; }
.tt-rh .tt-n { font-size: .74rem; font-weight: 800; color: var(--green); background: var(--green-soft); border-radius: 99px; padding: 0 8px; }
.tt-rec { padding: 8px 0; border-bottom: 1px solid var(--line); display: flex; flex-direction: column; gap: 2px; } .tt-rec:last-child { border-bottom: 0; }
.tt-det .tt-rec > a { font-weight: 700; line-height: 1.5; color: var(--fg); } .tt-det .tt-rec > a:hover { color: var(--green); }
.tt-rm { display: flex; flex-wrap: wrap; gap: 4px 8px; align-items: center; font-size: .78rem; color: var(--muted); }
.tt-more { margin-top: 8px; border: 1px solid var(--line); background: var(--surface); color: var(--green); border-radius: 99px; padding: 5px 16px; font: inherit; font-size: .8rem; font-weight: 700; cursor: pointer; }
.tt-more:hover { border-color: var(--green); }
.tt-why { margin-top: 10px; font-size: .8rem; color: var(--muted); } .tt-why summary { cursor: pointer; color: var(--green); font-weight: 700; } .tt-why p { margin: 6px 0 0; }
.tt-det a { color: var(--green); text-decoration: none; } .tt-det a:hover { text-decoration: underline; }
.tt-adm { background: var(--sunken); border-radius: 12px; padding: 10px 12px; margin-top: 8px; border: 0; }
.tt-adm details { margin-block: 6px; } .tt-adm summary { cursor: pointer; color: var(--green); font-weight: 700; min-height: 32px; }
@media (max-width: 959px) {
  .tt-row { padding-block: 10px; } .tt-meta { flex-basis: 100%; justify-content: flex-start; margin-inline-start: 40px; }
  .tt-acts { flex: 1 1 100%; } .tt-acts .tx-btn { flex: 1 1 0; background: var(--sunken); }
}
@media (max-width: 520px) { .tx-ts { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px 0; padding: 12px 14px; }
  .tx-t, .tx-t:first-child { padding-inline: 10px; border-inline-start: 1px solid var(--line); } .tx-t:nth-child(3n + 1) { padding-inline-start: 0; border-inline-start: 0; }
  .tx-t b { font-size: 1.1rem; } .tx-t span { font-size: .74rem; } .tt-acts .tx-btn { min-height: 36px; } }
@media (min-width: 960px) {
  .tt-main { display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(360px, .8fr); gap: 16px; align-items: start; }
  .tt-tree { max-height: calc(100vh - 200px); min-height: 420px; overflow: auto; scrollbar-width: thin; }
  .tt-det, .tt-det.open { display: block; position: static; inset: auto; z-index: auto; max-height: calc(100vh - 200px); min-height: 420px; overflow: auto; scrollbar-width: thin; background: var(--surface);
    border: 1px solid var(--line); border-radius: 16px; box-shadow: 0 6px 24px rgba(60, 0, 12, .06); padding: 18px 20px 24px; }
  .tt-sh { display: none; } .tt-back.open { display: none; }
  .tt-row { flex-wrap: nowrap; } .tt-meta { flex: 0 1 auto; max-width: 45%; }
}
''', '''%HERO%
<main class="wrap tx" id="top">
<ul class="tx-ts" id="txSt" translate="no" hidden></ul>
<div class="tx-warn" id="txVer" translate="no" aria-live="polite" hidden></div>
<div id="txBox" translate="no" aria-live="polite"><p class="tx-m">…</p></div>
<noscript><p class="tx-m">التصنيف الموحد بيحتاج JavaScript عشان يشتغل.</p></noscript>
</main>
<script src="data/master-taxonomy.js?v=r9" defer></script>
''', '')
en_add([('التصنيف الموحد لمنصات Made in – صنع في مصر', 'Unified taxonomy of the Made in platforms – Made in Egypt Gate'),
        ('التصنيف الموحد لمنصات Made in', 'Unified taxonomy of the Made in platforms'), ('التصنيف الموحد', 'Unified taxonomy'),
        ('المرجع الواحد للقطاعات والأنشطة والمنتجات والخدمات.',
         'One reference for sectors, activities, products and services.'),
        ('التصنيف الموحد للقطاعات', 'Unified sector taxonomy'),
        ('التصنيف الموحد بيحتاج JavaScript عشان يشتغل.', 'The unified taxonomy needs JavaScript to work.')])
SEO['master-taxonomy'] = ('التصنيف الموحد لمنصات Made in على منصة صنع في مصر: شجرة القطاعات والأنشطة والمنتجات والخدمات، وقواعد التصنيف وسجل التغييرات.',
                          'التصنيف الموحد, شجرة القطاعات, تصنيف المنتجات, Made in, صنع في مصر', 'WebPage', [('طلبات الأسعار', 'rfqs.html')], 'monthly', '0.3')
