# Cắt và đổi cỡ ảnh trước khi tải lên — kế hoạch triển khai

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Một hộp "Chỉnh ảnh" (cắt theo khung, zoom, chọn cỡ) mở ra mỗi khi chọn ảnh từ máy cho banner bài viết, ảnh trong bài, chân dung thành viên và ảnh Timeline; file đã chỉnh đi tiếp vào luồng tải lên sẵn có.

**Architecture:** Phần tính toán thuần (`model/image-edit.ts`) + bước xuất ảnh bằng canvas (`model/export-image.ts`) + `ImageEditDialog` dựng trên `react-easy-crop` và `Dialog` + hook `useImageEditor()` trả `{ edit, dialog }` (cùng kiểu `useLibraryPick` trong `PostEditorPage`). Các nơi dùng gọi `await edit(file, aspect)` trước luồng cũ. Không sửa backend.

**Tech Stack:** React 19, TypeScript 6, Vite 8, Vitest 5 + Testing Library (jsdom), CSS modules, `react-easy-crop@^6.2.5` (MIT).

**Spec:** `docs/superpowers/specs/2026-12-07-image-crop-before-upload-design.md`

## Global Constraints

- Node 24: `export PATH="$HOME/.nvm/versions/node/v24.0.2/bin:$PATH"` trước mọi lệnh npm.
- Nhánh `feat/image-crop` tách từ `develop`; PR vào `develop`. Không merge PR.
- Commit ký GPG; `git add` từng file cụ thể; không commit `dev-credentials.local`.
- Chữ giao diện tiếng Việt, đúng nguyên văn: tiêu đề `Chỉnh ảnh`; nút `Huỷ`, `Dùng ảnh này`; nhãn `Thu phóng`, `Khung`, `Cỡ ảnh`; khung `Tự do`, `16:9`, `4:3`, `1:1`, `4:5`; cỡ `Lớn · 1920`, `Vừa · 1280`, `Nhỏ · 800`, `Giữ gốc`; dòng kết quả `Kết quả: {w} × {h} px`; lỗi `Không xử lý được ảnh này.`
- Cỡ tính theo **cạnh dài** của vùng cắt; **không bao giờ phóng to**.
- Không chỉnh gì (khung `Tự do`, vùng cắt = cả ảnh, cỡ `Giữ gốc`) → trả **đúng file gốc**.
- Định dạng giữ nguyên (JPEG/PNG/WebP, chất lượng 0.9); AVIF → AVIF nếu trình duyệt mã hoá được, không thì WebP (đổi đuôi `.webp`).
- Khung: banner khoá 16:9; chân dung khoá 4:5; ảnh trong bài và Timeline: `Tự do` (mặc định), 16:9, 4:3, 1:1, 4:5.
- CSP: `react-easy-crop` dùng `disableAutomaticStylesInjection` + import `react-easy-crop/react-easy-crop.css`; không thêm hash mới vào `src/csp-hashes.ts`.
- Kiểm tra trước khi xong mỗi task: `npm run typecheck`, `npm run lint`, `npx vitest run <file test>`.

## Review Focus

1. **Ảnh gốc nhỏ hơn mọi preset** (vd. 600×400): chỉ `Giữ gốc` bật, mặc định `Giữ gốc`, ảnh không bị phóng to. → test trong Task 1 (`sizeEnabled`, `defaultSize`) và Task 3.
2. **Ảnh > 10 MB nhưng được thu nhỏ**: loại kiểm tra định dạng trước khi mở hộp, kiểm tra 10 MB **sau** khi chỉnh; nếu giữ gốc thì vẫn báo `Ảnh vượt quá 10 MB.` → test trong Task 4 (CoverField).
3. **Định dạng không nhận** (vd. GIF): báo lỗi ngay, không mở hộp chỉnh. → test trong Task 3 (`useImageEditor`).
4. **Huỷ / đóng hộp bằng Esc**: không có ảnh nào được giữ hay tải lên, nút vẫn dùng lại được. → test trong Task 3 và Task 5 (MediaPicker không gửi request).
5. **Hộp chỉnh lồng trong `MediaPicker`** (dialog trong dialog): Esc ở hộp chỉnh chỉ đóng hộp chỉnh, không đóng `MediaPicker`. → test trong Task 5.

