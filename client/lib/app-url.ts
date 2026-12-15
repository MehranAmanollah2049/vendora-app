// Links shown in the UI use the site's own URL, never a hard-coded domain
// (PRD §13.3).

/** "/stores/acme" → "https://<NEXT_PUBLIC_APP_URL host>/stores/acme". */
export function appUrl(path = "/"): string {
  const base = process.env.NEXT_PUBLIC_APP_URL;
  if (!base) {
    throw new Error(
      "NEXT_PUBLIC_APP_URL is missing. Set it in client/.env.local (see client/.env.example).",
    );
  }
  return new URL(path, base).toString();
}
