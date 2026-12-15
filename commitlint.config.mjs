// Commit message rules (PRD §17). CI checks PR titles against the same rules.
const appScopes = ["client", "server", "repo", "docs", "ci", "deps", "seed"];
// One per page area in docs/tasks (PR titles such as `feat(checkout): …`).
const featureScopes = [
  "auth",
  "shell",
  "home",
  "list",
  "search",
  "product",
  "compare",
  "deals",
  "stores",
  "cart",
  "checkout",
  "account",
  "lists",
  "notifications",
  "reviews",
  "questions",
  "seller",
  "admin",
  "auto",
  "deploy",
];

export default {
  extends: ["@commitlint/config-conventional"],
  rules: {
    "scope-empty": [2, "never"],
    "scope-enum": [2, "always", [...appScopes, ...featureScopes]],
    "header-max-length": [2, "always", 72],
  },
};
