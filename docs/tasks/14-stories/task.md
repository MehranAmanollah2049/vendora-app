# Phase 14: Stories

> **Goal:** stores post short photo and video **Stories** that everyone watches from the home page, as in Instagram: tap through, hold to pause, swipe between stores, like, comment, and a Shop button that opens the tagged products. Stories leave after 24 hours unless the seller keeps them in a **Highlight**.
> **PRD:** §3.24, §4.26, §7.3 (Stories), §8.2, §12.2, D28.

Boards (canvas section "Stories (phase 14)"): `HomeStories`, `StoryViewer`, `StoryComments`, `StoryShop`, `StoryOwn`, `StoryOwnMenu`, `StoryAdd`, `StoryAddUploading` and their `Mobile…` boards, plus `MobileHomeStoriesGuest`. The row, viewer and dialog live in `Main` and `MobileHome` behind the `stories` prop. The owner approved the boards by starting the phase (2026-12-29) and asked for all four tasks in **one PR** (branch `feat/14-stories`), plus the extras at the end.

---

## Task 14A: Stories row and viewer

Branch `feat/14a-stories-viewer` · PR `Add the home stories row and the story viewer`

Boards: `HomeStories`, `StoryViewer`, `StoryShop`, `MobileHomeStories`, `MobileHomeStoriesGuest`, `MobileStoryViewer`, `MobileStoryShop`

- [x] **14A.1** `server`: `Story` and `StoryView` (§3.24) with their indexes; `GET /stories` (the row: stores with live stories, ordered as §4.26) and `GET /stores/:slug/stories`; `POST /stories/:id/view` (signed in, idempotent). Products on a story are resolved to the ones still approved with an active offer.
- [x] **14A.2** `client`: the row on the home page, under the hero on desktop (above Featured brands) and right under the phone top bar; rings for new and seen (seen kept in `localStorage` for guests); loading skeleton, and no row at all when nothing is live.
- [x] **14A.3** `client`: the viewer, desktop and phone: progress bars, auto-advance, tap zones, hold to pause and hide the controls (focus mode), hold on the right third for 2x, drag down to close, drag sideways to change store (cube turn), keyboard (arrows, Space, M, Esc), mute and pause buttons, neighbour previews and arrows on desktop, resume at the first unseen story, `?story=` in the URL so Back closes it, RTL mirrored.
- [x] **14A.4** `client`: the Shop button: one product opens its page; more opens the "Shop this story" panel (desktop) or sheet (phone).
- [x] **14A.5** `seed`: demo stories for Vendora and the demo stores (photos from the catalog images, captions, tagged products), `isDemo` so they never expire (D28). Store avatars use the seller stores' seed logos (PR #112). Built as drawn stories (`style`) over the products' cut-out photos.
- [ ] **14A.5b** `ops`: insert the demo stories (and their likes, comments, views and highlights) into production in place, as the prod seed note says, and start the story generator there (one admin dashboard visit runs the sweep). After the merge, with the owner's go.
- [x] **14A.6** `docs`: PRD §7.3 shapes for these endpoints.

**Done when:** a guest and a signed-in user can watch every store's stories on desktop and phone with every gesture above, in all 4 locales (RTL mirrored), and the Shop button reaches the product page.

---

## Task 14B: Seller posts and deletes stories

Branch `feat/14b-new-stories` · PR `Let sellers post and delete stories`

Boards: `HomeStories`, `StoryAdd`, `StoryAddUploading`, `StoryOwnMenu` and their `Mobile…` boards

- [x] **14B.1** `server`: `POST /uploads/images?kind=story` (re-encoded WebP, 1080×1920 at most) and video uploads: straight from the browser to Vercel Blob (`@vercel/blob/client`) with the server handing out the upload token, or one multipart request with the `local` driver (MP4 or MOV, 50 MB). `shortcut: the server checks type and size only, not the video's length (checked in the browser); add an ffprobe check if anyone abuses it`.
- [x] **14B.2** `server`: `POST /seller/stories { stories: [{ media, kind, durationMs?, caption?, productIds? }] }` (1–10, all or none; media must be one of our uploads; products the store has an offer on, 5 at most), `DELETE /seller/stories/:id` (deletes its media, likes, comments and views); the `expire-story` job (§8.2) and the admin sweep fallback. Admins post for Vendora (D26).
- [x] **14B.3** `client`: "Your story" first in the row with its + badge (sellers and admins only). The **New stories** dialog: a responsive dialog on desktop, a full-screen flow on phone; drop zone and picker (10 files a batch), checks for type, size and length before upload, a progress ring per file, failed files with Try again, remove, caption (200), product tags with search (5), live preview with the Shop pill, Share once nothing is uploading. While posting, the own ring shows the progress; "N stories shared" toast with Undo (deletes them).
- [x] **14B.4** `client`: the seller's own story: ⋯ → Delete story (confirm dialog, no Undo: the media is gone for good), the viewer moves on or closes.
- [x] **14B.5** `docs`: PRD §7.3 shapes; demo seed unchanged.