---

### Task 1: Phần tính toán thuần (`image-edit.ts`)

**Files:**
- Create: `src/features/media/model/image-edit.ts`
- Test: `src/features/media/model/image-edit.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export type AspectChoice = 'free' | number;
  export type CropAspect = { locked: number } | { choices: AspectChoice[]; initial: AspectChoice };
  export type SizeChoice = 1920 | 1280 | 800 | 'original';
  export const SIZE_CHOICES: readonly SizeChoice[]; // [1920, 1280, 800, 'original']
  export const COVER_ASPECT: CropAspect;    // { locked: 16 / 9 }
  export const PORTRAIT_ASPECT: CropAspect; // { locked: 4 / 5 }
  export const FREE_ASPECT: CropAspect;     // { choices: ['free', 16/9, 4/3, 1, 4/5], initial: 'free' }
  export type PixelArea = { x: number; y: number; width: number; height: number };
  export type Size = { width: number; height: number };
  export function sizeEnabled(area: Size, size: SizeChoice): boolean;
  export function defaultSize(area: Size): SizeChoice;
  export function targetSize(area: Size, size: SizeChoice): Size;
  export function isUnchanged(area: PixelArea, natural: Size, aspect: AspectChoice, size: SizeChoice): boolean;
  export function outputType(inputType: string): string; // mime xuất mong muốn (avif giữ avif)
  export function renameFor(name: string, type: string): string;
  export function aspectLabel(a: AspectChoice): string; // 'Tự do' | '16:9' | '4:3' | '1:1' | '4:5'
  ```

- [ ] **Step 1: Tạo nhánh**

```bash
git switch develop && git pull --ff-only && git switch -c feat/image-crop
```

- [ ] **Step 2: Viết test thất bại** `image-edit.test.ts`:

```ts
describe('targetSize', () => {
  it('scales the long edge down to the preset', () => {
    expect(targetSize({ width: 4000, height: 2250 }, 1920)).toEqual({ width: 1920, height: 1080 });
    expect(targetSize({ width: 2000, height: 2500 }, 1280)).toEqual({ width: 1024, height: 1280 });
  });
  it('never upscales and keeps the crop for original', () => {
    expect(targetSize({ width: 600, height: 400 }, 1920)).toEqual({ width: 600, height: 400 });
    expect(targetSize({ width: 3001, height: 1999 }, 'original')).toEqual({ width: 3001, height: 1999 });
  });
  it('rounds and never returns 0', () => {
    expect(targetSize({ width: 5000, height: 1 }, 800)).toEqual({ width: 800, height: 1 });
  });
});
describe('sizeEnabled / defaultSize', () => {
  it('disables presets larger than the long edge; original is always on', () => {
    const a = { width: 1500, height: 1000 };
    expect(SIZE_CHOICES.map((s) => sizeEnabled(a, s))).toEqual([false, true, true, true]);
    expect(sizeEnabled({ width: 600, height: 400 }, 800)).toBe(false);
  });
  it('defaults to 1920 above 1920, otherwise original', () => {
    expect(defaultSize({ width: 4000, height: 3000 })).toBe(1920);
    expect(defaultSize({ width: 1920, height: 1080 })).toBe('original');
    expect(defaultSize({ width: 600, height: 400 })).toBe('original');
  });
});
describe('isUnchanged', () => {
  const natural = { width: 1200, height: 800 };
  it('is true only for free + whole image + original', () => {
    expect(isUnchanged({ x: 0, y: 0, width: 1200, height: 800 }, natural, 'free', 'original')).toBe(true);
    expect(isUnchanged({ x: 0, y: 0, width: 1200, height: 800 }, natural, 'free', 800)).toBe(false);
    expect(isUnchanged({ x: 0, y: 0, width: 1200, height: 800 }, natural, 16 / 9, 'original')).toBe(false);
    expect(isUnchanged({ x: 10, y: 0, width: 1190, height: 800 }, natural, 'free', 'original')).toBe(false);
  });
});
describe('outputType / renameFor / aspectLabel', () => {
  it('keeps jpeg, png, webp, avif', () => {
    expect(['image/jpeg', 'image/png', 'image/webp', 'image/avif'].map(outputType))
      .toEqual(['image/jpeg', 'image/png', 'image/webp', 'image/avif']);
  });
  it('swaps the extension to match the type', () => {
    expect(renameFor('anh.chup.avif', 'image/webp')).toBe('anh.chup.webp');
    expect(renameFor('bia.JPG', 'image/jpeg')).toBe('bia.JPG');
    expect(renameFor('khongduoi', 'image/png')).toBe('khongduoi.png');
  });
  it('labels aspects', () => {
    expect(FREE_ASPECT).toEqual({ choices: ['free', 16 / 9, 4 / 3, 1, 4 / 5], initial: 'free' });
    expect((FREE_ASPECT as { choices: AspectChoice[] }).choices.map(aspectLabel))
      .toEqual(['Tự do', '16:9', '4:3', '1:1', '4:5']);
  });
});
```

