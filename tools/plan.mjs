#!/usr/bin/env node
/**
 * What is left to write, and how many books it is.
 *
 * Takes everything the book's chapters already teach as known, and asks of the
 * rest of the graph: how much is left, in which topics, how much of it could be
 * told right now (every prerequisite already met), and which untold concepts
 * carry the most behind them. That last list is the one that decides the order
 * of the books — a concept with seventy descendants is a door, not a story.
 *
 *   node tools/plan.mjs
 */
import { listTopics, loadTopic, loadChains, loadBooks, readingOrder } from "./lib/load.mjs";
const topics = listTopics().map(loadTopic);
const all = topics.flatMap(t => t.concepts);
const byId = new Map(all.map(c => [c.id, c]));
const books = loadBooks();
const chains = loadChains();
const inBooks = new Set(readingOrder(books).map(c => c.id));
const told = new Set(chains.filter(c => inBooks.has(c.id)).flatMap(c => c.sets.flatMap(s => s.steps.map(st => st.concept))));

const is57 = c => [].concat(c.ages ?? []).map(String).some(a => a.includes("5-7"));
const pre = c => (c.preAll ?? c.pre ?? []).filter(p => byId.has(p));

const band = all.filter(is57);
console.log(`concepts: ${all.length} total · ${band.length} at ages 5-7 · told so far ${told.size} in ${books.length} book(s)`);
const rest = band.filter(c => !told.has(c.id));
console.log(`left at 5-7: ${rest.length}  → ${Math.ceil(rest.length/80)} more books at ~80 stories\n`);

const perTopic = {};
for (const c of rest) (perTopic[c.topic] ??= []).push(c);
// descendants inside the 5-7 band, among the untold
const kids = new Map(band.map(c => [c.id, []]));
for (const c of band) for (const p of pre(c)) if (kids.has(p)) kids.get(p).push(c.id);
const desc = (id) => { const s=new Set(), st=[...(kids.get(id)??[])];
  while (st.length) { const x=st.pop(); if (s.has(x)) continue; s.add(x); (kids.get(x)??[]).forEach(y=>st.push(y)); } return s.size; };

console.log("what is left, by topic");
for (const [t, cs] of Object.entries(perTopic).sort((a,b)=>b[1].length-a[1].length)) {
  const free = cs.filter(c => pre(c).every(p => told.has(p)));
  const top = cs.map(c=>[c.short ?? c.name, desc(c.id)]).sort((a,b)=>b[1]-a[1]).slice(0,4);
  console.log(`  ${t.padEnd(15)} ${String(cs.length).padStart(3)} left · ${String(free.length).padStart(3)} tellable right now`);
  console.log(`      load-bearing: ${top.map(([n,d])=>`${d} ${n}`).join(" | ")}`);
}
const freeAll = rest.filter(c => pre(c).every(p => told.has(p)));
console.log(`\ntellable right now, all topics: ${freeAll.length}`);
const roots = rest.filter(c => pre(c).length === 0);
console.log(`roots still untold (need nothing at all): ${roots.length}`);
