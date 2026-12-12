/* Ported unchanged (except imports) from madeinuaegate functions/_lib/sector-terms.js (commit fe7009d) for the Egypt Worker: the same unified taxonomy
   v0.3-r6, read by src/taxonomy.js (GET /api/taxonomy/*). Tables: worker/migrations/0018_unified_taxonomy.sql. */
/* The words the rule-based classification engine (functions/_lib/rfq-engine.js) looks for, per sector of the master taxonomy v0.3
   (schema-taxonomy/master-taxonomy.sql, tax_nodes level 1). Owner review 2026-12-12 22:07 (Cairo): «يجب أن تكون هناك معايير ثابتة، وأن
   يوضح النظام ما الذي جعله يختار S023 تحديداً». A sector is chosen only by words that NAME a product or a material of that sector; a
   word that only says where or for what the goods are used is an application (APPLICATION below), never a reason to choose a sector.
   Written by hand from the sectors' own names and descriptions (config/master-taxonomy/master-taxonomy-v0.3.json); a phrase wins over the
   single word inside it (the longest match is taken first), so «أنابيب إسفنجية» (foam tubes) is a plastics product, not a pipe.
   Staging only: nothing here approves a sector. */
export const SECTOR_TERMS = Object.freeze({
  S010: ["خشب", "خشبية", "خشبيه", "الخشب", "رقائقي", "plywood", "wood", "timber", "خيزران", "bamboo", "طبالي", "pallet", "pallets", "dunnage", "اسافين خشبيه", "كتل خشبيه", "كتل من الخشب", "الخشب الصلب", "خشب صلب", "خشبيه صلبه"],
  S011: ["اثاث", "furniture", "خزائن", "مطابخ"],
  S014: ["edta", "ملح رباعي الصوديوم", "منخل جزيئي", "molecular sieve", "حمض", "acid", "كيماويات", "chemical", "chemicals"],
  S015: ["حبيبات بولي", "polymer resin", "بوليمرات"],
  S017: ["دهانات", "دهان", "paint", "paints", "مواد لاصقه", "adhesive"],
  S022: ["مطاط", "rubber", "اطارات", "tyres", "tires"],
  S023: ["بلاستيك", "بلاستيكيه", "plastic", "plastics", "نايلون", "nylon", "اسفنج", "اسفنجيه", "foam", "فوم", "اربطه كابلات", "cable ties", "انابيب اسفنجيه",
    "foam tubes", "بولي ايثيلين", "polyethylene", "hdpe", "pe100", "pe 100", "pvc", "upvc", "بولي بروبيلين", "polypropylene", "اكياس القمامه", "اكياس", "bags",
    "بطانات الحاويات", "فيلم", "film", "ar film"],
  S024: ["زجاج", "glass", "مقسي", "tempered", "glazing"],
  S026: ["ميكروسيليكا", "microsilica", "silica fume", "اسمنت", "cement", "كلنكر", "clinker"],
  S027: ["جير", "مسحوق الجير", "lime", "جبس", "gypsum", "ركام", "aggregate", "aggregates", "رمال المكسره", "صخور", "rock", "rocks", "armour", "رمل سيليكا", "silica sand"],
  S028: ["خرسانه", "concrete", "بلوك", "طابوق", "مسبقه الصب", "precast"],
  S029: ["حديد الدكتايل", "ductile iron", "حديد", "صلب", "steel", "فولاذ", "فولاذيه", "حديد التسليح", "rebar"],
  S030: ["المنيوم", "الالمنيوم", "aluminium", "aluminum"],
  S034: ["كابلات", "cables", "cable", "اسلاك", "wire", "wires"],
  S035: ["مكونات كهربائيه", "قواطع", "breakers", "مفاتيح كهربائيه"],
  S051: ["محطه تحليه", "desalination", "معالجه مياه", "water treatment"],
  S083: ["قطع غيار", "spare parts", "جنزير", "track shoe", "صيانه", "maintenance"],
  S084: ["اطفاء حريق", "اطفاء", "fire hose", "fire fighting", "خرطوم اطفاء"],
  S097: ["تعبئه", "تغليف", "packaging", "كرتون", "carton"],
  S099: ["حاويات الارشفه", "archive", "archiving", "مستلزمات مكتبيه", "office supplies"],
  S106: ["مضخه", "مضخات", "pump", "pumps", "صمام", "صمامات", "valve", "valves", "انابيب", "انبوب", "pipe", "pipes", "وصلات", "fittings", "fitting", "كوع", "اكواع",
    "elbow", "elbows", "مانع تسرب", "مانع التسرب", "seal", "seals", "حشوات", "gasket", "flange", "شفه", "وصلات دواره", "rotary joints", "طقم اصلاح"],
  S108: ["ادوات", "عدد", "tools", "الادوات اليدويه", "الادوات الكهربائيه", "hand tools", "power tools", "مسامير"],
  S115: ["رمل", "sand", "رمل شاطئ", "رمل الشاطئ", "beach sand", "رمل الكثبان", "dune sand"],
});

/* materials (criterion C2): the word says what the goods are made of */
export const MATERIALS = Object.freeze(["نايلون", "nylon", "بلاستيك", "plastic", "بولي ايثيلين", "polyethylene", "hdpe", "pe100", "pvc", "upvc", "بولي بروبيلين",
  "polypropylene", "اسفنج", "foam", "مطاط", "rubber", "خشب", "wood", "خيزران", "bamboo", "رقائقي", "plywood", "زجاج", "glass", "حديد", "صلب", "steel", "فولاذ",
  "ستانلس", "stainless", "المنيوم", "aluminium", "aluminum", "نحاس", "copper", "سيليكا", "silica", "رمل", "sand", "جير", "lime", "صخور", "rock", "ميكروسيليكا",
  "microsilica", "edta", "حديد الدكتايل", "ductile"]);

/* application words (criterion C5): the text says what the goods are for or where they go. What follows them is the application, and a
   sector named only there is listed as an application, never chosen as the request's sector */
export const APPLICATION = Object.freeze(["لاستخدامها في", "لاستخدامه في", "لاستخدامها", "لاستخدامه", "لاستخدام", "للاستخدام في", "for use in", "for use", "used for",
  "لصالح", "لمشروع", "لمبني", "لدعم", "لنادي", "لمنتجع", "لاربعه فنادق", "for the project", "ضمن البند", "لشبكه", "لخط"]);
export const APPLICATION_SECTORS = Object.freeze({ S051: ["مياه الشرب", "drinking water", "potable water", "شبكه مياه", "water network", "water supply", "امدادات المياه"],
  S028: ["الخرسانه", "concrete"], S091: ["فنادق", "فندق", "hotel", "hotels", "منتجع", "resort"] });
