# Passkeys are locked to one domain

A passkey (WebAuthn credential) belongs to the domain it was made on, its **relying party id**. The browser refuses to use it anywhere else, and the server checks the domain and origin in every answer. Vendora's pages run on the client's domain (`vendora-store-app.vercel.app`), and the server is reached through the client's `/api` rewrite, so the relying party is the client's domain: `WEBAUTHN_RP_ID` and `WEBAUTHN_ORIGIN`, which default to `APP_URL`'s.

**Decision:** one relying party per environment, taken from `APP_URL`: `localhost` locally, the production client domain in production. We accept that passkeys don't work on Vercel preview URLs, and that moving to another domain makes everyone add their passkeys again.

## Considered Options

- **A list of allowed origins (previews included):** WebAuthn allows several origins only under one shared parent domain. Preview URLs live under `vercel.app`, a public suffix that can't be a relying party.
- **Related Origin Requests (a `.well-known/webauthn` file listing other domains):** not supported by every browser yet, and still needs a fixed list, while preview URLs change with every PR.
- **A custom domain with previews under it:** works, but needs a domain the project doesn't have.

## Consequences

- On a preview, adding or using a passkey fails with `PASSKEY_FAILED`; the password, Google, Telegram and the app code still work, so previews stay testable without passkeys.
- A domain change means: set the new `APP_URL`, tell people to add their passkeys again, and keep the old ones listed in Profile until they remove them (they can no longer sign in).
- The step-up check (PRD §5) offers the passkey only where it can work. An account with a passkey but no authenticator app can always fall back to an emailed code.
