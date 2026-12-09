#!/usr/bin/env node
/**
 * Generates the blueprint website into site/ from content/:
 *
 *   site/index.html                      the hub
 *   site/characters/[<id>/]index.html    cast cards and one screen per character
 *   site/concepts/[<topic>/<id>/]        concept cards and one page per concept
 *   site/atlas/<topic>.html              the interactive prerequisite graph
 *   site/questions/index.html            every question, asked and onward
 *   site/stories/<id>/[<lang>/]          story list and a reader per language
 *   site/chains/[<id>/]                  the reading orders, step by step
 *   site/data/<topic>.json               the graph as plain data
 *
 *   node tools/build.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { listTopics, loadTopic, graph, loadCharacters, loadStories, loadChains, loadBooks, readingOrder, CHARACTERS } from "./lib/load.mjs";
import { esc, url, nav } from "./lib/site.mjs";
import * as P from "./lib/pages.mjs";

const OUT = "site";
const TPL = fs.readFileSync("tools/templates/atlas.html", "utf8");

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(path.join(OUT, "atlas"), { recursive: true });
fs.mkdirSync(path.join(OUT, "data"), { recursive: true });
fs.mkdirSync(path.join(OUT, "assets", "characters"), { recursive: true });
fs.copyFileSync("tools/templates/site.css", path.join(OUT, "assets", "site.css"));

/**
 * Inline scripts are built by string concatenation, so a stray quote would ship
 * a page whose JavaScript never runs. Parse every one at build time instead.
 */
const checkScripts = (route, html) => {
  for (const [, code] of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) {
    try {
      new Function(code);
    } catch (e) {
      console.error(`\n  \u2717 ${route}: inline script does not parse \u2014 ${e.message}`);
      process.exitCode = 1;
    }
  }
};

/** Write `html` to site/<route>index.html (routes end in "/") or site/<route>. */
const write = (route, html) => {
  checkScripts(route, html);
  const file = path.join(OUT, route.endsWith("/") ? route + "index.html" : route);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, html);
};

/* ---------- load everything into one model ---------- */

const topics = listTopics().map((topic) => {
  const { meta, concepts } = loadTopic(topic);
  const g = graph(concepts);
  const layers = Array.from({ length: g.maxL + 1 }, (_, i) => meta.layers[i] ?? `Layer ${i}`);
  const descendants = (id) => {
    const seen = new Set(), stack = [...g.kids[id]];
    while (stack.length) { const x = stack.pop(); if (seen.has(x)) continue; seen.add(x); g.kids[x].forEach((y) => stack.push(y)); }
    return seen.size;
  };
  // Catalogue number, as the atlas already computes it: layer · position.
  // Prefixed with the topic so it stays unique across books: "SP · 1·05".
  const prefix = meta.code ?? meta.title.slice(0, 2).toUpperCase();
  concepts.forEach((c) => {
    c.catalogue = `${prefix} · ${c.cat}`;
    c.topicTitle = meta.title;
    c.layerName = layers[c.layer];
    c.kids = g.kids[c.id];
    c.descendants = descendants(c.id);
  });
  return { meta, concepts, g, layers, maxL: g.maxL };
});

const concepts = topics.flatMap((t) => t.concepts);
const conceptById = new Map();
concepts.forEach((c) => { if (!conceptById.has(c.id)) conceptById.set(c.id, c); });

const characters = loadCharacters();
for (const c of characters) {
  if (!c.image) continue;
  const src = path.join(c.dir, c.image);
  if (!fs.existsSync(src)) { console.warn(`  ! ${c.file}: image ${c.image} not found`); continue; }
  const name = c.id + path.extname(src);
  fs.copyFileSync(src, path.join(OUT, "assets", "characters", name));
  c.imageUrl = `/assets/characters/${name}`;
}
const castSrc = CHARACTERS && ["png", "jpg", "webp"].map((e) => path.join(CHARACTERS, "images", "cast." + e)).find(fs.existsSync);
if (castSrc) fs.copyFileSync(castSrc, path.join(OUT, "assets", "cast" + path.extname(castSrc)));

const stories = loadStories();
const storiesByConcept = new Map();
stories.forEach((s) => s.concepts.forEach((id) => {
  if (!storiesByConcept.has(id)) storiesByConcept.set(id, []);
  storiesByConcept.get(id).push(s);
}));

