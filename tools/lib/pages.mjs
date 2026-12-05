/**
 * One function per kind of page. Each takes the loaded content (`db`, built in
 * tools/build.mjs) and returns a full HTML string.
 */
import { outline } from "./load.mjs";
import { esc, md, mdInline, json, url, page, LANGS, AGE_BANDS } from "./site.mjs";

const nameOf = (c) => c.name?.en ?? c.name ?? c.id;
const initial = (c) => esc(nameOf(c)[0] ?? "?");
const portrait = (c, cls = "portrait") =>
  c.imageUrl
    ? `<img class="${cls}" src="${c.imageUrl}" alt="${esc(nameOf(c))}" loading="lazy">`
    : `<div class="${cls} blank" aria-hidden="true">${initial(c)}</div>`;
const missing = (what) => `<div class="missing">${what}</div>`;
// Status is a rubber stamp, the way Ada marks her Question Book.
const TONE = { drafted: "pen", draft: "pen", edited: "pen", written: "ok", agreed: "ok", final: "ok" };
const DONE = new Set(["written", "agreed", "final"]);
const statusBadge = (s, flat = false) =>
  `<span class="stamp${TONE[s] ? " " + TONE[s] : ""}${flat ? " flat" : ""}">${DONE.has(s) ? "✓ " : ""}${esc(s)}</span>`;
const unknownStamp = '<span class="stamp red flat" title="No concept answers this yet">we don\'t know yet</span>';
const catLabel = (c) => `<span class="label"><b>${esc(c.catalogue)}</b>${esc(c.dom)}</span>`;
const conceptChip = (c) => `<a class="chip" href="${url.concept(c.topic, c.id)}">${esc(c.short)}</a>`;
const characterChip = (c) =>
  `<a class="chip${c.imageUrl ? " has-pic" : ""}" href="${url.character(c.id)}">${c.imageUrl ? `<img src="${c.imageUrl}" alt="">` : ""}${esc(nameOf(c))}</a>`;
const storyChip = (s, lang = "en") =>
  `<a class="chip" href="${url.story(s.id, lang)}">${esc(s.versions[lang]?.title ?? s.id)}</a>`;

/* ====================================================================== */
/* Hub                                                                     */
/* ====================================================================== */

export function hubPage(db) {
  const stories = db.stories;
  const translated = stories.filter((s) => Object.keys(LANGS).every((l) => s.versions[l])).length;
  const concepts = db.concepts;
  const byStatus = (st) => concepts.filter((c) => c.status === st).length;
  const questions = db.questions;

  const stats = [
    [db.characters.length, "Characters", `${db.characters.filter((c) => c.status === "agreed").length} agreed`, url.characters()],
    [concepts.length, "Concepts", `${byStatus("written")} written · ${byStatus("drafted")} drafted`, url.concepts()],
    [questions.length, "Questions", `${questions.filter((q) => q.kind === "opens" && !q.target).length} on the frontier`, url.questions()],
    [stories.length, "Stories", `${translated} in both languages`, url.stories()],
    [(db.chapters ?? []).length, "Chapters", `${(db.chapters ?? []).reduce((n, ch) => n + ch.steps.length, 0)} stories in order`, url.chains()],
  ].map(([n, label, small, href]) =>
    `<a class="stat" href="${href}"><b>${n}</b><span>${label}</span><small>${esc(small)}</small></a>`).join("");

  const topics = db.topics.map((t) => {
    const cs = t.concepts;
    const w = cs.filter((c) => c.status === "written").length, d = cs.filter((c) => c.status === "drafted").length;
    const onward = cs.flatMap((c) => c.opens);
    const inside = new Set(t.meta.domains ?? [t.meta.title]);
    const out = onward.filter((o) => !inside.has(o.domain)).length;
    return `<div class="card">
      <span class="tag">Topic · ages ${esc([].concat(t.meta.ages ?? "—").join(", "))} · ${esc(t.meta.status ?? "")}</span>
      <h3>${esc(t.meta.title)}</h3>
      <div class="bar" title="${w} written, ${d} drafted of ${cs.length}"><i class="w" style="width:${(100 * w) / cs.length}%"></i><i class="d" style="width:${(100 * d) / cs.length}%"></i></div>
      <div class="figs">
        <div class="fig"><b>${cs.length}</b><span>concepts</span></div>
        <div class="fig"><b>${t.maxL + 1}</b><span>layers</span></div>
        <div class="fig"><b>${cs.filter((c) => !c.pre.length).length}</b><span>roots</span></div>
        <div class="fig"><b>${out}/${onward.length}</b><span>doors out</span></div>
      </div>
      <div class="actions"><a class="go" href="${url.atlas(t.meta.topic)}">Open the graph <span aria-hidden="true">→</span></a><a class="go quiet" href="${url.concepts()}">Concept cards</a></div>
    </div>`;
  }).join("");

  const chains = db.chains.length
    ? `<div class="grid chains stagger">` + db.chains.map((ch) => {
        const problems = ch.outOfOrder.length + ch.missing.length;
        return `<a class="card chain" href="${url.chain(ch.id)}">
          <span class="head"><span class="tag">${ch.sets.length} sets · ${ch.steps.length} steps</span>${problems ? `<span class="stamp red flat">${problems} out of order</span>` : statusBadge(ch.status, true)}</span>
          <h3>${esc(ch.title)}</h3>
          <ol class="setlist">${ch.sets.map((st) => `<li><b>${String(st.n).padStart(2, "0")}</b><span class="t">${esc(st.title)}<i>${esc(st.setting)}</i></span><span class="tag">${st.steps.length} steps</span></li>`).join("")}</ol>
          <div class="foot"><span class="badge out">${esc(ch.topicsCrossed.join(" → "))}</span><span class="badge">${ch.open.length} doors left open</span></div>
        </a>`;
      }).join("") + `</div>`
    : '<div class="empty">No chains yet.</div>';

  const cast = db.characters.map((c) =>
    `<a href="${url.character(c.id)}">${portrait(c, "pic")}<span><b>${esc(nameOf(c))}</b>${c.tagline ? `<i>“${esc(c.tagline)}”</i>` : ""}</span></a>`).join("");

  return page({
    title: "I Wonder — blueprint",
    description: "The structure of the I Wonder books: characters, concepts, questions and stories.",
    active: "",
    atlasHref: db.atlasHref,
    body: `
<header class="mast big">
  <p class="eyebrow">Blueprint · a curiosity encyclopaedia for children</p>
  <h1>I <em>Wonder</em></h1>
  <p class="lede">A book organised by <b>what a child can already understand</b>, not by subject. Every article starts from something visible in the world and a question a child actually asks. It can only be told once the concepts underneath it are in place.</p>
  <div class="stats">${stats}</div>
</header>

<section class="block">
  <h2>The cast</h2>
  <p class="sub">Four ways of thinking, investigating together.</p>
  ${cast ? `<div class="cast-row stagger">${cast}</div>` : '<div class="empty">Nobody yet.</div>'}
</section>

<section class="block">
  <h2>Topics</h2>
  <p class="sub">Each topic is a prerequisite graph. Nothing can be told until the concepts to its left are in place.</p>
  <div class="grid topics stagger">${topics}</div>
</section>

<section class="block">
  <h2>Reading orders</h2>
  <p class="sub">A chain is one walk through the graph — the order a book actually meets its concepts in. Nothing may lean on what has not been met yet.</p>
  ${chains}
</section>

<section class="block">
  <h2>The five beats</h2>
  <p class="sub">Every article, always in this order.</p>
  <ol class="beats">
    <li><b>Concept</b><span>The idea the article is really about. A planning label — it never appears in the book.</span></li>
    <li><b>Phenomenon</b><span>Something the child can see for themselves, without equipment or permission.</span></li>
    <li><b>Question</b><span>How a child would actually put it. This is the article's title.</span></li>
    <li><b>Experiment</b><span>Ordinary objects, arranged so the honest answer becomes unavoidable.</span></li>
    <li><b>Next questions</b><span>The doors it opens. Most lead out of the topic entirely.</span></li>
  </ol>
</section>`,
  });
}

/* ====================================================================== */
/* Characters                                                              */
/* ====================================================================== */

export function charactersPage(db) {
  const cards = db.characters.map((c) => `
    <a class="card who" href="${url.character(c.id)}">
      ${portrait(c, "pic")}
      <h3>${esc(nameOf(c))}</h3>
      ${c.name?.uk ? `<span class="uk">${esc(c.name.uk)}</span>` : ""}
      ${c.tagline ? `<span class="tagline">“${esc(c.tagline)}”</span>` : ""}
      <p>${esc(c.one_line || c.archetype || c.role || "")}</p>
      <div class="foot">${statusBadge(c.status ?? "sketch")}</div>
    </a>`).join("");

  return page({
    title: "Characters — I Wonder",
    active: "characters",
    atlasHref: db.atlasHref,
    body: `
<header class="mast">
  <p class="eyebrow">The cast · ${db.characters.length} characters</p>
  <h1>Characters</h1>
  <p class="lede">Each one is a way of thinking. Open a card for their philosophy, what they do and never do, their weaknesses, relationships and how they talk at each age.</p>
  ${db.castImage ? `<img class="cast-hero" src="${db.castImage}" alt="The cast of I Wonder together">` : ""}
</header>
<section class="block"><div class="grid cast-grid stagger">${cards || '<div class="empty">Nobody yet.</div>'}</div></section>`,
  });
}

