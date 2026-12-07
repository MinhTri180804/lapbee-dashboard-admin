import { render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { siteFixture } from '@/test/fixtures/site';
import { settingsToForm } from '../model/adapters';
import { HeroPreview, type HeroValues } from './HeroPreview';

// Not shown on the site page for now; kept, and tested, for when it comes back.
const values: HeroValues = {
  ...settingsToForm(siteFixture.draft.settings),
  image: { url: 'https://cdn.lapbee.test/media/minh.jpg' },
};

function preview() {
  return screen.getByRole('region', { name: 'Xem trước · Trang chủ' });
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('HeroPreview', () => {
  it('shows the headline, the image and the floating figure', () => {
    render(<HeroPreview values={values} />);
    expect(within(preview()).getByRole('heading', { level: 2 })).toHaveTextContent(
      'Laptop của bạnkhoẻ lại như mới như mới.',
    );
    expect(within(preview()).getByRole('img', { name: 'Ảnh xưởng sửa chữa' })).toHaveAttribute(
      'src',
      'https://cdn.lapbee.test/media/minh.jpg',
    );
    expect(within(preview()).getByTestId('hero-badge')).toHaveTextContent(
      '14+năm kinh nghiệm từ LAPPY 2012',
    );
  });

  it('shows the hatched frame with its label when there is no image, and no badge when off', () => {
    render(<HeroPreview values={{ ...values, image: null, showHeroBadge: false }} />);
    expect(within(preview()).queryByRole('img')).not.toBeInTheDocument();
    expect(within(preview()).getByText('Ảnh xưởng sửa chữa')).toBeInTheDocument();
    expect(within(preview()).queryByTestId('hero-badge')).not.toBeInTheDocument();
  });

  it('shows the landing domain, hidden when VITE_LANDING_URL is empty', () => {
    vi.stubEnv('VITE_LANDING_URL', 'https://lapbee.vn/');
    const { unmount } = render(<HeroPreview values={values} />);
    expect(within(preview()).getByText('lapbee.vn')).toBeInTheDocument();
    unmount();
    vi.stubEnv('VITE_LANDING_URL', '');
    render(<HeroPreview values={values} />);
    expect(within(preview()).queryByText(/lapbee\.vn/)).not.toBeInTheDocument();
  });
});
