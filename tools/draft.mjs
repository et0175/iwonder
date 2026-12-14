/**
 * npm run draft <chapter-id>
 *
 * Збирає всі написані історії глави в один .docx у `drafts/`, щоб їх можна
 * було читати й правити у Word (або будь-чому, що відкриває .docx), а потім
 * повернути назад одним `npm run take`.
 *
 * Заголовок першого рівня — назва історії. Саме за ними `take` розкладає
 * текст назад по файлах, тому заголовки можна перейменовувати, але не можна
 * міняти місцями чи видаляти.
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { loadStories, loadChains } from "./lib/load.mjs";

const id = process.argv[2];
if (!id) {
  console.error("вкажи главу: npm run draft -- <chapter-id>");
  process.exit(1);
}
const chain = loadChains().find((c) => c.id === id);
if (!chain) {
  console.error(`немає такої глави: ${id}`);
  process.exit(1);
}
const stories = loadStories()
  .filter((s) => s.chapter === id)
  .sort((a, b) => a.files[0].file.localeCompare(b.files[0].file, "uk"));

const lang = "uk";
const parts = [
  `% ${chain.title}`,
  "",
  `*Глава «${chain.title}» · ${chain.when ?? ""} · вивантажено ${new Date().toISOString().slice(0, 10)}.*`,
  "",
  "*Правити просто тут. Заголовки історій можна перейменовувати, але не міняти місцями.*",
  "",
];
for (const s of stories) {
  const v = s.versions[lang] ?? s.versions[Object.keys(s.versions)[0]];
  parts.push(`# ${v.title}`, "", v.body, "");
}
const told = new Set(stories.map((s) => (s.versions[lang] ?? Object.values(s.versions)[0]).title));
const left = chain.sets.flatMap((set) => set.steps).filter((st) => !told.has(st.question));
if (left.length) {
  parts.push("# Далі в главі — поки що тільки питання", "");
  for (const st of left) parts.push(st.question, "");
}

fs.mkdirSync("drafts", { recursive: true });
const md = path.join("drafts", `${id}.md`);
const docx = path.join("drafts", `${id}.docx`);
fs.writeFileSync(md, parts.join("\n"));
execFileSync("pandoc", [md, "-o", docx, "--from", "markdown", "--to", "docx"]);
fs.unlinkSync(md);
console.log(`${docx} · ${stories.length} історій, ${left.length} питань попереду`);
console.log("правити у Word, потім: npm run take -- " + id);