`renameFor` giữ nguyên tên nếu đuôi hiện tại đã khớp type (`.jpg`/`.jpeg` đều khớp JPEG, không phân biệt hoa thường).
`isUnchanged` so vùng cắt với ảnh gốc, cho lệch tối đa 1 px (react-easy-crop làm tròn).

- [ ] **Step 3: Chạy test, phải FAIL** — `npx vitest run src/features/media/model/image-edit.test.ts` → lỗi không tìm thấy module.
- [ ] **Step 4: Viết `image-edit.ts`** theo Interfaces ở trên.
- [ ] **Step 5: Chạy test, phải PASS**, rồi `npm run typecheck && npm run lint`.
- [ ] **Step 6: Commit**

```bash
git add src/features/media/model/image-edit.ts src/features/media/model/image-edit.test.ts
git commit -S -m "feat(media): add crop and resize math for the image editor"
```

---

### Task 2: Xuất ảnh bằng canvas (`export-image.ts`) + giả lập canvas trong test

**Files:**
- Create: `src/features/media/model/export-image.ts`
- Modify: `src/test/setup.ts` (giả lập canvas + `createImageBitmap`, dùng chung cho mọi test sau)
- Test: `src/features/media/model/export-image.test.ts`

**Interfaces:**
- Consumes: `PixelArea`, `Size`, `outputType`, `renameFor` (Task 1).
- Produces: `export async function exportImage(file: File, area: PixelArea, size: Size): Promise<File>` — ném lỗi khi không giải mã hoặc không mã hoá được.

- [ ] **Step 1: Thêm giả lập vào `src/test/setup.ts`** (jsdom không có canvas):
  - `globalThis.createImageBitmap` → `Promise.resolve({ width: 1600, height: 900, close() {} })`.
  - `HTMLCanvasElement.prototype.getContext` → đối tượng có `drawImage: vi.fn()` và `imageSmoothingQuality`, `imageSmoothingEnabled`.
  - `HTMLCanvasElement.prototype.toBlob(cb, type)` → `cb(new Blob(['x'], { type: type === 'image/avif' ? 'image/png' : type ?? 'image/png' }))` (giả lập trình duyệt không mã hoá được AVIF, giống hành vi thật: trả PNG).
- [ ] **Step 2: Viết test thất bại** `export-image.test.ts`:

```ts
it('draws the crop at the target size and keeps the type and name', async () => {
  const file = new File(['x'], 'bia.jpg', { type: 'image/jpeg' });
  const out = await exportImage(file, { x: 10, y: 20, width: 1600, height: 900 }, { width: 800, height: 450 });
  expect(out).toBeInstanceOf(File);
  expect(out.type).toBe('image/jpeg');
  expect(out.name).toBe('bia.jpg');
  const ctx = HTMLCanvasElement.prototype.getContext.call(document.createElement('canvas'), '2d');
  // drawImage(bitmap, sx, sy, sw, sh, 0, 0, 800, 450)
  expect(vi.mocked(ctx!.drawImage)).toHaveBeenLastCalledWith(expect.anything(), 10, 20, 1600, 900, 0, 0, 800, 450);
});
it('falls back to webp when avif cannot be encoded', async () => {
  const out = await exportImage(new File(['x'], 'a.avif', { type: 'image/avif' }),
    { x: 0, y: 0, width: 100, height: 100 }, { width: 100, height: 100 });
  expect(out.type).toBe('image/webp');
  expect(out.name).toBe('a.webp');
});
it('rejects when the image cannot be decoded', async () => {
  vi.spyOn(globalThis, 'createImageBitmap').mockRejectedValueOnce(new Error('bad'));
  await expect(exportImage(new File(['x'], 'x.png', { type: 'image/png' }),
    { x: 0, y: 0, width: 1, height: 1 }, { width: 1, height: 1 })).rejects.toThrow();
});
```

