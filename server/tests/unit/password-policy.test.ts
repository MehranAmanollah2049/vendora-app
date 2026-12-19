import { describe, expect, it } from "vitest";

import { passwordProblem } from "../../src/lib/password-policy.js";

const email = "ana99@example.com";

describe("passwordProblem", () => {
  it.each(["granite42", "Correct-horse-9", "گذرواژه۱۲۳", "a1".repeat(64)])(
    "accepts %s",
    (password) => expect(passwordProblem(password, email)).toBeNull(),
  );

  it.each([
    ["abc123x", /at least 8/],
    ["a1".repeat(64) + "x", /at most 128/],
    ["granite-otter", /letters and numbers/],
    ["8259174036", /letters and numbers/],
    ["ANA99@example.com", /email/],
    ["Password1", /common/],
  ])("refuses %s", (password, reason) =>
    expect(passwordProblem(password, email)).toMatch(reason),
  );
});