// Questions are never authored on their own: a concept's question, plus
// every onward question it opens.
const questions = concepts.flatMap((c) => [
  ...(c.ask ? [{ kind: "asks", question: c.ask, see: c.see, domain: c.dom, topicTitle: c.topicTitle, ages: c.ages, target: c }] : []),
  ...c.opens.map((o) => ({
    kind: "opens", question: o.question, domain: o.domain, topicTitle: c.topicTitle, ages: c.ages, from: c,
    target: o.leadsTo ? conceptById.get(o.leadsTo) ?? null : null,
  })),
]);

// A concept in another topic that depends on this one still counts as unlocked.
for (const c of concepts) c.kidsExt = [];
for (const c of concepts) for (const r of c.preExt ?? []) conceptById.get(r.id)?.kidsExt.push(c.id);

/* ---------- chains: the reading orders ---------- */

/**
 * A chain is a walk through the graph. Everything the site shows about one is
 * arithmetic on that walk, never authored: which earlier steps a step rests on,
 * which prerequisite is still missing when it is reached, and what the walk
 * leaves open. The rule is tools/chain.mjs's: a concept may not appear until
 * every prerequisite has appeared earlier in the same chain.
 */
const chains = loadChains();
// Chapters are sequential: everything an earlier chapter taught counts as met,
// so a chapter may rest on it without teaching it again. The order is the
// book's (content/03 - chains/_book.yml); `follows:` covers chains outside it.
const books = loadBooks();
const shelf = readingOrder(books);                       // every chapter, in order
const chapterAt = new Map(shelf.map((c, i) => [c.id, i]));
const bookOf = new Map(shelf.map((c) => [c.id, c.book]));
const chainById = new Map(chains.map((c) => [c.id, c]));
const sourcesOf = (ch) => [...new Set([
  ...(ch.follows ?? []),
  ...(chapterAt.has(ch.id) ? shelf.slice(0, chapterAt.get(ch.id)).map((c) => c.id) : []),
])];
const priorMemo = new Map();
const priorOf = (ch) => {
  if (priorMemo.has(ch.id)) return priorMemo.get(ch.id);
  priorMemo.set(ch.id, new Set()); // stands in while we recurse
  const out = new Set();
  for (const id of sourcesOf(ch)) {
    const prev = chainById.get(id);
    if (!prev) continue;
    for (const p of priorOf(prev)) out.add(p);
    for (const s of prev.sets) for (const st of s.steps) out.add(st.concept);
  }
  priorMemo.set(ch.id, out);
  return out;
};
for (const ch of chains) {
  ch.prior = priorOf(ch);
  ch.book = bookOf.get(ch.id) ?? null;
  ch.chapterNo = ch.book ? ch.book.chapters.indexOf(ch.id) + 1 : null;
  ch.followsChains = sourcesOf(ch).map((id) => chainById.get(id)).filter(Boolean);
  // Step numbers are chain-wide and 1-based, so a step can name an earlier one.
  let n = 0;
  const at = new Map(); // concept id -> step number
  ch.sets.forEach((s, i) => { s.n = i + 1; s.steps.forEach((st) => { st.n = ++n; at.set(st.concept, st.n); }); });

  const seen = new Set(ch.prior);
  ch.steps = [];
  for (const s of ch.sets) {
    for (const st of s.steps) {
      st.c = conceptById.get(st.concept) ?? null;
      // Prerequisites that exist in the graph at all; a dangling one is the
      // validator's problem, not the chain's.
      const pre = (st.c?.preAll ?? []).filter((p) => conceptById.has(p));
      st.rests = pre.filter((p) => seen.has(p) && at.has(p))
        .map((p) => ({ n: at.get(p), c: conceptById.get(p) }))
        .sort((a, b) => a.n - b.n);
      // met before this chapter opened, in one the reader has already walked
      st.assumed = pre.filter((p) => !at.has(p) && ch.prior.has(p))
        .map((p) => conceptById.get(p)).filter(Boolean);
      // A `seeded` step establishes a conclusion without its mechanism, so its
      // prerequisites are deliberately not met. That is a deferral, not a fault.
      st.unmet = st.kind === "seeded" ? [] : pre.filter((p) => !seen.has(p))
        .map((p) => ({ later: at.get(p) ?? null, c: conceptById.get(p) }));
      st.defers = [].concat(st.defers ?? []).map((d) => conceptById.get(d)).filter(Boolean);
      seen.add(st.concept);
      ch.steps.push(st);
    }
  }

  const used = new Set(ch.steps.map((st) => st.concept));
  ch.missing = ch.steps.filter((st) => !st.c);
  ch.outOfOrder = ch.steps.filter((st) => st.c && st.unmet.length);
  ch.alreadyMet = ch.steps.filter((st) => ch.prior.has(st.concept));
  ch.seeded = ch.steps.filter((st) => st.kind === "seeded");
  ch.topicsCrossed = [...new Set(ch.steps.map((st) => st.c?.topicTitle).filter(Boolean))];
  ch.written = ch.steps.filter((st) => st.c?.status === "written").length;
  ch.drafted = ch.steps.filter((st) => st.c?.status === "drafted").length;
  // Doors the walk opens and does not walk through — where the next book starts.
  ch.open = ch.steps.flatMap((st) => (st.c?.opens ?? [])
    .filter((o) => !o.leadsTo || !used.has(o.leadsTo))
    .map((o) => ({ ...o, from: st })));
  ch.withStories = ch.steps.filter((st) => storiesByConcept.has(st.concept)).length;

  // The prose. One story per file; the chapter is the reading unit, so the
  // order is the chain's, not the filenames' — a story sits where the first
  // concept it teaches sits. Filename numbers are for the file browser only,
  // and the build says so out loud when the two disagree.
  const pos = new Map(ch.steps.map((st, i) => [st.concept, i]));
  const rank = (s) => Math.min(...s.concepts.map((c) => pos.has(c) ? pos.get(c) : Infinity));
  ch.prose = stories.filter((s) => s.chapter === ch.id)
    .sort((a, b) => rank(a) - rank(b) || a.order.localeCompare(b.order));
  ch.prose.forEach((s, i) => {
    s.chapterOf = ch;
    s.inChapter = i + 1;
    s.prevInChapter = ch.prose[i - 1] ?? null;
    s.nextInChapter = ch.prose[i + 1] ?? null;
    s.orphan = s.concepts.every((c) => !pos.has(c));
    // The question as the chapter asks it, which beats the concept's generic one.
    // every question the chapter asks at this story's concepts, best match first
    s.askedAt = s.concepts.map((c) => ch.steps.find((st) => st.concept === c)?.question).filter(Boolean);
    s.askedAs = s.askedAt[0] ?? "";
    if (!s.characters.length) s.characters = ch.characters ?? [];
    if (!s.ages.length) s.ages = ch.ages ?? [];
  });
  // docs/STORY-RULES.md — the checkable part. R1: the title is the question the
  // chapter asks at that step. R10: past ~700 words, look for where the story
  // already answered itself. A story may own up to either in `breaks:`.
  for (const s of ch.prose) {
    const v = s.versions.uk ?? Object.values(s.versions)[0];
    const owned = new Set(s.breaks.map((b) => b.rule));
    s.rulesBroken = [];
    // R1 compares meaning, not spelling: case, apostrophes, the у/в
    // alternation and a trailing clause the title leaves off are all fine.
    const norm = (t) => t.toLowerCase().replace(/['\u2019\u02bc]/g, "'")
      .replace(/[?!.,—–-]+\s*$/, "").replace(/\s+/g, " ")
      .replace(/(^|\s)у(?=[бвгджзклмнпрстфхцчшщ])/g, "$1в").trim();
    const same = (a, b) => a === b || a.startsWith(b) || b.startsWith(a);
    if (v && s.askedAt.length && !s.askedAt.some((q) => same(norm(v.title), norm(q))) && !owned.has("R1"))
      s.rulesBroken.push({ rule: "R1", what: `назва «${v.title}» ≠ питання сходинки «${s.askedAt.join("» / «")}»` });
    const words = v ? v.body.split(/\s+/).filter(Boolean).length : 0;
    s.words = words;
    if (words > 700 && !owned.has("R10"))
      s.rulesBroken.push({ rule: "R10", what: `${words} слів — пошукай, де історія вже відповіла` });
  }
  ch.langs = [...new Set(ch.prose.flatMap((s) => Object.keys(s.versions)))];
  ch.toldConcepts = new Set(ch.prose.flatMap((s) => s.concepts));
  ch.untold = ch.steps.filter((st) => !ch.toldConcepts.has(st.concept));
  const byFile = ch.prose.slice().sort((a, b) => a.order.localeCompare(b.order));
  ch.fileOrderDiffers = byFile.some((s, i) => s !== ch.prose[i]);
}

const chainsByConcept = new Map();
chains.forEach((ch) => ch.steps.forEach((st) => {
  if (!chainsByConcept.has(st.concept)) chainsByConcept.set(st.concept, []);
  chainsByConcept.get(st.concept).push({ chain: ch, step: st });
}));

const db = {
  topics, concepts, conceptById, characters, stories, storiesByConcept, questions,
  chains, chainsByConcept, books, book: books[0] ?? null,
  // a book is an ordered list of chapters; a chain in no book is a plan
  chapters: shelf.map((c) => chainById.get(c.id)).filter(Boolean),
  charById: new Map(characters.map((c) => [c.id, c])),
  conceptIn: (topic, id) => topics.find((t) => t.meta.topic === topic)?.g.byId[id],
  castImage: castSrc ? "/assets/cast" + path.extname(castSrc) : null,
  atlasHref: topics.length ? url.atlas(topics[0].meta.topic) : "/",
};

/* ---------- atlas: one interactive graph per topic ---------- */

const NAV_CSS = fs.readFileSync("tools/templates/site.css", "utf8").match(/\/\* -+ top navigation[\s\S]*?(?=\/\* -+ page heads)/)[0];

for (const t of topics) {
  const { meta, concepts: cs, g, layers } = t;
  // Where each concept stands in the books: the chapter steps that plan it, and
  // the stories already written for it. The atlas colours its nodes by this and
  // offers the same "Reading order" jump as the concept page.
  const data = cs.map((c) => ({
    id: c.id, dom: c.dom, short: c.short, name: c.name,
    see: c.see, ask: c.ask, pre: c.pre, next: c.next,
    ...(c.note ? { note: c.note } : {}),
    ord: (chainsByConcept.get(c.id) ?? []).map(({ chain, step }) => ({
      t: chain.title, n: step.n, href: url.chain(chain.id) + "#s" + step.n,
    })),
    told: (storiesByConcept.get(c.id) ?? []).map((st) => {
      const v = st.versions.en ?? st.versions[Object.keys(st.versions)[0]];
      return { t: v?.title ?? st.id, href: url.story(st.id, st.versions.en ? "en" : Object.keys(st.versions)[0]) };
    }),
  }));
  // Open on the concept the rest of the graph leans on most. Override with `start:`.
  const start = meta.start ?? cs.slice().sort((a, b) => b.descendants - a.descendants || a.layer - b.layer)[0].id;
  const deck =
    meta.deck ??
    `${cs.length} concepts for the ${meta.title} branch, arranged by what has to be understood <b>first</b>. Each one is named by its idea, not its title — the child meets it as something they can see, and a question they already want to ask. Columns are prerequisite depth: nothing in a column can be attempted until its lines to the left are in place.`;

  const html = TPL
    .replaceAll("__TITLE__", esc(`${meta.title} — I Wonder`))
    .replaceAll("__EYEBROW__", esc(`I Wonder · concept atlas · ${meta.title.toLowerCase()} · ages ${meta.ages ?? "—"}`))
    .replaceAll("__H1__", esc(meta.title + " Atlas"))
    .replaceAll("__DECK__", deck)
    .replaceAll("__DECKPLAIN__", esc(deck.replace(/<[^>]+>/g, "")))
    .replaceAll("__DATA__", JSON.stringify(data))
    .replaceAll("__LAYERS__", JSON.stringify(layers))
    .replaceAll("__START__", JSON.stringify(start))
    .replaceAll("__TOPIC__", JSON.stringify(meta.topic))
    .replace("</style>", NAV_CSS + ".topnav{position:relative}.topnav .in{max-width:1560px}\n</style>")
    .replace("<body>", "<body>\n" + nav("atlas", db.atlasHref));

  write(`atlas/${meta.topic}.html`, html);
  fs.writeFileSync(path.join(OUT, "data", `${meta.topic}.json`), JSON.stringify({ meta, concepts: data }, null, 2));
}

/* ---------- pages ---------- */

write("/", P.hubPage(db));
write("characters/", P.charactersPage(db));
characters.forEach((c) => write(`characters/${c.id}/`, P.characterPage(db, c)));
write("concepts/", P.conceptsPage(db));
concepts.forEach((c) => write(`concepts/${c.topic}/${c.id}/`, P.conceptPage(db, c)));
write("questions/", P.questionsPage(db));
write("stories/", P.storiesPage(db));
stories.forEach((s, i) => {
  for (const lang of Object.keys(s.versions)) write(url.story(s.id, lang), P.storyPage(db, s, lang, i));
  // a story with no English version still needs a page at its plain URL
  if (!s.versions.en) write(url.story(s.id), P.storyPage(db, s, Object.keys(s.versions)[0], i));
});
// A chapter read end to end: the same story files, stitched in the chain's order.
chains.filter((ch) => ch.prose.length).forEach((ch) => {
  for (const lang of ch.langs) write(url.chapter(ch.id, lang), P.chapterPage(db, ch, lang));
  if (!ch.langs.includes("en")) write(url.chapter(ch.id), P.chapterPage(db, ch, ch.langs[0]));
});
// The debt page: every mechanism a chain established without explaining.
// A concept explained by any chain (a step that is not itself seeded) repays it.
{
  const explained = new Map();
  for (const ch of chains) for (const st of ch.steps)
    if (st.kind !== "seeded" && st.c && !explained.has(st.concept)) explained.set(st.concept, { ch, st });
  db.debts = chains.flatMap((ch) =>
    ch.steps.filter((st) => st.kind === "seeded").flatMap((st) =>
      (st.defers ?? []).map((owed) => ({
        owed,
        borrowedBy: ch,
        atStep: st,
        repaidBy: explained.get(owed.id) ?? null,
      }))));
  db.debts.sort((a, b) => (a.repaidBy ? 1 : 0) - (b.repaidBy ? 1 : 0) || a.owed.short.localeCompare(b.owed.short));
}
write("notebook/", P.notebookPage(db));
write("books/", P.booksPage(db));
books.forEach((bk) => write(url.book(bk.id), P.bookPage(db, bk)));
write("chains/", P.chainsPage(db));
chains.forEach((ch) => write(`chains/${ch.id}/`, P.chainPage(db, ch)));

console.log(`built ${OUT}/`);
topics.forEach((t) => console.log(`  ${t.meta.title.padEnd(14)} ${String(t.concepts.length).padStart(3)} concepts, ${t.maxL + 1} layers → atlas/${t.meta.topic}.html`));
console.log(`  ${characters.length} characters · ${concepts.length} concept pages · ${questions.length} questions · ${stories.length} stories`);
chains.filter((ch) => ch.prose.length).forEach((ch) => {
  console.log(`  ${ch.title.padEnd(14)} ${String(ch.prose.length).padStart(3)} stories written, ${ch.untold.length} concepts with no prose yet → chapters/${ch.id}/`);
  if (ch.fileOrderDiffers) console.log(`    ! file numbering disagrees with the chain order; the chain wins`);
  ch.prose.filter((s) => s.orphan).forEach((s) => console.log(`    ! "${s.id}" teaches nothing this chapter lists`));
  ch.prose.forEach((s) => s.rulesBroken.forEach((r) => console.log(`    ! ${r.rule} "${s.id}": ${r.what}`)));
  ch.prose.forEach((s) => s.breaks.forEach((b) => console.log(`    \u00b7 ${b.rule} "${s.id}" \u2014 ${b.why || "known"}`)));
});
chains.forEach((ch) => console.log(`  ${ch.title.padEnd(14)} ${String(ch.steps.length).padStart(3)} steps in ${ch.sets.length} sets, ${ch.topicsCrossed.length} topics` + ((ch.outOfOrder.length + ch.missing.length) ? ` \u2014 \u2717 ${ch.outOfOrder.length + ch.missing.length} out of order` : "") + ` \u2192 chains/${ch.id}/`));