**Done when:** a seller posts several photos and a video with captions and products from desktop and phone, sees the upload progress, finds them on the home page, deletes one, and the rest leave by themselves after 24 hours.

---

## Task 14C: Likes, comments and viewers

Branch `feat/14c-story-likes-comments` · PR `Add likes, comments and viewers to stories`

Boards: `StoryViewer`, `StoryComments`, `StoryOwn` and their `Mobile…` boards

- [x] **14C.1** `server`: `StoryLike` and `StoryComment` (§3.24); `PUT|DELETE /stories/:id/like`; `GET /stories/:id/comments?cursor`, `POST /stories/:id/comments { body }` (1–300, 20 an hour per user), `DELETE /stories/comments/:id` (author, the store's seller or an admin; a soft delete) and `POST /stories/comments/:id/restore` (Undo, 10 minutes); `GET /seller/stories/:id/viewers?cursor` (who watched, who liked). Counts cached on the Story.
- [x] **14C.2** `client`: the like heart (pop motion), the comment field, the comments panel (desktop, beside the story) and sheet (phone; drag up also opens it), the story pauses while it is open, Seller chip, delete with an Undo toast; guests see "Sign in to like and comment".
- [x] **14C.3** `client`: the seller's own story bar: Seen by N, likes, comments; the viewers list.
- [x] **14C.4** `seed`: likes, comments and views on the demo stories.

**Done when:** signed-in users like and comment from desktop and phone, the seller sees counts and viewers on their own stories and can delete any comment on them, and guests are sent to sign in.

---

## Task 14D: Highlights

Branch `feat/14d-highlights` · PR `Add story highlights to store pages`

Boards: `StoryOwnMenu`, `MobileStoryOwnMenu` (the Add to highlight sheet); the store-page row follows the canvas patterns (`Store`, `MobileStore`, PRD §12.0)

- [x] **14D.1** `server`: `Highlight` (§3.24); `GET /stores/:slug/highlights`, `POST /seller/highlights { title }`, `PATCH /seller/highlights/:id { title?, storyIds? }`, `DELETE /seller/highlights/:id`; a story in a highlight keeps its media after 24 hours, and `expire-story` deletes it only when no highlight holds it.
- [x] **14D.2** `client`: ⋯ → Add to highlight (pick or create, Done); a Highlights row on the store page (desktop and phone) that opens the same viewer; the seller renames, reorders and removes from there.
- [x] **14D.3** `seed`: two highlights for a demo store.

**Done when:** a seller keeps a story in a highlight, it stays on their store page after it leaves the home row, and deleting the highlight lets the story expire.

---

## Extras (owner, 2026-12-29, same PR)

- [x] **14E.1** `client`: stories on the stores index (the card's logo becomes the ring) and on the store page (the header logo), opening the viewer there.
- [x] **14E.2** `server` + `client`: Shop presses counted (`POST /stories/:id/click`, once per story per browser, `clickCount`); the seller sees them on their own story. `shortcut: counts browsers, not people; tie it to the signed-in user if sellers need exact numbers`.
- [x] **14E.3** `server`: the story generator (a batch every 36 h): drawn stories about random in-stock products of random active stores, in five styles (spotlight, deal, fresh, pick, few) chosen from the product; run by the `stories-tick` job every 12 h from a QStash schedule each production build registers, so it needs no visitor or admin; locally the server runs the tick itself.
- [ ] **14E.4** Known gap: generated stories live 24 h and batches come every 36 h, so for 12 h of every 36 only the demo stories fill the row. Shorten the interval if the owner wants it always full (1,000 QStash messages a day leave room).

## Review round (owner, 2026-12-29, same PR)

- [x] **14F.1** `server` + `client`: replies on comments, one level deep, on the product page's rail; Reply and "Reply to {name}…" for members; guests read the comments.
- [x] **14F.2** `server`: story uploads no story uses are deleted from Blob after 24 h (`expire-upload`, plus the 12 h sweep).
- [x] **14F.3** `client`: the app's heart (Foodzy outline and shine, our fill pop and burst) everywhere a heart shows, the story like included.
- [x] **14F.4** `client`: viewer: round controls, smaller header buttons, smaller tap zones, no RTL mirroring, controls stay at 2x, phone stories full screen, no white plate behind drawn products (caption under the price), drag-close keeps sliding.
- [x] **14F.5** `client`: Instagram-style opening (the ring spins until the first story loads; the next one preloads), ring hover transitions, more room in the phone row.
- [x] **14F.6** `client`: comments animate in, slide off on delete (Undo), load on scroll; the input is part of the sheet.
- [x] **14F.7** `client`: the New stories dialog at the 2FA dialogs' size, one column.
- [x] **14F.8** `client`: guests' Shop presses no longer send them to sign-in; a shared `?story=` link no longer breaks the server render.
- [x] **14F.9** Production had no store logos (its demo data predates them); the six seller logos were uploaded and set in place from the seed (owner's go, 2026-12-29).
- [x] **14F.10** `server` + `client`: likes on comments and replies with their count, guests by device; authors edit their own (⋯ menu, "edited" mark); delete asks in a sheet first.
- [x] **14F.11** `server` + `client`: a highlight's cover is one of its stories, picked in Edit highlight.
- [x] **14F.12** `client`: every animated number rolls its digits on page load (the counter's animation), app-wide.
- [x] **14F.13** `client`: photo stories show 7 s; the Shop button rises in from under the story; the Vendora mark is centred in its ring; New stories keeps the product order when ticking.
- [x] **14F.14** `server` + `client` + seed: a highlight's cover can be an uploaded image (sellers upload one in Edit highlight); every store, Vendora too, gets two seeded highlights with its logo as the cover; seeded comments get likes.
- [x] **14F.15** `client`: the number counter rolls like a real counter (per-column strips, one extra turn for the last digits), leading columns take no width, the server draws 0 (no blank numbers on reload); big counts read compact (1.2K) app-wide.
- [x] **14F.16** `client`: no loading states in stories: rings open the viewer at once, the row comes with the page (home and stores pages) and stays hidden until the watched order is known; comment ⋯ is a popover with likes beside it; a round black send button; confirm sheets rise inside the story box; the reply strip animates out; the reply rail ends exactly at the last elbow at every zoom; Shop rises from behind the bottom bar.
- [x] **14F.17** `client`: sheets and menus no longer stutter on first open: `group-has-*` radio styles (checkout, delivery place, seller and admin pickers) restyled the whole page on every insertion; they use `peer-checked:` now.
- [x] **14F.18** `server`: flash deals are sales that end within 24 hours (no "130 hours left" countdowns); repeating demo sales renew by whole days.
- [x] **14F.19** `client`: smoother viewer: Shop slides down behind the bar as the next one rises (no jump), run off the main thread; cookies are read once per task (a story change read them hundreds of times, ~100ms); members' seen stories come from their account only; the phone home bar's bottom line shows only once the page scrolls; `useMe` stays pending while the page hydrates (fixes a hydration error on panels).
- [x] **14F.20** `client`: signing out never sends anyone to sign-in outside the panels: a background read's 401 (seen stories, own stories) hands over to `/login` only on `/account`, `/seller`, `/admin` and `/checkout`; elsewhere the page turns into its guest version. The stories row and highlights keep their last answer while signing in or out asks again, so they never close and reopen.
- [x] **14F.21** `client`: the home stories row stays hidden until the feed, the person's seen stories and their own ring are all known (and absent with nothing to watch), then opens once the browser is idle, over 0.5s with a slow start; the page's gap between sections opens inside it instead of snapping in. Members' seen list is asked for alongside `/me`.
- [x] **14F.22** `client`: the home stories row sits inside `Suspense`: it reads `?story=`, and without the boundary each 60-second rebuild of the static home page failed and production showed the 404 page (#114).
- [x] **14F.23** `client`: the stories row opens a frame after it is ready (no idle wait), over 0.35s; a ring with no story yet ("Your story") is filled by the logo, with no empty gap. Back on the home page from another page it is simply open (no reopen); store logos load at three times their size, sharp on 3x screens.
- [x] **14F.24** `server` + `client`: `GET /demo` says when the demo was last reset; each browser checks it once per visit and, after a reset, clears what it kept (storage and cookies, except CSRF) and reloads, so a reset starts everyone from nothing. The reset already rebuilds stories, comments, likes and highlights.
- [x] **14F.25** `client`: a browser whose last profile could post stories (seller, or admin for Vendora) asks for its own stories while the profile loads, not after it, so the stories row no longer waits two requests in a row on phones.
- [x] **14F.26** `client` + `server`: a story request that finds the story gone (past its time, deleted, or a demo reset while the page stayed open) closes the viewer with "This story is no longer available" and refreshes the rows, instead of "Something went wrong" on every like and comment; on iPhone the keyboard no longer shows the page through below the comments sheet, and the comment inputs show no "AutoFill Contact" bar; the reset time is stamped when a reset ends.
- [x] **14F.27** `client` + `server`: story photos of any size and shape: shown whole in the viewer (and the new-story previews) with the photo's own blurred copy filling around it; big photos shrink in the browser to 2560px (JPEG) before upload, the server keeps up to 2560px on the longest side (was 1080×1920), the photo limit is 50 MB. The phone story ⋯ menu has no Cancel row. Only admins delete or restore comments. Story videos start with sound (muted only where the browser blocks it).
- [x] **14F.28** `client` + `server`: the stories row opens with the page for everyone: a signed-in page asks for the profile, watched stories and (for posters) its own stories from an inline script while the HTML loads, and the api client uses those answers; `/me/stories` reads only ids. The phone viewer keeps to the part of the screen the keyboard leaves and paints white all around while it is up, so Safari's see-through bars show no page; the comment and highlight fields are one-line textareas (no "AutoFill Contact"). Add to highlight ticks change at once and save on Done. The home row is one sequence with the person's own story first, so back from the first store and forward from their own story move on instead of stopping. While the keyboard is up for a comment on a phone, the comments sheet rises to full height, square and without its grabber (only if it wasn't full already), and an empty list shrinks to its title; both go back when the keyboard goes down, even if the field stays focused.
- [x] **14F.29** `client`: story sheets close like native ones: they follow the finger with no lag (a phone rule had put a 0.25s ease on the drag), a flick down closes them, and pulling the list down from its top drags the sheet. With the keyboard up the phone viewer still covers the whole screen, white, and only its content keeps to the part left above the keyboard, so iOS 26's clear bars over the keyboard never show the page; a text field is lifted out of sight for the frame it focuses in, so Safari doesn't scroll or pan the screen as the keyboard comes and goes.
- [x] **14F.30** `client`: story sheets don't bounce past the list's end at full height (no story under their bottom), and leaving a sheet's field glides the content down with the keyboard at once, instead of waiting for iOS's late viewport report and jumping.
- [x] **14F.31** `client` + `server`: story comments come newest first, and a posted one shows on top at once (a reply under its comment) without waiting for the list to reload; the send button keeps the field focused, so the keyboard and sheet stay still; the footer's "Add a comment" opens the sheet with its field focused. Admins aren't counted or listed as viewers of Vendora's own stories. Photos that don't fill the story sit on black, with no blurred copy around them.
- [x] **14F.32** `client`: posting a comment ends focus mode by itself, after the new comment has slid open, so the keyboard and sheet go down after it; the rows glide against the list (Motion `layoutRoot`), so the sheet moving never makes them slide back.
- [x] **14F.33** `client` + `server`: **Edit story** in the ⋯ menu of one's own live story: its caption and tagged products in a sheet (the posting dialog's fields), saved by `PATCH /seller/stories/:id`; only in its first 24 hours, never from a highlight or on a drawn story; the open viewer shows the change at once.
- [x] **14F.34** `client` + `server`: every live story can be edited, demo ones (no end, D28) and drawn ones included; a photo story's caption sits lower when it has no Shop button.
- [x] **14F.35** `server`: two kinds of stories (owner, 2026-12-30): a store's own end after 24 hours unless a Highlight keeps them; the generator's batch (1–3 drawn, captioned stories for every active store) is replaced every 36 hours, the old batch deleted (a highlighted one stays in its Highlight, out of the row). The seed has no live stories, only its Highlights' older ones; `db:seed:demo` and "Reset demo data" write a fresh batch at once; the old never-ending demo stories turn ordinary at the next tick.
- [x] **14F.36** `client`: the stories row never opens late after signing in: `StoriesOnSignIn` (in the locale layout) asks for `/me/stories` and the own ring as soon as the person is known, during the sign-in check mark, so the page they land on opens the row with its first paint (measured: same frame on 390px and 1440px).
- [x] **14F.37** `client`: a video story's bar follows the video (`currentTime / duration`) instead of `durationMs`, and ends with it; and speed for phones (owner, 2026-12-30): the bar scales instead of changing width (no repaint per frame), the viewer's drags write styles instead of re-rendering on every move, the hearts, store likes, review votes and cart actions take the router from one bridge (`~/i18n/router`) so a URL change (a story opening) no longer re-renders them all, and a signed-in person's stories row opens from what this browser kept last time while it refreshes.
- [x] **14F.38** `client` + `server`: posting a comment or reply no longer refetches every stories query (their answers landed mid-animation, the jump that came sometimes): the count goes up in place, and focus mode ends once the row has slid open and the list is back at its top. Generated batches are fixed by their number, so the stories cached before a demo reset still open after it (owner, 2026-12-30).
