// Git guardrails for Claude Code (PRD §17).
// PreToolUse hook on Bash. Reads the tool call as JSON on stdin; exits 2 with a
// reason on stderr to block, 0 to allow.
//
// The command is split into simple commands (respecting quotes and heredocs),
// then each git command is judged against the branch it will actually run on:
// `cd`, `git -C` and earlier `git switch` / `git checkout` in the same chain
// are followed. When the branch can't be worked out, branch-sensitive commands
// are blocked and Claude is asked to run them separately.

import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const FEATURE_BRANCH = /^(feat|fix|chore|docs|refactor|test|ci)\/.+/;
const UNKNOWN = Symbol("unknown branch");

// ---------- tokenizer ----------

// Splits a shell command line into simple commands (arrays of words).
// Separators outside quotes: && || ; | & newline ( ) and backticks.
// Heredoc bodies are skipped; quoted text never splits a command.
export function splitCommands(input) {
  const commands = [];
  let words = [];
  let word = "";
  let inWord = false;
  const pendingHeredocs = [];

  const endWord = () => {
    if (inWord) words.push(word);
    word = "";
    inWord = false;
  };
  const endCommand = () => {
    endWord();
    const cleaned = stripRedirections(words);
    if (cleaned.length > 0) commands.push(cleaned);
    words = [];
  };

  let i = 0;
  while (i < input.length) {
    const c = input[i];

    if (c === "\\" && i + 1 < input.length) {
      if (input[i + 1] !== "\n") {
        word += input[i + 1];
        inWord = true;
      }
      i += 2;
      continue;
    }
    if (c === "'") {
      const end = input.indexOf("'", i + 1);
      const stop = end === -1 ? input.length : end;
      word += input.slice(i + 1, stop);
      inWord = true;
      i = stop + 1;
      continue;
    }
    if (c === '"') {
      i++;
      while (i < input.length && input[i] !== '"') {
        if (input[i] === "\\" && i + 1 < input.length) {
          word += input[i + 1];
          i += 2;
        } else {
          word += input[i++];
        }
      }
      inWord = true;
      i++;
      continue;
    }
    if (c === "<" && input[i + 1] === "<" && input[i + 2] !== "<") {
      // Heredoc: remember the delimiter, skip the body at the next newline.
      endWord();
      i += 2;
      if (input[i] === "-") i++;
      while (input[i] === " " || input[i] === "\t") i++;
      let delim = "";
      while (i < input.length && !/[\s;&|()<>]/.test(input[i])) {
        if (input[i] !== "'" && input[i] !== '"') delim += input[i];
        i++;
      }
      pendingHeredocs.push(delim);
      continue;
    }
    if (c === "\n") {
      endCommand();
      i++;
      while (pendingHeredocs.length > 0) {
        const delim = pendingHeredocs.shift();
        while (i < input.length) {
          const nl = input.indexOf("\n", i);
          const line = input.slice(i, nl === -1 ? input.length : nl);
          i = nl === -1 ? input.length : nl + 1;
          if (line.replace(/^\t+/, "") === delim) break;
        }
      }
      continue;
    }
    // `&` inside a redirection (2>&1, >&2, &>file) is not a separator.
    if (c === "&" && (/[<>]$/.test(word) || input[i + 1] === ">")) {
      word += c;
      inWord = true;
      i++;
      continue;
    }
    if (";&|()`".includes(c)) {
      endCommand();
      i += c === "&" && input[i + 1] === "&" ? 2 : 1;
      if (c === "|" && input[i] === "|") i++;
      continue;
    }
    if (c === "$" && input[i + 1] === "(") {
      endCommand();
      i += 2;
      continue;
    }
    if (c === " " || c === "\t") {
      endWord();
      i++;
      continue;
    }
    word += c;
    inWord = true;
    i++;
  }
  endCommand();
  return commands;
}

// Removes redirections (`2>&1`, `> file`, `>>log`, `&>/dev/null`, `< in`)
// so they are never read as git arguments.
function stripRedirections(words) {
  const out = [];
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    const m = /^(\d*|&)(>>?|<)(&?)(.*)$/.exec(w);
    if (!m) {
      out.push(w);
      continue;
    }
    if (m[4] === "" && m[3] === "") i++; // target is the next word
  }
  return out;
}

// ---------- git helpers ----------

