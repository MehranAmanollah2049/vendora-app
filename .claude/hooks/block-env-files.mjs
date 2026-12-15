// Env file guard (PRD §17). PreToolUse hook on Bash.
// The `permissions.deny` rules keep Claude's file tools away from the secret
// env files; this hook closes the shell route (`cat server/.env`,
// `echo X >> .env`, `cp .env …`). Any command word whose last path segment
// starts with `.env` is blocked, except `.env.example`, which documents the
// variables and holds no secrets. Exits 2 with a reason to block, 0 to allow.
//
// Commit messages, tags and `gh` text (PR bodies) may *mention* env files, so
// heredoc bodies and the `git commit` / `git tag` / `gh` commands are skipped.
// When in doubt it blocks: it guards against accidents, not a determined attacker.

import { readFileSync } from "node:fs";

const ALLOWED = new Set([".env.example"]);
const TEXT_ONLY = /^(git\s+(commit|tag)|gh)\b/;

function secretEnvWords(command) {
  const withoutHeredocs = command.replace(
    /<<-?\s*(['"]?)(\w+)\1[^\n]*\n[\s\S]*?\n\s*\2[ \t]*(?=\n|$)/g,
    (match) => match.slice(0, match.indexOf("\n")),
  );
  return withoutHeredocs
    .split(/&&|\|\||[;|\n]/)
    .map((segment) => segment.trim().replace(/^(\w+=\S*\s+)+/, ""))
    .filter((segment) => !TEXT_ONLY.test(segment))
    .flatMap((segment) => segment.split(/[\s'"`<>()=$:,&]+/))
    .map((word) => word.split("/").pop())
    .filter((name) => name.startsWith(".env") && !ALLOWED.has(name));
}

let command;
try {
  command = JSON.parse(readFileSync(0, "utf8")).tool_input?.command ?? "";
} catch {
  process.stderr.write(
    "Blocked: the env file guard could not read the command. Run it again.\n",
  );
  process.exit(2);
}

const hits = [...new Set(secretEnvWords(command))];
if (hits.length > 0) {
  process.stderr.write(
    `Blocked: this command touches a secret env file (${hits.join(", ")}). ` +
      "Claude never reads or writes the git-ignored env files (PRD §17). " +
      "To add a variable, document it in that app's .env.example and ask the owner to set the value in their own env file.\n",
  );
  process.exit(2);
}
process.exit(0);
