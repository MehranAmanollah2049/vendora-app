// Start-task context (PRD §17). UserPromptSubmit hook.
// When the owner types "start phase X task Y" (also "phase 6 task 6A",
// "phase 6 task 2"), it injects that task's text, the phase header and the git
// state, so Claude doesn't spend tokens finding and reading them.
// Any other prompt passes through untouched. It never blocks.

import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

let input = {};
try {
  input = JSON.parse(readFileSync(0, "utf8"));
} catch {
  process.exit(0);
}

const prompt = String(input.prompt ?? "");
const match = prompt.match(
  /\bstart\s+phase\s+0*(\d+)\W+(?:and\s+)?(?:task|step)\s+(\d+[a-z]?|[a-z])\b/i,
);
if (!match) process.exit(0);

const phase = Number(match[1]);
const task = match[2].toUpperCase();
let taskId;
if (/^[A-Z]$/.test(task)) taskId = `${phase}${task}`;
else if (/^\d+[A-Z]$/.test(task)) taskId = task.replace(/^0+(?=\d)/, "");
else taskId = `${phase}${String.fromCharCode(64 + Number(task))}`; // 1 → A

const root = process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd();
const tasksDir = path.join(root, "docs", "tasks");
const folder = readdirSync(tasksDir).find(
  (name) => /^\d+-/.test(name) && Number(name.split("-")[0]) === phase,
);
if (!folder) {
  console.log(`[start-task] No phase ${phase} folder in docs/tasks.`);
  process.exit(0);
}

const file = path.join("docs", "tasks", folder, "task.md");
const lines = readFileSync(path.join(root, file), "utf8").split("\n");
const headerEnd = lines.findIndex((line) => line.trim() === "---");
const header = lines.slice(0, headerEnd > 0 ? headerEnd : 6);

const start = lines.findIndex((line) => line.startsWith(`## Task ${taskId}:`));
const out = [];
if (start === -1) {
  const tasks = lines.filter((line) => line.startsWith("## Task "));
  out.push(
    `[start-task] Task ${taskId} not found in ${file}. Its tasks:`,
    ...tasks,
  );
} else {
  let end = lines.findIndex((line, i) => i > start && line.startsWith("## "));
  if (end === -1) end = lines.length;
  const body = lines.slice(start, end);
  // Trailing "---" separators carry nothing.
  while (body.length && /^(---)?\s*$/.test(body.at(-1))) body.pop();

  const git = (...args) => {
    try {
      return execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
    } catch {
      return "(git unavailable)";
    }
  };

  out.push(
    `[start-task] Context for task ${taskId}, injected by a hook. Don't re-read ${file} for it.`,
    "",
    `## Phase header (${file})`,
    ...header,
    "",
    `## Task text (${file}:${start + 1})`,
    ...body,
    "",
    "## Git",
    git("status", "-sb", "--untracked-files=no"),
    `Last commit on main: ${git("log", "-1", "--format=%h %s", "main")}`,
    "",
    "## How to proceed",
    "- Follow the Git and PRs workflow in CLAUDE.md. Check open PRs with `gh pr list` before branching.",
    "- Read only the PRD sections the task names: `bash scripts/doc.sh prd <n>`.",
    "- Open the task's boards on the design canvas before building a screen.",
    "- Verify with `bash scripts/check.sh <app>`; run single test files while iterating.",
  );
}

console.log(out.join("\n"));
