# LAPBEE Dashboard GĐ5: Hệ thống (Token API, Nhật ký, Webhook lỗi): Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Màn `/system` với 3 tab: Token API (tạo, xem danh sách, thu hồi; token chỉ hiện một lần), Nhật ký thao tác (lọc theo người, hành động, khoảng ngày; xem chi tiết `data`), Webhook lỗi (bảng chỉ đọc). Người dùng và Vai trò để version sau (chủ dự án quyết định ngày 03.12.2026), giữ trang "Sắp có".

**Architecture:** Theo ADR 0001: `features/system/{api/repo.ts, model, hooks, components, pages, index.ts}`. Tab nằm trong URL. Xác thực lại (`REAUTH_REQUIRED`) do interceptor và `ReauthDialog` toàn cục lo (GĐ1), màn chỉ gọi API.

**Tech Stack:** như GĐ4b, không thêm thư viện.

**Spec:** `docs/superpowers/specs/2026-11-23-lapbee-dashboard-design.md` (§5.5 phần Token API, Audit log, Webhook; §8.9 phác thảo). API: `../lapbee-backend/openapi.json` (`/admin/v1/api-tokens*`, `/admin/v1/audit-logs`, `/admin/v1/delivery/failures`); README backend mục "Route admin: webhook thất bại". Tên hành động nhật ký: `../lapbee-backend/src/modules/*/domain/events.ts`.

## Global Constraints

Toàn bộ Global Constraints của GĐ1–GĐ4b vẫn áp dụng (không tự thêm field hay route, CSRF chỉ trong bộ nhớ, xử lý lỗi theo `code`, TS strict, không `any`, cấm `dangerouslySetInnerHTML`, copy tiếng Việt sentence case không dấu chấm than, ngày giờ `HH:MM · dd.mm.yyyy` font mono theo giờ Việt Nam, màu qua token, kiểu DTO suy từ `Res`/`Body`/`Query`, thiếu quyền thì nút vô hiệu kèm tooltip). Thêm cho GĐ5:

- Quyền: tab Token API cần `system.manage_tokens`; tab Nhật ký cần `audit.read`; tab Webhook lỗi cần `system.read`.
- Token: tối đa 2 token còn hiệu lực (`API_TOKEN_LIMIT`). Giá trị token chỉ có trong response `POST`, chỉ giữ trong state của hộp thoại, không đưa vào cache query, URL, localStorage hay log. Tạo và thu hồi cần xác thực lại trong 5 phút (`REAUTH_REQUIRED`, interceptor có sẵn xử lý).
- Nhật ký: `actor` là uuid, `action` so khớp chính xác, `from`/`to` là ISO 8601 có múi giờ, `perPage` 20. `data` hiển thị dạng cây key–value chữ thuần (khoá nhạy cảm backend đã che).
- Webhook lỗi: chỉ đọc, phân trang `page`/`perPage` 20.

## Quyết định mới cần chủ dự án duyệt (đã áp dụng trong plan)

