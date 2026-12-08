import { describe, expect, it } from 'vitest';
import { openingHoursFixture } from '@/test/fixtures/site';
import {
  isValidRange,
  openingHoursFromForm,
  openingHoursPartLabel,
  openingHoursToForm,
  completeDigits,
  isTimeValue,
  timeDigits,
  typeDigits,
  parseTime,
  rangeError,
  stepTime,
} from './opening-hours';

describe('opening hours model', () => {
  it('reads the ways a time gets typed', () => {
    for (const [raw, time] of [
      ['8', '08:00'],
      ['08', '08:00'],
      ['830', '08:30'],
      ['0830', '08:30'],
      ['8:30', '08:30'],
      ['8h30', '08:30'],
      ['8H', '08:00'],
      ['8.30', '08:30'],
      [' 20 00 ', '20:00'],
      ['23:55', '23:55'],
      ['8:3', '08:03'],
    ] as const) {
      expect(parseTime(raw), raw).toBe(time);
    }
    for (const raw of ['', 'abc', '24:00', '8:60', '12345', '8:30:00']) {
      expect(parseTime(raw), raw).toBeNull();
    }
  });

  it('fills the 4 slots OTP style, dropping digits that cannot fit', () => {
    expect(typeDigits('', '0830')).toEqual({ digits: '0830', rejected: false });
    // A first hour digit above 2 is a single-digit hour.
    expect(typeDigits('', '8')).toEqual({ digits: '08', rejected: false });
    expect(typeDigits('', '830')).toEqual({ digits: '0830', rejected: false });
    expect(typeDigits('', '2')).toEqual({ digits: '2', rejected: false });
    expect(typeDigits('2', '4')).toEqual({ digits: '2', rejected: true });
    expect(typeDigits('2', '3')).toEqual({ digits: '23', rejected: false });
    expect(typeDigits('08', '7')).toEqual({ digits: '08', rejected: true });
    expect(typeDigits('083', '2')).toEqual({ digits: '083', rejected: true });
    expect(typeDigits('083', '5')).toEqual({ digits: '0835', rejected: false });
    expect(typeDigits('0835', '1')).toEqual({ digits: '0835', rejected: true });
    expect(typeDigits('', '1x2')).toEqual({ digits: '12', rejected: false });
  });

  it('completes a partly typed time and reads the digits of one', () => {
    expect(completeDigits('')).toBeNull();
    expect(completeDigits('1')).toBe('01:00');
    expect(completeDigits('08')).toBe('08:00');
    expect(completeDigits('083')).toBe('08:30');
    expect(completeDigits('0835')).toBe('08:35');
    expect(timeDigits('08:30')).toBe('0830');
    expect(timeDigits('abc')).toBe('');
  });

  it('accepts HH:MM with minutes on the 5-minute grid only', () => {
    expect(isTimeValue('00:00')).toBe(true);
    expect(isTimeValue('23:55')).toBe(true);
    expect(isTimeValue('08:03')).toBe(false);
    expect(isTimeValue('8:00')).toBe(false);
    expect(isTimeValue('24:00')).toBe(false);
  });

  it('steps by 5 minutes within the day, snapping off-grid minutes', () => {
    expect(stepTime('08:00', 1)).toBe('08:05');
    expect(stepTime('08:00', -1)).toBe('07:55');
    expect(stepTime('08:03', 1)).toBe('08:05');
    expect(stepTime('08:03', -1)).toBe('08:00');
    expect(stepTime('23:55', 1)).toBe('23:55');
    expect(stepTime('00:00', -1)).toBe('00:00');
    expect(stepTime('8h', 12)).toBe('09:00');
    expect(stepTime('xx', 1)).toBeNull();
  });

  it('reports a bad time before the order of the range', () => {
    expect(rangeError({ open: '08:00', close: '20:00' })).toBeUndefined();
    expect(rangeError({ open: '08:03', close: '07:00' })).toBe(
      'Giờ có dạng HH:MM, phút chia hết cho 5.',
    );
    expect(rangeError({ open: '20:00', close: '08:00' })).toBe('Giờ đóng cửa phải sau giờ mở cửa.');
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
