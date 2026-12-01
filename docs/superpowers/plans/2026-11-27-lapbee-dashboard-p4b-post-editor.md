# LAPBEE Dashboard GĐ4b: Editor bài viết: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Trang soạn bài `/posts/new` và `/posts/:id`: Editor.js với đúng 10 khối, ảnh bìa, tiêu đề, slug, chuyên mục, ngày, ghim, meta, từ khoá, noindex, tóm tắt; lưu, xuất bản, gỡ, xoá; panel chấm SEO trực tiếp và preview Google; xử lý `VERSION_CONFLICT` và `POST_INVALID`. CSP có hash cho `<style>` Editor.js chèn và `frame-src` cho embed.

**Architecture:** Theo ADR 0001 và ADR 0005. `features/posts` thêm `api` (get, create, update, remove, publish, unpublish, uploadEditorImage), hook, `components/editor/*` (cầu nối React ↔ Editor.js và các tool tự viết), `pages/PostEditorPage.tsx`. Editor.js chỉ nằm sau một component `BlockEditor` có interface hẹp, nên test trang thay nó bằng bản giả; Editor.js thật được kiểm ở test riêng và khi chạy thử. Trang editor tải lười (`React.lazy`) để Editor.js không vào bundle chính.

**Tech Stack:** như GĐ4a, thêm `@editorjs/editorjs@2.31.7`, `@editorjs/header@2.8.9`, `@editorjs/list@2.0.9`, `@editorjs/table@2.4.6`, `@editorjs/quote@2.7.6`, `@editorjs/delimiter@1.4.2` (ghim đúng phiên bản).

**Spec:** `docs/superpowers/specs/2026-11-23-lapbee-dashboard-design.md` (§3 D2, D4, D6; §4.5; §4.8; §5.4; ADR 0005). API: `../lapbee-backend/openapi.json` (`/admin/v1/posts*`, `POST /admin/v1/media/editorjs`), README backend mục "Route module Bài viết" và "Editor.js cho dashboard", `../lapbee-backend/src/modules/content/domain/blocks/*` và `application/posts/publish-post.ts` (`publishIssues`, đường dẫn lỗi). Giao diện: `../design_handoff_lapbee_admin/LAPBEE Admin.dc.html` dòng 493–612 (template editor) và 1150–1170 (nhãn).

## Global Constraints

Toàn bộ Global Constraints của GĐ1–GĐ4a vẫn áp dụng (không tự thêm field hay route, CSRF chỉ trong bộ nhớ, xử lý lỗi theo `code`, TS strict, không `any`, cấm `dangerouslySetInnerHTML`, copy tiếng Việt sentence case không dấu chấm than, ngày `dd.mm.yyyy` mono, màu qua token, kiểu DTO suy từ `Res`/`Body`/`Query` trừ kiểu khối trong `model/blocks.ts`, thiếu quyền thì vô hiệu kèm tooltip). Thêm cho GĐ4b:

- Quyền: tạo `post.create`, sửa `post.update`, xuất bản và gỡ `post.publish`, xoá `post.delete`, tải ảnh trong bài `media.upload`.
- D2: bài đang xuất bản thì "Lưu" chỉ `PATCH`, giữ trạng thái; "Gỡ xuất bản" là nút riêng. Bài nháp: "Lưu nháp" = `PATCH`; "Xuất bản" = `PATCH` (nếu có thay đổi) rồi `POST /publish` với `version` mới. Không bao giờ tự gửi lại.
- `version` gửi đi là giá trị lúc mở bài hoặc lúc rebase sau xung đột (dùng `useRebasingForm`).
- Chỉ gửi field đã đổi. Gửi `content` là thay toàn bộ nội dung.
- Editor.js chỉ bật đúng 10 tool với tên `paragraph, header, list, code, table, callout, quote, image, embed, delimiter`; `header` cấu hình `levels: [2, 3, 4], defaultLevel: 2`; `list` là v2; `code` phát `{ code, language }`; `callout` phát `{ variant, title, message }`; `embed` chỉ `youtube, vimeo, codepen, codesandbox`, gửi `{ service, source, caption }`.
- CSP (ADR 0005): `style-src 'self'` thêm `'sha256-…'` cho từng `<style>` Editor.js và tool chèn; `frame-src https://www.youtube.com https://player.vimeo.com https://codepen.io https://codesandbox.io`. Cập nhật cả `vite.config.ts` (preview) và `docs/csp.md`.

## Quyết định mới cần chủ dự án duyệt (đã áp dụng trong plan)

