# Dán ảnh vào nội dung bài viết — kế hoạch triển khai

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dán file ảnh vào trình soạn thảo bài viết tạo khối ảnh mới và mở hộp Chỉnh ảnh; huỷ thì khối biến mất; dán nhiều ảnh thì chỉnh lần lượt.

**Architecture:** `ImageTool` khai báo `pasteConfig.files` và `onPaste`, đi lại luồng `useLocal` sẵn có. `useImageEditor` đổi từ "edit mới huỷ edit cũ" sang hàng chờ.

**Tech Stack:** Editor.js 2.31 (`pasteConfig`, `FilePasteEvent`, `api.blocks`), React 19, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-07-paste-image-design.md`

## Global Constraints

- Làm tiếp trên nhánh `feat/image-crop`; commit ký GPG; `git add` từng file.
- Node 24: `export PATH="$HOME/.nvm/versions/node/v24.0.2/bin:$PATH"`.
- MIME nhận khi dán đúng 4 loại: `image/jpeg`, `image/png`, `image/webp`, `image/avif`.
- Chữ lỗi dùng lại nguyên văn: `Bạn không có quyền tải ảnh lên`, `Chỉ nhận ảnh JPEG, PNG, WebP hoặc AVIF.`
- Mỗi task xong: `npm run -s typecheck && npm run -s lint && npx vitest run --maxWorkers=4`.

## Review Focus

1. Dán 2 ảnh liền: hai hộp chỉnh mở **lần lượt**, cả hai khối nhận đúng ảnh của mình. → Task 1 (hàng chờ) + Task 2.
2. Huỷ khối do dán: khối bị xoá; huỷ khối tạo bằng nút: khối giữ nguyên. → Task 2.
3. Dán khi không có quyền tải ảnh: không mở hộp chỉnh, khối hiện lỗi. → Task 2.
4. Rời trang khi hộp đang mở hoặc đang có ảnh chờ: mọi `edit()` trả `null`, không treo. → Task 1.

---

### Task 1: Hàng chờ trong `useImageEditor`

**Files:**
- Modify: `src/features/media/hooks/use-image-editor.tsx`
- Test: `src/features/media/components/image-edit-dialog.test.tsx` (khối `describe('useImageEditor')`)

**Interfaces:**
- Produces: `edit(file, aspect)` giữ nguyên chữ ký `Promise<File | string | null>`; khi hộp đang mở, lần gọi mới **chờ đến lượt** (FIFO). Unmount → mọi lần gọi đang mở/chờ resolve `null`, URL xem trước bị revoke.

- [ ] **Step 1: Sửa test hiện có + thêm test** (thất bại):
  - Thay `a second edit while one is open resolves the first with null` bằng `queues a second edit until the first ends`: gọi `edit` hai lần (hai file `a.jpg`, `b.jpg`); chỉ một dialog `Chỉnh ảnh`; bấm `Dùng ảnh này` → kết quả 1 là file `a.jpg`; dialog thứ hai hiện ra; bấm `Huỷ` → kết quả 2 là `null`; không còn dialog.
  - `resolves every open or queued edit with null on unmount`: hai `edit` rồi `unmount()` → cả hai resolve `null`.
  - Harness cần cho truyền tên file để phân biệt (`data-image` của cropper không đủ vì là blob url).
- [ ] **Step 2: Chạy, phải FAIL.**
- [ ] **Step 3: Cài đặt**: thay `resolver` đơn bằng `queue: { file, aspect, resolve }[]` trong `useRef`; `job` (state) là phần tử đầu; `finish` resolve phần tử đầu, revoke URL, mở phần tử kế (tạo URL mới). Cleanup unmount: resolve `null` cho mọi phần tử, revoke URL đang mở. Kiểm tra định dạng (`validateImageType`) vẫn chạy ngay khi gọi, không xếp hàng.
- [ ] **Step 4: Chạy, phải PASS** + kiểm tra toàn bộ (Global Constraints).
- [ ] **Step 5: Commit** `feat(media): queue image edits instead of cancelling the open one`

---

### Task 2: Dán ảnh vào khối ảnh của Editor.js

**Files:**
- Modify: `src/features/posts/components/editor/tools/image-tool.ts`
- Test: `src/features/posts/components/editor/editor-tools.test.ts`

**Interfaces:**
- Consumes: `ImageToolConfig.editImage` (đã có), `BlockToolConstructorOptions.api` (`api.blocks.getBlockIndex(id)`, `api.blocks.delete(index)`), `block.id`.
- Produces:
  ```ts
  static get pasteConfig(): PasteConfig; // { files: { mimeTypes: ['image/jpeg','image/png','image/webp','image/avif'] } }
  onPaste(event: PasteEvent): void;      // chỉ xử lý event.type === 'file'
  ```

- [ ] **Step 1: Viết test thất bại** (helper `mount` nhận thêm `api` và `block.id`, mặc định như cũ):
  - `accepts exactly the four image types on paste`: `expect(ImageTool.pasteConfig).toEqual({ files: { mimeTypes: [4 loại] } })`.
  - `edits a pasted image and keeps it`: `tool.onPaste(fileEvent(png))` → `editImage` gọi với file đó → `addLocalImage` gọi với file đã chỉnh → `img` có src `blob:http://localhost/k1`.
  - `removes the pasted block when the edit is cancelled`: `editImage` → `null` → `api.blocks.delete` gọi với `getBlockIndex(block.id)`.
  - `keeps a button-made block when the edit is cancelled`: (đã có test `keeps nothing when the edit is cancelled`) thêm `expect(api.blocks.delete).not.toHaveBeenCalled()`.
  - `refuses a paste without upload permission`: `canUpload: () => false` → `editImage` không gọi; `role="alert"` `Bạn không có quyền tải ảnh lên`.
  - `fileEvent(file)` = `{ type: 'file', detail: { file } } as unknown as PasteEvent`.
- [ ] **Step 2: Chạy, phải FAIL.**
- [ ] **Step 3: Cài đặt**: lưu `api` trong constructor; `onPaste` → nếu không `canUpload()` thì `error = NO_UPLOAD; draw()`; không thì `void this.useLocal(file, { pasted: true })`. Trong `useLocal`, `edited === null && pasted` → `api.blocks.delete(api.blocks.getBlockIndex(this.block.id))`.
- [ ] **Step 4: Chạy, phải PASS** + kiểm tra toàn bộ.
- [ ] **Step 5: Kiểm tra trên dev server 5173**: dán 1 ảnh (dispatch `ClipboardEvent('paste')` với `DataTransfer` chứa file PNG vào khối đang focus) → hộp chỉnh mở → `Dùng ảnh này` → khối ảnh; dán rồi `Huỷ` → không còn khối rỗng; dán 2 ảnh → hai hộp lần lượt.
- [ ] **Step 6: Commit** `feat(posts): paste an image into the post to edit and keep it` (kèm spec + plan này).