| # | Quyết định | Lý do |
|---|---|---|
| P5-1 | GĐ5 chỉ làm `/system`. `/users`, `/roles` giữ "Sắp có" tới version sau | Chủ dự án quyết định ngày 03.12.2026 |
| P5-2 | Tab nằm trong URL: `/system?tab=tokens|audit|webhooks`; mặc định là tab đầu tiên người dùng có quyền. Tab không có quyền thì không hiện (giống sidebar ẩn mục không có quyền) | Tab là cả một khu vực, không phải nút thao tác |
| P5-3 | Token API: bảng `Tên`, `Tạo lúc`, `Dùng lần cuối` (`—` khi chưa dùng), trạng thái; token đã thu hồi hiện mờ với "Đã thu hồi {dd.mm.yyyy}", không có nút. Nút `Tạo token` vô hiệu khi đã có 2 token còn hiệu lực, tooltip "Đã có 2 token còn hiệu lực. Thu hồi một token trước." | Spec §5.5, §8.9 |
| P5-4 | Hộp thoại token mới: tiêu đề "Token mới", câu "Chép token vào cấu hình landing ngay. Sau khi đóng sẽ không xem lại được.", ô chữ mono chỉ đọc, nút `Sao chép` (đổi thành `Đã chép` 2 giây), nút `Xong`. Đóng bằng Esc hoặc nút X cũng xoá token khỏi bộ nhớ | Spec §8.9 |
| P5-5 | Thu hồi: ConfirmDialog "Thu hồi token {tên}?" / "Landing dùng token này sẽ không đọc được nội dung nữa." / `Thu hồi` | Hành động không hoàn tác được |
| P5-6 | Nhật ký: bộ lọc `Người thực hiện` (Select từ danh sách người dùng khi có `user.read`; không có quyền thì Select vô hiệu kèm tooltip "Cần quyền xem người dùng để lọc theo người"), `Hành động` (Select các hành động đã biết, nhãn tiếng Việt, kèm "Tất cả hành động"), `Từ ngày`, `Đến ngày` (input date; gửi `from` = 00:00 và `to` = 23:59:59.999 giờ Việt Nam, dạng ISO có `+07:00`). Lọc nằm trong URL. Từ ngày sau Đến ngày thì báo "Ngày bắt đầu phải trước ngày kết thúc." và không gửi | `action` so khớp chính xác nên cần danh sách; tên người cần `GET /users` |
| P5-7 | Bảng nhật ký: `Thời điểm`, `Người thực hiện` (tên nếu tra được, "Hệ thống" khi `actorId` null, 8 ký tự đầu của id khi không tra được), `Hành động` (nhãn tiếng Việt, mono tên gốc bên dưới; hành động lạ hiện tên gốc), `Đối tượng` (`{targetType} #{targetId rút gọn}`), `IP` (mono). Bấm hàng mở panel bên phải (màn hẹp thì hộp thoại) hiện đủ trường, User agent và `data` dạng cây | Spec §8.9 |
| P5-8 | Webhook lỗi: bảng `Tạo lúc`, `Tag` (Badge từng tag), `Lần thử`, `Mã` (`lastStatusCode` hoặc "—"), `Lỗi` (cắt bằng …, đủ chữ trong `title`), `Kết thúc lúc`. Trống: "Không có lần gửi nào bị lỗi." | Spec §8.9 |
| P5-9 | Danh sách nhãn hành động gõ tay ở `features/system/model/audit-actions.ts`, ghi nguồn là các file `events.ts` của backend; test so danh sách với các tên trong spec của plan này | openapi không liệt kê tên hành động |

Danh sách hành động (P5-9): `identity.login.succeeded` Đăng nhập, `identity.login.failed` Đăng nhập thất bại, `identity.login.locked` Khoá đăng nhập, `identity.logout` Đăng xuất, `identity.reauth.succeeded` Xác thực lại, `identity.reauth.failed` Xác thực lại thất bại, `identity.password.changed` Đổi mật khẩu, `identity.password.change_failed` Đổi mật khẩu thất bại, `identity.password.reset_link_created` Tạo link đặt lại mật khẩu, `identity.password.set_via_link` Đặt mật khẩu qua link, `identity.session.revoked` Thu hồi phiên, `identity.user.created` Tạo người dùng, `identity.user.updated` Sửa người dùng, `identity.user.disabled` Vô hiệu hoá người dùng, `identity.user.enabled` Kích hoạt lại người dùng, `identity.user.unlocked` Mở khoá đăng nhập, `identity.role.created` Tạo vai trò, `identity.role.updated` Sửa vai trò, `identity.role.deleted` Xoá vai trò, `identity.api_token.created` Tạo token API, `identity.api_token.revoked` Thu hồi token API, `site.settings.updated` Sửa thông tin website, `site.item.created` Thêm mục website, `site.item.updated` Sửa mục website, `site.item.deleted` Xoá mục website, `site.published` Xuất bản website, `site.reverted` Hoàn tác website, `site.restored` Khôi phục bản xuất bản, `media.uploaded` Tải ảnh lên, `media.updated` Sửa ảnh, `media.moved` Chuyển ảnh, `media.deleted` Xoá ảnh, `media.folder.created` Tạo thư mục, `media.folder.updated` Sửa thư mục, `media.folder.deleted` Xoá thư mục, `category.created` Tạo chuyên mục, `category.updated` Sửa chuyên mục, `category.deleted` Xoá chuyên mục, `post.created` Tạo bài viết, `post.updated` Sửa bài viết, `post.published` Xuất bản bài viết, `post.unpublished` Gỡ bài viết, `post.deleted` Xoá bài viết.