/**
 * The character screen always shows the same slots in the same order, whatever
 * the headings in the markdown file happen to be called. Each `##` section is
 * placed in the first slot whose pattern matches its heading; `### What X does`
 * / `### What X doesn't do` subsections are pulled out of their parent. Anything
 * unmatched lands in "Specific info", so nothing written is ever hidden.
 */
const SLOTS = [
  ["philosophy", "Philosophy · way of thinking", /philosophy/i],
  ["traits", "Core traits", /personality traits|core traits|^traits|skills|strengths/i],
  ["does", "What they do", /\bdoes$|core functions/i],
  ["doesnt", "What they don't do · constraints", /doesn.?t do|don.?t do|constraints|consistency rules|don.?t overuse/i],
  ["weak", "Weaknesses", /weakness|imperfection|flaw/i],
  ["rel", "Relationships", /relationship|character dynamics|related characters/i],
  ["patterns", "Dialogue patterns", /dialogue style|patterns|example interactions|dialogue principles/i],
  ["samples", "Dialogue samples by age", /sample dialogues|dialogue samples/i],
  ["humour", "Humour", /humou?r/i],
  ["info", "Specific info", null],
];
const SKIP = /in one (sentence|line)$/i;

function slotFor(title) {
  return (SLOTS.find(([, , re]) => re && re.test(title)) ?? SLOTS.at(-1))[0];
}

function characterSlots(c) {
  const filled = Object.fromEntries(SLOTS.map(([k]) => [k, []]));
  for (const s of outline(c.body)) {
    if (SKIP.test(s.title)) continue;
    // Pull "does / doesn't do" subsections out of their parent section.
    const moved = s.subs.filter((sub) => ["does", "doesnt"].includes(slotFor(sub.title)) && !/sample/i.test(s.title));
    moved.forEach((sub) => filled[slotFor(sub.title)].push({ from: sub.title, text: sub.text }));
    const keep = s.subs.filter((sub) => !moved.includes(sub));
    const text = moved.length
      ? [s.intro, ...keep.map((k) => `### ${k.title}\n${k.text}`)].filter(Boolean).join("\n\n")
      : s.text;
    if (!text.trim() || /^\*?to be developed/i.test(text.trim())) continue;
    filled[slotFor(s.title)].push({ from: s.title, text, subs: keep });
  }
  return filled;
}

function ageTabs(parts, idp) {
  // Collect "### Ages 5-7" subsections across every sample section.
  const bands = Object.fromEntries(AGE_BANDS.map((b) => [b, []]));
  const other = [];
  for (const p of parts) {
    const subs = outline("## x\n" + p.text)[0].subs;
    if (!subs.length) { other.push(p); continue; }
    for (const sub of subs) {
      const m = sub.title.match(/(\d+)\s*[-–]\s*(\d+)/);
      const band = m && `${m[1]}-${m[2]}`;
      if (band && bands[band]) bands[band].push(sub.text);
      else other.push({ from: sub.title, text: sub.text });
    }
  }
  const tabs = AGE_BANDS.map((b, i) =>
    `<button role="tab" id="${idp}-t${i}" aria-controls="${idp}-p${i}" aria-selected="${i === 0}">Ages ${b.replace("-", "–")}${bands[b].length ? "" : ' <span class="soon">empty</span>'}</button>`).join("");
  const panels = AGE_BANDS.map((b, i) =>
    `<div class="tabpanel prose" role="tabpanel" id="${idp}-p${i}" aria-labelledby="${idp}-t${i}"${i ? " hidden" : ""}>${
      bands[b].length ? bands[b].map(md).join("<hr>") : missing(`No dialogue sample for ages ${b} yet.`)}</div>`).join("");
  return `<div class="tabs" role="tablist">${tabs}</div>${panels}` +
    other.map((p) => `<div class="part"><div class="tag from">${esc(p.from)}</div><div class="prose">${md(p.text)}</div></div>`).join("");
}

export function characterPage(db, c) {
  const slots = characterSlots(c);
  const stories = db.stories.filter((s) => s.characters.includes(c.id));
  const facts = [
    ["Role", c.role], ["Archetype", c.archetype], ["Always asks", c.asks], ["Never", c.never],
    ["Appearance", c.appearance], ["Age", c.age], ["Hobby", c.hobby],
  ].filter(([, v]) => v).map(([k, v]) => `<div><dt class="tag">${k}</dt><dd>${mdInline(v)}</dd></div>`).join("");

  const toc = SLOTS.map(([k, label]) =>
    `<a href="#${k}"${slots[k].length ? "" : ' class="gap" title="Not written yet"'}>${esc(label.split(" · ")[0])}</a>`).join("");

  const body = SLOTS.map(([k, label], i) => {
    const parts = slots[k];
    let inner;
    if (!parts.length) inner = missing("Not written yet.");
    else if (k === "samples") inner = ageTabs(parts, "ages");
    else inner = parts.map((p) =>
      `<div class="part">${parts.length > 1 || !new RegExp(label.split(" ")[0], "i").test(p.from) ? `<div class="tag from">${esc(p.from)}</div>` : ""}<div class="prose">${md(p.text)}</div></div>`).join("");
    return `<section class="slot" id="${k}"><h2><span class="n">${String(i + 1).padStart(2, "0")}</span>${esc(label)}</h2>${inner}</section>`;
  }).join("");

  const others = db.characters.filter((o) => o.id !== c.id);

  return page({
    title: `${nameOf(c)} — I Wonder`,
    active: "characters",
    atlasHref: db.atlasHref,
    body: `
<header class="mast">
  <p class="eyebrow"><a href="${url.characters()}">Characters</a> · ${statusBadge(c.status ?? "sketch")}</p>
  <div class="char-head">
    ${portrait(c)}
    <div>
      <h1>${esc(nameOf(c))}${c.name?.uk ? ` <span class="uk">· ${esc(c.name.uk)}</span>` : ""}</h1>
      ${c.tagline ? `<p class="tagline">“${esc(c.tagline)}”</p>` : ""}
      ${c.one_line ? `<p class="lede">${esc(c.one_line)}</p>` : ""}
    </div>
  </div>
  ${facts ? `<dl class="facts">${facts}</dl>` : ""}
  <div class="relations">
    <div><span class="tag">Appears in</span><div class="chips">${stories.map((s) => storyChip(s)).join("") || '<span class="chip none">No stories yet</span>'}</div></div>
    <div><span class="tag">With</span><div class="chips">${others.map(characterChip).join("")}</div></div>
  </div>
</header>
<nav class="toc" aria-label="On this page">${toc}</nav>
${body}`,
    script: TABS_JS + TOC_JS,
  });
}

// Highlight the section you are reading in the sticky contents bar.
const TOC_JS = `
const links = [...document.querySelectorAll('.toc a')];
const slots = links.map(a => document.getElementById(a.hash.slice(1)));
const bar = document.querySelector('.toc');
let ticking = false;
function mark() {
  ticking = false;
  // the section whose heading has passed just under the sticky bars
  const line = bar.getBoundingClientRect().bottom + 24;
  let i = slots.findLastIndex(s => s.getBoundingClientRect().top <= line);
  if (innerHeight + scrollY >= document.documentElement.scrollHeight - 2) i = slots.length - 1;
  links.forEach((a, j) => a.classList.toggle('on', j === i));
  const on = links[i];
  if (on && (on.offsetLeft < bar.scrollLeft || on.offsetLeft + on.offsetWidth > bar.scrollLeft + bar.clientWidth))
    bar.scrollTo({ left: on.offsetLeft - 16, behavior: 'smooth' });
}
addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(mark); } }, { passive: true });
addEventListener('load', mark);
mark();`;

const TABS_JS = `
document.querySelectorAll('[role=tablist]').forEach(list => {
  const tabs = [...list.querySelectorAll('[role=tab]')];
  const show = t => tabs.forEach(x => { const on = x === t; x.setAttribute('aria-selected', on); document.getElementById(x.getAttribute('aria-controls')).hidden = !on; });
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => show(t));
    t.addEventListener('keydown', e => { const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (d) { const n = tabs[(i + d + tabs.length) % tabs.length]; n.focus(); show(n); } });
  });
});`;

/* ====================================================================== */
/* Concepts                                                                */
/* ====================================================================== */

