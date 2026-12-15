// Format on edit (PRD §17). PostToolUse hook on Write / Edit / MultiEdit.
// Runs Prettier on the edited file with the config of the app that owns it:
// files in client/ or server/ use that app's own Prettier, everything else the
// root's. Never blocks: formatting is a convenience, so every failure exits 0.

import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

try {
  const input = JSON.parse(readFileSync(0, "utf8"));
  const root = process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd();
  const file = input.tool_input?.file_path;
  if (!file) process.exit(0);

  const abs = path.resolve(root, file);
  const rel = path.relative(root, abs);
  if (rel.startsWith("..") || path.isAbsolute(rel) || !existsSync(abs))
    process.exit(0);

  const app = rel.split(path.sep)[0];
  const cwd =
    app === "client" || app === "server" ? path.join(root, app) : root;
  const prettier = path.join(cwd, "node_modules", ".bin", "prettier");
  if (!existsSync(prettier)) process.exit(0);

  // --ignore-unknown skips files Prettier can't parse; the app's own
  // .prettierignore applies because Prettier runs from the app folder.
  execFileSync(
    prettier,
    ["--write", "--ignore-unknown", "--log-level", "warn", abs],
    {
      cwd,
      stdio: ["ignore", "ignore", "pipe"],
      timeout: 30_000,
    },
  );
} catch {
  // A syntax error mid-edit, a missing install, a timeout: leave the file as is.
}
process.exit(0);
