# Content Security Policy

Chuỗi CSP (trùng với `preview.headers` trong `vite.config.ts`; `style-src`, `style-src-elem`, `style-src-attr` và `frame-src` lấy từ `src/csp-hashes.ts`):

```
default-src 'self'; script-src 'self'; style-src 'self' 'sha256-0M8dkGs1lImPs3mKvCTnS1ZKxQwQ5A/LfhaSlyOM7jo=' 'sha256-FhlryUmtfW8PYZ9r/LTpjPahwVmevaJdc0XSm73dJlI=' 'sha256-jWzOSiuXkc+25P/nXc5zB9eH/lP2wANF6pl026BYphc=' 'sha256-XJt+VG4GO/3UzuYzfgM8hXd1esyCUc8XFrjROetEixs=' 'sha256-3xk/4vimQaPGDuOrm0sl2iNXKnKRY3vf/hBJwXH/wjg=' 'sha256-VZ6f6kGovmiJDue3pEvYY6Ffg3RywIAYmQaHAGX4hrg=' 'sha256-rCIjR3ql9b60W2yWHHvfk5+hvurAQM+LTnmKIHnAV2k=' 'sha256-B/kBKE0f5A2vegcBjJSvcr+tdH97pUxyynd6mG6zu3Q=' 'sha256-/2pEMVoDF26DuvmD2ZdKnjJH/GTEts8ekafdUkR8MIw=' 'sha256-yKQ0dRN105Hz9kPMt6RVY2SjSbJb3Wc8e4GUoDBAPrI=' 'sha256-47DEQpj8HBSa+/TImW+5JCeuQeRkm5NMpJWZG3hSuFU='; style-src-elem 'self' 'sha256-0M8dkGs1lImPs3mKvCTnS1ZKxQwQ5A/LfhaSlyOM7jo=' 'sha256-FhlryUmtfW8PYZ9r/LTpjPahwVmevaJdc0XSm73dJlI=' 'sha256-jWzOSiuXkc+25P/nXc5zB9eH/lP2wANF6pl026BYphc=' 'sha256-XJt+VG4GO/3UzuYzfgM8hXd1esyCUc8XFrjROetEixs=' 'sha256-3xk/4vimQaPGDuOrm0sl2iNXKnKRY3vf/hBJwXH/wjg=' 'sha256-VZ6f6kGovmiJDue3pEvYY6Ffg3RywIAYmQaHAGX4hrg=' 'sha256-rCIjR3ql9b60W2yWHHvfk5+hvurAQM+LTnmKIHnAV2k=' 'sha256-B/kBKE0f5A2vegcBjJSvcr+tdH97pUxyynd6mG6zu3Q=' 'sha256-/2pEMVoDF26DuvmD2ZdKnjJH/GTEts8ekafdUkR8MIw=' 'sha256-yKQ0dRN105Hz9kPMt6RVY2SjSbJb3Wc8e4GUoDBAPrI=' 'sha256-47DEQpj8HBSa+/TImW+5JCeuQeRkm5NMpJWZG3hSuFU='; style-src-attr 'unsafe-inline'; img-src 'self' data: blob: https://res.cloudinary.com http://localhost:3000; font-src 'self'; connect-src 'self'; frame-src https://www.youtube.com https://player.vimeo.com https://codepen.io https://codesandbox.io; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'
```

`http://localhost:3000` trong `img-src` chỉ dành cho `npm run preview` (xem mục "Origin ảnh local khi chạy thử" bên dưới); CSP production không được có origin này.

Header này chỉ có ở `npm run preview`. Ở production, Caddy đặt header theo spec deploy của backend (`lapbee-backend/docs/superpowers/specs/2026-11-23-lapbee-backend-p5-deploy-design.md`) và §4.8 của spec dashboard (`docs/superpowers/specs/2026-11-23-lapbee-dashboard-design.md`).

Bản build không nhúng font dạng `data:` (`build.assetsInlineLimit` trong `vite.config.ts`), vì `font-src 'self'` chặn chúng.

