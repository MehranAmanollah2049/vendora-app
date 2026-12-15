// Commit message rules (owner decision 2026-12-15): a plain sentence-case
// header such as "Add product list filters", with no `type(scope):` prefix.
export default {
  plugins: [
    {
      rules: {
        "header-capital": ({ header }) => [
          /^[A-Z]/.test(header ?? ""),
          "header must start with a capital letter",
        ],
        "header-no-prefix": ({ header }) => [
          !/^\w+(\([^)]*\))?!?:/.test(header ?? ""),
          'no "type(scope):" prefix: write a plain sentence',
        ],
      },
    },
  ],
  rules: {
    "header-capital": [2, "always"],
    "header-no-prefix": [2, "always"],
    "header-full-stop": [2, "never", "."],
    "header-max-length": [2, "always", 72],
    "body-leading-blank": [2, "always"],
  },
};
