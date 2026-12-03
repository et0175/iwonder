#!/usr/bin/env node
/**
 * Proposes an age group for every concept from its depth in the prerequisite
 * graph. Read-only: it changes nothing. The `ages:` field of every concept is
 * still the placeholder `5-7`; this is the draft to argue with before writing.
 *
 * Depth = the longest chain of prerequisites under a concept (roots are 0).
 * Depth is a proxy, not a verdict: it measures how much has to be understood
 * first, not how abstract the idea is. So two corrections are applied:
 *
 *   - a concept is never younger than any of its prerequisites;
 *   - concepts on the last layer before a cut-off are listed as borderline,
 *     because that is where the author's judgement matters most.
 *
 *   node tools/ages.mjs                  summary by topic
 *   node tools/ages.mjs --cut 2,4        depth cut-offs: ≤2 → 5-7, ≤4 → 8-10, rest 11-13
 *   node tools/ages.mjs --list 8-10      every concept proposed for one group
 *   node tools/ages.mjs --topic society  limit --list to one topic
 *   node tools/ages.mjs --borderline     only the concepts next to a cut-off
 */
import { listTopics, loadTopic } from "./lib/load.mjs";

const args = process.argv.slice(2);
const opt = (name, fallback = null) => {
  const i = args.indexOf(`--${name}`);
  return i < 0 ? fallback : args[i + 1] ?? true;
};
const [cutA, cutB] = String(opt("cut", "2,4")).split(",").map(Number);
const GROUPS = ["5-7", "8-10", "11-13"];
const groupOfDepth = (d) => (d <= cutA ? 0 : d <= cutB ? 1 : 2);

const all = [];
for (const t of listTopics()) for (const c of loadTopic(t).concepts) all.push(c);
const byId = new Map(all.map((c) => [c.id, c]));
const preOf = (c) => (c.preAll ?? c.pre ?? []).filter((p) => byId.has(p));

// depth; a cycle cannot hang it (the validator reports cycles separately)
const memo = new Map();
const depthOf = (id, stack = new Set()) => {
  if (memo.has(id)) return memo.get(id);
  if (stack.has(id)) return 0;
  stack.add(id);
  const ps = preOf(byId.get(id));
  const d = ps.length ? 1 + Math.max(...ps.map((p) => depthOf(p, stack))) : 0;
  stack.delete(id);
  memo.set(id, d);
  return d;
};

// group = by depth; then never younger than a prerequisite
const group = new Map();
for (const c of all) group.set(c.id, groupOfDepth(depthOf(c.id)));
let changed = true;
while (changed) {
  changed = false;
  for (const c of all) {
    const need = Math.max(0, ...preOf(c).map((p) => group.get(p)));
    if (need > group.get(c.id)) { group.set(c.id, need); changed = true; }
  }
}
const bump = (c) => group.get(c.id) > groupOfDepth(depthOf(c.id));
const borderline = (c) => {
  const d = depthOf(c.id);
  return d === cutA || d === cutB;   // the deepest layer of a group: most likely to belong to the next
};

const only = opt("list");
if (only && only !== true) {
  const g = GROUPS.indexOf(only);
  if (g < 0) { console.error(`--list takes one of ${GROUPS.join(", ")}`); process.exit(1); }
  const topic = opt("topic");
  const rows = all
    .filter((c) => group.get(c.id) === g && (!topic || c.topic === topic) && (!args.includes("--borderline") || borderline(c)))
    .sort((a, b) => a.topic.localeCompare(b.topic) || depthOf(a.id) - depthOf(b.id) || a.id.localeCompare(b.id));
  console.log(`${GROUPS[g]} — ${rows.length} concepts${topic ? ` in ${topic}` : ""}\n`);
  let last = null;
  for (const c of rows) {
    if (c.topic !== last) { last = c.topic; console.log(`── ${last}`); }
    console.log(`  d${depthOf(c.id)}${bump(c) ? "↑" : " "} ${c.id.padEnd(40)} ${c.ask ?? ""}`);
  }
  console.log(`\n↑ = pushed up because a prerequisite is in an older group`);
  process.exit(0);
}

if (args.includes("--borderline")) {
  const rows = all.filter(borderline)
    .sort((a, b) => depthOf(a.id) - depthOf(b.id) || a.topic.localeCompare(b.topic));
  console.log(`Concepts at depth ${cutA} or ${cutB}, the last layer before each cut-off — decide these by hand\n`);
  for (const c of rows)
    console.log(`  d${depthOf(c.id)} ${GROUPS[group.get(c.id)].padEnd(6)} ${c.topic.padEnd(14)} ${c.id.padEnd(38)} ${c.ask ?? ""}`);
  console.log(`\n${rows.length} borderline concepts`);
  process.exit(0);
}

// summary: topic × group
const topics = [...new Set(all.map((c) => c.topic))].sort();
console.log(`Proposed age groups — depth ≤${cutA} → 5-7, ≤${cutB} → 8-10, deeper → 11-13  (${all.length} concepts)\n`);
console.log(`${"topic".padEnd(16)}${GROUPS.map((g) => g.padStart(7)).join("")}${"total".padStart(7)}`);
const totals = [0, 0, 0];
for (const t of topics) {
  const n = [0, 0, 0];
  for (const c of all) if (c.topic === t) n[group.get(c.id)]++;
  n.forEach((v, i) => (totals[i] += v));
  console.log(`${t.padEnd(16)}${n.map((v) => String(v).padStart(7)).join("")}${String(n[0] + n[1] + n[2]).padStart(7)}`);
}
console.log(`${"all".padEnd(16)}${totals.map((v) => String(v).padStart(7)).join("")}${String(all.length).padStart(7)}`);

const pushed = all.filter(bump);
const edge = all.filter(borderline);
console.log(`\n${pushed.length} pushed up so as not to be younger than a prerequisite`);
console.log(`${edge.length} on the last layer before a cut-off  (node tools/ages.mjs --borderline)`);

// thin spots: a group a topic barely reaches
const thin = [];
for (const t of topics)
  for (let g = 0; g < 3; g++)
    if (!all.some((c) => c.topic === t && group.get(c.id) === g)) thin.push(`${t} has nothing for ${GROUPS[g]}`);
if (thin.length) console.log(`\nempty:\n  ${thin.join("\n  ")}`);
console.log(`\nList one group: node tools/ages.mjs --list 8-10 [--topic society]`);
