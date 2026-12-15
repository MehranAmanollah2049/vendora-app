// Fails when a message key is missing from any locale, or a locale has a
// key English doesn't (PRD §13.3). Run by `pnpm test`.
import { readFileSync } from "node:fs";

const LOCALES = ["en", "fa", "ar", "ckb"];

/** Every leaf key as a dotted path: { a: { b: "x" } } → ["a.b"]. */
function keys(value, prefix = "") {
  if (typeof value !== "object" || value === null) return [prefix];
  return Object.entries(value).flatMap(([key, child]) =>
    keys(child, prefix ? `${prefix}.${key}` : key),
  );
}

const read = (locale) =>
  new Set(
    keys(
      JSON.parse(
        readFileSync(new URL(`../messages/${locale}.json`, import.meta.url)),
      ),
    ),
  );

const reference = read("en");
const problems = LOCALES.slice(1).flatMap((locale) => {
  const own = read(locale);
  return [
    ...[...reference]
      .filter((k) => !own.has(k))
      .map((k) => `${locale}: missing ${k}`),
    ...[...own]
      .filter((k) => !reference.has(k))
      .map((k) => `${locale}: extra ${k} (not in en)`),
  ];
});

if (problems.length > 0) {
  console.error(problems.join("\n"));
  process.exit(1);
}
console.log(`i18n: ${reference.size} keys in ${LOCALES.length} locales`);