---

## File Structure

```
src/shared/users/use-user-names.ts        chuyển từ features/site/hooks (+ usersRepo.list tối thiểu) để site và system dùng chung (Task 1)
src/features/system/
  api/repo.ts                 tokens.list/create/revoke, audit.list, deliveries.failures
  model/adapters.ts           systemKeys, kiểu DTO, toDayRange (ngày → ISO +07:00), formatDateTime
  model/audit-actions.ts      nhãn hành động (P5-9)
  hooks/use-tokens.ts, use-token-mutations.ts, use-audit-logs.ts, use-delivery-failures.ts
  components/TokensTab.tsx, NewTokenDialog.tsx, AuditTab.tsx, AuditFilters.tsx, AuditDetail.tsx, DataTree.tsx, WebhooksTab.tsx (+ css)
  pages/SystemPage.tsx        (+ test system-page.test.tsx)
  index.ts
src/app/router.tsx            /system → SystemPage
```

## Review Focus

1. **Token chỉ hiện một lần**: sau khi đóng hộp thoại, token không còn ở đâu trong DOM, cache query (`queryClient.getQueryCache()`), URL; mở lại trang không thấy (Task 3).
2. **Tạo token cần xác thực lại**: `POST` trả `REAUTH_REQUIRED` → ReauthDialog → gửi lại đúng một lần → hộp thoại token hiện; huỷ xác thực thì không có toast lỗi, nút trở lại bình thường (Task 3).
3. **Khoảng ngày theo giờ Việt Nam**: chọn 03.12.2026 → `from=2026-12-03T00:00:00+07:00`, `to=2026-12-03T23:59:59.999+07:00`, không lệch ngày khi máy đặt múi giờ khác (Task 2, Task 4).
4. **Dữ liệu `data` lạ**: mảng lồng, `null`, chuỗi rất dài, khoá đã bị che (`[REDACTED]` hoặc tương tự), giá trị là HTML → hiện chữ thuần, không vỡ bố cục, không chèn HTML (Task 4).
5. **Thiếu quyền từng phần**: chỉ có `audit.read` → chỉ thấy tab Nhật ký, URL `?tab=tokens` tự về tab được phép; có `audit.read` mà không có `user.read` → lọc người vô hiệu kèm tooltip, cột người hiện id rút gọn (Task 5).

---

### Task 1: Dùng chung tra tên người dùng

**Files:** Move `src/features/site/hooks/use-user-names.ts` và phần `usersRepo.list` tối thiểu sang `src/shared/users/`; sửa import ở site.

**Interfaces:**
- Produces: `useUserNames(): Map<string, string>` (rỗng khi không có `user.read`), `useUserOptions(): { id: string; name: string }[] | null` (null khi không có quyền), key `['users','names']`.

- [ ] **Step 1:** Chuyển, sửa import; test site qua mà không sửa assertion. Thêm test `useUserOptions` trả danh sách sắp theo tên, null khi thiếu quyền.
- [ ] **Step 2:** `npm run typecheck && npm run lint && npx vitest run src/features/site src/shared`. Commit `refactor: share user name lookup`.

### Task 2: Repo, model, hook

**Files:** Create `src/features/system/{api/repo.ts, model/adapters.ts, model/audit-actions.ts, hooks/*}`, test `model/system-model.test.ts`, `hooks/system-hooks.test.tsx`; fixtures `src/test/fixtures/system.ts`

