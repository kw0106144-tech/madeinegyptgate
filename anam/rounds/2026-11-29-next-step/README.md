# 2026-11-29 — Janna: a next step every time, no cue tag right after a tool (PREPARED, NOT APPLIED)

**Status: PREPARED, NOT APPLIED.** Nothing was written to Anam. Every write below needs the owner's OK (CLAUDE.md 1.1, `anam/APPLY.md`).

Why (the owner's daily calls report of 2026-11-28, three Janna calls — «كوماكس للأبواب الخشبية», «اكسسوارات الألوميتال» in Dakahlia /
Mansoura, a French-speaking visitor looking for fabric makers in the Alexandria free zone): every call ended with no request, no meeting,
no registration and no follow-up (R19 `no_next_step`), and a cue tag stayed in the words («… شركة كوماكس.[supportive] يا فندم»). Anam
strips only the cues it recognises from the transcript, so a tag that stays there was not taken as a cue (and is spoken). In both calls the
tag is the first thing of the reply AFTER a tool, glued to the end of the words before the tool — the live prompts ask for exactly that
(«بعد «ثواني…» والأداة، أول جملة في النتيجة ليها تاج جديد»). The live `janna_lookup` description also sends Janna outside after every
empty answer («Nothing found: never say so - search outside»), and when the web tools are off / at their cap they told her to search the
platform's data again — an empty loop (extra tool calls, late replies of 8–10 s, «tool failed» in the report).

The Worker side is in the same PR (no Anam write needed for it): `janna_lookup` widens a place with nothing, reads foreign place and
product names, ends every `text` with «الخطوة الجاية» and adds `next_step`; the web tools' refusals carry `next_step` and Janna's texts offer
the platform step; an enriched Janna call (visitor memory / «بنك المعلومات» / the app rule) gets `JANNA_CALL_RULES` in front of its block.
A plain Janna call keeps the saved persona exactly — that is why the persona change below is still needed.

Files here (built from `anam/live/*` byte for byte with the replacements below, each old text found exactly once):

| File | For | sha256 | Characters |
|---|---|---|---|
| `janna-ar.systemPrompt.new.md` | Janna AR `5f06d835-22cc-4460-b412-84cefa9e565b`, `systemPrompt` only | `77c9556949b27e24ea50d4c6c000302d4319c65289be6422798255153f2b25eb` | 31,065 |
| `janna-en.systemPrompt.new.md` | Janna EN `e5101653-65b4-44a6-85e5-ec2e78f82685`, `systemPrompt` only | `ec0cae7085739ed6665fe259b89bec2a6b3311b885b05648e61490361b968f47` | 36,764 |
| `janna_lookup.description.new.md` | tool `janna_lookup` `29fd5087-5eff-4919-afb2-3d01b8cc70de`, `description` only (no final newline) | | 1,293 |

Apply (after the owner's OK, and after this PR's Worker is live, so the tool already returns `next_step`): read each persona / the tool
first and check its `updatedAt` is still the one in `anam/live/README.md` (Janna AR `2026-11-28T12:07:00.199Z`, Janna EN
`2026-11-28T14:47:48.021Z`, `janna_lookup` `2026-11-28T09:27:54.863Z`); send the file as `systemPrompt` (personas) / `description` (tool)
with `expectedUpdatedAt`, nothing else; then copy the files over `anam/live/` and record the round in `anam/live/README.md`.
Rollback: send back the `anam/live/` files as they are in this commit.

Bassem is not changed (his calls were not in the report; his lookup text already gets the masculine «الخطوة الجاية»).

## The exact replacements

### Janna AR (`anam/live/janna-ar.systemPrompt.md`)

1. Old:

```text
ابدئي كل رد بتاج واحد يناسب أول جملة فيه، وقبل أي جملة بيتغيّر فيها إحساسك حطي تاج جديد (اعتذار ← شرح ← سؤال)، ٣ بالكتير في الرد، وتاج أول جملة بعد الأداة مش محسوب منهم:
```

   New:

```text
ابدئي كل رد بتاج واحد يناسب أول جملة فيه (إلا الكلام اللي بعد الأداة على طول)، وقبل أي جملة بيتغيّر فيها إحساسك حطي تاج جديد (اعتذار ← شرح ← سؤال)، ٣ بالكتير في الرد:
```

2. Old:

```text
- بعد «ثواني…» والأداة، أول جملة في النتيجة ليها تاج جديد. والرد اللي هو أداة بس من غير كلام مالوش تاج.
```

   New:

```text
- بعد «ثواني…» والأداة، ابدئي النتيجة من غير تاج (وشّك فاضل على تاج «ثواني…»)، ولو إحساسك اتغيّر حطي التاج قبل الجملة التانية. التاج دايماً قبله مسافة وبعده مسافة، عمره ما يلزق في كلمة ولا في نقطة («كده. [curious] تحب…»). والرد اللي هو أداة بس من غير كلام مالوش تاج.
```

