# Ảnh tải lên tự vào đúng thư mục — thiết kế ngắn

Ngày: 2026-12-12 · Trạng thái: đã duyệt

## Mục đích

Ảnh tải từ máy lên trong form **Thành viên** và form **Mốc** tự vào đúng thư mục trong Thư viện ảnh, không phải
mở thư mục trước. Hiện nút "Tải ảnh lên" của hộp chọn ảnh đưa ảnh vào thư mục đang xem, chưa chọn thì vào gốc.

## Mục tiêu / không làm

- **Mục tiêu:** Thành viên → `Thành viên`; Mốc → `Hành trình / <năm>` (ảnh nằm thẳng trong thư mục năm, tên thư mục
  là số năm, vd. `2012`). Thư mục chưa có thì tự tạo.
- **Không làm:** ảnh hero ở Cài đặt (giữ như cũ); không di chuyển ảnh chọn có sẵn trong thư viện; đổi năm của mốc
  không chuyển ảnh đã tải.

## Các cách đã cân nhắc

- **Hộp chọn ảnh nhận đường dẫn thư mục tải lên (`uploadTo`)** và dùng `ensureFolderPath` có sẵn — chọn. Một chỗ
  sửa, hai form chỉ truyền đường dẫn, backend không đổi.
- Mở sẵn thư mục đích khi mở hộp — bỏ: thư mục có thể chưa tồn tại, và người dùng vẫn đổi thư mục được khi xem.

## Thiết kế

- `MediaPicker` thêm `uploadTo?: string[]`. Có giá trị → tải lên luôn vào `ensureFolderPath(uploadTo)`, bất kể đang
  xem thư mục nào; cạnh nút hiện "Lưu vào: A / B". Không có → giữ cách cũ.
- `TeamForm`: `uploadTo={['Thành viên']}`.
- `TimelineForm`: năm hợp lệ (4 chữ số) → `['Hành trình', năm]`; trống/sai → `['Hành trình']`.
- Lỗi tạo thư mục hiện như lỗi tải lên.