export function conceptsPage(db) {
  const data = db.concepts.map((c) => ({
    id: c.id, cat: c.catalogue, topic: c.topic, topicTitle: c.topicTitle, title: c.short, q: c.ask, see: c.see,
    dom: c.dom, ages: c.ages, status: c.status, layer: c.layer, layerName: c.layerName,
    stories: db.storiesByConcept.get(c.id)?.length ?? 0, url: url.concept(c.topic, c.id),
  }));
  const opts = (xs) => xs.map((x) => `<option>${esc(x)}</option>`).join("");
  const domains = [...new Set(db.concepts.map((c) => c.dom))].sort();
  const statuses = ["mapped", "drafted", "written", "retired"];

  return page({
    title: "Concepts — I Wonder",
    active: "concepts",
    atlasHref: db.atlasHref,
    body: `
<header class="mast">
  <p class="eyebrow">Concepts · ${db.concepts.length} in ${db.topics.length} topic${db.topics.length === 1 ? "" : "s"}</p>
  <h1>Concepts</h1>
  <p class="lede">Each specimen is one idea, labelled with its catalogue number (<b>layer · position</b> in the graph) and shown as the question a child actually asks. Group them by <b>topic</b>, <b>domain</b> or <b>layer</b>.</p>
</header>
<div class="toolbar" role="search">
  <div class="seg" role="group" aria-label="Group by">
    <button data-g="topic" aria-pressed="true">Topic</button><button data-g="dom" aria-pressed="false">Domain</button><button data-g="layer" aria-pressed="false">Layer</button>
  </div>
  <label><span class="tag">Age</span><select id="f-age"><option value="">All</option>${opts(AGE_BANDS)}</select></label>
  <label><span class="tag">Domain</span><select id="f-dom"><option value="">All</option>${opts(domains)}</select></label>
  <label><span class="tag">Status</span><select id="f-status"><option value="">All</option>${opts(statuses)}</select></label>
  <label><span class="tag">Story</span><select id="f-story"><option value="">Any</option><option value="yes">Has a story</option><option value="no">No story yet</option></select></label>
  <input type="search" id="f-q" placeholder="Search questions, titles, ids…" aria-label="Search concepts">
  <span class="count" id="count"></span>
</div>
<div id="out"></div>`,
    script: `
const C = ${json(data)};
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"]/g, m => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[m]);
let group = 'topic';
const h = new URLSearchParams(location.hash.slice(1));
if (h.get('dom')) $('f-dom').value = h.get('dom');
if (h.get('group')) group = h.get('group');
const TONE = { drafted: 'pen', written: 'ok' };
function card(c) {
  return '<a class="spec" href="' + c.url + '"><span class="lab"><b>' + esc(c.cat) + '</b><span>' + esc(c.dom) + '</span></span>' +
    '<span class="body"><span class="q">' + esc(c.q || c.title) + '</span><p>' + esc(c.title) + '</p>' +
    '<span class="foot"><span class="' + (TONE[c.status] || '') + '">' + (c.status === 'written' ? '✓ ' : '') + c.status + '</span>' +
    (c.stories ? '<span class="pen">' + c.stories + ' stor' + (c.stories > 1 ? 'ies' : 'y') + '</span>' : '') +
    '<span>ages ' + esc(c.ages.join(', ')) + '</span></span></span></a>';
}
function render() {
  document.querySelectorAll('[data-g]').forEach(b => b.setAttribute('aria-pressed', b.dataset.g === group));
  const age = $('f-age').value, dom = $('f-dom').value, st = $('f-status').value, story = $('f-story').value;
  const q = $('f-q').value.trim().toLowerCase();
  const rows = C.filter(c => (!age || c.ages.includes(age)) && (!dom || c.dom === dom) && (!st || c.status === st) &&
    (!story || (story === 'yes') === (c.stories > 0)) &&
    (!q || (c.q + ' ' + c.title + ' ' + c.id + ' ' + c.see).toLowerCase().includes(q)));
  const key = c => group === 'topic' ? c.topicTitle : group === 'dom' ? c.dom : c.layer;
  const label = c => group === 'layer' ? 'Layer ' + c.layer + ' · ' + c.layerName : key(c);
  const groups = new Map();
  rows.slice().sort((a, b) => group === 'layer' ? a.layer - b.layer : String(key(a)).localeCompare(String(key(b))) || a.layer - b.layer)
    .forEach(c => { const k = key(c); if (!groups.has(k)) groups.set(k, { label: label(c), items: [] }); groups.get(k).items.push(c); });
  $('out').innerHTML = rows.length ? [...groups.values()].map(g =>
    '<section class="group"><div class="gh"><h2>' + esc(g.label) + '</h2><span class="tag">' + g.items.length + '</span></div><div class="cabinet">' +
    g.items.map(card).join('') + '</div></section>').join('') : '<div class="empty" style="margin-top:24px">Nothing matches these filters.</div>';
  $('count').textContent = rows.length + ' of ' + C.length;
}
document.querySelectorAll('[data-g]').forEach(b => b.addEventListener('click', () => { group = b.dataset.g; render(); }));
['f-age', 'f-dom', 'f-status', 'f-story', 'f-q'].forEach(id => $(id).addEventListener('input', render));
render();`,
  });
}

export function conceptPage(db, c) {
  const pre = c.pre.map((p) => db.conceptIn(c.topic, p)).filter(Boolean);
  const preExt = (c.preExt ?? []).map((r) => db.conceptById.get(r.id)).filter(Boolean);
  const kids = c.kids.map((k) => db.conceptIn(c.topic, k)).filter(Boolean)
    .concat((c.kidsExt ?? []).map((k) => db.conceptById.get(k)).filter(Boolean));
  const stories = db.storiesByConcept.get(c.id) ?? [];
  const inChains = db.chainsByConcept.get(c.id) ?? [];
  const opens = c.opens.map((o) => {
    const target = o.leadsTo && db.conceptById.get(o.leadsTo);
    return `<li><span>${target ? `<a href="${url.concept(target.topic, target.id)}">${esc(o.question)}</a>` : esc(o.question)}</span>
      <span class="end">${target ? "" : unknownStamp}<span class="badge${o.domain !== c.topicTitle ? " out" : ""}">${esc(o.domain)}</span></span></li>`;
  }).join("");
  const sec = (label, html) => `<div class="sec"><span class="tag">${label}</span>${html}</div>`;

  return page({
    title: `${c.short} — I Wonder`,
    active: "concepts",
    atlasHref: db.atlasHref,
    body: `
<header class="mast">
  <p class="eyebrow"><a href="${url.concepts()}">Concepts</a> ${catLabel(c)} <span>${esc(c.topicTitle)} · layer ${c.layer} · ${esc(c.layerName)}</span> ${statusBadge(c.status)}</p>
  <h1>${esc(c.short)}</h1>
  <p class="lede">${esc(c.name)}</p>
</header>
<div class="detail">
  <div>
    ${sec("What they can see", `<div class="prose">${md(c.see) || missing("Not written yet.")}</div>`)}
    ${sec("The question", c.ask ? `<p class="ask">${esc(c.ask)}</p>` : missing("Not written yet."))}
    ${sec("Short answer", c.answer ? `<div class="prose">${md(c.answer)}</div>` : missing("Not written yet. Add a <code>## Short answer</code> section."))}
    ${sec("The experiment", c.experiment ? `<div class="prose">${md(c.experiment)}</div>` : missing("Not written yet."))}
    ${sec("Memory hook", c.hook ? `<div class="prose">${md(c.hook)}</div>` : missing("Not written yet. Add a <code>## Memory hook</code> section."))}
    ${sec("Watch out", c.note ? `<div class="note prose">${md(c.note)}</div>` : missing("Nothing flagged yet."))}
    ${sec(`Next questions · ${c.opens.length}`, c.opens.length ? `<ul class="qlist">${opens}</ul>` : missing("No onward questions."))}
  </div>
  <aside>
    <div class="chips">${c.ages.map((a) => `<span class="badge">ages ${esc(a)}</span>`).join("")}<span class="badge">${esc(c.dom)}</span></div>
    <div><span class="tag">Stories</span><div class="chips">${stories.map((s) => storyChip(s)).join("") || '<span class="chip none">No story yet</span>'}</div></div>
    ${inChains.length ? `<div><span class="tag">Reading order</span><div class="chips">${inChains.map(({ chain, step }) => `<a class="chip" href="${url.chain(chain.id)}#s${step.n}">${esc(chain.title)} · step ${String(step.n).padStart(2, "0")}</a>`).join("")}</div></div>` : ""}
    <div><span class="tag">Needs first</span><div class="chips">${pre.map(conceptChip).join("") || '<span class="chip none">Nothing — a child already has this</span>'}</div></div>
    ${preExt.length ? `<div><span class="tag">Assumed known</span><div class="chips">${preExt.map(conceptChip).join("")}</div></div>` : ""}
    <div><span class="tag">Unlocks</span><div class="chips">${kids.map(conceptChip).join("") || '<span class="chip none">Nothing yet — on the frontier</span>'}</div></div>
    <div><span class="tag">Load-bearing</span><p>${c.descendants} concept${c.descendants === 1 ? "" : "s"} depend on this, directly or further down.</p></div>
    <div><span class="tag">id</span><code>${esc(c.id)}</code></div>
    <a class="go" href="${url.atlas(c.topic, c.id)}">Show in the graph <span aria-hidden="true">→</span></a>
  </aside>
</div>`,
  });
}

