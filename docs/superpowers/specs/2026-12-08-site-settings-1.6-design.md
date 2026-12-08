# Settings website theo contract 1.6.0 (cập nhật 1.7.0, 1.8.0)

Nguồn: `Lapbee/docs/handoff/2026-12-08-dashboard-site-settings-1.6.0.md` (backend PR #7, #8). Contract 1.7.0 (`docs/handoff/2026-12-08-dashboard-site-settings-1.7.0.md`) bỏ giới hạn số mục của `bizPoints`, `processSteps`, `principles`, nên dashboard bỏ chặn số lượng và nút thêm chỉ hiện số mục hiện có. Contract 1.8.0 (`docs/handoff/2026-12-08-dashboard-site-settings-1.8.0.md`, backend PR #10) bỏ `showHeroBadge` và `heroBadge`: ô "14+" trên ảnh hero do landing cố định, nên dashboard bỏ khối ô số liệu nổi ở Phần mở đầu và bỏ ô này khỏi HeroPreview.

## Mục đích

Admin chỉnh được toàn bộ nội dung mới mà backend thêm vào settings website: ảnh hero, khối doanh
nghiệp, quy trình, tiêu đề khối Dịch vụ và Bài đăng mới, phần đầu và SEO của trang Đội ngũ và
trang Hành trình. Nhờ vậy landing không còn phải giữ chữ cứng.

Không làm: sửa backend hay landing; xem trước các khối mới ngoài Hero.

## Bố cục (chủ dự án đã duyệt 2026-12-08)

| Tab | Nội dung |
|---|---|
| Thông tin chung | Giữ nguyên |
| Trang chủ | Tab con, mỗi tab một khối: Phần mở đầu (thêm ảnh hero, nhãn ảnh) · Dải số liệu · Dịch vụ (tiêu đề, giới thiệu, nút của khối, sau đó là danh sách thẻ dịch vụ như cũ) · Quy trình (các bước) · Doanh nghiệp (các ý) · Bài đăng mới. Tab con nằm trong URL (`?tab=home&block=process`). Tab con có lỗi được đánh chấm đỏ, và lưu bị lỗi thì mở tab con của lỗi đầu tiên. Chủ dự án chọn cách này thay cho trang dài có thanh nhảy khối |
| Đội ngũ | Tab con giống Trang chủ: Phần đầu trang · Thành viên (danh sách như cũ) · Nguyên tắc · SEO trang |
| Hành trình | Tab con giống Trang chủ: Phần đầu trang · Các mốc (danh sách như cũ) · Kêu gọi cuối trang · SEO trang |

Tab chính Dịch vụ đã bỏ: chủ dự án muốn mọi nội dung của trang chủ nằm chung một chỗ, nên khối Dịch vụ và danh sách thẻ dịch vụ thành tab con của Trang chủ. Link cũ `?tab=services` mở tab con này, và nút quay về ở trang sửa một dịch vụ cũng về đây.

Theo yêu cầu của chủ dự án, Đội ngũ và Hành trình cũng chia tab con như Trang chủ. Tab con xếp theo thứ tự trên trang, SEO để cuối. Cả ba tab dùng chung component `BlockTabs`. `SITE_BLOCKS` liệt kê tab con của từng tab, và `BLOCK_OF` cho biết mỗi field nằm ở tab con nào. Nút quay về ở trang sửa thành viên hoặc mốc mở đúng tab con danh sách.

Nút "Lưu nháp" hiện ở cả 4 tab, vì tab nào cũng có field settings. Khung xem trước HeroPreview tạm
ẩn theo yêu cầu của chủ dự án: component và test của nó vẫn giữ, muốn bật lại thì đặt nó vào cột
phải của `SitePage`.

## Cách làm

Có hai cách. Cách được chọn là dùng chung **một form settings** cho cả 4 tab (form
react-hook-form hiện có) và **một PATCH** chỉ gửi field đã đổi. Ba danh sách là `useFieldArray`.
Cách còn lại là tách form theo tab. Cách này không dùng vì cả settings chỉ có một `version`, nên
tách form sẽ gây 409 giữa các tab.

- `SettingsForm` = `Settings` bỏ `heroImage` (field này chỉ có trong response). Ảnh hero vừa chọn
  được giữ URL tạm ở state trang để hiện ảnh thu nhỏ. Lúc chưa đổi thì lấy từ `draft.settings.heroImage`.
- `SECTION_ICONS` lấy kiểu từ enum sinh tự động `processSteps[].icon`.
- `SETTINGS_TAB` ánh xạ mọi key mới. Lỗi 400 hoặc 422 ở path `processSteps.2.title` được đặt vào
  đúng field, và trang tự chuyển sang tab chứa field đó.
- Cảnh báo SEO hiện dưới field, kèm bộ đếm 60/160 như SEO mặc định.
- Thư viện media có thêm nhãn `site_settings` → "Ảnh hero trang chủ".
- Ảnh hero dùng khung cắt 4:5, vì backend phát ảnh này ở biến thể `portrait`.
