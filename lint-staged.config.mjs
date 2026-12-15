// Pre-commit formatting and linting (PRD §17).
// Each app's staged files run through that app's OWN Prettier and ESLint;
// root files get the root Prettier only.
import path from "node:path";

const inApp = (app) => (file) =>
  path.relative(process.cwd(), file).startsWith(`${app}/`);

const quote = (files) => files.map((f) => JSON.stringify(f)).join(" ");

const appCommands = (app) => (files) => {
  const own = files.filter(inApp(app));
  if (own.length === 0) return [];
  const lintable = own.filter((f) => /\.(c|m)?(j|t)sx?$/.test(f));
  const commands = [
    `pnpm --dir ${app} exec prettier --write --ignore-unknown ${quote(own)}`,
  ];
  if (lintable.length > 0) {
    commands.push(
      `pnpm --dir ${app} exec eslint --fix --no-warn-ignored ${quote(lintable)}`,
    );
  }
  return commands;
};

export default {
  "*": (files) => {
    const root = files.filter(
      (f) => !inApp("client")(f) && !inApp("server")(f),
    );
    return [
      ...appCommands("client")(files),
      ...appCommands("server")(files),
      ...(root.length > 0
        ? [`prettier --write --ignore-unknown ${quote(root)}`]
        : []),
    ];
  },
};