## Ý nghĩa từng directive

| Directive                                               | Lý do                                                                         |
| ------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `default-src 'self'`                                    | Mặc định chặn mọi nguồn ngoài                                                 |
| `script-src 'self'`                                     | Chỉ chạy script của bundle, không inline, không `eval`                        |
| `style-src 'self' 'sha256-…'`                           | CSS từ file, cộng đúng các thẻ `<style>` Editor.js chèn; dự phòng cho trình duyệt không hiểu `-elem`/`-attr` |
| `style-src-elem 'self' 'sha256-…'`                      | Thẻ `<style>`/`<link>` chỉ từ file cùng origin hoặc đúng hash đã liệt kê      |
| `style-src-attr 'unsafe-inline'`                        | Chỉ cho thuộc tính `style=""` (Editor.js dùng cho toolbar, popover, khối ảnh/embed); xem mục Editor.js |
| `img-src 'self' data: blob: https://res.cloudinary.com` | Ảnh từ Cloudinary, ảnh local `/media-files`, `data:` và `blob:` cho xem trước |
| `font-src 'self'`                                       | Font được đóng gói qua `@fontsource`                                          |
| `connect-src 'self'`                                    | API gọi cùng origin (`/admin/v1`)                                             |
| `frame-src` YouTube, Vimeo, CodePen, CodeSandbox        | Iframe xem trước của khối embed trong bài viết                                |
| `object-src 'none'`                                     | Không cho plugin, `<object>`, `<embed>`                                       |
| `base-uri 'none'`                                       | Chặn đổi `<base>`                                                             |
| `form-action 'self'`                                    | Form chỉ gửi về cùng origin                                                   |
| `frame-ancestors 'none'`                                | Không cho trang khác nhúng dashboard (chống clickjacking)                     |

## Origin ảnh local khi chạy thử

Khi backend dùng driver media `local`, URL ảnh là URL tuyệt đối dựng từ `MEDIA_PUBLIC_BASE_URL` (mặc định `http://localhost:3000`), ví dụ `http://localhost:3000/media-files/lapbee/2026/11/<id>.png`. Origin này khác origin của dashboard (`http://localhost:5173`), nên `img-src 'self'` chặn ảnh dù proxy `/media-files` đã có. Vì vậy `vite.config.ts` thêm `http://localhost:3000` (hằng `LOCAL_MEDIA_ORIGIN`) vào `img-src`, và chỉ trong `preview.headers`.

- Production dùng Cloudinary (`https://res.cloudinary.com` đã được cho phép); CSP do Caddy đặt không có `localhost`.
- Cách khác, không cần nới CSP: đặt `MEDIA_PUBLIC_BASE_URL` của backend bằng origin của dashboard (`http://localhost:5173`). Khi đó URL ảnh là `http://localhost:5173/media-files/...`, đi qua proxy `/media-files` sẵn có và khớp `'self'`.

## Editor.js (giai đoạn 4b)

Editor.js và các tool chính thức chèn thẻ `<style>` lúc chạy (core khi khởi tạo, mỗi tool khi module của nó được nạp). Quyết định (ADR 0005, `docs/adr/0005-editorjs-style-csp.md`): cho phép từng thẻ bằng hash `'sha256-…'` trong `style-src`, không dùng nonce, và không dùng `'unsafe-inline'` cho thẻ `<style>`. Bốn tool tự viết (`code`, `callout`, `embed`, `image`) không chèn `<style>`: CSS của chúng nằm trong CSS module, đi vào file CSS của bundle.

`react-easy-crop` (hộp "Chỉnh ảnh" trước khi tải ảnh lên) mặc định chèn một thẻ `<style>` lúc chạy. Dashboard tắt việc này bằng `disableAutomaticStylesInjection` và import `react-easy-crop/react-easy-crop.css`, nên CSS của nó đi vào file CSS của bundle và không cần thêm hash. Vị trí và độ phóng của ảnh dùng thuộc tính `style=""` (được `style-src-attr 'unsafe-inline'` cho phép).