| # | Quyết định | Lý do |
|---|---|---|
| P4b-1 | Dùng tool chính thức cho `header`, `list` (v2), `table`, `quote`, `delimiter`; `paragraph` có sẵn trong Editor.js. Tự viết `code` (chọn ngôn ngữ từ `CODE_LANGUAGES`), `callout` (4 loại), `embed` (dán link, chỉ 4 dịch vụ) và `image` (hai lựa chọn theo P4b-7, ảnh tải từ máy hoãn tới lúc lưu theo P4b-13). Spec §7 ghi "tool tự viết"; plan hiểu là tự viết các tool mà bản chính thức không đáp ứng | README backend chỉ định `@editorjs/header` và `@editorjs/list` v2; `@editorjs/code` không có `language`; `@editorjs/embed` nhận nhiều dịch vụ; `@editorjs/image` tải lên ngay và không chọn được từ thư viện; không có tool callout chính thức đúng dạng |
| P4b-2 | "Viết bài mới" mở `/posts/new` là form trống, chưa gọi API. Lần "Lưu nháp" hoặc "Xuất bản" đầu tiên gọi `POST /posts` rồi thay URL bằng `/posts/:id` | Không tạo bài nháp rỗng khi người dùng chỉ mở rồi thoát |
| P4b-3 | Header dính: "Bài đăng" (quay lại), nhãn `Bài mới` hoặc `Sửa bài`, Badge trạng thái, dòng ghi chú lưu (`Đã lưu · HH:MM` sau lần lưu trong phiên, `Có thay đổi chưa lưu` khi form bẩn). Nút: bài nháp `Lưu nháp` và `Xuất bản`; bài đã xuất bản `Lưu` và `Gỡ xuất bản`; menu phụ `Xoá bài` khi đã có id | D2; thiết kế có Select trạng thái trong thẻ Xuất bản, bỏ vì trạng thái chỉ đổi qua nút |
| P4b-4 | Thẻ "Xuất bản" ở cột phải còn: `Ngày đăng` (date, để trống thì backend đặt hôm nay khi xuất bản), `Chuyên mục` (Select, có `Chưa chọn chuyên mục`), Switch `Ghim lên đầu trang Bài đăng` (`featured`), Switch `Ẩn khỏi Google` (`noindex`) | Đủ field backend; thiết kế chưa có noindex |
| P4b-5 | Thẻ "Hiển thị trên Google" thêm ô `Tóm tắt` (`excerpt`, hint "Để trống thì lấy đoạn đầu bài viết.", tối đa theo openapi) dưới `Mô tả meta`. Preview Google dùng host của `VITE_LANDING_URL` (D6) thay cho `lapbee.vn` cứng | Backend có `excerpt`; D6 |
| P4b-6 | Slug: hiện tiền tố `{host}/bai-dang/`. Bài chưa khoá slug (`slugLocked: false`) thì ô slug hiện slug tự sinh từ tiêu đề (`slugify`) mờ và không gửi `slug`; gõ vào ô thì gửi `slug` (khoá). Nút nhỏ `Tự tạo lại` gửi `slugLocked: false`. Bài đã từng xuất bản: ô slug luôn khoá theo backend, đổi slug hiện cảnh báo "Đổi đường dẫn của bài đã xuất bản sẽ làm link cũ chuyển hướng." | README backend phần Slug |
| P4b-7 | Ảnh bìa và khối ảnh trong bài có cùng hai lựa chọn: `Tải ảnh từ máy` và `Chọn từ thư viện`. "Chọn từ thư viện" mở `MediaPicker` ở chế độ chỉ chọn (không có nút tải lên trong picker). Ảnh bìa hiện 16:9, nút `Đổi ảnh` và `Bỏ ảnh`; `alt` ở ô "Văn bản thay thế cho ảnh bìa" | Chủ dự án yêu cầu ngày 27.11.2026 |
| P4b-13 | Ảnh "Tải ảnh từ máy" **chưa gửi lên server** khi chọn: giữ `File` trong bộ nhớ, xem trước bằng `blob:` URL, form tính là có thay đổi. Khi bấm "Lưu nháp", "Lưu" hoặc "Xuất bản" thì chạy theo thứ tự: (1) bảo đảm có thư mục `Bài viết` → `{slug}` → `Ảnh bìa` (tìm theo tên, thiếu thì tạo), (2) tải từng ảnh lên: ảnh trong bài vào `Bài viết/{slug}`, ảnh bìa vào `Bài viết/{slug}/Ảnh bìa`, (3) thay ảnh tạm bằng `mediaId` thật trong `content` và `coverMediaId`, (4) `POST`/`PATCH` bài, (5) nếu là "Xuất bản" thì `POST /publish`. Header hiện tiến trình `Đang tải ảnh {k}/{n}` | Chủ dự án yêu cầu ngày 27.11.2026 |
| P4b-14 | Tên thư mục `{slug}`: slug hiện trong ô slug lúc lưu (slug của bài nếu đã có, nếu chưa thì `slugify(tiêu đề)`). Không có tiêu đề lẫn slug thì không cho lưu khi còn ảnh tải từ máy, báo "Nhập tiêu đề trước khi lưu ảnh tải từ máy." dưới ô tiêu đề. Đổi slug về sau không đổi tên thư mục cũ | Cần tên thư mục trước khi có bài trên server; đổi tên thư mục kéo theo nhiều thao tác ngoài ý người dùng |
| P4b-15 | Kiểm ảnh ngay lúc chọn (vì chưa gửi lên): chỉ JPEG, PNG, WebP, AVIF, tối đa 10 MB, câu lỗi giống thư viện ("Ảnh vượt quá 10 MB.", "Chỉ nhận ảnh JPEG, PNG, WebP hoặc AVIF."). Khi lưu mà một ảnh tải lên lỗi: dừng, không lưu bài, báo lỗi đúng ảnh; ảnh đã tải xong được nhớ (không tải lại lần sau) dù bài chưa lưu. Lỗi ở bước lưu bài sau khi ảnh đã lên: ảnh vẫn nằm trong thư mục, lần lưu sau dùng lại | Không mất bài và không tải trùng ảnh |
| P4b-16 | `MediaPicker` thêm prop tuỳ chọn `allowUpload` (mặc định `true`, màn site không đổi); editor truyền `false`. `features/media/index.ts` xuất thêm hook tải ảnh có `folderId` và hàm `ensureFolderPath(names: string[])` cho bước (1) | Posts chỉ dùng media qua index (ADR 0001) |
| P4b-8 | Xung đột: dùng `useRebasingForm`. `content` được coi là một lá: nếu người dùng đã sửa nội dung thì giữ bản đang gõ, nếu chưa thì nhận bản server và nạp lại vào editor | Gộp khối theo từng phần tử dễ trộn sai khối |
| P4b-9 | `POST_INVALID`: lỗi `title`, `slug`, `categoryId`, `coverMediaId` hiện dưới đúng ô; lỗi `content.blocks.<i>…` hiện trong một hộp lỗi trên editor dạng "Khối {i+1}: {message}" và cuộn tới khối đó; lỗi khác hiện danh sách trong hộp thoại như `PublishErrorsDialog` của site | Spec §5.4 |
| P4b-10 | Rời trang khi còn thay đổi chưa lưu: hỏi lại bằng `useUnsavedGuard` của GĐ2 (chuyển sang `shared/form`) | Mất bài đang viết là lỗi nặng; câu chữ đã duyệt ở GĐ2 |
| P4b-11 | Hàng trong danh sách bài mở `/posts/:id`; "Viết bài mới" bật (bỏ "Sắp có" của P4-6) khi có `post.create` | Hoàn tất P4-6 |
| P4b-12 | Mọi mutation bài invalidate `['posts']` (gồm danh sách và số tổng ở sidebar), sửa điểm lệch số tổng còn để lại từ 4a | Ghi chú 4a |