/* ====================================================================== */
/* Questions                                                               */
/* ====================================================================== */

export function questionsPage(db) {
  const data = db.questions.map((q) => ({
    q: q.question, see: q.see ?? "", kind: q.kind, dom: q.domain, topic: q.topicTitle, ages: q.ages,
    cat: (q.kind === "asks" ? q.target : q.from).catalogue,
    href: q.target ? url.concept(q.target.topic, q.target.id) : null,
    targetTitle: q.target?.short ?? null,
    from: q.kind === "opens" ? { title: q.from.short, href: url.concept(q.from.topic, q.from.id) } : null,
    stories: (q.target ? db.storiesByConcept.get(q.target.id) ?? [] : []).map((s) => ({ title: s.versions.en?.title ?? s.id, href: url.story(s.id) })),
  }));
  const domains = [...new Set(data.map((d) => d.dom))].sort();

  return page({
    title: "Questions — I Wonder",
    active: "questions",
    atlasHref: db.atlasHref,
    body: `
<header class="mast">
  <p class="eyebrow">Questions · ${data.length}</p>
  <h1>Questions</h1>
  <p class="lede">Every question in the book, catalogued by the concept it belongs to. <b>Asked</b> questions open a concept. <b>Onward</b> questions are the doors a concept opens; the ones no concept answers yet are stamped <b>we don't know yet</b>.</p>
</header>
<div class="toolbar" role="search">
  <div class="seg" role="group" aria-label="Kind">
    <button data-k="" aria-pressed="true">All</button><button data-k="asks" aria-pressed="false">Asked</button><button data-k="opens" aria-pressed="false">Onward</button><button data-k="frontier" aria-pressed="false">Don't know yet</button>
  </div>
  <label><span class="tag">Domain</span><select id="f-dom"><option value="">All</option>${domains.map((d) => `<option>${esc(d)}</option>`).join("")}</select></label>
  <label><span class="tag">Age</span><select id="f-age"><option value="">All</option>${AGE_BANDS.map((a) => `<option>${a}</option>`).join("")}</select></label>
  <input type="search" id="f-q" placeholder="Search questions…" aria-label="Search questions">
  <span class="count" id="count"></span>
</div>
<div id="out"></div>`,
    script: `
const Q = ${json(data)};
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"]/g, m => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[m]);
let kind = '';
function row(q) {
  const title = q.href ? '<a class="qq" href="' + q.href + '">' + esc(q.q) + '</a>' : '<span class="qq">' + esc(q.q) + '</span>';
  const meta = [];
  if (q.from) meta.push('from <a href="' + q.from.href + '">' + esc(q.from.title) + '</a>');
  if (q.kind === 'opens' && q.href && q.targetTitle) meta.push('→ answered by <a href="' + q.href + '">' + esc(q.targetTitle) + '</a>');
  q.stories.forEach(s => meta.push('→ story <a href="' + s.href + '">' + esc(s.title) + '</a>'));
  const state = (q.kind === 'asks' ? '<span>asked</span>' : '<span>onward</span>') +
    (q.kind === 'opens' && !q.href ? '<span class="stamp red flat">don\\'t know yet</span>' : '') +
    (q.stories.length ? '<span class="pen">story</span>' : '');
  return '<div class="qrow"><span class="cat">' + esc(q.cat) + '<small>' + (q.kind === 'asks' ? 'concept' : 'from') + '</small></span>' +
    '<div class="main">' + title + (q.see ? '<p class="see">' + esc(q.see) + '</p>' : '') +
    (meta.length ? '<div class="meta">' + meta.join(' · ') + '</div>' : '') + '</div>' +
    '<span class="state">' + state + '</span></div>';
}
function render() {
  document.querySelectorAll('[data-k]').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === kind));
  const dom = $('f-dom').value, age = $('f-age').value, s = $('f-q').value.trim().toLowerCase();
  const rows = Q.filter(q => (!kind || (kind === 'frontier' ? q.kind === 'opens' && !q.href : q.kind === kind)) &&
    (!dom || q.dom === dom) && (!age || q.ages.includes(age)) && (!s || (q.q + ' ' + q.see).toLowerCase().includes(s)));
  const groups = new Map();
  rows.slice().sort((a, b) => a.dom.localeCompare(b.dom)).forEach(q => { if (!groups.has(q.dom)) groups.set(q.dom, []); groups.get(q.dom).push(q); });
  $('out').innerHTML = rows.length ? [...groups].map(([d, qs]) =>
    '<section class="group"><div class="gh"><h2>' + esc(d) + '</h2><span class="tag">' + qs.length + '</span></div><div class="register">' + qs.map(row).join('') + '</div></section>').join('')
    : '<div class="empty" style="margin-top:24px">Nothing matches these filters.</div>';
  $('count').textContent = rows.length + ' of ' + Q.length;
}
document.querySelectorAll('[data-k]').forEach(b => b.addEventListener('click', () => { kind = b.dataset.k; render(); }));
['f-dom', 'f-age', 'f-q'].forEach(id => $(id).addEventListener('input', render));
render();`,
  });
}

/* ====================================================================== */
/* Stories                                                                 */
/* ====================================================================== */

export function storiesPage(db) {
  const data = db.stories.map((s) => {
    const cs = s.concepts.map((id) => db.conceptById.get(id)).filter(Boolean);
    return {
      id: s.id, href: url.story(s.id),
      chapter: s.chapterOf ? `${s.chapterOf.chapterNo ? stepNo(s.chapterOf.chapterNo) + " · " : ""}${s.chapterOf.title}` : "Not in a chapter",
      n: s.inChapter ?? 0,
      title: s.versions.en?.title ?? Object.values(s.versions)[0].title,
      uk: s.versions.uk?.title ?? null,
      langs: Object.keys(LANGS).map((l) => [l, !!s.versions[l]]),
      question: s.versions.en?.question || cs[0]?.ask || "",
      concepts: cs.map((c) => ({ title: c.short, href: url.concept(c.topic, c.id) })),
      concept: cs[0]?.short ?? "No concept",
      doms: [...new Set(cs.map((c) => c.dom).filter(Boolean))],
      ages: s.ages.length ? s.ages : ["no age"],
      who: s.characters.map((id) => db.charById.get(id)).filter(Boolean).map((c) => ({ name: nameOf(c), img: c.imageUrl })),
      status: s.versions.en?.status ?? "draft",
    };
  });

  return page({
    title: "Stories — I Wonder",
    active: "stories",
    atlasHref: db.atlasHref,
    body: `
<header class="mast">
  <p class="eyebrow">Stories · ${data.length}</p>
  <h1>Stories</h1>
  <p class="lede">The investigations, arranged by the question they start from, the concept they reveal, or the age they are written for. Each story has an English and a Ukrainian version.</p>
</header>
<div class="toolbar">
  <div class="seg" role="group" aria-label="Group by">
    <button data-g="chapter" aria-pressed="true">Chapter</button><button data-g="concept" aria-pressed="false">Concept</button><button data-g="question" aria-pressed="false">Question</button><button data-g="age" aria-pressed="false">Age</button><button data-g="order" aria-pressed="false">In order</button>
  </div>
  <label><span class="tag">Age</span><select id="f-age"><option value="">All</option>${AGE_BANDS.map((a) => `<option>${a}</option>`).join("")}</select></label>
  <label><span class="tag">Domain</span><select id="f-dom"><option value="">All</option>${[...new Set(data.flatMap((d) => d.doms))].sort().map((d) => `<option>${esc(d)}</option>`).join("")}</select></label>
  <span class="count" id="count">${data.length} stor${data.length === 1 ? "y" : "ies"}</span>
</div>
<div id="out"></div>`,
    script: `
const ALL = ${json(data)};
let S = ALL;
const esc = s => String(s ?? '').replace(/[&<>"]/g, m => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[m]);
let group = 'chapter';
function card(s) {
  return '<a class="card" href="' + s.href + '"><span class="tag">' + s.concepts.map(c => esc(c.title)).join(' · ') + '</span>' +
    '<h3>' + esc(s.title) + '</h3>' + (s.uk ? '<p>' + esc(s.uk) + '</p>' : '') +
    (s.question ? '<p><i>' + esc(s.question) + '</i></p>' : '') +
    '<div class="foot">' + s.langs.map(([l, ok]) => '<span class="badge ' + (ok ? 'have' : 'absent') + '">' + l + '</span>').join('') +
    '<span class="stamp flat ' + ({draft:'pen',edited:'pen',final:'ok'}[s.status] || '') + '">' + s.status + '</span>' +
    s.ages.map(a => '<span class="badge">' + esc(a) + '</span>').join('') + '</div></a>';
}
function render() {
  document.querySelectorAll('[data-g]').forEach(b => b.setAttribute('aria-pressed', b.dataset.g === group));
  const age = document.getElementById('f-age').value, dom = document.getElementById('f-dom').value;
  S = ALL.filter(s => (!age || s.ages.includes(age)) && (!dom || s.doms.includes(dom)));
  document.getElementById('count').textContent = S.length + ' of ' + ALL.length;
  const keys = s => group === 'chapter' ? [s.chapter] : group === 'concept' ? [s.concept] : group === 'question' ? [s.question || 'No question yet'] : group === 'age' ? s.ages : ['All stories'];
  const groups = new Map();
  S.forEach(s => keys(s).forEach(k => { if (!groups.has(k)) groups.set(k, []); groups.get(k).push(s); }));
  const order = [...groups.keys()]; if (group !== 'order') order.sort();
  if (group === 'chapter') groups.forEach(g => g.sort((a, b) => a.n - b.n));
  document.getElementById('out').innerHTML = S.length ? order.map(k =>
    '<section class="group"><div class="gh"><h2>' + esc(k) + '</h2><span class="tag">' + groups.get(k).length + '</span></div><div class="grid">' +
    groups.get(k).map(card).join('') + '</div></section>').join('') : '<div class="empty">' + (ALL.length ? 'Nothing matches these filters.' : 'No stories yet.') + '</div>';
}
document.querySelectorAll('[data-g]').forEach(b => b.addEventListener('click', () => { group = b.dataset.g; render(); }));
['f-age', 'f-dom'].forEach(id => document.getElementById(id).addEventListener('input', render));
render();`,
  });
}

