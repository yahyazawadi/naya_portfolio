# Naya Portfolio — Upgrade & Fix Checklist

Compiled from Telegram exports (`ChatExport_2026-12-17` & `ChatExport_2026-12-17 (1)`), voice notes, screenshots, and live testing.

---

## 1. Admin & Content Management
- [x] **Site Text, CV / Bio & Home Sections Editor** (`بدي ميزة تعديل الكتابات`, Export 2 `audio_1`, `audio_2`)
  - Added `site_content` table in `schema.sql` (auto-created on first read/write in `app/actions/content.ts`).
  - Added **Site Text & Bio** tab in `/admin` (`app/admin/page.tsx`) to edit Home Hero intro, About Me / CV paragraphs, email, Instagram, and the Home Page category cards (add/remove/reorder).
  - Pre-populated with Naya's updated Damascus University + Spacetoon bio (`#158`, `#159`) and fixed `"craftrs"` → `"crafts"` typo (`lib/siteContentDefaults.ts`, `app/page.tsx`, `components/Footer.tsx`).
- [x] **Section / Group Reordering** (Export 1 `#69`–`#72`)
  - Separated the **Manage** tab in `/admin` into 4 category sections wiصth filter pills (`All`, `Digital Art & Illustrations`, `Traditional Art & Crafts`, `Graphic Design`, `Animation & Motion Graphic`).
  - Added instant optimistic **↑ / ↓** reorder buttons per section (`display_order` in `app/actions/portfolio.ts`).
- [x] **Instant Admin Tab Switching**
  - Prefetched portfolio groups & site content once on mount; removed duplicate fetches and transition delays.
- [x] **Dark-Themed Calendar Picker**
  - Replaced native white `<input type="date">` popup with `components/DarkDatePicker.tsx`.
- [x] **Removed Unused Storage Maintenance Card**
  - Removed the R2 orphan cleanup UI block from `/admin` Manage tab.
- [x] **Unforgeable Admin Auth Session**
  - Upgraded `admin_session` cookie from static `'authenticated'` to an `httpOnly` **HMAC-SHA256 signed token** (`lib/authToken.ts`, `app/actions/auth.ts`, `middleware.ts`, `components/SmartImage.tsx`).

---

## 2. Gallery Layout & Ordering
- [x] **Uncropped Justified-Row Desktop Gallery + Vertical Mobile Layout** (Export 2 `photo_1`, `photo_2`, `audio_3`, *"بدي الصور تاخد شكل الاساسي"*, Export 1 `audio_6`, `audio_7`)
  - **Wide desktop (`>= 1024px`)**: Justified row gallery using natural aspect ratios (no cropping, max 3/row, `3.7` row threshold so 16:9 videos sit 2-per-row).
  - **Medium / half-screen (`768px–1023px`)**: Justified row gallery capped at 2/row.
  - **Mobile (`< 768px`)**: Clean single-column vertical layout in exact `0, 1, 2, 3...` order.
  - Video tiles use `cursor-pointer`; image tiles use `cursor-zoom-in`.

---

## 3. Lightbox & Image Viewer
- [x] **Close (`X`) Button Always Visible** (Export 1 `audio_8`, Export 2 `photo_3`, `audio_4`)
  - Portaled `Lightbox` to `document.body` (`z-[99999]`) above Navbar with a high-contrast dark pill `X` button.
- [x] **Full-Screen Image Sizing & Zoom/Pan** (Export 2 `photo_3` *"الصور عم تطلع صغيرة"*, `audio_5`)
  - Sized Lightbox media container to `w-[92vw] h-[86vh]`.
  - Added Zoom In / Zoom Out / Reset controls, scroll-wheel zoom, double-click/double-tap zoom, and drag-to-pan.
- [x] **Browser Back Button Handling** (Export 2 `audio_4`)
  - Wired `popstate` history state so Back closes Lightbox → returns to groups → returns to category/home.
- [x] **Admin-Only Image/Video Download Button** (Export 1 `#6`, `#14` *"انت تحملي الصورة"*)
  - Shown in Lightbox **only when signed in as admin** (`isAdminSession()`), downloading via `/api/proxy` blob.

---

## 4. Video Player & Playback
- [x] **Audio / Sound Fixed** (Export 1 `audio_2`, `audio_8`)
  - Fixed `muted` prop handling in `components/CustomVideoPlayer.jsx` so Lightbox videos play with sound (with muted fallback if blocked by browser autoplay policy).
  - Fixed `/admin` WebM converter (`captureStream`) audio loss by routing audio silently via `AudioContext.createMediaStreamDestination()` (`vp9,opus`).
- [x] **No Autoplay or Auto-Scroll in Gallery Grid** (Export 1 `#56`–`#59`, `audio_4`, `audio_8`)
  - Removed `scrollIntoView` and inline grid autoplay; grid shows poster/thumbnail with a centered Play badge, and videos only play (looped, `#7`) inside the Lightbox.
- [x] **Buffering, Frame Rate & Compression** (Export 1 `audio_1`, `audio_3`)
  - Added `preload="auto"` + `canplaythrough` buffering state.
  - Removed `backdrop-blur-md` from the full-screen Lightbox overlay, memoized static `<style>` in `CustomVideoPlayer.jsx`, throttled `timeupdate` React state updates to 250ms, and updated `/admin` converter to `captureStream(30)` at `1.5 Mbps` in-viewport (`opacity: 0.001`).
- [x] **Consistent Portfolio Player UI**
  - Hid LMS-only buttons (`Copy Frame`, `PiP`, `1.0x` speed, `CC` when no tracks), matched `#48ABBF` / `#051C30` palette, removed `"Gallery image X"` title, and optically centered Play & `<` / `>` buttons.

---

## 5. Display & Scaling
- [x] **Fixed 2K / Default Zoom & Login Cutoff**
  - Removed compounded `zoom: 75%` (`56.25%` effective scale) from `html, body` in `app/globals.css`.

---

## 6. Remaining Optional / Low-Priority Items
- [ ] **Hero City Bottom Gradient Fade** (Export 1 `#41`–`#43` — dark-blue-to-transparent gradient over the bottom edge of the city artwork; marked *"لبعدين اظن"*).

