import type { Res } from '@/shared/api/types';

const photo = {
  id: '5b1f0c2e-7a4d-4e6b-8c3a-1d2e3f4a5b6c',
  url: 'https://cdn.lapbee.test/media/minh.jpg',
  thumbUrl: 'https://cdn.lapbee.test/media/minh-400.jpg',
  width: 1200,
  height: 1200,
  alt: 'Anh Minh',
};

/** Mon–Fri on the common hours, Saturday mornings, Sunday closed (contract 1.9.0). */
export const openingHoursFixture = {
  defaultHours: { open: '08:00', close: '20:00' },
  closedReason: 'Nghỉ cuối tuần',
  days: [
    { day: 'mon', isOpen: true, hours: null, closedReason: '' },
    { day: 'tue', isOpen: true, hours: null, closedReason: '' },
    { day: 'wed', isOpen: true, hours: null, closedReason: '' },
    { day: 'thu', isOpen: true, hours: null, closedReason: '' },
    { day: 'fri', isOpen: true, hours: null, closedReason: '' },
    { day: 'sat', isOpen: true, hours: { open: '08:00', close: '12:00' }, closedReason: '' },
    { day: 'sun', isOpen: false, hours: null, closedReason: '' },
  ],
} satisfies NonNullable<Res<'/admin/v1/site', 'get', 200>['draft']['settings']['openingHours']>;

const settings = {
  name: 'LAPBEE',
  phone: '1900 0000',
  email: 'hello@lapbee.test',
  hours: '',
  openingHours: openingHoursFixture as typeof openingHoursFixture | null,
  hoursDisplay: '08:00 – 20:00, Thứ 2 – Thứ 6 · 08:00 – 12:00, Thứ 7 · Chủ nhật nghỉ',
  address: '12 Nguyễn Huệ, Quận 1',
  seoTitle: 'LAPBEE - Sửa laptop',
  seoDesc: 'Sửa chữa laptop uy tín',
  showEyebrow: true,
  eyebrow: 'Dịch vụ laptop',
  eyebrowShowHours: true,
  h1a: 'Laptop của bạn',
  h1b: 'khoẻ lại như mới',
  h1hl: 'như mới',
  lead: 'Sửa nhanh, bảo hành rõ ràng.',
  cta1: 'Đặt lịch',
  cta2: 'Gọi ngay',
  stats: [
    { v: '10+', l: 'Năm kinh nghiệm' },
    { v: '5000', l: 'Máy đã sửa' },
    { v: '98%', l: 'Hài lòng' },
    { v: '24h', l: 'Bảo hành' },
  ],
  heroMediaId: photo.id as string | null,
  heroImage: photo as typeof photo | null,
  heroImageLabel: 'Ảnh xưởng sửa chữa',
  bizEyebrow: 'Doanh nghiệp',
  bizTitle: 'Bộ phận IT thuê ngoài cho văn phòng của bạn.',
  bizLead: 'Bảo trì định kỳ, xử lý sự cố tại chỗ.',
  bizCta: 'Liên hệ tư vấn',
  showBizPhone: true,
  bizPoints: ['Hợp đồng bảo trì theo quý', 'Xuất hoá đơn VAT'],
  processEyebrow: 'Quy trình',
  processTitle: 'Bốn bước,\nkhông bất ngờ.',
  processLead: 'Bạn luôn biết máy mình đang ở đâu.',
  processCta: 'Bắt đầu bước 1',
  processSteps: [
    { icon: 'phone-call', title: 'Tiếp nhận', desc: 'Gọi hoặc nhắn', badge: '~ 5 phút' },
    { icon: 'scan-search', title: 'Kiểm tra miễn phí', desc: '', badge: '0đ · miễn phí' },
  ] as {
    icon: 'phone-call' | 'scan-search' | 'wrench' | 'check';
    title: string;
    desc: string;
    badge: string;
  }[],
  servicesTitle: 'Dịch vụ',
  servicesIntro: 'Một nơi cho toàn bộ thiết bị công nghệ.',
  servicesCta: 'Nhận báo giá',
  postsTitle: 'Bài đăng mới',
  postsCta: 'Tất cả bài đăng',
  postsCount: 3,
  teamSeoTitle: 'Đội ngũ kỹ thuật viên',
  teamSeoDesc: 'Kỹ thuật viên LAPBEE làm việc theo chuyên môn.',
  teamEyebrow: 'Đội ngũ',
  teamTitle: 'Những người giữ cho máy của bạn hoạt động.',
  teamLead: 'Mỗi thiết bị đến tay người hiểu nó nhất.',
  principlesLabel: 'Nguyên tắc',
  principlesTitle: 'Cách chúng tôi\nlàm việc.',
  principlesIntro: 'Ba cam kết với từng chiếc máy.',
  principles: [
    {
      icon: 'check',
      title: 'Báo giá trước',
      desc: 'Không sửa khi chưa đồng ý',
      proof: 'Phiếu báo giá có chữ ký',
    },
  ] as {
    icon: 'phone-call' | 'scan-search' | 'wrench' | 'check';
    title: string;
    desc: string;
    proof: string;
  }[],
  journeySeoTitle: 'Hành trình từ LAPPY đến LAPBEE',
  journeySeoDesc: 'Từ một quầy sửa laptop năm 2012.',
  journeyEyebrow: 'Hành trình · 2012 → 2026',
  journeyTitle: 'Từ LAPPY đến LAPBEE.',
  journeyLead: 'Hơn 14 năm, một cách làm việc.',
  journeyCtaTitle: 'Chương tiếp theo bắt đầu với chiếc máy của bạn.',
  journeyCta: 'Đặt lịch sửa',
};