export function storyPage(db, s, lang, i) {
  const v = s.versions[lang];
  const en = s.versions.en ?? v;
  const cs = s.concepts.map((id) => db.conceptById.get(id)).filter(Boolean);
  const who = s.characters.map((id) => db.charById.get(id)).filter(Boolean);
  const question = v.question || en.question;
  const hook = v.memoryHook || en.memoryHook;
  const bridge = v.bridge || en.bridge;
  const bridgeTo = s.bridgeTo && db.conceptById.get(s.bridgeTo);
  // Neighbours come from the chapter, so reordering a chapter reorders the
  // pager; a story outside any chapter falls back to the flat list.
  const prev = s.chapterOf ? s.prevInChapter : db.stories[i - 1];
  const next = s.chapterOf ? s.nextInChapter : db.stories[i + 1];
  const whole = s.chapterOf ? url.chapter(s.chapterOf.id, s.chapterOf.langs.includes(lang) ? lang : s.chapterOf.langs[0]) : null;

  const tabs = Object.entries(LANGS).map(([l, label]) =>
    s.versions[l]
      ? `<a href="${url.story(s.id, l)}" lang="${l}"${l === lang ? ' aria-current="page"' : ""}>${label}</a>`
      : `<span class="off" title="Not written yet">${label} <span class="soon">not yet</span></span>`).join("");
  const row = (k, html) => `<dt class="tag">${k}</dt><dd>${html}</dd>`;
  const none = (t) => `<span class="none">${t}</span>`;

  return page({
    title: `${v.title} — I Wonder`,
    active: "stories",
    atlasHref: db.atlasHref,
    body: `
<div class="reader">
<header class="mast">
  <p class="eyebrow">${s.chapterOf
    ? `<a href="${whole}">${esc(s.chapterOf.title)}</a> <span>· story ${stepNo(s.inChapter)} of ${s.chapterOf.prose.length} · ages ${esc(s.ages.join(", ") || "—")}</span>`
    : `<a href="${url.stories()}">Stories</a> <span>· ages ${esc(s.ages.join(", ") || "—")}</span>`} ${statusBadge(v.status)}</p>
  <h1 lang="${lang}">${esc(v.title)}</h1>
  <div class="tabs">${tabs}</div>
  <dl class="storymeta">
    ${row("Question", question
      ? `<i>${esc(question)}</i>`
      : s.askedAs ? `<i>${esc(s.askedAs)}</i> <span class="tag">from the chapter</span>`
      : cs[0]?.ask ? `<i>${esc(cs[0].ask)}</i> <span class="tag">from the concept</span>` : none("not set"))}
    ${row("Concept", cs.map(conceptChip).join(" ") || none("not linked"))}
    ${cs.length ? row("In the graph", `<div class="chips">${cs.map((c) => `<a class="chip" href="${url.atlas(c.topic, c.id)}" title="Open ${esc(c.topicTitle)} atlas at this concept">${esc(c.short)} ↗</a>`).join("")}</div>`) : ""}
    ${row("Characters", `<div class="chips">${who.map(characterChip).join("") || none("none listed")}</div>`)}
    ${row("Memory hook", hook ? esc(hook) : cs[0]?.hook ? `${esc(cs[0].hook)} <span class="tag">from the concept</span>` : none("not written yet"))}
    ${s.rulesBroken?.length ? row("Rules", s.rulesBroken.map((r) => `<span class="stamp red flat" title="${esc(r.what)}">${r.rule} broken</span>`).join(" ")) : ""}
    ${s.breaks?.length ? row("Known", s.breaks.map((b) => `<span class="stamp flat">${esc(b.rule)}</span> ${esc(b.why)}`).join("<br>")) : ""}
    ${row("Bridge", bridge ? (bridgeTo ? `<a href="${url.concept(bridgeTo.topic, bridgeTo.id)}">${esc(bridge)}</a>` : esc(bridge)) : none("not written yet"))}
  </dl>
</header>
<article class="story" lang="${lang}">${md(v.body)}</article>
${whole ? `<p class="sub" style="margin-top:22px">One of ${s.chapterOf.prose.length} stories in <a href="${whole}">${esc(s.chapterOf.title)}</a> — the chapter reads end to end there, in this order.</p>` : ""}
<nav class="pager">
  ${prev ? `<a href="${url.story(prev.id, prev.versions[lang] ? lang : prev.versions.en ? "en" : Object.keys(prev.versions)[0])}"><span class="tag">← Previous story</span>${esc((prev.versions[lang] ?? prev.versions.en ?? Object.values(prev.versions)[0]).title)}</a>` : ""}
  ${next ? `<a class="next" href="${url.story(next.id, next.versions[lang] ? lang : next.versions.en ? "en" : Object.keys(next.versions)[0])}"><span class="tag">Next story →</span>${esc((next.versions[lang] ?? next.versions.en ?? Object.values(next.versions)[0]).title)}</a>` : ""}
</nav>
</div>`,
  });
}

/* ====================================================================== */
/* A chapter, read end to end                                              */
/* ====================================================================== */

export function chapterPage(db, ch, lang) {
  const tabs = Object.entries(LANGS).map(([l, label]) =>
    ch.langs.includes(l)
      ? `<a href="${url.chapter(ch.id, l)}" lang="${l}"${l === lang ? ' aria-current="page"' : ""}>${label}</a>`
      : `<span class="off" title="Not written yet">${label} <span class="soon">not yet</span></span>`).join("");

  const toc = ch.prose.map((s) => {
    const v = s.versions[lang] ?? Object.values(s.versions)[0];
    return `<li><b>${stepNo(s.inChapter)}</b><span class="t"><a href="#${s.id}">${esc(v.title)}</a><i>${esc(s.concepts.map((id) => db.conceptById.get(id)?.short).filter(Boolean).join(" · "))}</i></span><span class="tag">${esc(v.status)}</span></li>`;
  }).join("");

  const sections = ch.prose.map((s) => {
    const v = s.versions[lang] ?? Object.values(s.versions)[0];
    const cs = s.concepts.map((id) => db.conceptById.get(id)).filter(Boolean);
    return `<section class="block story-part" id="${s.id}">
      <p class="eyebrow">${stepNo(s.inChapter)}${v.lang !== lang ? ` · <span class="tag">${esc(LANGS[v.lang] ?? v.lang)}</span>` : ""} · <a href="${url.story(s.id, v.lang)}">this story on its own →</a></p>
      <h2>${esc(v.title)}</h2>
      <div class="chips">${cs.map(conceptChip).join("")}${cs.map((c) => `<a class="chip" href="${url.atlas(c.topic, c.id)}" title="Open the graph here">${esc(c.short)} ↗</a>`).join("")}</div>
      <article class="story" lang="${v.lang}">${md(v.body)}</article>
    </section>`;
  }).join("");

  return page({
    title: `${ch.title} — I Wonder`,
    description: `${ch.title}, read end to end: ${ch.prose.length} stories.`,
    active: "stories",
    atlasHref: db.atlasHref,
    body: `
<div class="reader">
<header class="mast">
  <p class="eyebrow">${ch.chapterNo ? `Chapter ${ch.chapterNo}` : "Outside the book"} <span>· ${ch.prose.length} stor${ch.prose.length === 1 ? "y" : "ies"} · <a href="${url.chain(ch.id)}">the chapter's concepts →</a></span> ${statusBadge(ch.status)}</p>
  <h1>${esc(ch.title)}</h1>
  <div class="tabs">${tabs}</div>
  <p class="lede">The whole chapter, one story after another, in the order the concepts are met. Each story is its own file — this page only stitches them, so the order here is the chain's, and changing the chain changes this page.</p>
  <ol class="setlist">${toc}</ol>
  ${ch.untold.length ? `<p class="sub">${ch.untold.length} concept${ch.untold.length === 1 ? "" : "s"} in this chapter ${ch.untold.length === 1 ? "has" : "have"} no prose yet: ${ch.untold.map((st) => st.c ? conceptChip(st.c) : esc(st.concept)).join(" ")}</p>` : ""}
</header>
${sections}
<nav class="pager">
  <a href="${url.chain(ch.id)}"><span class="tag">← The chapter's concepts</span>${esc(ch.title)}</a>
  <a class="next" href="${ch.book ? url.book(ch.book.id) : url.chains()}"><span class="tag">The book →</span>${esc(ch.book?.title ?? "All chapters")}</a>
</nav>
</div>`,
  });
}

