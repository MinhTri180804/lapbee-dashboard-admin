# LAPBEE Dashboard

Dashboard quản trị cho website LAPBEE: đăng nhập, quản lý phiên, và (ở các giai đoạn sau) quản lý nội dung site, thư viện ảnh, bài viết, người dùng và vai trò. Đây là SPA React gọi API `/admin/v1` của backend NestJS. Giai đoạn 1 gồm nền tảng, đăng nhập, thiết lập mật khẩu, khung giao diện và trang tài khoản. Giai đoạn 2 thêm quản lý nội dung site (`/site`). Giai đoạn 3 thêm thư viện ảnh (`/media`). Giai đoạn 4a thêm chuyên mục (`/categories`) và danh sách bài viết (`/posts`). Giai đoạn 4b thêm editor bài viết (`/posts/new`, `/posts/:id`).

## Yêu cầu

- Node 24 (xem `.nvmrc`), chạy `nvm use`.
- Repo backend ở `../lapbee-backend`.

## Chạy backend cục bộ

Làm theo mục "Chạy cục bộ" trong `../lapbee-backend/README.md` (cài đặt, docker compose, migration, seed, tạo super admin bằng CLI, `npm run start:dev`). Backend nghe ở `http://localhost:3000`. Origin của dashboard `http://localhost:5173` phải có trong `ADMIN_ORIGINS` của backend.

## Chạy dashboard

```bash
npm ci
npm run dev
```

Mở `http://localhost:5173`. Vite proxy `/admin/v1` và `/media-files` về `http://localhost:3000`.

Biến môi trường (xem `.env.example`):

- `VITE_LANDING_URL`: URL website landing cho liên kết "Xem website". Có thể để trống.

## Script

| Lệnh                | Việc                                                      |
| ------------------- | --------------------------------------------------------- |
| `npm run dev`       | Chạy Vite dev server ở cổng 5173                          |
| `npm run build`     | Kiểm tra kiểu rồi build vào `dist/`                       |
| `npm run preview`   | Phục vụ bản build ở cổng 5173, có header CSP              |
| `npm run typecheck` | Chạy `tsc` cho `tsconfig.json` và `tsconfig.node.json`    |
| `npm run lint`      | Chạy ESLint                                               |
| `npm run format`    | Chạy Prettier ghi đè                                      |
| `npm test`          | Chạy Vitest (thêm `-- --run` để chạy một lần)             |
| `npm run gen:api`   | Sinh kiểu DTO từ `../lapbee-backend/openapi.json`         |
| `npm run check:api` | Kiểm tra kiểu đã sinh còn khớp `openapi.json` của backend |

## Khi backend đổi openapi.json

1. Chạy `npm run gen:api` để sinh lại kiểu.
2. Sửa code bị lỗi kiểu, rồi commit kiểu đã sinh cùng thay đổi.
3. `npm run check:api` (cũng nên chạy trong CI) báo lỗi nếu kiểu đã commit lệch `openapi.json`.

Xem `docs/adr/0004-generated-dto-types.md`.

## Cấu trúc

- `src/app/`: router, providers, query client, khung giao diện (layout), các trang cấp app, hộp thoại đăng nhập lại và xung đột.
- `src/features/`: mỗi tính năng một thư mục (hiện có `auth`, `site` gồm thông tin chung, trang chủ, dịch vụ, đội ngũ, hành trình, lịch sử xuất bản, `media`, `categories`, `posts`, `system`).
  - `media/pages`: `MediaLibraryPage` (`/media`, trạng thái trong URL). `media/components`: cây thư mục, lưới và thẻ ảnh, panel chi tiết, thanh chọn, hộp thoại chuyển, thao tác thư mục, danh sách tải lên, `MediaPicker`. `media/hooks`: danh sách, chi tiết, thư mục, mutation, hàng đợi tải lên. `media/model`: adapter DTO và dựng cây thư mục (số đếm cộng dồn, kiểm tra độ sâu).
  - `categories`: `pages/CategoriesPage` (`/categories`), `components` (bảng có tay kéo, hộp thoại thêm và sửa), `hooks` (danh sách, mutation, đổi thứ tự), `model` (adapter DTO).
  - `posts`: `pages/PostsPage` (`/posts`, lọc và trang trong URL), `components` (dải số liệu, bộ lọc, bảng), `hooks` (danh sách, số tổng cho sidebar), `model` (adapter, kiểu 10 khối Editor.js `blocks.ts`, `blocks-to-markdown.ts`, `inline-html.ts`, `seo.ts`).
  - `system`: `pages/SystemPage` (`/system`, tab và bộ lọc trong URL), `components` (`TokensTab`, `CreateTokenDialog`, `NewTokenDialog`, `AuditTab`, `AuditFilters`, `AuditDetail`, `DataTree`, `WebhooksTab`), `hooks` (token, nhật ký, webhook lỗi), `model` (adapter, `audit-actions.ts` nhãn hành động, `audit-search.ts` tham số URL, `copy.ts`), `api/repo.ts`. Người dùng và Vai trò chưa làm (để version sau).
  - Editor bài viết (4b): `pages/PostEditorPage` (tải, form, xung đột, rời trang; nạp lười qua `LazyPostEditorPage` nên Editor.js nằm ở chunk riêng), `components` (`SeoPanel`, `SerpPreview`, `SlugField`, `CoverField`, `PublishCard`, `PostActions`, `PostErrors`), `components/editor` (`BlockEditor` cầu nối React, `editor-config.ts`, `tools/` các tool tự viết), `hooks/use-save-post.ts` (thư mục, tải ảnh, lưu, xuất bản), `model` (`adapters.ts` gồm cả form bài: `toPostForm`, `diffPostForm`, `postErrorPaths`; `local-images`, `content-projection`, `embed-services`, `landing`).
