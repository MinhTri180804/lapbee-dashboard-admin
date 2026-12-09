import type { ItemKind, SettingsForm, SiteTab } from '../model/types';

export const SITE_TABS: { value: SiteTab; label: string }[] = [
  { value: 'general', label: 'Thông tin chung' },
  { value: 'home', label: 'Trang chủ' },
  { value: 'team', label: 'Đội ngũ' },
  { value: 'journey', label: 'Hành trình' },
];

export const TAB_LABEL: Record<SiteTab, string> = Object.fromEntries(
  SITE_TABS.map((t) => [t.value, t.label]),
) as Record<SiteTab, string>;

export function isSiteTab(value: string | null): value is SiteTab {
  return SITE_TABS.some((t) => t.value === value);
}

export const SETTINGS_LABEL: Record<keyof SettingsForm, string> = {
  name: 'Tên thương hiệu',
  phone: 'Hotline',
  email: 'Email',
  hours: 'Chuỗi hiển thị tuỳ chỉnh',
  openingHours: 'Giờ hoạt động',
  address: 'Địa chỉ',
  seoTitle: 'Tiêu đề trang',
  seoDesc: 'Mô tả',
  showEyebrow: 'Hiện dòng trạng thái nhận máy',
  eyebrow: 'Dòng trạng thái',
  eyebrowShowHours: 'Hiện giờ hoạt động sau dòng trạng thái',
  h1a: 'Tiêu đề · dòng 1',
  h1b: 'Tiêu đề · dòng 2',
  h1hl: 'Từ tô vàng',
  lead: 'Đoạn giới thiệu',
  cta1: 'Nút chính',
  cta2: 'Nút phụ',
  stats: 'Dải số liệu',
  heroMediaId: 'Ảnh hero',
  heroImageLabel: 'Nhãn ảnh',
  servicesTitle: 'Tiêu đề khối',
  servicesIntro: 'Đoạn giới thiệu',
  servicesCta: 'Nút',
  processEyebrow: 'Nhãn nhỏ',
  processTitle: 'Tiêu đề',
  processLead: 'Đoạn giới thiệu',
  processCta: 'Nút',
  processSteps: 'Bước',
  bizEyebrow: 'Nhãn nhỏ',
  bizTitle: 'Tiêu đề',
  bizLead: 'Đoạn giới thiệu',
  bizCta: 'Nút chính',
  showBizPhone: 'Hiện nút gọi hotline',
  bizPoints: 'Lợi ích',
  postsTitle: 'Tiêu đề khối',
  postsCta: 'Nút xem tất cả',
  postsCount: 'Số bài hiển thị',
  teamSeoTitle: 'Tiêu đề SEO',
  teamSeoDesc: 'Mô tả SEO',
  teamEyebrow: 'Nhãn nhỏ',
  teamTitle: 'Tiêu đề trang',
  teamLead: 'Đoạn dẫn',
  principlesLabel: 'Nhãn nhỏ',
  principlesTitle: 'Tiêu đề',
  principlesIntro: 'Đoạn giới thiệu',
  principles: 'Nguyên tắc',
  journeySeoTitle: 'Tiêu đề SEO',
  journeySeoDesc: 'Mô tả SEO',
  journeyEyebrow: 'Nhãn nhỏ',
  journeyTitle: 'Tiêu đề trang',
  journeyLead: 'Đoạn dẫn',
  journeyCtaTitle: 'Tiêu đề kêu gọi',
  journeyCta: 'Nút',
};

