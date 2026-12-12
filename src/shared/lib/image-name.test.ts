import { datedImageName, imageNameFromUrl } from './image-name';

describe('image names', () => {
  it('dates a name and takes the extension from the type', () => {
    expect(datedImageName('image/svg+xml')).toMatch(/^anh-dan-\d{14}\.svg$/);
  });

  it('takes the last path segment and the type received', () => {
    expect(imageNameFromUrl('https://x.com/p/may-anh%20moi.JPG?v=2', 'image/webp')).toBe(
      'may-anh moi.webp',
    );
  });

  it('falls back to a dated name', () => {
    expect(imageNameFromUrl('https://x.com/', 'image/png')).toMatch(/^anh-dan-\d{14}\.png$/);
    expect(imageNameFromUrl('https://x.com/%E0%A4%A', 'image/png')).toMatch(/^anh-dan-/);
  });
});
