# Telegram sign-in uses Telegram's current login library and its ID token

Inventory-app signs in with Telegram's older Login Widget: a popup that returns fields signed with the bot token (its ADR-0006). Telegram has since archived that widget's docs as legacy. Its current library, `telegram-login.js`, opens a similar popup but returns an OpenID Connect **ID token**.

**Decision:** Vendora uses the current library. Our own button calls `Telegram.Login.auth({ client_id })`, the client sends the token to `POST /auth/telegram { idToken }`, and the server checks it against Telegram's published keys: signature (RS256, BotFather's default), `iss`, `aud` (the bot's id), `exp`, and `iat` at most 5 minutes old. The account is found by the token's `id` claim, Telegram's user id; `sub` is a different number. This supersedes inventory-app's ADR-0006 for this repo.

What we saw on 2026-12-19:

- BotFather's Login Widget page (its **Trusted Origins** and **Redirect URIs** lists, set up in PRD §5) belongs to the current library, and it refuses `localhost`.
- With no allowed URL, both popups refuse our bot from `localhost`, so neither could be tried end to end locally.

## Considered Options

- **Keep the legacy widget:** less to change, but it is documented only as an archive, and we couldn't show that it still works for a bot set up today.
- **Telegram's redirect flow (authorization code):** works like our Google sign-in, but needs a Client Secret as one more credential.
- **An HTTPS tunnel to try it locally:** the owner chose to test it in production instead.

## Consequences

- The real popup is first seen working in task 13C. Until then the server check is covered by tests that sign their own tokens, and the button by tests with a fake popup.
- Telegram's script runs on our sign-in page, and it can't be pinned with Subresource Integrity because its URL has no version.
- Pages must not send `Cross-Origin-Opener-Policy: same-origin` (use `same-origin-allow-popups`), and a Content-Security-Policy must allow the script from `https://telegram.org` and requests to `https://oauth.telegram.org`.
- Changing the signing algorithm in BotFather (Login Widget → Advanced) breaks sign-in until the server accepts it.
- Connecting Telegram in the profile (task 8L) uses the same library and `verifyTelegramToken`.