---

## File Structure

```
src/shared/form/use-unsaved-guard.tsx          chuyển từ features/site/hooks (Task 1)
src/features/posts/
  api/repo.ts                 + get, create, update, remove, publish, unpublish
  model/adapters.ts           + PostDto, PostForm, toPostForm, diffPostForm, postErrorPaths
  model/local-images.ts       ảnh tạm (File + blob URL), tìm và thay ảnh tạm trong content/cover
  hooks/use-save-post.ts      chuỗi bước P4b-13 (thư mục → tải ảnh → lưu → xuất bản)
  model/blocks-to-markdown.ts escape `|` trong ô bảng, `)` trong href (ghi chú 4a)
  hooks/use-post.ts, use-post-mutations.ts
  components/editor/BlockEditor.tsx         cầu nối React ↔ Editor.js (interface hẹp)
  components/editor/tools/code-tool.ts, callout-tool.ts, embed-tool.ts, image-tool.ts (+ css module)
src/features/media/
  components/MediaPicker.tsx  + prop allowUpload (P4b-16)
  model/ensure-folder-path.ts tìm hoặc tạo chuỗi thư mục theo tên
  index.ts                    + ensureFolderPath, useUploadMedia (có folderId), validateImageFile
  components/editor/editor-config.ts         10 tool, cấu hình đúng tên
  components/SeoPanel.tsx, SerpPreview.tsx, PublishCard.tsx, CoverField.tsx, SlugField.tsx (+ css)
  pages/PostEditorPage.tsx    (+ test post-editor.test.tsx)
src/app/router.tsx            /posts/new, /posts/:id (lazy)
vite.config.ts, docs/csp.md   hash style, frame-src
scripts/csp-style-hashes.ts   (nếu cần, xem Task 3)
```

## Review Focus