/* ====================================================================== */
/* Chains — the reading orders                                             */
/* ====================================================================== */

/** Step number as it is printed everywhere: two digits, tabular. */
const stepNo = (n) => String(n).padStart(2, "0");

/** Shared by the shelf, a book's own page and the flat list of all chapters. */
function chainDeck(db) {
  // Domains a chain touches (a concept's `dom`, not its topic folder): the filter
  // keeps a chain if any of its steps has the chosen domain.
  const domsOf = (ch) => [...new Set(ch.steps.map((st) => st.c?.dom).filter(Boolean))].sort();
  const allDoms = [...new Set(db.chains.flatMap(domsOf))].sort();
  const card = (ch) => {
    const problems = ch.outOfOrder.length + ch.missing.length;
    const total = ch.steps.length || 1;
    return `<a class="card chain" href="${url.chain(ch.id)}" data-ages="${esc(ch.ages.join("|"))}" data-doms="${esc(domsOf(ch).join("|"))}">
      <span class="head"><span class="tag">${ch.chapterNo ? `Chapter ${ch.chapterNo}` : "Not in a book"}${ch.ages.length ? ` · ages ${esc(ch.ages.join(", "))}` : ""}</span>${problems ? `<span class="stamp red flat">${problems} out of order</span>` : statusBadge(ch.status, true)}</span>
      <h3>${esc(ch.title)}</h3>
      <div class="bar" title="${ch.prose?.length ?? 0} written of ${ch.steps.length}"><i class="w" style="width:${(100 * (ch.prose?.length ?? 0)) / total}%"></i></div>
      <span class="tag barlab">${ch.prose?.length ?? 0} of ${ch.steps.length} written</span>
      <div class="figs">
        <div class="fig"><b>${ch.steps.length}</b><span>stories</span></div>
        <div class="fig"><b>${ch.sets.length}</b><span>sets</span></div>
        <div class="fig"><b>${ch.topicsCrossed.length}</b><span>topics</span></div>
        <div class="fig"><b>${ch.open.length}</b><span>doors left open</span></div>
      </div>
      <ol class="setlist">${ch.sets.map((s) => `<li><b>${stepNo(s.n)}</b><span class="t">${esc(s.title)}<i>${esc(s.setting)}</i></span><span class="tag">${s.steps.length} stories</span></li>`).join("")}</ol>
      <div class="foot"><span class="badge out">${esc(ch.topicsCrossed.join(" → "))}</span>${domsOf(ch).map((d) => `<span class="badge">${esc(d)}</span>`).join("")}</div>
    </a>`;
  };
  const bar = `<div class="toolbar" role="search">
  <label><span class="tag">Age</span><select id="f-age"><option value="">All</option>${AGE_BANDS.map((a) => `<option>${a}</option>`).join("")}</select></label>
  <label><span class="tag">Domain</span><select id="f-dom"><option value="">All</option>${allDoms.map((d) => `<option>${esc(d)}</option>`).join("")}</select></label>
  <span class="count" id="count"></span>
</div>`;
  const script = `
const $ = id => document.getElementById(id);
const cards = [...document.querySelectorAll('.card.chain')];
const h = new URLSearchParams(location.hash.slice(1));
if (h.get('age')) $('f-age').value = h.get('age');
if (h.get('dom')) $('f-dom').value = h.get('dom');
function render() {
  const age = $('f-age').value, dom = $('f-dom').value;
  let shown = 0;
  cards.forEach(c => {
    const ok = (!age || c.dataset.ages.split('|').includes(age)) && (!dom || c.dataset.doms.split('|').includes(dom));
    c.hidden = !ok; if (ok) shown++;
  });
  document.querySelectorAll('section.block').forEach(sec => {
    const own = sec.querySelectorAll('.card.chain');
    if (own.length) sec.hidden = ![...own].some(c => !c.hidden);
  });
  $('count').textContent = shown + ' of ' + cards.length + ' chapters';
}
['f-age', 'f-dom'].forEach(id => $(id).addEventListener('input', render));
render();`;
  return { card, domsOf, bar, script };
}

/** The shelf: one tile per book. */
export function booksPage(db) {
  const byId = new Map(db.chains.map((ch) => [ch.id, ch]));
  const books = (db.books ?? []).map((bk) => ({ bk, chs: bk.chapters.map((id) => byId.get(id)).filter(Boolean) }));
  const loose = db.chains.filter((ch) => !ch.chapterNo);

  const tile = ({ bk, chs }) => {
    const told = chs.reduce((n, c) => n + c.steps.length, 0) || 1;
    const written = chs.reduce((n, c) => n + (c.prose?.length ?? 0), 0);
    const [lo, hi] = bk.target?.length === 2 ? bk.target : [null, null];
    const topics = [...new Set(chs.flatMap((c) => c.topicsCrossed))];
    const open = chs.reduce((n, c) => n + c.open.length, 0);
    return `<a class="card book" href="${url.book(bk.id)}">
      <span class="head"><span class="tag">Book ${bk.n}${lo ? ` · aims at ${lo}–${hi}` : ""}</span>${written ? statusBadge(written === told ? "written" : "drafted", true) : '<span class="stamp flat">mapped</span>'}</span>
      <h3>${esc(bk.title)}</h3>
      <div class="bar" title="${written} written of ${told}"><i class="w" style="width:${(100 * written) / told}%"></i></div>
      <span class="tag barlab">${written} of ${told} stories written</span>
      <div class="figs">
        <div class="fig"><b>${chs.length}</b><span>chapters</span></div>
        <div class="fig"><b>${told}</b><span>stories</span></div>
        <div class="fig"><b>${topics.length}</b><span>topics</span></div>
        <div class="fig"><b>${open}</b><span>doors left open</span></div>
      </div>
      <ol class="setlist">${chs.map((ch, i) => `<li><b>${stepNo(i + 1)}</b><span class="t">${esc(ch.title)}<i>${esc(ch.when || ch.sets.map((s) => s.title).join(" · "))}</i></span><span class="tag">${ch.steps.length}</span></li>`).join("")}</ol>
      <div class="foot"><span class="badge out">${esc(topics.join(" → "))}</span></div>
    </a>`;
  };

  const planned = books.reduce((n, { chs }) => n + chs.reduce((m, c) => m + c.steps.length, 0), 0);
  const written = books.reduce((n, { chs }) => n + chs.reduce((m, c) => m + (c.prose?.length ?? 0), 0), 0);

  return page({
    title: "The books — I Wonder",
    description: "Every book on the shelf, in order.",
    active: "chains",
    atlasHref: db.atlasHref,
    body: `
<header class="mast">
  <p class="eyebrow">The shelf · ${books.length} book${books.length === 1 ? "" : "s"} · ${planned} stories planned</p>
  <h1>The books</h1>
  <p class="lede">A book is <b>an ordered list of chapters</b>; a chapter is one walk through the concept graph, held together by a setting rather than by subject; and one step of a chapter is <b>one story</b> — one question, one article. Each book may lean on everything the books before it taught, and on nothing that comes after. The order lives in <code>content/03 - chains/_book.yml</code> and nowhere else.</p>
  <div class="stats">
    <div class="stat"><b>${planned}</b><span>stories planned</span><small>across ${books.length} book${books.length === 1 ? "" : "s"}</small></div>
    <div class="stat"><b>${written}</b><span>written</span><small>${planned - written} still only mapped</small></div>
    <div class="stat"><b>${db.concepts.length - planned}</b><span>concepts outside</span><small>of ${db.concepts.length} in the graph · <code>npm run plan</code></small></div>
  </div>
</header>
<section class="block"><div class="grid chains stagger">${books.map(tile).join("") || '<div class="empty">No books yet. List chapters in <code>_book.yml</code>.</div>'}</div></section>
${loose.length ? `<section class="block">
  <h2>In no book</h2>
  <p class="sub">Chains that are not chapters: plans, pools, selections kept for reference. <a href="${url.chains()}">All chapters →</a></p>
  <ul class="qlist">${loose.map((ch) => `<li><span><a href="${url.chain(ch.id)}">${esc(ch.title)}</a></span><span class="end"><span class="badge">${ch.steps.length} steps</span></span></li>`).join("")}</ul>
</section>` : ""}`,
  });
}

