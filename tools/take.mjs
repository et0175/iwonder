/**
 * npm run take <chapter-id>
 *
 * Повертає `drafts/<chapter>.docx` у файли історій. Текст між заголовками
 * першого рівня лягає в тіло відповідної історії, а сам заголовок — у її
 * `title:`. Фронтматер (id, концепції, breaks, коментарі) не чіпається.
 *
 * Дорогою прибираються артефакти експорту, через які доводилось вичищати
 * текст руками: екранований дефіс, маркери списків на рядках оповіді,
 * нерозривні пробіли, подвійні пробіли й дефіс замість тире на початку
 * репліки.
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { loadStories, loadChains } from "./lib/load.mjs";

const id = process.argv[2];
const docx = path.join("drafts", `${id}.docx`);
if (!id || !fs.existsSync(docx)) {
  console.error(`немає ${docx} — спершу npm run draft -- <chapter-id>`);
  process.exit(1);
}
const chain = loadChains().find((c) => c.id === id);
const stories = loadStories()
  .filter((s) => s.chapter === id)
  .sort((a, b) => a.files[0].file.localeCompare(b.files[0].file, "uk"));

// Дзеркало до guard у draft.mjs. Якщо файл історії новіший за .docx, то в
// репозиторії є правки, яких у документі немає, — і перенесення документа їх
// затре. Один раз ми так уже втратили цілий сюжетний хід.
{
  const docxTime = fs.statSync(docx).mtimeMs;
  const stale = stories
    .filter((s) => fs.statSync(s.files[0].file).mtimeMs > docxTime)
    .map((s) => path.basename(s.files[0].file));
  if (stale.length && !process.argv.includes("--force")) {
    console.error(`${docx} старший за історії: ${stale.join(", ")}`);
    console.error("у документі цих правок немає, і перенесення їх затре.");
    console.error(`спершу закрий Word і: npm run draft -- ${id}`);
    console.error(`затерти свідомо: npm run take -- ${id} --force`);
    process.exit(1);
  }
}

// Прапорець для заголовків у різних версіях pandoc називається по-різному
// (--atx-headers до 2.11, --markdown-headings після), тому не просимо нічого:
// підкреслені заголовки переводимо в `# ...` самі.
const raw = execFileSync(
  "pandoc",
  [docx, "--from", "docx", "--to", "markdown_strict-smart", "--wrap=none"],
  { encoding: "utf8" }
).replace(/^(.+)\n=+[ \t]*$/gm, "# $1");

const clean = (t) =>
  t
    .replace(/ /g, " ")
    .replace(/[’ʼ‘`´]/g, "'") // Word і macOS підміняють апостроф — у книзі скрізь прямий
    .replace(/\\([-—«»'"*_#.])/g, "$1")
    .replace(/^\s*[-*]\s+(?=[—-]|\S)/gm, "")   // маркери списків з Google Docs і Word
    .replace(/^(\s*)-\s+(?=[А-ЯІЇЄҐA-Z])/gm, "— ") // дефіс замість тире на початку репліки
    .replace(/^—\s*/gm, "— ")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

const blocks = raw.split(/^# +/m).slice(1).map((b) => {
  const nl = b.indexOf("\n");
  return { title: b.slice(0, nl).trim(), body: clean(b.slice(nl + 1)) };
});
const written = blocks.filter((b) => !/^(Далі в главі|Table of Contents|Зміст|Contents)/i.test(b.title));

if (written.length !== stories.length) {
  console.error(`у документі ${written.length} історій, а у главі ${stories.length}.`);
  console.error("якщо додала нову — скажи, заведу їй файл і сходинку в ланцюжку.");
  process.exit(1);
}

written.forEach((b, i) => {
  const s = stories[i];
  const file = s.files[0].file;
  const txt = fs.readFileSync(file, "utf8");
  const [, fm] = txt.split(/^---\n/m, 2);
  const oldTitle = (s.versions.uk ?? Object.values(s.versions)[0]).title;
  const newFm = fm.replace(/^title: .*$/m, `title: ${JSON.stringify(b.title)}`);
  fs.writeFileSync(file, `---\n${newFm}---\n\n${b.body}\n`);
  const words = (t) => t.split(/\s+/).filter(Boolean).length;
  const before = words((s.versions.uk ?? Object.values(s.versions)[0]).body);
  const delta = words(b.body) - before;
  console.log(
    `${path.basename(file)} · ${words(b.body)} слів (${delta >= 0 ? "+" : ""}${delta})` +
      (b.title !== oldTitle ? `\n   назва: «${oldTitle}» → «${b.title}»` : "")
  );
});
console.log("\nдалі: npm run check — і я дивлюсь, що змінилось");