**Interfaces:**
- Produces:
  ```ts
  type ApiToken = Res<'/admin/v1/api-tokens','get',200>[number];
  type NewToken = Res<'/admin/v1/api-tokens','post',201>;          // { id, token }
  type AuditPage = Res<'/admin/v1/audit-logs','get',200>;  type AuditItem = AuditPage['items'][number];
  type FailurePage = Res<'/admin/v1/delivery/failures','get',200>;
  systemRepo.tokens.list(), tokens.create(name), tokens.revoke(id), audit.list(q: Query<'/admin/v1/audit-logs','get'>), deliveries.failures({ page, perPage })
  systemKeys = { all: ['system'], tokens: ['system','tokens'], audit: (p) => ['system','audit',p], failures: (page) => ['system','failures',page] }
  type AuditFilters = { actor: string | null; action: string | null; from: string | null /* YYYY-MM-DD */; to: string | null; page: number };
  toAuditQuery(f: AuditFilters): Query<…>   // from → `${d}T00:00:00+07:00`, to → `${d}T23:59:59.999+07:00`, perPage 20
  AUDIT_ACTIONS: readonly { action: string; label: string }[];  auditActionLabel(action): string   // lạ → trả nguyên tên
  activeTokenCount(list): number
  useTokens(), useCreateToken() (handlesErrors; KHÔNG ghi token vào cache, onSuccess chỉ invalidate systemKeys.tokens), useRevokeToken()
  useAuditLogs(filters, enabled), useDeliveryFailures(page, enabled)   // keepPreviousData
  ```
- [ ] **Step 1:** Test: `toAuditQuery` với ngày `2026-12-03` ra đúng hai chuỗi `+07:00` (chạy test với `TZ=America/New_York` và `TZ=Asia/Ho_Chi_Minh` cho cùng kết quả — đặt `process.env.TZ` không đổi được trong Vitest, nên hàm chỉ ghép chuỗi, không dùng `Date`); `auditActionLabel('post.published')` = "Xuất bản bài viết", `auditActionLabel('x.y')` = "x.y"; danh sách `AUDIT_ACTIONS` đúng 43 mục, khớp danh sách trong plan; `useCreateToken` gửi `{ name }`, sau thành công `queryClient` không chứa chuỗi token ở bất kỳ query nào; `API_TOKEN_LIMIT` không bật toast mặc định (handlesErrors); `useRevokeToken` gửi `DELETE /api-tokens/:id` và tải lại danh sách; `useAuditLogs` gửi đúng query.
- [ ] **Step 2:** RED → code → GREEN. Commit `feat: system repo, audit actions and hooks`.

### Task 3: Tab Token API

**Files:** Create `components/TokensTab.tsx`, `NewTokenDialog.tsx` (+ css), test `components/tokens-tab.test.tsx`

**Copy:** mô tả "Token để landing đọc nội dung đã xuất bản. Tối đa 2 token còn hiệu lực."; nút `Tạo token`; hộp thoại tạo: tiêu đề `Tạo token`, ô `Tên token` (1–100 ký tự, hint "Ví dụ: landing-prod"), nút `Tạo`; lỗi `API_TOKEN_LIMIT` dưới ô: "Đã có 2 token còn hiệu lực. Thu hồi một token trước."; hộp thoại token mới theo P5-4; thu hồi theo P5-5; toast "Đã tạo token", "Đã thu hồi token". Trống: "Chưa có token nào.".

- [ ] **Step 1:** Test: danh sách hiện token còn hiệu lực trước, token thu hồi sau với "Đã thu hồi {ngày}"; 2 token còn hiệu lực → `Tạo token` vô hiệu kèm tooltip; tạo → hộp thoại hiện token, `Sao chép` gọi `navigator.clipboard.writeText` với đúng token, đổi chữ `Đã chép`; đóng → token không còn trong DOM và không có trong cache; `REAUTH_REQUIRED` rồi xác thực → gửi lại một lần, token hiện; thu hồi → confirm → DELETE → danh sách tải lại; thiếu quyền thì tab không hiện (Task 5 kiểm).
- [ ] **Step 2:** RED → code → GREEN. Commit `feat: api tokens tab`.

### Task 4: Tab Nhật ký

**Files:** Create `components/AuditTab.tsx`, `AuditFilters.tsx`, `AuditDetail.tsx`, `DataTree.tsx` (+ css), test `components/audit-tab.test.tsx`