`style-src` đầy đủ:

```
style-src 'self' 'sha256-0M8dkGs1lImPs3mKvCTnS1ZKxQwQ5A/LfhaSlyOM7jo=' 'sha256-FhlryUmtfW8PYZ9r/LTpjPahwVmevaJdc0XSm73dJlI=' 'sha256-jWzOSiuXkc+25P/nXc5zB9eH/lP2wANF6pl026BYphc=' 'sha256-XJt+VG4GO/3UzuYzfgM8hXd1esyCUc8XFrjROetEixs=' 'sha256-3xk/4vimQaPGDuOrm0sl2iNXKnKRY3vf/hBJwXH/wjg=' 'sha256-VZ6f6kGovmiJDue3pEvYY6Ffg3RywIAYmQaHAGX4hrg=' 'sha256-rCIjR3ql9b60W2yWHHvfk5+hvurAQM+LTnmKIHnAV2k=' 'sha256-B/kBKE0f5A2vegcBjJSvcr+tdH97pUxyynd6mG6zu3Q=' 'sha256-/2pEMVoDF26DuvmD2ZdKnjJH/GTEts8ekafdUkR8MIw=' 'sha256-yKQ0dRN105Hz9kPMt6RVY2SjSbJb3Wc8e4GUoDBAPrI=' 'sha256-47DEQpj8HBSa+/TImW+5JCeuQeRkm5NMpJWZG3hSuFU=';
style-src-elem 'self' 'sha256-0M8dkGs1lImPs3mKvCTnS1ZKxQwQ5A/LfhaSlyOM7jo=' 'sha256-FhlryUmtfW8PYZ9r/LTpjPahwVmevaJdc0XSm73dJlI=' 'sha256-jWzOSiuXkc+25P/nXc5zB9eH/lP2wANF6pl026BYphc=' 'sha256-XJt+VG4GO/3UzuYzfgM8hXd1esyCUc8XFrjROetEixs=' 'sha256-3xk/4vimQaPGDuOrm0sl2iNXKnKRY3vf/hBJwXH/wjg=' 'sha256-VZ6f6kGovmiJDue3pEvYY6Ffg3RywIAYmQaHAGX4hrg=' 'sha256-rCIjR3ql9b60W2yWHHvfk5+hvurAQM+LTnmKIHnAV2k=' 'sha256-B/kBKE0f5A2vegcBjJSvcr+tdH97pUxyynd6mG6zu3Q=' 'sha256-/2pEMVoDF26DuvmD2ZdKnjJH/GTEts8ekafdUkR8MIw=' 'sha256-yKQ0dRN105Hz9kPMt6RVY2SjSbJb3Wc8e4GUoDBAPrI=' 'sha256-47DEQpj8HBSa+/TImW+5JCeuQeRkm5NMpJWZG3hSuFU=';
style-src-attr 'unsafe-inline';
```

| Thẻ style | Hash |
| --- | --- |
| Thẻ `<style>` RỖNG mà Editor.js chèn mỗi lần mount, trước khi điền nội dung | `'sha256-47DEQpj8HBSa+/TImW+5JCeuQeRkm5NMpJWZG3hSuFU='` |
| Editor.js: `#editor-js-styles` | `'sha256-0M8dkGs1lImPs3mKvCTnS1ZKxQwQ5A/LfhaSlyOM7jo='` |
| Editor.js: `#codex-tooltips-style` | `'sha256-FhlryUmtfW8PYZ9r/LTpjPahwVmevaJdc0XSm73dJlI='` |
| Editor.js: codex-notifier | `'sha256-jWzOSiuXkc+25P/nXc5zB9eH/lP2wANF6pl026BYphc='` |
| Editor.js: `.ce-hint` | `'sha256-XJt+VG4GO/3UzuYzfgM8hXd1esyCUc8XFrjROetEixs='` |
| Editor.js: paragraph | `'sha256-3xk/4vimQaPGDuOrm0sl2iNXKnKRY3vf/hBJwXH/wjg='` |
| `@editorjs/header` 2.8.9 | `'sha256-VZ6f6kGovmiJDue3pEvYY6Ffg3RywIAYmQaHAGX4hrg='` |
| `@editorjs/list` 2.0.9 | `'sha256-rCIjR3ql9b60W2yWHHvfk5+hvurAQM+LTnmKIHnAV2k='` |
| `@editorjs/table` 2.4.6 | `'sha256-B/kBKE0f5A2vegcBjJSvcr+tdH97pUxyynd6mG6zu3Q='` |
| `@editorjs/quote` 2.7.6 | `'sha256-/2pEMVoDF26DuvmD2ZdKnjJH/GTEts8ekafdUkR8MIw='` |
| `@editorjs/delimiter` 1.4.2 | `'sha256-yKQ0dRN105Hz9kPMt6RVY2SjSbJb3Wc8e4GUoDBAPrI='` |

