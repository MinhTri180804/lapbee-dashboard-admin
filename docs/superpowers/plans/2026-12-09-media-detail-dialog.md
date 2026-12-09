# Chi tiết ảnh trong dialog — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Mở chi tiết ảnh trong một dialog hai cột ở mọi cỡ màn hình, có nút ‹ › / phím ←→ để đi ảnh trước/sau.

**Architecture:** `MediaDetailPanel` → `MediaDetailDialog`: `Dialog` (cỡ mới `large`) luôn mở khi có `?id`, nội dung
key theo `id`. Trang tính ảnh trước/sau từ `items` đã tải và truyền xuống. Form đang sửa dở báo `dirty` lên dialog để
hỏi trước khi chuyển/đóng.

**Tech Stack:** React 19, react-router, TanStack Query, react-hook-form, CSS Modules, Vitest + Testing Library + MSW.

**Spec:** `docs/superpowers/specs/2026-12-09-media-detail-dialog-design.md`

## Global Constraints

- Chuỗi giao diện tiếng Việt, đúng chữ: "Chi tiết ảnh", "Ảnh trước", "Ảnh sau", "Bỏ thay đổi chưa lưu?", "Bỏ", "Ở lại".
- Không đổi logic form, API, MediaPicker.
- Chuyển ảnh ghi URL bằng `replace`; mở ảnh từ lưới vẫn `push`.
- Node 24; commit ký GPG, `git add` từng file.

## Review Focus

- Phím ←/→ khi con trỏ trong ô Tên/Alt phải di chuyển con trỏ chữ, không chuyển ảnh → test trong Task 2.
- Phím ←/→ khi một dialog con (Chuyển ảnh tới / Xoá / Bỏ thay đổi) đang mở không được chuyển ảnh → test trong Task 2.
- Đang lưu/xoá (`busy`) mà bấm › → nút tắt, không chuyển → Task 2 (tắt nút khi `deleting` hoặc mutation đang chạy).
- Ảnh vừa xoá: dialog đóng như cũ (không nhảy sang ảnh kế) → test xoá hiện có giữ nguyên.
- `?id` không có trong danh sách đã tải → ẩn ‹ › và bộ đếm → test trong Task 2.

---

### Task 1: Dialog hai cột thay cho panel

**Files:**
- Modify: `src/shared/ui/Dialog.tsx`, `src/shared/ui/Dialog.module.css` — thêm `size: 'large'` (960px, `max-width: none`).
- Rename/modify: `src/features/media/components/MediaDetailPanel.tsx` → `MediaDetailDialog.tsx` (+ `.module.css`).
- Modify: `src/features/media/pages/MediaLibraryPage.tsx`, `MediaLibraryPage.module.css` — bỏ `useNarrowPanel`, `data-panel`, cột 340px.
- Test: `src/features/media/components/media-detail.test.tsx`, `src/features/media/pages/media-library.test.tsx`.

**Interfaces:**
- Produces: `MediaDetailDialog({ id, ownMoves?, onClose, nav? })`, `nav` thêm ở Task 2.
  Bên trong: `MediaDetail` (key = `id`, giữ `deleting`, query) → `DetailForm` thêm prop `onDirtyChange(dirty: boolean)`.

- [ ] Đổi test: `panel()` → `screen.getByRole('dialog', { name: 'Chi tiết ảnh' })`; mọi `complementary` → `dialog`.
- [ ] Thêm test `asks before closing with unsaved edits`: gõ vào alt → bấm "Đóng" → thấy dialog "Bỏ thay đổi chưa lưu?";
  "Ở lại" → URL còn `id`, alt còn chữ; "Đóng" lần nữa → "Bỏ" → `router.state.location.search === ''`.
- [ ] Chạy `npx vitest run src/features/media` — FAIL.
- [ ] Làm: luôn render `<Dialog open size="large" title="Chi tiết ảnh">`; `DetailForm` bố cục grid `image | info`, hàng
  `.actions` trải 2 cột; cột info `overflow:auto`, ảnh `max-height: min(640px, 100dvh - 220px)`; dưới 720px xếp dọc.
  Đóng khi dirty → `ConfirmDialog` (title "Bỏ thay đổi chưa lưu?", confirm "Bỏ", cancel "Ở lại").
- [ ] Chạy lại test media — PASS; `npm run typecheck && npm run lint`.
- [ ] Commit `feat(media): open the image detail in a two-column dialog`.

### Task 2: Ảnh trước / ảnh sau

**Files:**
- Modify: `MediaDetailDialog.tsx` (+ css), `MediaLibraryPage.tsx`.
- Test: `media-detail.test.tsx`.

**Interfaces:**
- Consumes: `MediaDetailDialog` từ Task 1.
- Produces: prop `nav?: { index: number; total: number; prev: (() => void) | null; next: (() => void) | null; loadingNext: boolean }`.
  Trang tính: `index = items.findIndex(id)`; `-1` → `nav` undefined. `total` = `list.data.pages[0].total`.
  `next` ở ảnh cuối khi `hasNextPage` → `fetchNextPage()` rồi mở ảnh `index+1` khi `items` dài ra (state `pendingNext`).

- [ ] Test `goes to the next and previous image with the buttons and keys`: mở ảnh 1 → thấy "1 / 2", "Ảnh trước" tắt;
  bấm "Ảnh sau" → `id` = ảnh 2, thấy "2 / 2", "Ảnh sau" tắt; `{ArrowLeft}` trên body → về ảnh 1; history không tăng
  (`router.state.historyAction === 'REPLACE'`).
- [ ] Test `arrow keys inside a field or a nested dialog do not switch`: focus ô Tên, `{ArrowRight}` → `id` không đổi.
- [ ] Test `asks before switching with unsaved edits` (thay test `starts fresh when another image is opened`): gõ alt →
  "Ảnh sau" → "Bỏ" → thấy alt ảnh 2 "Ảnh hai", "Lưu thay đổi" tắt.
- [ ] Test `loads the next page from the last image`: list 45 ảnh, mở ảnh 40 → "Ảnh sau" → `id` = ảnh 41, list `page=2`.
- [ ] Test `hides the arrows for an image outside the list`: `?id=` ảnh 9 không có trong list → không có "Ảnh sau".
- [ ] Chạy — FAIL. Làm: nút tròn `IconButton` (ChevronLeft/Right) đè mép vùng ảnh; bộ đếm cạnh meta; `keydown` trên
  `window` bỏ qua khi `e.target` là input/textarea/contenteditable hoặc khi có confirm/move dialog con đang mở; nút tắt
  khi `busy || deleting`. Chạy lại — PASS; typecheck, lint, toàn bộ `npx vitest run`.
- [ ] Commit `feat(media): step to the previous or next image in the detail dialog`.