(Để assert `drawImage`, mock `getContext` trả về **cùng một** đối tượng context mỗi lần gọi.)

- [ ] **Step 3: Chạy test, phải FAIL.**
- [ ] **Step 4: Viết `exportImage`**: `createImageBitmap(file)` → canvas kích thước `size` → `imageSmoothingQuality = 'high'` → `drawImage(bitmap, area.x, area.y, area.width, area.height, 0, 0, size.width, size.height)` → `toBlob(type, 0.9)` bọc trong Promise. Nếu muốn `image/avif` mà blob trả về khác type đó, mã hoá lại với `image/webp`. `bitmap.close()` trong `finally`. Tên: `renameFor(file.name, blob.type)`.
- [ ] **Step 5: Chạy test, phải PASS**; chạy lại toàn bộ `npx vitest run` để chắc giả lập không làm hỏng test khác.
- [ ] **Step 6: Commit**

```bash
git add src/features/media/model/export-image.ts src/features/media/model/export-image.test.ts src/test/setup.ts
git commit -S -m "feat(media): export a cropped, resized image with canvas"
```

---

### Task 3: `ImageEditDialog` + hook `useImageEditor`

**Files:**
- Modify: `package.json`, `package-lock.json` (`npm install react-easy-crop@^6.2.5`)
- Create: `src/features/media/components/ImageEditDialog.tsx`, `ImageEditDialog.module.css`
- Create: `src/features/media/hooks/use-image-editor.tsx`
- Modify: `src/features/media/model/validate-image-file.ts` (thêm `validateImageType`)
- Modify: `src/features/media/index.ts`
- Modify: `src/test/setup.ts` (giả lập `react-easy-crop`)
- Test: `src/features/media/components/image-edit-dialog.test.tsx`

**Interfaces:**
- Consumes: Task 1 (tất cả), `exportImage` (Task 2), `Dialog`, `Button` từ `@/shared/ui`.
- Produces:
  ```ts
  // components/ImageEditDialog.tsx
  export type ImageEditDialogProps = { file: File; aspect: CropAspect; onDone: (file: File) => void; onCancel: () => void };
  export function ImageEditDialog(props: ImageEditDialogProps): JSX.Element;
  // hooks/use-image-editor.tsx
  export function useImageEditor(): {
    /** null = huỷ; string = lỗi định dạng (validateImageType); File = ảnh đã chỉnh (hoặc gốc nếu không chỉnh). */
    edit: (file: File, aspect: CropAspect) => Promise<File | string | null>;
    dialog: ReactNode;
  };
  // model/validate-image-file.ts
  export function validateImageType(file: File): string | null; // 'Chỉ nhận ảnh JPEG, PNG, WebP hoặc AVIF.'
  // index.ts exports: ImageEditDialog, useImageEditor, validateImageType,
  //   COVER_ASPECT, PORTRAIT_ASPECT, FREE_ASPECT, type CropAspect
  ```

- [ ] **Step 1: Cài thư viện** — `npm install react-easy-crop@^6.2.5`.
- [ ] **Step 2: Giả lập `react-easy-crop` trong `src/test/setup.ts`** bằng `vi.mock('react-easy-crop', ...)`: component mặc định, khi mount gọi `onCropComplete({x:0,y:0,width:100,height:100}, {x:0,y:0,width:1600,height:900})` và `onMediaLoaded?.({ naturalWidth: 1600, naturalHeight: 900, width: 1600, height: 900 })`; render `<div data-testid="cropper" data-aspect={String(aspect)} />`. (jsdom không tải ảnh, nên cropper thật không bao giờ báo vùng cắt.)
- [ ] **Step 3: Viết test thất bại** `image-edit-dialog.test.tsx`:

```ts
const jpg = () => new File(['x'], 'anh.jpg', { type: 'image/jpeg' });

it('locks the aspect: no aspect choices, cropper gets 16:9', () => {
  render(<ImageEditDialog file={jpg()} aspect={COVER_ASPECT} onDone={vi.fn()} onCancel={vi.fn()} />);
  expect(screen.getByRole('dialog', { name: 'Chỉnh ảnh' })).toBeInTheDocument();
  expect(screen.queryByRole('radio', { name: 'Tự do' })).not.toBeInTheDocument();
  expect(screen.getByTestId('cropper')).toHaveAttribute('data-aspect', String(16 / 9));
});
it('offers the free choices, Tự do checked first', () => {
  render(<ImageEditDialog file={jpg()} aspect={FREE_ASPECT} onDone={vi.fn()} onCancel={vi.fn()} />);
  for (const n of ['Tự do', '16:9', '4:3', '1:1', '4:5']) expect(screen.getByRole('radio', { name: n })).toBeInTheDocument();
  expect(screen.getByRole('radio', { name: 'Tự do' })).toBeChecked();
});
it('disables sizes above the crop and shows the result size', async () => {
  const user = userEvent.setup();
  // giả lập báo vùng cắt 1600×900
  render(<ImageEditDialog file={jpg()} aspect={COVER_ASPECT} onDone={vi.fn()} onCancel={vi.fn()} />);
  expect(screen.getByRole('radio', { name: 'Lớn · 1920' })).toBeDisabled();
  expect(screen.getByRole('radio', { name: 'Giữ gốc' })).toBeChecked();
  expect(screen.getByText('Kết quả: 1600 × 900 px')).toBeInTheDocument();
  await user.click(screen.getByRole('radio', { name: 'Nhỏ · 800' }));
  expect(screen.getByText('Kết quả: 800 × 450 px')).toBeInTheDocument();
});
it('returns a new file on Dùng ảnh này; the original when nothing changed', async () => {
  const user = userEvent.setup();
  const original = jpg();
  const onDone = vi.fn();
  const { unmount } = render(<ImageEditDialog file={original} aspect={COVER_ASPECT} onDone={onDone} onCancel={vi.fn()} />);
  await user.click(screen.getByRole('button', { name: 'Dùng ảnh này' }));
  const out = onDone.mock.calls[0][0] as File;
  expect(out).not.toBe(original);
  expect(out).toMatchObject({ name: 'anh.jpg', type: 'image/jpeg' });
  unmount();
  // FREE_ASPECT + cả ảnh + Giữ gốc → đúng file gốc
  const f = jpg(); const done2 = vi.fn();
  render(<ImageEditDialog file={f} aspect={FREE_ASPECT} onDone={done2} onCancel={vi.fn()} />);
  await user.click(screen.getByRole('button', { name: 'Dùng ảnh này' }));
  expect(done2).toHaveBeenCalledWith(f);
});
it('shows an error and stays open when the export fails', async () => { /* createImageBitmap reject → 'Không xử lý được ảnh này.' */ });
it('Huỷ calls onCancel, never onDone', async () => { /* ... */ });

describe('useImageEditor', () => {
  it('rejects an unsupported type without opening the dialog', async () => {
    // harness gọi edit(new File(['x'],'a.gif',{type:'image/gif'}), FREE_ASPECT)
    // → resolve 'Chỉ nhận ảnh JPEG, PNG, WebP hoặc AVIF.'; không có dialog 'Chỉnh ảnh'
  });
  it('resolves null on cancel and the edited file on done', async () => { /* ... */ });
  it('a second edit while one is open resolves the first with null', async () => { /* như useLibraryPick */ });
});
```

Viết đủ thân cho các test có ghi chú `/* ... */` theo đúng mô tả trong tên.

