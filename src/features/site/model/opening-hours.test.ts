import { describe, expect, it } from 'vitest';
import { openingHoursFixture } from '@/test/fixtures/site';
import {
  isValidRange,
  openingHoursFromForm,
  openingHoursPartLabel,
  openingHoursToForm,
  TIME_OPTIONS,
} from './opening-hours';

describe('opening hours model', () => {
  it('offers 00:00 to 23:55 in 5-minute steps', () => {
    expect(TIME_OPTIONS).toHaveLength(288);
    expect(TIME_OPTIONS[0]).toBe('00:00');
    expect(TIME_OPTIONS[1]).toBe('00:05');
    expect(TIME_OPTIONS.at(-1)).toBe('23:55');
  });

  it('starts an unconfigured form at 08:00–20:00, open every day', () => {
    const form = openingHoursToForm(null);
    expect(form.configured).toBe(false);
    expect(form.defaultHours).toEqual({ open: '08:00', close: '20:00' });
    expect(form.days.map((d) => d.day)).toEqual(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']);
    expect(form.days.every((d) => d.isOpen && !d.custom)).toBe(true);
    expect(openingHoursFromForm(form)).toBeNull();
  });

  it('round-trips a configured value', () => {
    const form = openingHoursToForm(openingHoursFixture);
    expect(form.days[5]).toEqual({
      day: 'sat',
      isOpen: true,
      custom: true,
      hours: { open: '08:00', close: '12:00' },
      closedReason: '',
    });
    // Days on the common hours keep a copy of them for when "Giờ riêng" is picked.
    expect(form.days[0]?.hours).toEqual({ open: '08:00', close: '20:00' });
    expect(openingHoursFromForm(form)).toEqual(openingHoursFixture);
  });

  it('sends hours: null for a day on the common hours', () => {
    const form = openingHoursToForm(openingHoursFixture);
    const sat = form.days[5];
    if (!sat) throw new Error('no saturday');
    sat.custom = false;
    expect(openingHoursFromForm(form)?.days[5]?.hours).toBeNull();
  });

  it('checks that close comes after open', () => {
    expect(isValidRange({ open: '08:00', close: '20:00' })).toBe(true);
    expect(isValidRange({ open: '08:00', close: '08:00' })).toBe(false);
    expect(isValidRange({ open: '22:00', close: '02:00' })).toBe(false);
  });

  it('names the part of an error path', () => {
    expect(openingHoursPartLabel(['days', '5', 'hours', 'close'])).toBe('Thứ 7');
    expect(openingHoursPartLabel(['days', '6'])).toBe('Chủ nhật');
    expect(openingHoursPartLabel(['defaultHours', 'open'])).toBe('Khung giờ chung');
    expect(openingHoursPartLabel(['closedReason'])).toBe('Lý do nghỉ chung');
    expect(openingHoursPartLabel(['days'])).toBeNull();
  });
});