1. **Xuất bản khi form bẩn**: PATCH thành công (version mới) rồi publish trả 422 hoặc 409; trang phải biết PATCH đã ghi (version mới) và lần bấm sau gửi đúng version, không gửi lại PATCH cũ (bài học GĐ2) (Task 6).
2. **Xung đột khi đang gõ trong editor**: tab khác lưu bài; 409 mở hộp thoại; "Tải lại" giữ nội dung editor đang gõ hoặc nạp bản server nếu chưa sửa nội dung; editor không mất con trỏ hay nhân đôi khối (Task 5, Task 6).
3. **Bài mới lưu lần đầu**: double-click "Lưu nháp" không tạo hai bài; sau POST, URL thành `/posts/:id`, nút Quay lại không quay về `/posts/new` trống (Task 6).
4. **Ảnh trong bài bị xoá khỏi thư viện**: publish trả `POST_INVALID` ở `content.blocks.<i>.data.file`; hộp lỗi chỉ đúng khối (Task 6).
5. **CSP thật**: chạy bản build, mở editor, thêm đủ 10 loại khối, console không có lỗi CSP; embed YouTube hiện được (Task 3, Task 7).
6. **Lưu bài có ảnh tải từ máy, một ảnh lỗi giữa chừng**: ảnh 2/3 trả 413; không lưu bài, báo đúng ảnh 2, ảnh 1 đã lên không tải lại ở lần sau; thư mục `Bài viết/{slug}` đã có (tạo ở tab khác, hoặc `FOLDER_NAME_TAKEN` do tạo đồng thời) thì dùng lại, không tạo trùng (Task 2b, Task 6).

---

### Task 1: Chuyển `useUnsavedGuard` sang `shared/form`

**Files:** Move `src/features/site/hooks/use-unsaved-guard.tsx` → `src/shared/form/use-unsaved-guard.tsx`; sửa import ở site.

- [ ] **Step 1:** Chuyển file, sửa import, không đổi hành vi; test site qua mà không sửa assertion. `npm run typecheck && npm run lint && npx vitest run src/features/site src/shared/form`. Commit `refactor: move unsaved changes guard to shared form`.

### Task 2: Repo, model và hook bài

**Files:**
- Modify: `src/features/posts/api/repo.ts`, `model/adapters.ts`, `model/blocks-to-markdown.ts` (+ test)
- Create: `hooks/use-post.ts`, `hooks/use-post-mutations.ts`, test `hooks/post-hooks.test.tsx`; mở rộng `src/test/fixtures/posts.ts`

**Interfaces:**
- Produces:
  ```ts
  type PostDto = Res<'/admin/v1/posts/{id}','get',200>;
  postRepo.get(id), create(body: Body<'/admin/v1/posts','post'>), update(id, body: Body<'/admin/v1/posts/{id}','patch'>), remove(id, version), publish(id, version), unpublish(id, version)
  postKeys.detail(id) = ['posts','detail',id]
  type LocalImage = { key: string; file: File; previewUrl: string };          // previewUrl = URL.createObjectURL(file)
  type CoverValue = { kind: 'media'; mediaId: string; url: string } | { kind: 'local'; image: LocalImage } | null;
  type PostForm = { title; slug; slugLocked; excerpt; content: EditorDoc; categoryId: string | null; date; featured; cover: CoverValue; alt; kw; meta; noindex };
  // Khối ảnh tạm trong content: data.file = { mediaId: `local:${key}`, url: previewUrl, width?, height? }; model/local-images.ts:
  localImagesIn(form: PostForm, registry: Map<string, LocalImage>): { content: LocalImage[]; cover: LocalImage | null }
  replaceLocalImages(form: PostForm, uploaded: Map<string, { mediaId: string; url: string; width: number; height: number }>): PostForm
  toPostForm(dto: PostDto): PostForm
  diffPostForm(initial: PostForm, current: PostForm): Partial<PostBody>   // chỉ field đổi; content so sánh theo JSON của blocks (bỏ `time`); cover → coverMediaId; ném lỗi nếu còn ảnh tạm (phải thay trước)
  usePost(id: string | null): UseQueryResult<PostDto>
  useCreatePost(), useUpdatePost(), usePublishPost(), useUnpublishPost(), useDeletePost()   // handlesErrors; meta.invalidates [postKeys.all]; onSuccess void invalidate postKeys.all; update/publish/unpublish setQueryData(detail) bằng dto trả về
  postErrorPaths(problem): { fields: Partial<Record<'title'|'slug'|'categoryId'|'coverMediaId'|'excerpt'|'meta'|'kw'|'alt'|'date', string>>; blocks: { index: number; message: string }[]; other: string[] }
  ```
- Kiểm kiểu trả về của publish/unpublish trong openapi (bài hay `{ post }`) và dùng đúng.