- [ ] **Step 4: Chạy test, phải FAIL.**
- [ ] **Step 5: Viết `ImageEditDialog`**:
  - `Dialog` `title="Chỉnh ảnh"` `size="wide"`, footer `Huỷ` (ghost) + `Dùng ảnh này` (primary, tắt khi chưa có vùng cắt hoặc đang xuất).
  - `Cropper` từ `react-easy-crop` với `disableAutomaticStylesInjection`, `import 'react-easy-crop/react-easy-crop.css'`; ảnh là `URL.createObjectURL(file)` tạo trong `useMemo`/state và `revokeObjectURL` khi unmount. Với `aspect = 'free'`, truyền `aspect` = tỉ lệ ảnh gốc (từ `onMediaLoaded`) và cho vùng cắt mặc định phủ cả ảnh.
  - `Thu phóng`: `<input type="range" min=1 max=3 step=0.01>` có nhãn.
  - `Khung` và `Cỡ ảnh`: nhóm radio (`<fieldset><legend>`), mỗi radio có nhãn như Global Constraints. Khung ẩn khi `aspect` có `locked`.
  - Khi `croppedAreaPixels` đổi: nếu cỡ đang chọn không còn `sizeEnabled` → chuyển sang `defaultSize(area)`; lần đầu đặt `defaultSize(area)`.
  - `Dùng ảnh này`: `isUnchanged(...)` → `onDone(file)`; không thì `onDone(await exportImage(file, area, targetSize(area, size)))`; lỗi → `role="alert"` `Không xử lý được ảnh này.`
  - CSS module: vùng cắt cao `min(60vh, 480px)`, nền `var(--surface-sunken)`; dùng design token có sẵn.
- [ ] **Step 6: Viết `useImageEditor`** theo mẫu `useLibraryPick` (`PostEditorPage.tsx:111-145`): một resolver trong `useRef`, state `{ file, aspect } | null`; `edit` gọi `validateImageType` trước, lỗi thì resolve chuỗi ngay; `dialog` là `ImageEditDialog` khi có state.
- [ ] **Step 7: Chạy test, phải PASS**; `npm run typecheck && npm run lint && npx vitest run`.
- [ ] **Step 8: Commit**

```bash
git add package.json package-lock.json src/test/setup.ts \
  src/features/media/components/ImageEditDialog.tsx src/features/media/components/ImageEditDialog.module.css \
  src/features/media/components/image-edit-dialog.test.tsx src/features/media/hooks/use-image-editor.tsx \
  src/features/media/model/validate-image-file.ts src/features/media/index.ts
git commit -S -m "feat(media): add the image edit dialog with crop, zoom and size presets"
```

---

### Task 4: Banner bài viết (`CoverField`)

**Files:**
- Modify: `src/features/posts/components/CoverField.tsx` (`onFile`, render `dialog`)
- Test: `src/features/posts/components/post-editor-parts.test.tsx` (khối `describe('CoverField')`)

**Interfaces:**
- Consumes: `useImageEditor`, `COVER_ASPECT`, `validateImageFile` từ `@/features/media`.
- Produces: không đổi props của `CoverField`; `onPickLocal(file)` nhận **file đã chỉnh**.

- [ ] **Step 1: Sửa test hiện có + thêm test** (thất bại):
  - `keeps a computer image local, without any request`: sau `user.upload`, thấy dialog `Chỉnh ảnh`, bấm `Dùng ảnh này`, rồi `expect(onPickLocal).toHaveBeenCalledWith(expect.objectContaining({ name: 'bia.png', type: 'image/png' }))`; vẫn `requests` rỗng.
  - Mới: `Huỷ` trong hộp chỉnh → `onPickLocal` không được gọi, không có `Chưa tải lên`.
  - Mới: file GIF → `role="alert"` `Chỉ nhận ảnh JPEG, PNG, WebP hoặc AVIF.`, không có dialog `Chỉnh ảnh`.
  - Mới (Review Focus 2): file 11 MB PNG được mở hộp chỉnh (không báo lỗi trước); bấm `Dùng ảnh này` → file xuất (giả lập, nhỏ) được nhận. Với `exportImage` giả lập trả blob 1 byte nên luồng thành công.
  - Các test khác trong khối `CoverField` đang upload file: thêm bước bấm `Dùng ảnh này`.
