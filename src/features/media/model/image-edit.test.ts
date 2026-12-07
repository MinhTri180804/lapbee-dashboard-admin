import { describe, expect, it } from 'vitest';
import {
  aspectLabel,
  COVER_ASPECT,
  defaultSize,
  FREE_ASPECT,
  isUnchanged,
  outputType,
  PORTRAIT_ASPECT,
  renameFor,
  SIZE_CHOICES,
  sizeEnabled,
  targetSize,
} from './image-edit';

describe('targetSize', () => {
  it('scales the long edge down to the preset', () => {
    expect(targetSize({ width: 4000, height: 2250 }, 1920)).toEqual({ width: 1920, height: 1080 });
    expect(targetSize({ width: 2000, height: 2500 }, 1280)).toEqual({ width: 1024, height: 1280 });
  });

  it('never upscales and keeps the crop for original', () => {
    expect(targetSize({ width: 600, height: 400 }, 1920)).toEqual({ width: 600, height: 400 });
    expect(targetSize({ width: 3001, height: 1999 }, 'original')).toEqual({
      width: 3001,
      height: 1999,
    });
  });

  it('rounds and never returns 0', () => {
    expect(targetSize({ width: 5000, height: 1 }, 800)).toEqual({ width: 800, height: 1 });
    expect(targetSize({ width: 1000.6, height: 500.4 }, 'original')).toEqual({
      width: 1001,
      height: 500,
    });
  });
});

describe('sizeEnabled / defaultSize', () => {
  it('disables presets larger than the long edge; original is always on', () => {
    const a = { width: 1500, height: 1000 };
    expect(SIZE_CHOICES.map((s) => sizeEnabled(a, s))).toEqual([false, true, true, true]);
    expect(sizeEnabled({ width: 600, height: 400 }, 800)).toBe(false);
    expect(sizeEnabled({ width: 600, height: 400 }, 'original')).toBe(true);
  });

  it('defaults to 1920 above 1920, otherwise original', () => {
    expect(defaultSize({ width: 4000, height: 3000 })).toBe(1920);
    expect(defaultSize({ width: 1920, height: 1080 })).toBe('original');
    expect(defaultSize({ width: 600, height: 400 })).toBe('original');
  });
});

describe('isUnchanged', () => {
  const natural = { width: 1200, height: 800 };
  const whole = { x: 0, y: 0, width: 1200, height: 800 };

  it('is true only for free + whole image + original', () => {
    expect(isUnchanged(whole, natural, 'free', 'original')).toBe(true);
    expect(isUnchanged(whole, natural, 'free', 800)).toBe(false);
    expect(isUnchanged(whole, natural, 16 / 9, 'original')).toBe(false);
    expect(
      isUnchanged({ x: 10, y: 0, width: 1190, height: 800 }, natural, 'free', 'original'),
    ).toBe(false);
  });

  it('tolerates the 1px rounding of the cropper', () => {
    expect(isUnchanged({ x: 0, y: 1, width: 1199, height: 799 }, natural, 'free', 'original')).toBe(
      true,
    );
  });
});

describe('outputType / renameFor', () => {
  it('keeps jpeg, png, webp, avif', () => {
    expect(['image/jpeg', 'image/png', 'image/webp', 'image/avif'].map(outputType)).toEqual([
      'image/jpeg',
      'image/png',
      'image/webp',
      'image/avif',
    ]);
  });

  it('swaps the extension to match the type', () => {
    expect(renameFor('anh.chup.avif', 'image/webp')).toBe('anh.chup.webp');
    expect(renameFor('bia.JPG', 'image/jpeg')).toBe('bia.JPG');
    expect(renameFor('bia.jpeg', 'image/jpeg')).toBe('bia.jpeg');
    expect(renameFor('khongduoi', 'image/png')).toBe('khongduoi.png');
  });
});

describe('aspects', () => {
  it('locks the cover to 16:9 and the portrait to 4:5', () => {
    expect(COVER_ASPECT).toEqual({ locked: 16 / 9 });
    expect(PORTRAIT_ASPECT).toEqual({ locked: 4 / 5 });
  });

  it('offers free first, then the four ratios, with labels', () => {
    expect(FREE_ASPECT).toEqual({ choices: ['free', 16 / 9, 4 / 3, 1, 4 / 5], initial: 'free' });
    expect(['free', 16 / 9, 4 / 3, 1, 4 / 5].map((a) => aspectLabel(a as 'free' | number))).toEqual(
      ['Tự do', '16:9', '4:3', '1:1', '4:5'],
    );
  });
});
