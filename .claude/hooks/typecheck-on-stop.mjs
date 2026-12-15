// Typecheck on stop (PRD §17). Stop hook.
// For each app with uncommitted TypeScript changes, runs that app's
// `pnpm typecheck`. On errors it exits 2 with the output on stderr, so Claude
// keeps working instead of reporting "done" with type errors.
// When Claude is already continuing because of this hook (stop_hook_active),
// it lets the stop through, so a check that can't pass never loops forever.

import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";

const APPS = ["server", "client"];
const TS_FILE = /\.(c|m)?tsx?$|(^|\/)tsconfig[^/]*\.json$/;
const MAX_OUTPUT = 6000;

let input = {};
try {
  input = JSON.parse(readFileSync(0, "utf8"));
} catch {
  // No input: run the check anyway.
}
if (input.stop_hook_active) process.exit(0);

const root = process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd();

function changedTsFiles(app) {
  try {
    const out = execFileSync(
      "git",
      ["status", "--porcelain", "--untracked-files=all", "--", app],
      { cwd: root, encoding: "utf8" },
    );
    return out
      .split("\n")
      .map((line) => line.slice(3).split(" -> ").pop())
      .filter((file) => file && TS_FILE.test(file));
  } catch {
    return [];
  }
}

const failures = [];
for (const app of APPS) {
  if (changedTsFiles(app).length === 0) continue;
  try {
    execFileSync("pnpm", ["typecheck"], {
      cwd: path.join(root, app),
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      timeout: 240_000,
    });
  } catch (error) {
    const output =
      `${error.stdout ?? ""}${error.stderr ?? ""}`.trim() ||
      String(error.message);
    failures.push(
      `### ${app}: \`pnpm typecheck\` failed\n\n${output.slice(-MAX_OUTPUT)}`,
    );
  }
}

if (failures.length > 0) {
  process.stderr.write(
    `Typecheck failed for the apps with uncommitted TypeScript changes. Fix the errors before finishing.\n\n${failures.join("\n\n")}\n`,
  );
  process.exit(2);
}
process.exit(0);