/** One book: its chapters in order. */
export function bookPage(db, bk) {
  const { card, bar, script } = chainDeck(db);
  const byId = new Map(db.chains.map((ch) => [ch.id, ch]));
  const chs = bk.chapters.map((id) => byId.get(id)).filter(Boolean);
  const told = chs.reduce((n, c) => n + c.steps.length, 0);
  const written = chs.reduce((n, c) => n + (c.prose?.length ?? 0), 0);
  const [lo, hi] = bk.target?.length === 2 ? bk.target : [null, null];
  const order = chs.map((ch, i) =>
    `<li><b>${stepNo(i + 1)}</b><span class="t"><a href="${url.chain(ch.id)}">${esc(ch.title)}</a><i>${esc(ch.when || ch.sets.map((s) => s.title).join(" · "))}</i></span><span class="tag">${ch.steps.length} stories${ch.prose?.length ? ` · ${ch.prose.length} written` : ""}</span></li>`).join("");

  return page({
    title: `${bk.title} — I Wonder`,
    active: "chains",
    atlasHref: db.atlasHref,
    body: `
<header class="mast">
  <p class="eyebrow"><a href="${url.books()}">The books</a> <span>· book ${bk.n} · ${chs.length} chapters · ${told} stories${lo ? ` of ${lo}–${hi}` : ""}</span></p>
  <h1>${esc(bk.title)}</h1>
  <p class="lede">The chapters in the order they are read. A chapter may lean on everything before it — in this book and in the books before it — and on nothing that comes after. Run <code>npm run chain</code> for the same answer in the terminal.</p>
  <div class="stats">
    <div class="stat"><b>${told}</b><span>stories</span><small>${chs.length} chapters</small></div>
    <div class="stat"><b>${written}</b><span>written</span><small>${told - written} still only mapped</small></div>
    ${lo ? (told < lo
      ? `<div class="stat warn"><b>${lo - told}</b><span>short of ${lo}</span><small>the book aims at ${lo}–${hi}</small></div>`
      : `<div class="stat fine"><b>${told}</b><span>of ${lo}–${hi}</span><small>${told > hi ? "over the mark — worth splitting" : "within the mark"}</small></div>`) : ""}
  </div>
</header>
<section class="block"><h2>Reading order</h2><ol class="setlist">${order}</ol></section>
${bar}
<section class="block"><div class="grid chains stagger">${chs.map(card).join("")}</div></section>`,
    script,
  });
}

/** Every chapter there is, book or no book. */
export function chainsPage(db) {
  const { card, bar, script } = chainDeck(db);
  const inBooks = db.chains.filter((ch) => ch.chapterNo);
  const loose = db.chains.filter((ch) => !ch.chapterNo);
  return page({
    title: "All chapters — I Wonder",
    active: "chains",
    atlasHref: db.atlasHref,
    body: `
<header class="mast">
  <p class="eyebrow"><a href="${url.books()}">The books</a> <span>· ${db.chains.length} chains in all</span></p>
  <h1>All chapters</h1>
  <p class="lede">Every chain in the project, whether it belongs to a book or not. The books themselves are <a href="${url.books()}">one page back</a>.</p>
</header>
${bar}
<section class="block"><h2>In the books</h2><div class="grid chains stagger">${inBooks.map(card).join("")}</div></section>
${loose.length ? `<section class="block">
  <h2>In no book</h2>
  <p class="sub">Plans, pools and selections kept for reference. Nothing in a book may lean on them.</p>
  <div class="grid chains stagger">${loose.map(card).join("")}</div>
</section>` : ""}`,
    script,
  });
}