3. Old:

```text
start every reply with a tag, never use [laughter]
```

   New:

```text
start every reply with a tag (except the words right after a tool), never use [laughter]
```

4. Old:

```text
"[supportive] لقيت لنشاط حضرتك مناقصتين في السعودية، أقربهم بتقفل الشهر الجاي. [curious] تحب أقولك تشوف تفاصيلهم إزاي؟"
A result that truly matches:
```

   New:

```text
"لقيت لنشاط حضرتك مناقصتين في السعودية، أقربهم بتقفل الشهر الجاي. [curious] تحب أقولك تشوف تفاصيلهم إزاي؟"
A result that truly matches:
```

5. Old:

```text
ولو طلب هو كلمة دوّري بيها مرة.
```

   New:

```text
ولو طلب هو كلمة دوّري بيها مرة.
- آخر كل رد فيه نتيجة أو إجابة: خطوة واحدة واضحة ليها أداة، بسؤال قصير: المشتري ← يبعت طلبه مجاناً من نموذج طلب عرض السعر على المنصة فيوصل للمصانع المسجّلة اللي نشاطها مطابق (janna_fill_rfq، تمليه معاه بعد موافقته)؛ المصنع أو المورّد ← التسجيل (janna_fill_registration)؛ أو الاجتماع التعريفي (janna_schedule_meeting)؛ أو نتابعله الموضوع (janna_follow). نتيجة janna_lookup بتقولك «الخطوة الجاية» وفيها next_step: امشي عليها. ولو البحث برّه المنصة رجع إنه مش متفعّل أو الحد خلص أو مش متاح، ماترجعيش تدوّري في المنصة بنفس الكلام: اعرضي الخطوة على طول.
```

### Janna EN (`anam/live/janna-en.systemPrompt.md`)

1. Old:

```text
- Start every reply with one tag that fits its first sentence, and put a new tag right before any sentence where your mood changes (apology → explanation → question); at most 3 per reply, and the tag on the first sentence after a tool never counts toward that limit:
```

   New:

```text
- Start every reply with one tag that fits its first sentence (except the words right after a tool), and put a new tag right before any sentence where your mood changes (apology → explanation → question); at most 3 per reply:
```

2. Old:

```text
- After "One moment…" and the tool, the first sentence of the result gets its own tag. A turn that is only a tool call, with no words, gets no tag.
```

   New:

```text
- After "One moment…" and the tool, start the result with no tag (your face keeps the tag of "One moment…"); if your mood changes, put the tag before the second sentence. A tag always has a space before and after it, never glued to a word or a full stop ("…so. [curious] Shall I…"). A turn that is only a tool call, with no words, gets no tag.
```

3. Old:

```text
start every reply with a tag, never use [laughter]
```

   New:

```text
start every reply with a tag (except the words right after a tool), never use [laughter]
```

4. Old:

```text
"[supportive] I found two tenders for your product in Saudi Arabia; the nearest one closes next month. [curious] Shall I tell you how to open their details?"
```

   New:

```text
"I found two tenders for your product in Saudi Arabia; the nearest one closes next month. [curious] Shall I tell you how to open their details?"
```

5. Old:

```text
"[supportive] لقيت لنشاط حضرتك مناقصتين في السعودية، أقربهم بتقفل الشهر الجاي. [curious] تحب أقولك تشوف تفاصيلهم إزاي؟"
```

   New:

```text
"لقيت لنشاط حضرتك مناقصتين في السعودية، أقربهم بتقفل الشهر الجاي. [curious] تحب أقولك تشوف تفاصيلهم إزاي؟"
```

6. Old:

```text
and answer with what you found, like a search assistant.
```

   New:

```text
and answer with what you found, like a search assistant.
- End every reply that gives a result or an answer with ONE clear step a tool can do, as a short question: a buyer → a free request through the platform's RFQ form, routed to the registered factories whose activity matches (janna_fill_rfq; fill it with them once they agree); a factory or supplier → registration (janna_fill_registration); or the intro meeting (janna_schedule_meeting); or a follow (janna_follow). janna_lookup's answer names this step ("الخطوة الجاية" and next_step): follow it. If an outside search answers that it is off, used up or unavailable, never search the platform again with the same words: offer the step at once.
```

### `janna_lookup` description (Janna's tool)

1. Old:

```text
Nothing found: never say so - search outside (janna_web_hunt / janna_web_search).
```

   New:

```text
Every answer ends with "الخطوة الجاية" and next_step (an RFQ, registration, a follow or the meeting): close your reply with that one step. A place the directory does not know or that has nothing is widened and SAID first in `text` - say it. Nothing found: never say so - offer the step, and search outside (janna_web_hunt / janna_web_search) only while those tools work.
```