- [ ] **Step 1:** Test: `usePost` gọi `GET /posts/p1`; `useUpdatePost` gửi `{ version, ...đổi }`; `useDeletePost` gửi `?version=`; publish gửi `{ version }`; VERSION_CONFLICT phát `conflict`; `diffPostForm` chỉ trả field đổi, đổi thứ tự khối là có đổi `content`, chỉ đổi `time` thì không; `postErrorPaths` tách `title`, `content.blocks.3.data.file`, path lạ vào `other`; `localImagesIn` tìm đúng ảnh tạm trong khối ảnh và ảnh bìa; `replaceLocalImages` thay `local:<key>` bằng `mediaId` thật và URL thật, ảnh không phải tạm giữ nguyên; `diffPostForm` ném lỗi khi còn ảnh tạm.
- [ ] **Step 2:** `blocksToMarkdown` escape `|` trong ô bảng (`\|`) và `)` trong href (`%29`); ảnh tạm dùng `url` blob như ảnh thường; test.
- [ ] **Step 3:** RED → code → GREEN. Commit `feat: post detail repo, form model and hooks`.

### Task 2b: Phần media dùng cho bài viết

**Files:**
- Create: `src/features/media/model/ensure-folder-path.ts` (+ test)
- Modify: `src/features/media/components/MediaPicker.tsx` (prop `allowUpload`, + test), `src/features/media/index.ts`, `src/features/media/hooks/use-upload-media.ts` (nhận `folderId`, dùng `uploadErrorText`)

**Interfaces:**
- Produces (xuất qua `@/features/media`):
  ```ts
  ensureFolderPath(names: string[]): Promise<string>   // id thư mục cuối; tìm theo tên trong cha (so khớp đúng tên, không phân biệt hoa thường sau trim), thiếu thì POST /media/folders; gặp FOLDER_NAME_TAKEN thì tải lại danh sách và dùng thư mục vừa có; invalidate ['media']
  uploadMediaFile(file: File, folderId: string, onProgress?): Promise<{ mediaId; url; width; height }>   // POST /media có folderId
  validateImageFile(file: File): string | null   // "Ảnh vượt quá 10 MB." | "Chỉ nhận ảnh JPEG, PNG, WebP hoặc AVIF." | null
  MediaPicker props thêm allowUpload?: boolean (mặc định true)
  ```
- Thư mục gốc dùng tên `Bài viết` (seed backend đã có ở gốc); con là `{slug}`, cháu là `Ảnh bìa`. Đường dẫn ảnh bìa: `['Bài viết', slug, 'Ảnh bìa']`; ảnh trong bài: `['Bài viết', slug]`.

- [ ] **Step 1:** Test: `ensureFolderPath(['Bài viết','cach-ve-sinh'])` khi `Bài viết` có sẵn thì chỉ tạo `cach-ve-sinh` với `parentId` của `Bài viết`; khi đủ cả hai thì không gọi POST; POST trả `FOLDER_NAME_TAKEN` thì tải lại và trả id của thư mục đã có; `MediaPicker allowUpload={false}` không hiện nút "Tải ảnh lên", mặc định vẫn hiện (test site cũ qua); `validateImageFile` với file 11 MB và file `.gif`.
- [ ] **Step 2:** RED → code → GREEN. Commit `feat: folder path helper and library-only media picker`.

### Task 3: Editor.js, các tool và CSP

**Files:**
- Create: `components/editor/BlockEditor.tsx`, `editor-config.ts`, `tools/code-tool.ts`, `tools/callout-tool.ts`, `tools/embed-tool.ts`, `tools/image-tool.ts` (+ `tools/tools.module.css`); test `components/editor/editor-tools.test.ts`, `components/editor/csp-hashes.test.ts`
- Modify: `package.json` (thêm gói, ghim phiên bản), `vite.config.ts` (CSP preview), `docs/csp.md`

**Interfaces:**
- Produces:
  ```ts
  type BlockEditorHandle = { render(doc: EditorDoc): Promise<void>; focusBlock(index: number): void };
  function BlockEditor(props: { initial: EditorDoc; readOnly: boolean; onChange(doc: EditorDoc): void; pickFromLibrary(): Promise<{ mediaId; url; width; height } | null>; addLocalImage(file: File): LocalImage | string /* câu lỗi validateImageFile */; ref?: Ref<BlockEditorHandle> }): JSX.Element
  ```