**Copy:** bộ lọc theo P5-6; bảng theo P5-7; panel chi tiết: tiêu đề nhãn hành động, các dòng `Thời điểm`, `Người thực hiện`, `Hành động` (mono tên gốc), `Đối tượng` (`targetType`, `targetId` đầy đủ mono), `IP`, `User agent`, `Dữ liệu` (cây). Trống: "Không có hoạt động nào phù hợp." Phân trang như danh sách bài: `Hiển thị {a}–{b} trên {total} mục`.

- `DataTree`: object → danh sách `khoá: giá trị`, lồng thụt lề; mảng → `[i]`; chuỗi dài cuộn ngang trong khối mono, không vỡ bố cục; `null`/boolean/số mono; mọi thứ là chữ thuần (`textContent`). Giới hạn độ sâu 6, sâu hơn hiện "…".

- [ ] **Step 1:** Test: lọc hành động → `action=post.published`, trang 1, URL có `action`; chọn ngày → `from`/`to` đúng chuỗi; Từ > Đến → câu báo lỗi và không gửi; có `user.read` → Select người có tên, chọn → `actor=<uuid>`; không có `user.read` → Select vô hiệu kèm tooltip, cột người hiện id rút gọn; `actorId: null` → "Hệ thống"; hành động lạ hiện tên gốc; bấm hàng mở panel, `data` chứa `{"html":"<b>x</b>"}` hiện đúng chuỗi `<b>x</b>` dạng chữ; mảng lồng và khoá bị che hiện đúng.
- [ ] **Step 2:** RED → code → GREEN. Commit `feat: audit log tab`.

### Task 5: Tab Webhook lỗi, trang Hệ thống, route

**Files:** Create `components/WebhooksTab.tsx` (+ css), `pages/SystemPage.tsx` (+ css), test `pages/system-page.test.tsx`; Modify `src/app/router.tsx` (`/system` → `guarded(['system.read','system.manage_tokens','audit.read'] mode any, <SystemPage />)`, giữ đúng cách `guarded` nhận nhiều quyền như nav), `features/system/index.ts`

**Copy:** eyebrow mono `Quản trị · Hệ thống`; tiêu đề `Hệ thống`; tab `Token API`, `Nhật ký thao tác`, `Webhook lỗi`; mô tả tab webhook: "Các lần báo landing làm mới nội dung bị lỗi sau khi đã thử lại hết lượt."; bảng theo P5-8.

- [ ] **Step 1:** Test: đủ quyền → 3 tab, mặc định `Token API`, đổi tab → `?tab=audit`; chỉ `audit.read` → chỉ tab Nhật ký, `?tab=tokens` hiện tab Nhật ký và URL được thay; webhook: hàng hiện tag Badge, `lastStatusCode: null` → "—", lỗi dài cắt và có `title`; trang 2 gửi `page=2`.
- [ ] **Step 2:** RED → code → GREEN. Commit `feat: system page with webhook failures tab`.

### Task 6: Tài liệu, kiểm chứng, PR

- [ ] **Step 1:** Spec §5.5 ghi P5-1 đến P5-9 và các điểm chốt; §7 dòng GĐ5 ghi "Hệ thống xong; Người dùng, Vai trò để version sau"; README (cấu trúc `features/system`, `shared/users`).
- [ ] **Step 2:** Gates: `npm run typecheck && npm run lint && npx vitest run && npm run check:api && npm run build && npx prettier --check .`. Commit `docs: system screen decisions`.
- [ ] **Step 3 (subagent Sonnet):** preview với backend local (người dùng đăng nhập sẵn trong Browser pane): tạo token (qua xác thực lại), chép, đóng, tải lại không thấy token; tạo token thứ 2, nút tạo bị khoá; thu hồi một token; nhật ký hiện các thao tác vừa làm (`identity.api_token.created/revoked`), lọc theo hành động, theo ngày hôm nay, theo người; mở chi tiết; tab webhook (thường trống nếu landing chưa cấu hình, chấp nhận trạng thái trống); giao diện tối; console không lỗi CSP. Thu hồi các token đã tạo trong lúc thử. Push và mở PR vào `develop`.