- [ ] **Step 2: Chạy test, phải FAIL.**
- [ ] **Step 3: Sửa `onFile`** thành async: `const edited = await editor.edit(file, COVER_ASPECT)`; `null` → dừng; chuỗi → `setFileError`; File → `validateImageFile(edited)` như cũ rồi `onPickLocal(edited)`. Render `{editor.dialog}` cuối component.
- [ ] **Step 4: Chạy test, phải PASS**; `npm run typecheck && npm run lint`.
- [ ] **Step 5: Commit**

```bash
git add src/features/posts/components/CoverField.tsx src/features/posts/components/post-editor-parts.test.tsx
git commit -S -m "feat(posts): crop the cover to 16:9 before keeping it"
```

---

### Task 5: `MediaPicker` nhận `crop` + chân dung (4:5) và Timeline (tự do)

**Files:**
- Modify: `src/features/media/components/MediaPicker.tsx` (prop `crop`, `onFile`)
- Modify: `src/features/site/components/TeamForm.tsx:132` (`crop={PORTRAIT_ASPECT}`)
- Modify: `src/features/site/components/TimelineForm.tsx:183` (`crop={FREE_ASPECT}`)
- Test: `src/features/media/components/media-picker.test.tsx`, `src/features/site/components/site-lists.test.tsx` (nếu có test tải ảnh ở form)

**Interfaces:**
- Consumes: `useImageEditor`, `CropAspect`, `PORTRAIT_ASPECT`, `FREE_ASPECT`.
- Produces: `MediaPickerProps.crop?: CropAspect` — có thì mở hộp chỉnh trước khi tải lên; không có thì tải lên như cũ (các nơi khác không đổi).

- [ ] **Step 1: Viết test thất bại** trong `media-picker.test.tsx`:
  - `with crop, edits before uploading`: render `MediaPicker crop={PORTRAIT_ASPECT}`, upload file → dialog `Chỉnh ảnh` có cropper `data-aspect` = `String(4/5)`; chưa có request POST; bấm `Dùng ảnh này` → POST multipart như test `uploads a file as multipart...` hiện có, rồi `onPick` được gọi.
  - `Huỷ in the editor sends no request and keeps the picker open`.
  - (Review Focus 5) `Escape in the editor closes only the editor`: `user.keyboard('{Escape}')` khi hộp chỉnh mở → không còn dialog `Chỉnh ảnh`, dialog của picker vẫn còn, `onClose` của picker không được gọi.
  - `without crop, uploads directly` — test hiện có giữ nguyên, vẫn PASS.
  - Trong test của `TeamForm`/`TimelineForm` (nếu có test mở picker và upload): kiểm tra prop qua `data-aspect` của cropper.
- [ ] **Step 2: Chạy test, phải FAIL.**
- [ ] **Step 3: Sửa `MediaPicker`**: `onFile` async; khi có `crop` → `const r = await editor.edit(file, crop)`; `null` → dừng; chuỗi → `setUploadError(r)`; File → `upload.mutate({ file: r, folderId: activeFolder }, ...)` như cũ. Render `{editor.dialog}` bên trong `Dialog` của picker. Truyền `crop` ở `TeamForm` và `TimelineForm`.
- [ ] **Step 4: Chạy test, phải PASS**; `npm run typecheck && npm run lint && npx vitest run`.
- [ ] **Step 5: Commit**

```bash
git add src/features/media/components/MediaPicker.tsx src/features/media/components/media-picker.test.tsx \
  src/features/site/components/TeamForm.tsx src/features/site/components/TimelineForm.tsx
git commit -S -m "feat(media): crop portraits (4:5) and timeline photos before upload"
```

---

### Task 6: Khối ảnh trong trình soạn thảo

**Files:**
- Modify: `src/features/posts/components/editor/tools/image-tool.ts` (`ImageToolConfig.editImage`, `useLocal`)
- Modify: `src/features/posts/components/editor/BlockEditor.tsx` (prop `editImage`, chuyển qua `latest.current` như `pickFromLibrary` ở dòng 170)
- Modify: `src/features/posts/pages/PostEditorPage.tsx` (gọi `useImageEditor`, truyền `editImage={(f) => editor.edit(f, FREE_ASPECT)}`, render `editor.dialog`)
- Modify (thêm `editImage` vào callback giả): `editor-tools.test.ts`, `BlockEditor.test.tsx`, `csp-hashes.test.ts`
- Test: `src/features/posts/components/editor/editor-tools.test.ts`