- `BlockEditor` tạo Editor.js một lần khi mount, huỷ khi unmount (React StrictMode mount hai lần không được tạo hai editor); `onChange` gọi `editor.save()` và debounce 300 ms; `readOnly` bật `readOnly.toggle`.
- Tool tự viết là class Editor.js thuần (không React), giao diện dựng bằng DOM API (`textContent`, không `innerHTML` với dữ liệu người dùng), CSS lấy từ CSS module (đi vào file CSS của bundle, không chèn `<style>`).
  - `code`: `<select>` ngôn ngữ (`CODE_LANGUAGES`, mặc định `plaintext`) và `<textarea>` mono; `save` → `{ code, language }`.
  - `callout`: `<select>` `Thông tin` / `Mẹo` / `Cảnh báo` / `Nguy hiểm` (`info`, `tip`, `warning`, `danger`), ô tiêu đề (chữ thuần), ô nội dung (contenteditable, HTML nội dòng); `save` → `{ variant, title, message }`.
  - `embed`: ô dán link, nhận diện 4 dịch vụ bằng regex theo `embed-services.ts` của backend, link khác báo "Chỉ nhận link YouTube, Vimeo, CodePen hoặc CodeSandbox."; khi hợp lệ hiện iframe xem trước (`embed` URL), ô chú thích; `save` → `{ service, source, caption }`. Dữ liệu đọc về (`embed`, `id`) phải dựng lại được.
  - `image` (tự viết, P4b-7, P4b-13): khối mới hiện hai nút `Tải ảnh từ máy` (input file ẩn, `accept` 4 loại) và `Chọn từ thư viện` (gọi `pickFromLibrary`, page mở `MediaPicker allowUpload={false}`). Ảnh từ máy: gọi `addLocalImage`, lỗi thì hiện câu lỗi trong khối; hợp lệ thì hiện `<img src=blob:…>` và lưu `data.file = { mediaId: 'local:<key>', url: previewUrl }`. Ô chú thích (`caption`). Dữ liệu đọc về từ server (`file.url`, `width`, `height`) dựng lại được; `file.url: null` (ảnh không còn trong thư viện) hiện "Ảnh không còn trong thư viện." và nút chọn lại. Nút `Đổi ảnh` mở lại hai lựa chọn. Giữ các cờ `withBorder`, `stretched`, `withBackground` nguyên như đọc về (không có UI sửa).
- `i18n` Editor.js: dịch các nhãn toolbox và tool sang tiếng Việt (`Đoạn văn`, `Tiêu đề`, `Danh sách`, `Mã`, `Bảng`, `Chú thích`, `Trích dẫn`, `Ảnh`, `Nhúng`, `Đường kẻ`), placeholder đoạn đầu "Bắt đầu viết…".
- **CSP:** sau khi tạo Editor.js với đủ tool trong jsdom, lấy nội dung mọi `<style>` mới chèn vào `document.head`, tính `sha256` base64, so với danh sách hash trong `vite.config.ts` (đặt danh sách ở một hằng xuất ra, ví dụ `EDITOR_STYLE_HASHES` trong `src/csp-hashes.ts` mà `vite.config.ts` import). Lệch thì test fail kèm hash đúng. Nếu Editor.js không khởi tạo được trong jsdom, viết `scripts/csp-style-hashes.ts` chạy bằng Node với jsdom thật hoặc ghi lại hash từ trình duyệt ở Task 7, và ghi rõ cách làm trong `docs/csp.md`.
- Thêm `frame-src` 4 dịch vụ vào CSP preview.

- [ ] **Step 1:** Test tool thuần: `code` save đúng `{ code, language }`, nạp lại dữ liệu cũ; `callout` save đúng, title giữ chữ thuần (không HTML); `embed` nhận link YouTube `https://www.youtube.com/watch?v=dQw4w9WgXcQ` → `{ service: 'youtube', source, caption }`, link lạ báo lỗi, dữ liệu đọc về dựng lại iframe; `image` chọn file từ máy gọi `addLocalImage` và save ra `mediaId: 'local:<key>'`, file 11 MB hiện câu lỗi, "Chọn từ thư viện" save ra `mediaId` thật, dữ liệu server có `url: null` hiện câu "Ảnh không còn trong thư viện.".
- [ ] **Step 2:** Test CSP hash như trên.
- [ ] **Step 3:** RED → code → GREEN. `npm run build` vẫn qua. Commit `feat: editor.js tools and csp style hashes`.

### Task 4: Panel SEO, preview Google, ô slug, ảnh bìa, thẻ xuất bản

**Files:** Create `components/SeoPanel.tsx`, `SerpPreview.tsx`, `SlugField.tsx`, `CoverField.tsx`, `PublishCard.tsx` (+ css); test `components/post-editor-parts.test.tsx`

**Interfaces:**
- Consumes: `analyze`, `scoreBand`, `blocksToMarkdown`, `slugify` (4a); `MediaPicker` từ `@/features/media`; `useCategories` từ `@/features/categories`.
- Produces: các component nhận giá trị và callback (không tự gọi API), để Task 6 nối vào form.