function git(cwd, args) {
  try {
    return execFileSync("git", ["-C", cwd, ...args], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return null;
  }
}

function repoRoot(cwd) {
  return existsSync(cwd) ? git(cwd, ["rev-parse", "--show-toplevel"]) : null;
}

function localBranchExists(cwd, name) {
  return (
    git(cwd, ["rev-parse", "--verify", "-q", `refs/heads/${name}`]) !== null
  );
}

function remoteBranchExists(cwd, name) {
  return (
    (
      git(cwd, [
        "for-each-ref",
        "--format=%(refname)",
        `refs/remotes/*/${name}`,
      ]) || ""
    ).length > 0
  );
}

// ---------- rules ----------

const MSG = {
  commitMain:
    "Commits on `main` are not allowed . Create the task branch first: `git switch -c <type>/<task-id>-<short-name>`, then commit there.",
  noVerify:
    "Skipping git hooks (`--no-verify`, `HUSKY=0`, `core.hooksPath`) is not allowed. Fix what the hook reports and commit again.",
  pushMain:
    "Pushing to `main` is not allowed. Push the task branch (`git push -u origin <branch>`) and open a PR with `gh pr create`.",
  pushForce:
    "Force pushes are not allowed. To bring a branch up to date, merge instead: `git fetch && git merge origin/main`, then push normally.",
  pushDelete:
    "Deleting remote branches is not allowed. After the owner approves, `gh pr merge --squash --delete-branch` removes the branch.",
  pushOther:
    "Only task branches can be pushed: feat/, fix/, chore/, docs/, refactor/, test/ or ci/ followed by a name.",
  pushMirror:
    "`git push --mirror` / `--all` is not allowed. Push the task branch only.",
  resetHard:
    "`git reset --hard` is not allowed: it throws away work. Use `git stash` or a new commit that reverts the change.",
  clean:
    "`git clean -f` is not allowed: it deletes untracked files. Remove specific files explicitly if needed.",
  branchDelete:
    "Force-deleting or force-moving branches is not allowed. `gh pr merge --squash --delete-branch` cleans up after a merge.",
  discardAll:
    "Discarding all changes (`checkout .` / `restore .`) is not allowed. Restore specific files by path.",
  rebaseMain:
    "Rebasing on `main` is not allowed. `main` only moves through squash-merged PRs; update it with `git pull`.",
  unknownBranch:
    "The guardrails can't tell which branch this git command runs on (branch switch earlier in the same command). Run the branch switch as its own command first, then this one.",
};

function block(reason) {
  return { blocked: true, reason };
}

// Parses `git [global opts] <sub> <args>`. Returns null for non-git commands.
function parseGit(words) {
  let i = 0;
  const env = {};
  while (i < words.length && /^[A-Za-z_][A-Za-z0-9_]*=/.test(words[i])) {
    const [k, ...v] = words[i].split("=");
    env[k] = v.join("=");
    i++;
  }
  if (words[i] === "command" || words[i] === "exec") i++;
  if (i >= words.length || path.basename(words[i]) !== "git") return null;
  i++;
  const globals = { C: [], config: [] };
  while (i < words.length && words[i].startsWith("-")) {
    const w = words[i];
    if (w === "-C") globals.C.push(words[++i] ?? "");
    else if (w === "-c") globals.config.push(words[++i] ?? "");
    else if (w.startsWith("--config-env")) globals.config.push(w);
    else if (w === "--git-dir" || w === "--work-tree" || w === "--namespace")
      i++;
    i++;
  }
  return { env, globals, sub: words[i], args: words.slice(i + 1) };
}

// Returns the branch a switch/checkout moves to, null if it doesn't switch,
// or UNKNOWN.
function switchTarget(sub, args, cwd) {
  if (sub === "switch") {
    for (let i = 0; i < args.length; i++) {
      const a = args[i];
      if (["-c", "-C", "--create", "--force-create", "--orphan"].includes(a))
        return args[i + 1] ?? UNKNOWN;
      if (/^--(force-)?create=/.test(a)) return a.split("=")[1];
      if (a === "--detach" || a === "-d") return "(detached)";
    }
    const names = args.filter((a) => !a.startsWith("-"));
    if (names.length === 0 || names[0] === "-" || names[0].startsWith("@{"))
      return UNKNOWN;
    return names[0];
  }
  if (sub === "checkout") {
    if (args.includes("--")) return null; // path checkout
    for (let i = 0; i < args.length; i++) {
      if (["-b", "-B", "--orphan"].includes(args[i]))
        return args[i + 1] ?? UNKNOWN;
      if (args[i] === "--detach") return "(detached)";
    }
    const names = args.filter((a) => !a.startsWith("-"));
    if (names.length === 0) return null;
    const first = names[0];
    if (first === "-" || first.startsWith("@{")) return UNKNOWN;
    if (localBranchExists(cwd, first) || remoteBranchExists(cwd, first))
      return first;
    if (existsSync(path.resolve(cwd, first))) return null; // path checkout
    return UNKNOWN;
  }
  return null;
}

function checkPushRef(ref, current) {
  if (ref.startsWith("+")) return block(MSG.pushForce);
  if (ref.startsWith(":")) return block(MSG.pushDelete);
  const [src, dstRaw] = ref.split(":");
  let dst = dstRaw ?? src;
  if (dst === "HEAD" || dst === "@") {
    if (current === UNKNOWN) return block(MSG.unknownBranch);
    dst = current;
  }
  dst = dst.replace(/^refs\/heads\//, "");
  if (dst === "main") return block(MSG.pushMain);
  if (!FEATURE_BRANCH.test(dst)) return block(MSG.pushOther);
  return null;
}

function checkGit(cmd, current) {
  const { env, globals, sub, args } = cmd;

  if (env.HUSKY === "0") return block(MSG.noVerify);
  if (globals.config.some((c) => /hookspath/i.test(c)))
    return block(MSG.noVerify);
  const onMain = current === "main";

  switch (sub) {
    case "commit":
      if (
        args.includes("--no-verify") ||
        args.some((a) => /^-[a-zA-Z]*n/.test(a) && !a.startsWith("--"))
      )
        return block(MSG.noVerify);
      if (current === UNKNOWN) return block(MSG.unknownBranch);
      if (onMain) return block(MSG.commitMain);
      return null;

    case "push": {
      const positional = [];
      for (let i = 0; i < args.length; i++) {
        const a = args[i];
        if (a === "--no-verify") return block(MSG.noVerify);
        if (a === "--mirror" || a === "--all" || a === "--branches")
          return block(MSG.pushMirror);
        if (a === "--delete" || a === "--prune") return block(MSG.pushDelete);
        if (
          a === "--force" ||
          a.startsWith("--force-with-lease") ||
          a === "--force-if-includes"
        )
          return block(MSG.pushForce);
        if (/^-[a-zA-Z]+$/.test(a)) {
          if (a.includes("f")) return block(MSG.pushForce);
          if (a.includes("d")) return block(MSG.pushDelete);
          if (a.includes("o")) i++; // -o <option>
          continue;
        }
        if (
          ["--repo", "--receive-pack", "--exec", "--push-option"].includes(a)
        ) {
          i++;
          continue;
        }
        if (a.startsWith("-")) continue;
        positional.push(a);
      }
      const refs = positional.slice(1);
      if (refs.length === 0) {
        if (current === UNKNOWN) return block(MSG.unknownBranch);
        if (onMain) return block(MSG.pushMain);
        if (!FEATURE_BRANCH.test(current)) return block(MSG.pushOther);
        return null;
      }
      for (const ref of refs) {
        const r = checkPushRef(ref, current);
        if (r) return r;
      }
      return null;
    }

    case "reset":
      if (args.includes("--hard")) return block(MSG.resetHard);
      return null;

    case "clean":
      if (args.some((a) => a === "--force" || /^-[a-zA-Z]*f/.test(a)))
        return block(MSG.clean);
      return null;

    case "branch": {
      // Blocks -D, -M, -C, -f (alone or in a cluster like -Df) and --force.
      const forced = args.some(
        (a) => a === "--force" || (/^-[a-zA-Z]+$/.test(a) && /[DMCf]/.test(a)),
      );
      if (forced) return block(MSG.branchDelete);
      return null;
    }

    case "checkout":
    case "restore": {
      const names = args.filter((a) => !a.startsWith("-"));
      if (names.some((n) => n === "." || n === ":/" || n === "*"))
        return block(MSG.discardAll);
      return null;
    }

    case "rebase":
      if (current === UNKNOWN) return block(MSG.unknownBranch);
      if (onMain) return block(MSG.rebaseMain);
      return null;

    case "config": {
      // Reading core.hooksPath is fine; setting or unsetting it is not.
      if (!args.some((a) => /hookspath/i.test(a))) return null;
      const positional = args.filter((a) => !a.startsWith("-"));
      const writes =
        args.some((a) => /^--(unset|add|replace-all|edit)/.test(a)) ||
        ["set", "unset", "edit"].includes(positional[0]) ||
        positional.length >= 2;
      return writes ? block(MSG.noVerify) : null;
    }

    default:
      return null;
  }
}

// ---------- main analysis ----------

export function analyze(command, startCwd) {
  let cwd = startCwd;
  // Branch overrides per repo root, set by switches earlier in the chain.
  const switched = new Map();

  const queue = [...splitCommands(command)];
  while (queue.length > 0) {
    const words = queue.shift();

    // Nested shells: analyze the script argument too.
    const shellIdx = words.findIndex((w) =>
      ["bash", "sh", "zsh", "eval"].includes(path.basename(w)),
    );
    if (shellIdx !== -1) {
      const cIdx = words.indexOf("-c", shellIdx);
      if (path.basename(words[shellIdx]) === "eval") {
        queue.unshift(...splitCommands(words.slice(shellIdx + 1).join(" ")));
        continue;
      }
      if (cIdx !== -1 && words[cIdx + 1]) {
        queue.unshift(...splitCommands(words[cIdx + 1]));
        continue;
      }
    }

    if (words[0] === "cd") {
      const target = words[1];
      if (!target || target === "~") cwd = process.env.HOME ?? cwd;
      else if (target === "-") cwd = null;
      else
        cwd = path.resolve(
          cwd ?? "/",
          target.replace(/^~(?=\/|$)/, process.env.HOME ?? "~"),
        );
      continue;
    }

    // gh may move the local branch (pr checkout, pr merge --delete-branch).
    if (
      words[0] === "gh" &&
      words[1] === "pr" &&
      ["checkout", "merge"].includes(words[2])
    ) {
      const root = cwd && repoRoot(cwd);
      if (root) switched.set(root, UNKNOWN);
      continue;
    }

    const cmd = parseGit(words);
    if (!cmd) continue;

    let gitCwd = cwd;
    for (const c of cmd.globals.C)
      gitCwd = gitCwd ? path.resolve(gitCwd, c) : null;

    const root = gitCwd ? repoRoot(gitCwd) : null;
    let current;
    if (!gitCwd) current = UNKNOWN;
    else if (root && switched.has(root)) current = switched.get(root);
    else if (root)
      current =
        git(gitCwd, ["symbolic-ref", "--short", "-q", "HEAD"]) ?? "(detached)";
    else current = UNKNOWN;

    const result = checkGit(cmd, current);
    if (result) return result;

    if (gitCwd && (cmd.sub === "switch" || cmd.sub === "checkout")) {
      const target = switchTarget(cmd.sub, cmd.args, gitCwd);
      if (target !== null && root) switched.set(root, target);
    }
  }
  return { blocked: false };
}

// ---------- entry ----------

const isMain =
  process.argv[1] !== undefined &&
  fileURLToPath(import.meta.url) === path.resolve(process.argv[1]);
if (isMain) {
  let raw = "";
  process.stdin.setEncoding("utf8");
  process.stdin.on("data", (d) => (raw += d));
  process.stdin.on("end", () => {
    let input;
    try {
      input = JSON.parse(raw);
    } catch {
      process.exit(0);
    }
    const command = input?.tool_input?.command;
    if (typeof command !== "string" || !/\bgit\b|\bgh\b/.test(command))
      process.exit(0);
    const cwd = input.cwd || process.env.CLAUDE_PROJECT_DIR || process.cwd();
    let result;
    try {
      result = analyze(command, cwd);
    } catch (err) {
      // Fail closed: exit 1 would let the command through.
      result = {
        blocked: true,
        reason: `guardrails error (${err.message}); run the git commands separately.`,
      };
    }
    if (result.blocked) {
      process.stderr.write(`BLOCKED by git guardrails: ${result.reason}\n`);
      process.exit(2);
    }
    process.exit(0);
  });
}
