# Phase 03: Home

> **Goal:** the home page, desktop and phone, exactly as the approved boards, from real (seeded) data.
> **PRD:** §4.21, §12.2, §14.4, §14.5, §14.6.

---

## Task 3A: Home, top half

Branch `feat/3a-home-top` · PR `feat(home): hero, categories and flash deals`

Boards: `Main`, `MobileHome`, `ProductCard`

- [ ] **3A.1** `server`: `GET /home` (banners, featured categories, flash-deal offers with end times), cached per locale.
- [ ] **3A.2** `client`: The one `ProductCard` (§14.5: photo, color dots, heart placeholder wired in 5E, score + brand, price group, stock line, hover frame).
- [ ] **3A.3** `client`: Hero carousel + wallet/side cards, category cards, flash deals strip with live countdowns; phone versions (snap rows, 16px edges).

**Done when:** the top half matches `Main` and `MobileHome`; countdowns tick; cards in a row have equal heights.

---

## Task 3B: Home, bottom half

Branch `feat/3b-home-rows` · PR `feat(home): product rows, recently viewed, brands and stores`

Boards: `Main`, `MobileHome`

- [ ] **3B.1** `server`: Rows (best sellers, new arrivals, per-category), popular brands and stores; `Visit` recording endpoint + `GET /me/visits` (used by "Recently viewed").
- [ ] **3B.2** `client`: Product rows with sliders, Recently viewed (signed in, hidden when empty), brands strip, Popular stores; phone versions.

**Done when:** the whole home page matches the boards in en and fa; data comes from the API.