export function chainPage(db, ch) {
  const problems = ch.outOfOrder.length + ch.missing.length;

  const step = (st) => {
    const c = st.c;
    const bad = !c || st.unmet.length;
    const kindTag = st.kind === "delight"
      ? '<span class="badge story" title="Cuttable — nothing on the spine leans on it">✦ delight</span>'
      : st.kind === "seeded"
        ? `<span class="badge" title="Established without its mechanism">⊙ seeded${st.defers?.length ? " · defers " + st.defers.map((d) => esc(d.short)).join(", ") : ""}</span>`
        : "";
    const q = st.question || c?.ask || "";
    const title = c
      ? `<a class="cq" href="${url.concept(c.topic, c.id)}">${esc(q)}</a>`
      : `<span class="cq">${esc(q)}</span>`;
    const assumed = st.assumed?.length
      ? `<span class="rests"><span class="tag">from an earlier chapter</span>${st.assumed.map(conceptChip).join("")}</span>`
      : "";
    const rests = st.rests.length
      ? `<span class="rests"><span class="tag">rests on</span>${st.rests.map((r) => `<a href="#s${r.n}" title="${esc(r.c.short)}">${stepNo(r.n)}</a>`).join("")}</span>`
      : assumed
        ? ""
        : `<span class="rests"><span class="root">rests on nothing — a child already has this</span></span>`;
    const why = !c
      ? `<p class="broke">No concept with the id <code>${esc(st.concept)}</code> in any topic.</p>`
      : st.kind === "seeded"
        ? `<p class="rests"><span class="tag">deferred</span>${st.defers?.length ? st.defers.map((d) => `<b>${esc(d.short)}</b>`).join(", ") : "nothing named"} — established here, explained later.</p>`
      : st.unmet.length
        ? `<p class="broke">Needs ${st.unmet.map((u) => `<b>${esc(u.c.short)}</b>${u.later ? ` — comes later, at step ${stepNo(u.later)}` : " — never appears in this chain"}`).join("; ")}.</p>`
        : "";
    return `<div class="step${bad ? " bad" : ""}" id="s${st.n}">
      <span class="n"><b>${stepNo(st.n)}</b><small>story</small></span>
      <div class="main">
        ${title}
        ${c ? `<p class="teaches"><span class="tag">teaches</span><b>${esc(c.short)}</b><span>${esc(c.name)}</span></p>` : ""}
        ${c && c.ask && c.ask !== st.question ? `<p class="generic">The concept's own wording: <i>${esc(c.ask)}</i></p>` : ""}
        ${kindTag}
        ${c && st.kind !== "seeded" ? rests + assumed : ""}
        ${why}
      </div>
      <span class="end">${c ? `<span class="label"><b>${esc(c.catalogue)}</b>${esc(c.topicTitle)}</span>${statusBadge(c.status, true)}<a class="go quiet" href="${url.atlas(c.topic, c.id)}">In the graph <span aria-hidden="true">↗</span></a>` : '<span class="stamp red flat">no such concept</span>'}</span>
    </div>`;
  };

  const sets = ch.sets.map((s) => `
    <section class="set">
      <div class="sh">
        <span class="n">${stepNo(s.n)}</span>
        <div><h2>${esc(s.title)}</h2>${s.setting ? `<p class="setting">${esc(s.setting)}</p>` : ""}</div>
        <span class="tag">stories ${stepNo(s.steps[0]?.n ?? 0)}–${stepNo(s.steps[s.steps.length - 1]?.n ?? 0)}</span>
      </div>
      <div class="walk">${s.steps.map(step).join("")}</div>
    </section>`).join("");

  // Coverage per topic: how much of each graph this one walk uses. Topics it
  // never touches are shown too — that is the point of looking.
  const perTopic = db.topics
    .map((t) => ({ t, used: ch.steps.filter((st) => st.c?.topic === t.meta.topic).length }))
    .sort((a, b) => b.used - a.used || a.t.meta.title.localeCompare(b.t.meta.title))
    .map(({ t, used }) =>
      `<li${used ? "" : ' class="nil"'}><span>${esc(t.meta.title)}</span><b>${used}</b><small>of ${t.concepts.length}</small></li>`)
    .join("");

  const doors = ch.open.slice(0, 12).map((o) =>
    `<li><span><i>${esc(o.question)}</i></span><span class="end"><span class="badge${o.domain !== o.from.c?.topicTitle ? " out" : ""}">${esc(o.domain)}</span></span></li>`).join("");

  const notes = ch.outline.map((sec) => `
    <section class="block">
      <h2>${esc(sec.title)}</h2>
      <div class="prose">${md(sec.text)}</div>
    </section>`).join("");

  return page({
    title: `${ch.title} — I Wonder`,
    active: "chains",
    atlasHref: db.atlasHref,
    body: `
<header class="mast">
  <p class="eyebrow"><a href="${ch.book ? url.book(ch.book.id) : url.chains()}">${ch.book ? `${esc(ch.book.title)} · chapter ${ch.chapterNo}` : "In no book"}</a> <span>· ${ch.when ? `${esc(ch.when)} · ` : ""}${ch.sets.length} sets · ${ch.steps.length} stories · ${esc(ch.topicsCrossed.join(" → "))}</span> ${statusBadge(ch.status)}</p>
  <h1>${esc(ch.title)}</h1>
  <p class="lede">The order this chapter meets its concepts in. Each step is one story: the question as the child asks it <b>in that setting</b>, and the concept it teaches. <b>Rests on</b> names the earlier steps it leans on — nothing may lean forward.</p>
  ${ch.prose?.length ? `<p class="sub"><a href="${url.chapter(ch.id, ch.langs.includes("uk") ? "uk" : ch.langs[0])}">Read the chapter end to end →</a> ${ch.prose.length} of ${ch.steps.length} concepts have prose.</p>` : ""}
  ${ch.followsChains?.length ? `<p class="sub">Comes after ${ch.followsChains.map((fc) => `<a href="${url.chain(fc.id)}">${esc(fc.title)}</a>`).join(", ")} — ${ch.prior.size} concepts count as already met, and may be leaned on without being taught again.</p>` : ""}
  <div class="stats">
    <div class="stat"><b>${ch.steps.length}</b><span>stories</span><small>${ch.sets.length} sets</small></div>
    <div class="stat"><b>${ch.written}</b><span>written</span><small>${ch.drafted} drafted · ${ch.steps.length - ch.written - ch.drafted} mapped</small></div>
    <div class="stat"><b>${ch.open.length}</b><span>doors left open</span><small>asked, not answered here</small></div>
    <div class="stat"><b>${ch.withStories}</b><span>with prose</span><small>of ${ch.steps.length} stories</small></div>
    <div class="stat ${problems ? "warn" : "fine"}"><b>${problems}</b><span>out of order</span><small>${problems ? "a step leans forward" : "every step rests on what came before"}</small></div>
  </div>
</header>
${problems ? `<div class="alarm"><span class="stamp red">check the order</span><p>${problems} step${problems === 1 ? "" : "s"} ${problems === 1 ? "uses" : "use"} something the chain has not introduced yet. The rows are marked below. <code>npm run chain</code> fails until they are fixed.</p></div>` : ""}
${sets}
<section class="block">
  <h2>What this walk covers</h2>
  <p class="sub">One chain can only ever be a thread through the graph, not the whole of it. The topics at zero are the ones this book does not go near.</p>
  <ul class="coverage">${perTopic}</ul>
</section>
${ch.open.length ? `<section class="block">
  <h2>Doors it leaves open</h2>
  <p class="sub">Questions these ${ch.steps.length} concepts open and this chain does not answer — ${ch.open.length} of them. Where the next book starts.</p>
  <ul class="qlist">${doors}</ul>
  ${ch.open.length > 12 ? `<p class="sub" style="margin-top:12px">…and ${ch.open.length - 12} more. <a href="${url.questions()}">See every question →</a></p>` : ""}
</section>` : ""}
${notes}`,
  });
}

/* ====================================================================== */
/* The debt page — mechanisms a chain used before it explained them        */
/* ====================================================================== */

export function notebookPage(db) {
  const debts = db.debts ?? [];
  const owed = debts.filter((d) => !d.repaidBy);
  const paid = debts.filter((d) => d.repaidBy);
  const borrowers = [...new Set(debts.map((d) => d.borrowedBy.id))].length;

  const row = (d) => {
    const c = d.owed;
    const ch = d.borrowedBy;
    const st = d.atStep;
    // What has to be in place before this one can actually be explained.
    const needs = (c.preAll ?? []).map((id) => db.conceptById.get(id)).filter(Boolean);
    return `<div class="step${d.repaidBy ? "" : " bad"}">
      <span class="n"><b>${d.repaidBy ? "✓" : "⊙"}</b><small>${d.repaidBy ? "paid" : "owed"}</small></span>
      <div class="main">
        <a class="cq" href="${url.concept(c.topic, c.id)}">${esc(c.ask || c.short)}</a>
        <p class="teaches"><span class="tag">mechanism</span><b>${esc(c.short)}</b><span>${esc(c.name)}</span></p>
        <p class="rests"><span class="tag">borrowed by</span>
          <a class="chip" href="${url.chain(ch.id)}#s${st.n}">${esc(ch.title)} · step ${stepNo(st.n)}</a>
          <span class="generic">${esc(st.question || st.c?.ask || "")}</span></p>
        ${needs.length ? `<p class="rests"><span class="tag">needs first</span>${needs.map(conceptChip).join("")}</p>` : `<p class="rests"><span class="root">rests on nothing — it can be explained wherever it fits</span></p>`}
        ${d.repaidBy
          ? `<p class="rests"><span class="tag">explained in</span><a class="chip" href="${url.chain(d.repaidBy.ch.id)}#s${d.repaidBy.st.n}">${esc(d.repaidBy.ch.title)} · step ${stepNo(d.repaidBy.st.n)}</a></p>`
          : `<p class="broke">No chain explains this yet. Until one does, a child has been told that it is so and not why.</p>`}
      </div>
      <span class="end"><span class="label"><b>${esc(c.catalogue)}</b>${esc(c.topicTitle)}</span>${statusBadge(c.status, true)}</span>
    </div>`;
  };

  const section = (sigil, title, sub, list) => !list.length ? "" : `
    <section class="set">
      <div class="sh">
        <span class="n">${sigil}</span>
        <div><h2>${esc(title)}</h2><p class="setting">${esc(sub)}</p></div>
        <span class="tag">${list.length} entr${list.length === 1 ? "y" : "ies"}</span>
      </div>
      <div class="walk">${list.map(row).join("")}</div>
    </section>`;

  return page({
    title: "Borrowed mechanisms — I Wonder",
    description: "Every mechanism a story established before it explained it, and whether it has been paid back.",
    active: "notebook",
    atlasHref: db.atlasHref,
    body: `
<header class="mast">
  <p class="eyebrow">Debts · ${debts.length} deferral${debts.length === 1 ? "" : "s"} · ${owed.length} still owed</p>
  <h1>Borrowed mechanisms</h1>
  <p class="lede">A story is allowed to establish something it cannot yet explain: a child can feel that wet skin cools before meeting evaporation. The step is marked <b>⊙ seeded</b> in its chain and must name what it borrows — and the borrowing is written down here. This is the ledger: <b>a promise that the mechanism gets explained somewhere</b>, not a licence to skip it. Everything on this page is a thing a reader has been told is true without being shown why.</p>
  <p class="sub">This is the authors' bookkeeping, not Professor Ada's notebook. Hers, inside the stories, is a different thing: she collects questions she likes, and never crosses one out.</p>
  <div class="stats">
    <div class="stat"><b>${debts.length}</b><span>deferrals</span><small>across ${borrowers} chain${borrowers === 1 ? "" : "s"}</small></div>
    <div class="stat ${owed.length ? "warn" : "fine"}"><b>${owed.length}</b><span>still owed</span><small>${owed.length ? "no chain explains them" : "nothing outstanding"}</small></div>
    <div class="stat"><b>${paid.length}</b><span>paid back</span><small>explained in a chain</small></div>
  </div>
</header>
${owed.length ? `<div class="alarm"><span class="stamp red">${owed.length} owed</span><p>These are the first candidates for the next chain — not because they are the most important concepts, but because the reader is already carrying them. <code>npm run chain</code> prints the same ledger.</p></div>` : ""}
${section("⊙", "Still owed", "Established in a story, explained nowhere yet. The next book's shopping list.", owed)}
${section("✓", "Paid back", "Borrowed early, explained properly later.", paid)}
${debts.length ? "" : '<section class="block"><div class="empty">No chain defers anything yet. A step earns a line here by being marked <code>kind: seeded</code> with a <code>defers:</code> list.</div></section>'}
<section class="block">
  <h2>How a debt is made and paid</h2>
  <div class="prose">
    <p>A chain step is normally <b>spine</b>: it may not appear until every prerequisite has appeared before it. Two kinds of step bend that rule, in opposite directions.</p>
    <ul>
      <li><b>✦ delight</b> — cuttable. Nothing on the spine may lean on it. It is there for joy, and the book still stands if it is dropped.</li>
      <li><b>⊙ seeded</b> — load-bearing but unexplained. The <i>conclusion</i> is established and the <i>mechanism</i> is deferred, so the step must list what it borrows in <code>defers:</code>. It appears on this page until some chain reaches that concept as an ordinary step.</li>
    </ul>
    <p>A debt is repaid by any chain that meets the concept properly — not by mentioning it again. If nothing ever does, the encyclopaedia has quietly taught a child to accept an answer, which is the one thing it exists not to do.</p>
  </div>
</section>`,
  });
}
