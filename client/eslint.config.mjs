import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import prettier from "eslint-config-prettier";

// The apps share no code: never import from the server (PRD §17.1).
const noServer = {
  regex: "(^|/)\\.\\./(\\.\\./)*server(/|$)",
  message: "The client never imports from server/ (PRD §17.1).",
};

// Matches an import of a top-level folder, by alias (`~/views/…`) or by a
// relative path that climbs into it (`../../views/…`).
const folder = (name) => `^(~/|(\\.\\./)+)${name}(/|$)`;

// Dependency rule (PRD §11.1): app → views → widgets → modules → components
// → ui → lib. A layer imports only from layers to its right. Each entry lists
// the folders the files in that folder must NOT import.
const forbidden = {
  views: ["app"],
  widgets: ["app", "views"],
  modules: ["app", "views", "widgets"],
  components: ["app", "views", "widgets", "modules"],
  ui: ["app", "views", "widgets", "modules", "components", "providers"],
  lib: [
    "app",
    "views",
    "widgets",
    "modules",
    "components",
    "ui",
    "hooks",
    "providers",
  ],
  hooks: ["app", "views", "widgets", "modules", "components", "providers"],
  providers: ["app", "views", "widgets"],
  config: ["app", "views", "widgets", "modules", "components", "providers"],
};

// Translations go through ~/i18n/use-t or get-t, which print Persian digits
// in RTL (owner rule); the raw next-intl helpers print ASCII or Arabic-Indic.
const rawTranslations = [
  {
    name: "next-intl",
    importNames: ["useTranslations"],
    message: "Use useT from ~/i18n/use-t (Persian digits in RTL).",
  },
  {
    name: "next-intl/server",
    importNames: ["getTranslations"],
    message: "Use getT from ~/i18n/get-t (Persian digits in RTL).",
  },
  // The top bar is for page navigations only (owner, 2026-12-22).
  {
    name: "~/lib/progress",
    importNames: ["startProgress"],
    message:
      "The top bar is for page navigations only: show a spinner or a skeleton where the wait is.",
  },
];

const restrict = (patterns, paths = rawTranslations) => ({
  "no-restricted-imports": [
    "error",
    { paths, patterns: [noServer, ...patterns] },
  ],
});

const layerRules = Object.entries(forbidden).map(([layer, targets]) => ({
  files: [`${layer}/**/*.{ts,tsx}`],
  rules: restrict(
    targets.map((target) => ({
      regex: folder(target),
      message: `${layer}/ must not import from ${target}/ (PRD §11.1: a layer imports only from layers to its right).`,
    })),
  ),
}));

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores([
    ".next/**",
    "e2e/.tmp/**",
    "out/**",
    "build/**",
    "coverage/**",
    "next-env.d.ts",
  ]),
  {
    rules: {
      ...restrict([]),
      "@typescript-eslint/consistent-type-imports": "error",
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
      ],
    },
  },
  ...layerRules,
  // The wrappers themselves.
  { files: ["i18n/**/*.{ts,tsx}"], rules: restrict([], []) },
  prettier,
]);
