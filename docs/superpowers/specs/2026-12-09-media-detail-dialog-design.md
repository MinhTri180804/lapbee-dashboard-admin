# Chi tiết ảnh trong dialog — thiết kế ngắn

Ngày: 2026-12-09 · Trạng thái: đã duyệt (kèm nút ‹ ›)

## Mục đích

Bấm một ảnh ở Thư viện ảnh hiện mở cột panel bên phải (màn hình rộng) hoặc dialog 720px xếp dọc (màn hình
hẹp). Panel chật, ảnh nhỏ, nút Lưu/Xoá phải cuộn mới thấy. Chủ dự án muốn một **dialog** hiện đủ thông tin và
chỉnh sửa, trực quan và dễ thao tác hơn, và đi tới ảnh trước/sau ngay trong dialog.

## Mục tiêu / không làm

- **Mục tiêu:** mọi cỡ màn hình đều mở dialog; ảnh lớn bên trái, thông tin + form bên phải; Lưu/Xoá luôn thấy;
  nút ‹ › và phím ←/→ để sang ảnh trước/sau trong danh sách đang hiện.
- **Không làm:** đổi logic form (tên, alt, chuyển thư mục, "Đang dùng ở", xoá, xử lý xung đột phiên bản);
  đổi API; MediaPicker.

## Các cách đã cân nhắc

- **Luôn dùng `Dialog` chung, bố cục hai cột** — chọn. Tái dùng `DetailForm`, chỉ đổi khung và CSS.
- Giữ panel, chỉ nới rộng — bỏ: vẫn chật, lưới ảnh bị co.
- Trang chi tiết riêng (`/media/:id`) — bỏ: mất ngữ cảnh lưới, chuyển ảnh chậm hơn.

## Thiết kế

- `Dialog` thêm cỡ `large` (960px). `MediaDetailPanel` đổi thành `MediaDetailDialog`, bỏ `<aside>` và
  `useNarrowPanel`; trang bỏ cột thứ ba (`data-panel`).
- Bố cục: lưới hai cột — ảnh (nền `surface-sunken`, `object-fit: contain`, cao tối đa theo khung nhìn) | tên,
  meta, form, thư mục, "Đang dùng ở" (cột này tự cuộn nếu dài). Hàng thao tác (Xoá ảnh trái, Lưu thay đổi phải)
  trải hết chiều ngang dưới hai cột. Dưới 720px: xếp dọc.
- Dialog giữ nguyên khi chuyển ảnh; phần nội dung được key theo `id` nên form, trạng thái xoá bắt đầu mới.
- **‹ ›:** hai nút tròn đè lên mép trái/phải vùng ảnh, nhãn "Ảnh trước" / "Ảnh sau"; giữa mép dưới vùng ảnh có "3 / 40"
  (vị trí trong danh sách đã tải / tổng). Phím ←/→ chạy khi con trỏ không ở ô nhập liệu. Chuyển ảnh dùng
  `replace` trên URL, nên Back vẫn đóng dialog như cũ.
- Danh sách là các ảnh đã tải của lưới (cùng thư mục / bộ lọc / tìm kiếm).

### Quyết định của người làm (chủ dự án xem lại khi đọc)

- **Đang sửa dở mà chuyển ảnh hoặc đóng dialog** (nút ‹ ›, phím ←/→, nút Đóng, Esc): hỏi "Bỏ thay đổi chưa
  lưu?" — Bỏ / Ở lại. Nút Back của trình duyệt không chặn được, giữ như cũ.
- **Hết danh sách đã tải:** ‹ ở ảnh đầu bị tắt. › ở ảnh cuối: còn trang sau thì tải thêm rồi sang ảnh kế;
  hết hẳn thì tắt.
- Ảnh mở bằng `?id=` nhưng không có trong danh sách đã tải (link dán từ nơi khác, ảnh vừa bị chuyển đi): ẩn ‹ ›
  và bộ đếm.