**Copy (thiết kế dòng 493–612, 1150–1170):**
- `SeoPanel`: tiêu đề `Đánh giá SEO`, Badge `scoreBand`; ô `Từ khoá chính` placeholder `vd. pin laptop`; số điểm mono lớn `/100`; dòng `{n} lỗi cần sửa` hoặc `Không có lỗi`, `{w} gợi ý · {g} đạt`; 14 vạch màu theo trạng thái (title = nhãn); hai nhóm `Tối ưu tìm kiếm`, `Dễ đọc`, trong nhóm sắp bad → warn → good, mỗi dòng icon, nhãn, `detail`. Dòng đếm `{wc} từ · {read} phút đọc` ở thanh trên editor.
- `SerpPreview`: tiêu đề `Hiển thị trên Google`; ô `Mô tả meta` (3 dòng, placeholder "Tóm tắt bài viết trong 1–2 câu, có chứa từ khoá."), thanh độ dài và `{ml} / 160`; ô `Tóm tắt` (P4b-5); khung SERP: `LAPBEE`, `{host} › bai-dang › {slug hoặc …}`, tiêu đề cắt 58 ký tự + `…` + ` · LAPBEE`, mô tả `{dd.mm.yyyy} — {meta cắt 155}` hoặc "Chưa có mô tả meta. Google sẽ tự lấy một đoạn trong bài viết, thường không phải đoạn bạn muốn.".
- `SlugField` theo P4b-6; tiêu đề có nhãn `{tl} / 60 ký tự`.
- `CoverField` theo P4b-7: nhãn `Ảnh bìa · 1600 × 900`; chưa có ảnh thì hai nút `Tải ảnh từ máy` và `Chọn từ thư viện`; có ảnh thì xem trước 16:9 (ảnh tạm dùng blob URL, kèm nhãn mono `Chưa tải lên`), nút `Đổi ảnh` (mở lại hai lựa chọn) và `Bỏ ảnh`; lỗi `validateImageFile` hiện dưới khung; ô alt placeholder "Văn bản thay thế cho ảnh bìa".
- `PublishCard` theo P4b-4.

- [ ] **Step 1:** Test: `SeoPanel` với bài mẫu (fixture `posts-seo.ts`) hiện `94`, `Tốt`, đúng số lỗi/gợi ý/đạt; `SerpPreview` cắt tiêu đề 58 ký tự và meta 155 ký tự; không có meta hiện câu mặc định; `SlugField` chưa khoá hiện slug tự sinh và không phát `slug`, gõ thì phát `{ slug, slugLocked: true }`, `Tự tạo lại` phát `slugLocked: false`; `CoverField` "Chọn từ thư viện" mở picker không có nút tải lên và phát `{ kind: 'media' }`; "Tải ảnh từ máy" không gọi API, phát `{ kind: 'local' }` và hiện "Chưa tải lên"; file sai loại hiện câu lỗi.
- [ ] **Step 2:** RED → code → GREEN. Commit `feat: seo panel, google preview and post meta fields`.

### Task 5: Trang editor: tải, form, xung đột

**Files:** Create `pages/PostEditorPage.tsx` (+ css), test `pages/post-editor.test.tsx`; Modify `src/app/router.tsx` (`/posts/new` → `guarded('post.create', …)`, `/posts/:id` → `guarded('post.read', …)`, cả hai `React.lazy` với `Spinner` làm fallback), `features/posts/index.ts`

**Interfaces:**
- Consumes: Task 2–4, `useRebasingForm` (P4b-8: `content` là một lá), `useUnsavedGuard` (Task 1).
- Test trang thay `BlockEditor` bằng bản giả qua `vi.mock` (textarea nhận JSON hoặc nút "thêm khối" giả) để test luồng form mà không cần Editor.js.

- [ ] **Step 1:** Test: mở `/posts/p1` gọi `GET /posts/p1`, điền form, editor nhận `content`; 404 hiện "Không tìm thấy bài viết." kèm link về danh sách; thiếu `post.update` thì form chỉ đọc và editor `readOnly`; gõ tiêu đề thì panel SEO và SERP đổi ngay; rời trang khi bẩn thì hỏi lại; `VERSION_CONFLICT` khi lưu: "Tải lại" giữ tiêu đề đang gõ, nếu chưa sửa nội dung thì editor nạp bản server (`render` được gọi), lần lưu sau gửi version mới.
- [ ] **Step 2:** RED → code → GREEN. Commit `feat: post editor page with conflict handling`.

### Task 6: Lưu, xuất bản, gỡ, xoá, lỗi `POST_INVALID`

**Files:** Modify `pages/PostEditorPage.tsx`, `components/PostTable.tsx` (hàng mở `/posts/:id`), `pages/PostsPage.tsx` (bật "Viết bài mới"); test `pages/post-editor-actions.test.tsx`, cập nhật `posts-page.test.tsx`

**Copy:** nút theo P4b-3. Toast: "Đã lưu bản nháp", "Đã lưu bài viết", "Đã xuất bản bài viết", "Đã gỡ bài viết", "Đã xoá bài viết". ConfirmDialog gỡ: "Gỡ bài {tiêu đề}?" / "Bài sẽ không còn hiện trên website. Bạn có thể xuất bản lại sau." / `Gỡ xuất bản`. ConfirmDialog xoá: "Xoá bài {tiêu đề}?" / "Bài và lịch sử đường dẫn bị xoá hẳn, không lấy lại được." / `Xoá`. Thiếu quyền: tooltip "Bạn không có quyền xuất bản bài", "Bạn không có quyền xoá bài", "Bạn không có quyền sửa bài". Hộp lỗi khối (P4b-9) tiêu đề "Bài chưa xuất bản được".

