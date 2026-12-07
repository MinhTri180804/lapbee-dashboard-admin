# Settings website 1.6.0 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Admin sửa được 37 field settings mới (contract 1.6.0) trên trang `/site`.

**Architecture:** Mở rộng form settings dùng chung (react-hook-form) sang 4 tab. Ba danh sách dùng
`useFieldArray`. Adapter chuyển giữa `Settings` của API và `SettingsForm`, rồi tạo PATCH chỉ gồm
field đã đổi.

**Tech Stack:** React 19, react-hook-form, TanStack Query, Vitest + MSW, CSS modules.

**Spec:** `docs/superpowers/specs/2026-12-08-site-settings-1.6-design.md`

## Global Constraints

- Giới hạn: `bizPoints` ≤ 8, `processSteps` ≤ 6, `principles` ≤ 6. Nút "Thêm" bị khoá khi đạt giới hạn.
- `postsCount` là số nguyên từ 1 đến 6.
- Bộ đếm ký tự SEO: tiêu đề 60, mô tả 160.
- Không gửi `heroImage` trong PATCH.
- Chữ trên giao diện bằng tiếng Việt, theo giọng của các nhãn hiện có.

## Review Focus

1. Lỗi `bizPoints.1` từ server phải hiện đúng ô thứ 2 (field form là `bizPoints.1.text`).
2. Xoá bước giữa danh sách thì các ô còn lại giữ đúng nội dung, không bị lệch.
3. Chọn ảnh hero mới thì xem trước đổi ngay. Bỏ ảnh thì gửi `heroMediaId: null`.
4. Lưu ở tab Đội ngũ chỉ gửi field đã đổi, kể cả khi `heroImage` trong response thay đổi.
5. Lỗi 422 ở `settings.heroMediaId` hiện trong PublishErrorsDialog, có nhãn và link tới tab Trang chủ.

---

### Task 1: Model, adapter, icon, nhãn

**Files:** `src/features/site/model/{types,adapters,section-icons}.ts`, `components/labels.ts`,
`src/features/media/model/adapters.ts`, các test adapter, `src/test/fixtures/site*`.

**Produces:**
- `SettingsForm = Omit<Settings, 'heroImage' | 'bizPoints'> & { bizPoints: { text: string }[] }`
- `settingsToForm(s: Settings): SettingsForm`, `settingsPatch(form, initial, version)`: trả
  `bizPoints` dạng `string[]`.
- `SETTINGS_TAB: Record<keyof SettingsForm, SettingsTab>`, với
  `SettingsTab = 'general' | 'home' | 'team' | 'journey'`.
- `settingsFormPath(serverPath: string): string | null`, ví dụ:
  `bizPoints.1` → `bizPoints.1.text`, `processSteps.2.title` → giữ nguyên, `stats.0.v` → giữ nguyên,
  key lạ → `null`.
- `SECTION_ICONS: { name: SectionIcon; Icon: LucideIcon }[]` (14 icon).
- `SETTINGS_LABEL` thêm nhãn cho mọi key mới.
- `USAGE_KIND_LABEL.site_settings = 'Ảnh hero trang chủ'`.

Test: round trip của adapter, `bizPoints` trong patch, `settingsFormPath`,
`locateError('settings.principles.0.title')` → tab `team`, nhãn media.

### Task 2: Tab Trang chủ

**Files:** `components/SettingsHome.tsx` (+ `HomeHero.tsx`, `HomeBlocks.tsx`, `SettingsLists.tsx`),
`Settings.module.css`.

- Phần mở đầu thêm: chọn ảnh (`MediaPicker`, `PORTRAIT_ASPECT`), nhãn ảnh, công tắc ô số liệu nổi,
  `heroBadge.v` và `heroBadge.l` (textarea).
- Thêm các khối Dịch vụ, Quy trình (StepList), Doanh nghiệp (PointList), Bài đăng mới
  (`postsCount` là số).
- Mục lục ở đầu: các link neo `#home-hero` …

### Task 3: Tab Đội ngũ và Hành trình

**Files:** `components/SettingsTeam.tsx`, `SettingsJourney.tsx`, `pages/SitePage.tsx`.

- `isSettingsTab` gồm cả 4 tab. Khung xem trước chỉ hiện ở general và home. Form nằm trên danh
  sách item.

### Task 4: HeroPreview, lỗi, cảnh báo

- `HeroPreview` nhận thêm `image: { url } | null`, `heroImageLabel`, `showHeroBadge`, `heroBadge`.
- `SitePage.handleWriteError` dùng `settingsFormPath` để dựng `pathMap`.
- `PublishErrorsDialog` hiện nhãn cho path lồng nhau.

### Task 5: Test trang và kiểm tra

- Test trang: sửa một bước và lưu thì PATCH chỉ gửi `processSteps`. Bị chặn khi đã đủ 6 bước.
  Chọn ảnh hero. Lỗi `bizPoints.1` hiện đúng ô.
- `npm run typecheck && npm run lint && npx vitest run`. Kiểm tra trên trình duyệt với MSW hoặc
  backend thật.
