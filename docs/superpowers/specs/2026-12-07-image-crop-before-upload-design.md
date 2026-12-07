# Cắt và đổi cỡ ảnh trước khi tải lên — thiết kế

Ngày: 2026-12-07 · Trạng thái: chờ duyệt

## Mục đích

Khi chọn ảnh từ máy cho **ảnh trong bài viết**, **banner bài viết** và **ảnh chân dung thành viên**, người
dùng cắt ảnh theo đúng khung nơi dùng và chọn cỡ ảnh ngay trên dashboard, trước khi ảnh rời trình duyệt.
Ảnh lên website hiển thị đúng phần người chọn muốn giữ, và file nhẹ.

## Mục tiêu / không làm / tránh

- **Mục tiêu:** hộp chỉnh ảnh (kéo, zoom, khung tỉ lệ, chọn cỡ) mở ra mỗi khi chọn một ảnh từ máy ở các nơi
  trên; ảnh xuất ra đi tiếp vào luồng đang có.
- **Không làm (lần này):** trang Thư viện ảnh (tải nhiều ảnh); sửa lại ảnh đã có trong thư viện; xoay/lật,
  bộ lọc màu; lưu ảnh gốc hay điểm cắt trên server (cách 3, để sau); thay đổi backend.
- **Tránh:** làm ảnh mờ hoặc to hơn gốc; làm ảnh xấu đi khi người dùng không chỉnh gì; làm hỏng CSP của dashboard.

## Các cách đã cân nhắc

Cách xử lý chung (chủ dự án chọn **cách 1**):
1. **Cắt sẵn theo khung khi tải lên** (kiểu Facebook/LinkedIn) — chọn. Chỉ sửa dashboard; backend hiện chỉ lưu
   một file, không tạo nhiều cỡ.
2. Giữ gốc, server tạo nhiều cỡ (kiểu WordPress) — làm ảnh nhẹ nhưng không đảm bảo đúng khung.
3. Giữ gốc, lưu điểm cắt (kiểu Sanity/Cloudinary) — linh hoạt nhất, phải sửa backend + API + website. Để sau.

Cách xây dựng (chủ dự án chọn **A**):
- **A. `react-easy-crop` cho phần cắt + tự viết bước xuất ảnh bằng canvas** — chọn. Thư viện nhỏ (~10 KB gzip,
  MIT), lo kéo/zoom/cảm ứng/bàn phím.
- B. Tự viết toàn bộ — tốn công, dễ lỗi vặt về cảm ứng và a11y.
- C. Cropper.js v2 — nặng hơn, kiểu web component, lệch với code React hiện tại.

## Thiết kế

### Thành phần `ImageEditDialog` (trong `src/features/media`)

```
┌ Chỉnh ảnh ───────────────────────────────────────┐
│  ┌──────────────────────────────────────────┐    │
│  │        [ảnh, vùng cắt kéo được]          │    │
│  └──────────────────────────────────────────┘    │
│  Thu phóng  ───●──────────                       │
│  Khung   [Tự do] [16:9] [4:3] [1:1] [4:5]        │  ← ẩn khi khung bị khoá
│  Cỡ ảnh  (•) Lớn 1920  ( ) Vừa 1280  ( ) Nhỏ 800  ( ) Giữ gốc
│  Kết quả: 1920 × 1080 px                          │
│                         [Huỷ]   [Dùng ảnh này]   │
└──────────────────────────────────────────────────┘
```

- Props: `file`, `aspect` (`{ locked: number } | { choices: Array<number | 'free'>; default }`), `onDone(file)`,
  `onCancel()`. Dựng trên `Dialog` của `@/shared/ui`.
- **Cỡ ảnh** tính theo cạnh dài của vùng cắt: 1920 / 1280 / 800 / giữ gốc. Không phóng to: lựa chọn lớn hơn
  vùng cắt bị vô hiệu; mặc định `Lớn · 1920` khi vùng cắt dài hơn 1920 px, còn lại `Giữ gốc`.
- **Kết quả** hiện kích thước pixel sẽ xuất.
- Huỷ = không chọn ảnh nào (như đóng hộp chọn tệp).

### Xuất ảnh (`model/crop-image.ts`, hàm thuần + canvas)

- Vẽ vùng cắt (pixel) lên canvas với kích thước đích, `imageSmoothingQuality = 'high'`, rồi `toBlob`.
- Giữ định dạng: JPEG → JPEG, PNG → PNG, WebP → WebP (chất lượng 0.9). AVIF: dùng AVIF nếu trình duyệt mã hoá
  được, không thì WebP (đổi đuôi tên file).
- **Không chỉnh gì** (khung Tự do, vùng cắt = cả ảnh, cỡ = giữ gốc) → trả lại **file gốc**, không mã hoá lại.
- Tên file giữ nguyên phần tên gốc. Định dạng được kiểm tra **trước** khi mở hộp chỉnh (sai định dạng thì báo lỗi
  ngay); giới hạn 10 MB kiểm tra **sau** khi chỉnh, nên ảnh to có thể thu nhỏ cho vừa.
- Hướng ảnh EXIF: trình duyệt đã áp khi giải mã; backend vẫn `rotate()` như cũ.

### Gắn vào từng nơi

| Nơi | File | Khung | Sau khi chỉnh |
|---|---|---|---|
| Banner bài viết | `CoverField.tsx` | khoá **16:9** | như hiện nay: giữ ảnh cục bộ, tải lên khi lưu bài |
| Ảnh trong bài | `image-tool.ts` | Tự do (mặc định), 16:9, 4:3, 1:1, 4:5 | như hiện nay: `addLocalImage` |
| Chân dung thành viên | `TeamForm.tsx` → `MediaPicker` | khoá **4:5** | `MediaPicker` tải lên ngay như hiện nay |
| Timeline | `TimelineForm.tsx` → `MediaPicker` | Tự do + các khung trên | như trên |

- Nút "Chọn từ thư viện" của banner mở `MediaPicker` ở chế độ chỉ chọn (`allowUpload={false}`), nên không cần
  hộp chỉnh.
- `MediaPicker` nhận thêm prop `crop` (cùng kiểu `aspect`); có prop thì mở `ImageEditDialog` trước khi tải lên.
- `image-tool.ts` là lớp Editor.js (không phải React): thêm vào `ImageToolConfig` một hàm
  `editImage(file) => Promise<File | null>` do `PostEditorPage` cung cấp (giống `pickFromLibrary`), trang mở
  `ImageEditDialog` và trả file đã chỉnh.

### CSP

`react-easy-crop` mặc định chèn thẻ `<style>`; CSP của dashboard (xem `docs/csp.md`) không cho. Dùng
`disableAutomaticStylesInjection` và import `react-easy-crop/react-easy-crop.css`. Ảnh xem trước là `blob:`, đã
được phép.

## Kiểm thử

- `crop-image`: tính kích thước đích (không phóng to, theo cạnh dài), chọn định dạng xuất, trường hợp "không
  chỉnh gì" trả file gốc.
- `ImageEditDialog`: khung bị khoá ẩn lựa chọn khung; lựa chọn cỡ lớn hơn ảnh bị vô hiệu; Huỷ không gọi `onDone`.
- Mỗi nơi gắn: chọn file → hộp chỉnh mở → "Dùng ảnh này" → luồng cũ nhận file mới. (canvas giả lập trong jsdom.)

## Để người làm tự quyết

Giao diện chi tiết theo design token sẵn có; số bước của thanh zoom; chữ ghi chú.