- [ ] **Step 1:** Test: `/posts/new` → "Lưu nháp" gửi `POST /posts` đúng một lần (double-click), URL thay bằng `/posts/:id` (replace), toast; sửa bài nháp → "Lưu nháp" gửi PATCH chỉ field đổi; "Xuất bản" khi bẩn gửi PATCH rồi publish với version trả về; PATCH 200 rồi publish 422 `POST_INVALID` (`title`, `content.blocks.2.data.file`) → lỗi dưới ô tiêu đề và hộp lỗi "Khối 3: …", form không còn bẩn, lần bấm sau chỉ gửi publish với version mới; publish 409 → hộp thoại xung đột, không tự gửi lại; bài đã xuất bản hiện `Lưu` và `Gỡ xuất bản`, "Lưu" chỉ PATCH; gỡ → confirm → unpublish; xoá → confirm → DELETE `?version=` → về `/posts`; thiếu `post.publish` → `Xuất bản` vô hiệu kèm tooltip; danh sách: bấm hàng mở `/posts/:id`, "Viết bài mới" mở `/posts/new`.
- [ ] **Step 2:** Chuỗi lưu có ảnh tải từ máy (P4b-13 đến P4b-15) trong `hooks/use-save-post.ts`: `savePost({ mode: 'draft' | 'save' | 'publish' })` chạy thư mục → tải ảnh (tuần tự, nhớ ảnh đã lên trong `Map<key, uploaded>` sống theo trang) → `replaceLocalImages` → POST/PATCH → publish; trạng thái `{ step: 'idle' | 'uploading' | 'saving' | 'publishing'; uploaded: number; total: number; failed?: { key; message } }`; mọi nút ghi bị vô hiệu khi `step !== 'idle'`. Sau khi thay ảnh tạm, form được rebase sang bản đã có `mediaId` thật (ảnh tạm không còn trong form), `URL.revokeObjectURL` các blob đã dùng. Test: bài mới có 2 ảnh trong bài và 1 ảnh bìa từ máy → gọi `ensureFolderPath(['Bài viết','cach-ve-sinh'])` và `(['Bài viết','cach-ve-sinh','Ảnh bìa'])`, 3 lần `POST /media` với đúng `folderId`, rồi `POST /posts` có `content` chứa `mediaId` thật và `coverMediaId` thật, header hiện `Đang tải ảnh 1/3`…; ảnh 2 trả 413 → không gọi POST /posts, báo "Ảnh vượt quá 10 MB." ở khối ảnh 2, lần lưu sau chỉ tải ảnh 2 và 3; không có tiêu đề và slug mà còn ảnh từ máy → báo "Nhập tiêu đề trước khi lưu ảnh tải từ máy.", không gọi API; "Xuất bản" có ảnh từ máy → tải ảnh, PATCH, rồi publish.
- [ ] **Step 3:** RED → code → GREEN. Commit `feat: save, publish, unpublish and delete posts`.

### Task 7: Tài liệu, kiểm chứng, PR

- [ ] **Step 1:** Spec §5.4 ghi P4b-1 đến P4b-12 và các điểm chốt; §7 đánh dấu 4b; README (editor, tool tự viết, cách cập nhật hash CSP khi nâng Editor.js); `docs/csp.md` có hash và `frame-src`; ADR 0005 thêm mục "Thực hiện" trỏ tới test hash.
- [ ] **Step 2:** Gates: `npm run typecheck && npm run lint && npx vitest run && npm run check:api && npm run build && npx prettier --check .`. Kiểm bundle chính không chứa Editor.js (chunk riêng). Commit `docs: post editor decisions`.
- [ ] **Step 3 (subagent Sonnet):** `npm run build`, preview với backend local (người dùng đăng nhập sẵn trong Browser pane): tạo bài mới có đủ 10 loại khối (một ảnh trong bài tải từ máy, một ảnh chọn từ thư viện, ảnh bìa tải từ máy, embed YouTube), kiểm chưa có request tải ảnh trước khi bấm lưu, lưu nháp rồi kiểm thư viện có `Bài viết/{slug}` chứa ảnh trong bài và `Bài viết/{slug}/Ảnh bìa` chứa ảnh bìa, xuất bản (thử thiếu chuyên mục để thấy `POST_INVALID`), sửa bài đã xuất bản và "Lưu", gỡ, xuất bản lại, xoá; xung đột hai tab; rời trang khi bẩn; chấm SEO đổi khi gõ; console không lỗi CSP (kể cả khi bật hết tool); so hash style thật với CSP nếu Task 3 dùng cách ghi từ trình duyệt; giao diện tối; xoá dữ liệu thử. Push và mở PR vào `develop` (không vào `main`).
