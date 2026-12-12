# Chọn thư mục lưu khi tải ảnh từ máy — thiết kế ngắn

Ngày: 2026-12-12 · Trạng thái: đã duyệt

## Mục đích

Mọi chỗ tải ảnh từ máy lên đi qua cùng một trình tự: chọn file → **Chỉnh ảnh** → **chọn nơi lưu**. Nơi lưu điền sẵn
thư mục hợp với chỗ đang dùng; người dùng đổi được sang thư mục khác. Hiện ảnh vào thư mục đang mở trong hộp chọn
ảnh (thường là gốc), còn ảnh bài viết luôn vào thư mục của bài.

## Mục tiêu / không làm

- **Mục tiêu:** hộp Chỉnh ảnh có dòng **Lưu vào** + nút **Đổi thư mục** (cây thư mục như hộp Di chuyển) + **Dùng
  thư mục mặc định**. Thư mục mặc định:
  - Thành viên → `Thành viên`
  - Mốc → `Hành trình / <năm>` (ảnh nằm thẳng trong thư mục năm); năm trống/sai → `Hành trình`
  - Ảnh hero (Cài đặt) → `Trang chủ`
  - Ảnh trong bài (tải, dán, ảnh của bài dán) → `Bài viết / <slug>`; ảnh bìa → `Bài viết / <slug> / Ảnh bìa`;
    bài chưa có slug → "Thư mục của bài (tạo khi lưu)".
- **Không làm:** trang Thư viện ảnh giữ nguyên (tải nhiều file, vào thư mục đang mở, không qua Chỉnh ảnh); không di
  chuyển ảnh chọn có sẵn trong thư viện; đổi năm của mốc không chuyển ảnh đã tải.

## Các cách đã cân nhắc

- **Chọn nơi lưu ngay trong hộp Chỉnh ảnh** — chọn. Mọi chỗ tải từ máy đều đã qua hộp này, nên một chỗ sửa áp dụng
  cho tất cả, và người dùng thấy nơi lưu trước khi bấm "Dùng ảnh này".
- Chỉ tự đặt thư mục theo chỗ dùng, không cho đổi (bản đầu của nhánh) — bỏ: chủ dự án muốn đổi được.
- Thêm bước chọn thư mục riêng sau khi chỉnh — bỏ: thêm một hộp thoại mỗi lần tải.

## Thiết kế

- `useImageEditor().edit(file, aspect, defaultFolder)` trả `{ file, folder }`; `folder` là `{ id, label }` khi người
  dùng chọn thư mục khác, `null` khi giữ mặc định. `defaultFolder` là chữ hiện trên dòng Lưu vào.
- Thư mục tự chọn luôn là thư mục đã có (không có "Gốc thư viện"). Thư mục mặc định chưa có thì tự tạo
  (`ensureFolderPath`).
- `MediaPicker`: `uploadTo` là đường dẫn mặc định; ảnh vào thư mục đã chọn, không thì `uploadTo`.
- Bài viết: ảnh cục bộ nhớ `folder`; khi lưu bài, ảnh có `folder` vào thư mục đó, còn lại vào thư mục của bài như cũ.
- Không có quyền xem thư viện (`media.read`) thì không hiện nút Đổi thư mục.
