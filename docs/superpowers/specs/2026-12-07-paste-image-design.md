# Dán ảnh vào nội dung bài viết — thiết kế ngắn

Ngày: 2026-12-07 · Trạng thái: đã duyệt · Nối tiếp `2026-12-07-image-crop-before-upload-design.md`

## Mục đích

Người viết copy một ảnh ở nơi khác ("Sao chép hình ảnh" trên trình duyệt, ảnh chụp màn hình, file ảnh từ
Finder) rồi dán (Ctrl/Cmd+V) vào nội dung bài viết. Hộp **Chỉnh ảnh** mở ra, chỉnh xong ảnh thành một khối ảnh,
giữ cục bộ đến khi lưu bài, giống nút "Tải ảnh từ máy". Hiện dán ảnh không có tác dụng gì.

## Mục tiêu / không làm

- **Mục tiêu:** dán ảnh JPEG/PNG/WebP/AVIF vào trình soạn thảo → khối ảnh mới tại vị trí con trỏ → hộp chỉnh
  (khung Tự do + các khung có sẵn) → ảnh cục bộ.
- **Không làm:** dán vào ô ảnh bìa; dán URL ảnh hoặc HTML `<img>` (chỉ nhận file ảnh trong clipboard).

## Các cách đã cân nhắc

- **Cơ chế paste của Editor.js** (`static pasteConfig` với `files.mimeTypes` + `onPaste`) — chọn. Editor.js tự tạo
  khối tại vị trí con trỏ, xử lý được nhiều file.
- Tự bắt sự kiện `paste` ở cấp trang — bỏ: tranh việc với Editor.js, dễ chèn hai lần hoặc sai chỗ.

## Thiết kế

- `ImageTool.pasteConfig = { files: { mimeTypes: ['image/*'] } }` (sau review: nhận mọi ảnh để định dạng sai hiện lỗi
  trên khối thay vì im lặng; `validateImageType` vẫn chỉ cho JPEG/PNG/WebP/AVIF).
- `onPaste(event)`: lấy `event.detail.file`, chạy đúng luồng `useLocal` của nút "Tải ảnh từ máy"
  (`editImage` → `addLocalImage`).
- Không có quyền `canUpload()` → khối hiện lỗi `Bạn không có quyền tải ảnh lên`.
- Định dạng sai → khối hiện lỗi `validateImageType` (như nút).
- **Huỷ** trong hộp chỉnh với một khối được tạo do dán → xoá khối đó (`api.blocks.delete(getBlockIndex(id))`).
  Huỷ với khối tạo bằng nút giữ nguyên như cũ (khối vẫn hiện hai lựa chọn).
- **Dán nhiều ảnh:** `useImageEditor` đổi sang **hàng chờ**: một `edit()` mới khi hộp đang mở sẽ chờ đến lượt thay
  vì huỷ hộp đang mở. Mọi nơi dùng hook chỉ mở hộp do người dùng bấm, nên hàng chờ không đổi hành vi của họ.
- Unmount chủ hook: mọi `edit()` đang chờ hoặc đang mở trả về `null` (sửa luôn Minor "promise never settles").

## Bổ sung sau review

- **Kéo thả** file ảnh vào trình soạn thảo cũng đi qua `pasteConfig.files` của Editor.js, nên cũng mở hộp chỉnh.
- **Dán chữ từ Word/Excel/PowerPoint:** các ứng dụng này chép kèm một ảnh của vùng chọn. Editor.js gặp file thì
  bỏ phần chữ. `paste-guard.ts` chặn ở pha capture trên holder: clipboard có file **và** HTML có chữ thật thì chỉ
  giữ phần chữ (dán lại bằng một `ClipboardEvent` chỉ có `text/html` + `text/plain`). Trong ô chữ (khối code) chỉ
  chặn Editor.js, để trình duyệt dán chữ thường. Ảnh chép từ trình duyệt (HTML chỉ có `<img>`) vẫn mở hộp chỉnh.