/** Example values shown in empty text settings, in the "vd. …" style of the other fields. */
export const SETTINGS_PLACEHOLDER = {
  name: 'vd. LAPBEE',
  phone: 'vd. 1900 0000',
  email: 'vd. hotro@lapbee.vn',
  hours: 'vd. 8:00 – 20:00 · Thứ 2 – Chủ nhật',
  address: 'vd. 123 Đường Mẫu, Quận 1, TP. Hồ Chí Minh',
  seoTitle: 'vd. LAPBEE · Trung tâm sửa chữa laptop từ 2012',
  seoDesc: 'Một đến hai câu giới thiệu dịch vụ, hiện dưới tiêu đề trên Google.',
  eyebrow: 'vd. Đang nhận máy',
  h1a: 'vd. Máy hỏng,',
  h1b: 'vd. đã có',
  h1hl: 'vd. LAPBEE',
  lead: 'Một đến hai câu giới thiệu trung tâm.',
  cta1: 'vd. Đặt lịch sửa chữa',
  cta2: 'vd. Xem dịch vụ',
  heroImageLabel: 'vd. Ảnh xưởng sửa chữa',
  servicesTitle: 'vd. Dịch vụ',
  servicesIntro: 'Một câu giới thiệu các dịch vụ.',
  servicesCta: 'vd. Nhận báo giá',
  processEyebrow: 'vd. Quy trình',
  processTitle: 'vd. Bốn bước, không bất ngờ.',
  processLead: 'Một câu giới thiệu quy trình.',
  processCta: 'vd. Bắt đầu bước 1',
  bizEyebrow: 'vd. Doanh nghiệp',
  bizTitle: 'vd. Bộ phận IT thuê ngoài cho văn phòng của bạn.',
  bizLead: 'Một câu giới thiệu dịch vụ cho doanh nghiệp.',
  bizCta: 'vd. Liên hệ tư vấn',
  postsTitle: 'vd. Bài đăng mới',
  postsCta: 'vd. Tất cả bài đăng',
  teamSeoTitle: 'vd. Đội ngũ kỹ thuật viên',
  teamSeoDesc: 'Một đến hai câu về đội ngũ, hiện dưới tiêu đề trên Google.',
  teamEyebrow: 'vd. Đội ngũ',
  teamTitle: 'vd. Những người giữ cho máy của bạn hoạt động.',
  teamLead: 'Một câu giới thiệu đội ngũ.',
  principlesLabel: 'vd. Nguyên tắc',
  principlesTitle: 'vd. Cách chúng tôi làm việc.',
  principlesIntro: 'Một câu giới thiệu các nguyên tắc.',
  journeySeoTitle: 'vd. Hành trình từ LAPPY đến LAPBEE',
  journeySeoDesc: 'Một đến hai câu về hành trình, hiện dưới tiêu đề trên Google.',
  journeyEyebrow: 'vd. Hành trình · 2012 → 2026',
  journeyTitle: 'vd. Từ LAPPY đến LAPBEE.',
  journeyLead: 'Một câu giới thiệu hành trình.',
  journeyCtaTitle: 'vd. Chương tiếp theo bắt đầu với chiếc máy của bạn.',
  journeyCta: 'vd. Đặt lịch sửa',
} satisfies Partial<Record<keyof SettingsForm, string>>;

/** Block names, so an error such as "Tiêu đề" says which block it is in. */
export const SETTINGS_GROUP: Partial<Record<keyof SettingsForm, string>> = {
  heroMediaId: 'Phần mở đầu',
  heroImageLabel: 'Phần mở đầu',
  servicesTitle: 'Dịch vụ',
  servicesIntro: 'Dịch vụ',
  servicesCta: 'Dịch vụ',
  processEyebrow: 'Quy trình',
  processTitle: 'Quy trình',
  processLead: 'Quy trình',
  processCta: 'Quy trình',
  processSteps: 'Quy trình',
  bizEyebrow: 'Doanh nghiệp',
  bizTitle: 'Doanh nghiệp',
  bizLead: 'Doanh nghiệp',
  bizCta: 'Doanh nghiệp',
  showBizPhone: 'Doanh nghiệp',
  bizPoints: 'Doanh nghiệp',
  postsTitle: 'Bài đăng mới',
  postsCta: 'Bài đăng mới',
  postsCount: 'Bài đăng mới',
  principlesLabel: 'Nguyên tắc',
  principlesTitle: 'Nguyên tắc',
  principlesIntro: 'Nguyên tắc',
  principles: 'Nguyên tắc',
  journeyCtaTitle: 'Kêu gọi cuối trang',
  journeyCta: 'Kêu gọi cuối trang',
};

export const NO_UPDATE_TITLE = 'Bạn không có quyền sửa website';
export const NO_PUBLISH_TITLE = 'Bạn không có quyền xuất bản website';
export const NO_RESTORE_TITLE = 'Bạn không có quyền khôi phục bản nháp';

export type ItemMeta = {
  /** Site tab label, e.g. the back button. */
  section: string;
  /** Lower-case noun: "Thêm {noun}", "Đã xoá {noun}". */
  noun: string;
  description: string;
  previewLabel: string;
};

export const ITEM_META: Record<ItemKind, ItemMeta> = {
  services: {
    section: 'Dịch vụ',
    noun: 'dịch vụ',
    description: 'Thẻ dịch vụ hiển thị ở mục Dịch vụ trên trang chủ và trang Đặt lịch.',
    previewLabel: 'Xem trước · mục Dịch vụ, trang chủ',
  },
  team: {
    section: 'Thành viên',
    noun: 'thành viên',
    description: 'Hồ sơ hiển thị trên trang Đội ngũ.',
    previewLabel: 'Xem trước · trang Đội ngũ',
  },
  timeline: {
    section: 'Hành trình',
    noun: 'mốc',
    description: 'Mốc hiển thị trên trang Hành trình, tự sắp xếp theo năm.',
    previewLabel: 'Xem trước · trang Hành trình',
  },
};

/** "Từ 2020 · 6 năm tại LAPBEE", or "thành viên mới" in the join year. */
export function sinceHint(since: number, currentYear: number): string {
  if (!Number.isFinite(since)) return '';
  const years = currentYear - since;
  return years > 0
    ? `Từ ${String(since)} · ${String(years)} năm tại LAPBEE`
    : `Từ ${String(since)} · thành viên mới`;
}