### Thuộc tính `style=""` (sửa đổi 02.12.2026)

Editor.js đặt thuộc tính `style=""` inline (toolbar liên kết/inline, popover, khối ảnh và embed). Hash không phủ thuộc tính nếu không có `'unsafe-hashes'`, nên `style-src` chặn chúng. Quyết định của chủ dự án: tách theo loại.

- `style-src-elem` giữ `'self'` cộng hash: thẻ `<style>` và `<link rel=stylesheet>` vẫn bị khoá.
- `style-src-attr 'unsafe-inline'`: cho thuộc tính `style=""`. Chấp nhận được vì thuộc tính không thể chạy script; rủi ro còn lại là chèn CSS (đổi giao diện, ẩn hoặc che phần tử, rò rỉ qua selector thuộc tính + `url()`, nhưng `img-src`/`font-src`/`connect-src` vẫn giới hạn đích). `script-src 'self'` không đổi.
- `style-src` giữ nguyên làm dự phòng cho trình duyệt cũ chưa hiểu `-elem`/`-attr`.

Khối embed cần:

```
frame-src https://www.youtube.com https://player.vimeo.com https://codepen.io https://codesandbox.io;
```

### Cách tính và kiểm hash

- Nguồn duy nhất là `src/csp-hashes.ts` (`EDITOR_STYLE_HASHES`, `EMBED_FRAME_SOURCES`); `vite.config.ts` import để dựng CSP preview.
- Test `src/features/posts/components/editor/csp-hashes.test.ts` tạo Editor.js với đủ 10 tool trong jsdom, nạp đủ 10 loại khối, bật rồi tắt chế độ chỉ đọc, lấy nội dung mọi thẻ `<style>` mới xuất hiện, tính sha256 base64 và so với `EDITOR_STYLE_HASHES`. Test cũng kiểm file này có đúng chuỗi `style-src` và `frame-src` như trên.
- Khi nâng Editor.js hoặc một tool: chạy `npx vitest run src/features/posts/components/editor/csp-hashes.test.ts`; nếu lệch, test in danh sách hash đúng. Chép vào `src/csp-hashes.ts`, cập nhật chuỗi CSP và bảng ở trên, và cập nhật CSP của Caddy ở production.
- jsdom chạy được Editor.js (chỉ cần giả `window.matchMedia` trong `src/test/setup.ts`), nên không cần script `scripts/csp-style-hashes.ts`. Nội dung style là chuỗi hằng trong bundle của từng gói (bản UMD test dùng và bản ESM Vite đóng gói cho cùng hash), lần kiểm trên trình duyệt thật ở bước kiểm tra cuối giai đoạn 4b.
- Trình duyệt kiểm thẻ `<style>` tại thời điểm chèn, nên test ghi lại nội dung từng thẻ ngay lúc được chèn (kể cả thẻ rỗng, điền sau) cùng nội dung cuối cùng của mọi thẻ.
- Editor.js còn gán style qua CSSOM (`element.style.x = …`); CSP không chặn cách này, chỉ chặn thuộc tính `style=""` trong HTML.