export const siteFixture = {
  draft: {
    settings: { ...settings, phone: '1900 1234' },
    services: [
      {
        id: '8d6a1f30-2b9c-4a7e-9f10-3c4d5e6f7a81',
        position: 0,
        version: 2,
        icon: 'laptop',
        title: 'Sửa laptop',
        desc: 'Thay màn hình, bàn phím',
        time: '1-2 ngày',
        visible: true,
      },
      {
        id: '8d6a1f30-2b9c-4a7e-9f10-3c4d5e6f7a82',
        position: 1,
        version: 1,
        icon: 'wrench',
        title: 'Vệ sinh máy',
        desc: '',
        time: '30 phút',
        visible: false,
      },
    ],
    team: [
      {
        id: '9e7b2a41-3c0d-4b8f-a021-4d5e6f7a8b91',
        position: 0,
        version: 3,
        name: 'Minh',
        role: 'Kỹ thuật viên',
        since: 2015,
        bio: 'Chuyên mainboard',
        visible: true,
        photoMediaId: photo.id,
        photo,
      },
      {
        id: '9e7b2a41-3c0d-4b8f-a021-4d5e6f7a8b92',
        position: 1,
        version: 1,
        name: 'Lan',
        role: 'Lễ tân',
        since: 2020,
        bio: '',
        visible: true,
        photoMediaId: null,
        photo: null,
      },
    ],
    timeline: [
      {
        id: 'af8c3b52-4d1e-4c90-b132-5e6f7a8b9ca1',
        version: 1,
        year: '2015',
        title: 'Mở cửa hàng đầu tiên',
        body: 'Cửa hàng nhỏ ở Quận 1',
        media: 'photos',
        quote: { text: '', by: '', role: '' },
        photos: [
          { mediaId: photo.id, label: 'Cửa hàng', image: photo },
          { mediaId: null, label: 'Đội ngũ', image: null },
        ],
      },
      {
        id: 'af8c3b52-4d1e-4c90-b132-5e6f7a8b9ca2',
        version: 4,
        year: '2020',
        title: 'Khách hàng nói gì',
        body: '',
        media: 'quote',
        quote: { text: 'Máy chạy như mới', by: 'Hoa', role: 'Khách hàng' },
        photos: [],
      },
    ],
  },
  published: {
    settings,
    services: [
      {
        id: '8d6a1f30-2b9c-4a7e-9f10-3c4d5e6f7a81',
        position: 0,
        icon: 'laptop',
        title: 'Sửa laptop',
        desc: 'Thay màn hình',
        time: '1-2 ngày',
        visible: true,
      },
    ],
    team: [],
    timeline: [],
  },
  dirty: true,
  draftHash: 'hash-draft-0001',
  version: 7,
  publicationNumber: 3,
  publishedAt: '2026-11-20T03:30:00.000Z',
  publishedBy: '0b7c2a4e-5d1f-4c3a-9e8b-1f2d3c4b5a69',
  warnings: [{ path: 'services.0.desc', message: 'Mô tả nên ngắn hơn 120 ký tự' }],
} satisfies Res<'/admin/v1/site', 'get', 200>;