**Interfaces:**
- Consumes: `useImageEditor`, `FREE_ASPECT`.
- Produces: `ImageToolConfig.editImage: (file: File) => Promise<File | string | null>`; `BlockEditorProps` gồm `'pickFromLibrary' | 'addLocalImage' | 'editImage'`. `src/test/fake-block-editor.tsx` không cần đổi (nó gọi thẳng `addLocalImage`).

- [ ] **Step 1: Viết test thất bại** trong `editor-tools.test.ts` (cạnh test hiện có ở dòng ~200 gọi `addLocalImage`):
  - `edits a computer image before keeping it`: `editImage` trả `Promise.resolve(edited)` → `addLocalImage` được gọi với `edited` (không phải file gốc).
  - `a cancelled edit keeps nothing`: `editImage` → `null` → `addLocalImage` không được gọi, khối vẫn hiện các nút chọn.
  - `an edit error is shown`: `editImage` → `'Chỉ nhận ảnh JPEG, PNG, WebP hoặc AVIF.'` → chữ đó hiện trong khối, `addLocalImage` không được gọi.
  - Sửa test hiện có ở dòng ~222: `editImage: vi.fn((f: File) => Promise.resolve(f))`, vẫn `toHaveBeenCalledWith(file)`.
- [ ] **Step 2: Chạy test, phải FAIL.**
- [ ] **Step 3: Sửa `useLocal`** thành async: `const edited = await this.config.editImage(picked)`; `null` → return; chuỗi → `this.error = edited; this.draw()`; File → luồng `addLocalImage` cũ. Thêm `editImage` vào `BlockEditor` và `PostEditorPage`; thêm `editImage: () => Promise.resolve(null)` (hoặc trả file) vào mọi callback giả trong test đã liệt kê.
- [ ] **Step 4: Chạy test, phải PASS**; `npm run typecheck && npm run lint && npx vitest run`.
- [ ] **Step 5: Commit**

```bash
git add src/features/posts/components/editor/tools/image-tool.ts src/features/posts/components/editor/BlockEditor.tsx \
  src/features/posts/pages/PostEditorPage.tsx src/features/posts/components/editor/editor-tools.test.ts \
  src/features/posts/components/editor/BlockEditor.test.tsx src/features/posts/components/editor/csp-hashes.test.ts
git commit -S -m "feat(posts): edit content images before keeping them"
```

---

### Task 7: Kiểm tra trên trình duyệt thật + CSP, tài liệu, PR

**Files:**
- Modify: `docs/csp.md` (một dòng: `react-easy-crop` không chèn `<style>` vì `disableAutomaticStylesInjection`; CSS đi vào bundle)
- Add: `docs/superpowers/specs/2026-12-07-image-crop-before-upload-design.md`, `docs/superpowers/plans/2026-12-07-image-crop-before-upload.md`

- [ ] **Step 1: Build + preview có CSP** — `npm run build && npm run preview` (preview gắn header CSP). Mở `http://localhost:5173`, với backend dev đang chạy.
- [ ] **Step 2: Kiểm tra tay 4 nơi**: banner (khung khoá 16:9), khối ảnh (Tự do + đổi khung), chân dung (khoá 4:5), Timeline. Với mỗi nơi: ảnh to (> 1920) → mặc định `Lớn · 1920`, kết quả đúng; ảnh nhỏ → chỉ `Giữ gốc`; `Huỷ` không giữ ảnh. Console **không có** lỗi CSP (`Refused to apply inline style`). Ảnh lưu xong hiển thị đúng phần đã cắt.
- [ ] **Step 3: Thêm dòng vào `docs/csp.md`**; commit tài liệu:

```bash
git add docs/csp.md docs/superpowers/specs/2026-12-07-image-crop-before-upload-design.md \
  docs/superpowers/plans/2026-12-07-image-crop-before-upload.md
git commit -S -m "docs: image crop before upload design, plan and CSP note"
```

- [ ] **Step 4: Đẩy nhánh và mở PR vào `develop`** (không merge):

```bash
git push -u origin feat/image-crop
gh pr create --base develop --title "feat: crop and resize images before upload" --body "<tóm tắt + cách kiểm tra>"
```