- `src/shared/`: code dùng chung: `api` (axios, lỗi, CSRF), `auth`, `form` (xử lý lỗi `ProblemDetails` vào form, `use-rebasing-form.ts` giữ thay đổi chưa lưu khi version nền đổi), `lib`, `styles`, `users` (`use-user-names`, tra tên người dùng theo id, dùng chung cho lịch sử xuất bản và nhật ký), `theme`, `ui` (gồm `SortableItems`, danh sách kéo thả dùng cho site và chuyên mục).
- `src/test/`: tiện ích test, MSW handlers, fixtures, `fake-block-editor.tsx` (editor giả cho test trang editor).
- `scripts/`: `gen-api.mjs`, `check-api.mjs`.
- `docs/`: tài liệu thiết kế.

## Editor bài viết

Editor dùng Editor.js, ghim đúng phiên bản trong `package.json` (không dùng `^`): `@editorjs/editorjs` 2.31.7, `header` 2.8.9, `list` 2.0.9, `table` 2.4.6, `quote` 2.7.6, `delimiter` 1.4.2. Đúng 10 khối:

- Tool chính thức: `paragraph` (có sẵn trong core), `header`, `list` (v2, tối đa 3 cấp), `table`, `quote`, `delimiter`.
- Tool tự viết (`src/features/posts/components/editor/tools/`): `code` (chọn ngôn ngữ), `callout` (4 loại), `embed` (YouTube, Vimeo, CodePen, CodeSandbox), `image` (tải từ máy hoặc chọn từ thư viện; ảnh từ máy chỉ được tải lên khi bấm lưu).

Chỉ `BlockEditor.tsx` và `editor-config.ts` import Editor.js, và trang editor nạp lười, nên bundle chính không chứa Editor.js (`npm run build` cho chunk `PostEditorPage-*.js` riêng).

### Nâng Editor.js hoặc một tool: cập nhật hash CSP

Editor.js và các tool chèn thẻ `<style>`, CSP cho phép từng thẻ bằng hash (ADR 0005, `docs/csp.md`). Sau khi đổi phiên bản:

1. Chạy `npx vitest run src/features/posts/components/editor/csp-hashes.test.ts`. Nếu hash lệch, test đỏ và in ra danh sách đúng.
2. Chép danh sách đó vào `src/csp-hashes.ts` (`EDITOR_STYLE_HASHES`).
3. Cập nhật chuỗi `style-src` và bảng hash trong `docs/csp.md` cho khớp (test kiểm chuỗi trong file này), rồi chạy lại test cho xanh.
4. Cập nhật CSP của Caddy ở production, và mở editor trên trình duyệt để chắc console không có lỗi CSP.

## Nhánh và quy trình merge

- `main`: nhánh deploy. Chỉ merge vào `main` khi đã xong một version và đã test trực tiếp.
- `develop`: nhánh tích hợp. Mỗi giai đoạn hoặc tính năng làm trên nhánh `feat/...` rồi mở PR vào `develop`.
- Không mở PR thẳng từ nhánh tính năng vào `main`.

## Tài liệu

- Thiết kế: `docs/superpowers/specs/2026-11-23-lapbee-dashboard-design.md`
- Quyết định kiến trúc: `docs/adr/`
- Đề xuất cho backend: `docs/backend-proposals.md`
- CSP: `docs/csp.md`
