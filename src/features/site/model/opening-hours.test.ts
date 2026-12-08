import { describe, expect, it } from 'vitest';
import { openingHoursFixture } from '@/test/fixtures/site';
import {
  isValidRange,
  openingHoursFromForm,
  openingHoursPartLabel,
  openingHoursToForm,
  isTimeValue,
  joinTime,
  splitTime,
  typePart,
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

  it('types an hour up to 23 and a minute up to 59', () => {
    expect(typePart('0', 23)).toEqual({ value: '0', done: false, rejected: false });
    expect(typePart('08', 23)).toEqual({ value: '08', done: true, rejected: false });
    // A first digit above the tens of the limit stands alone.
    expect(typePart('8', 23)).toEqual({ value: '08', done: true, rejected: false });
    expect(typePart('23', 23)).toEqual({ value: '23', done: true, rejected: false });
    expect(typePart('24', 23)).toEqual({ value: '2', done: false, rejected: true });
    expect(typePart('59', 59)).toEqual({ value: '59', done: true, rejected: false });
    expect(typePart('6', 59)).toEqual({ value: '06', done: true, rejected: false });
    expect(typePart('5', 59)).toEqual({ value: '5', done: false, rejected: false });
    expect(typePart('x', 59)).toEqual({ value: '', done: false, rejected: false });
  });

  it('splits a time into its parts and joins them back, padded', () => {
    expect(splitTime('08:30')).toEqual({ h: '08', m: '30' });
    expect(splitTime('abc')).toEqual({ h: '', m: '' });
    expect(joinTime('8', '')).toBe('08:00');
    expect(joinTime('08', '5')).toBe('08:05');
    expect(joinTime('', '30')).toBe('00:30');
    expect(joinTime('', '')).toBeNull();
  });

  it('accepts HH:MM with any minute (contract 1.9.1)', () => {
    expect(isTimeValue('00:00')).toBe(true);
    expect(isTimeValue('23:59')).toBe(true);
    expect(isTimeValue('06:03')).toBe(true);
    expect(isTimeValue('08:60')).toBe(false);
    expect(isTimeValue('8:00')).toBe(false);
    expect(isTimeValue('24:00')).toBe(false);
  });

  it('steps by minutes within the day', () => {
    expect(stepTime('08:00', 1)).toBe('08:01');
    expect(stepTime('08:00', -1)).toBe('07:59');
    expect(stepTime('08:03', 1)).toBe('08:04');
    expect(stepTime('23:59', 1)).toBe('23:59');
    expect(stepTime('00:00', -1)).toBe('00:00');
    expect(stepTime('8h', 60)).toBe('09:00');
    expect(stepTime('xx', 1)).toBeNull();
  });

  it('reports a bad time before the order of the range', () => {
    expect(rangeError({ open: '08:00', close: '20:00' })).toBeUndefined();
    expect(rangeError({ open: '06:03', close: '20:00' })).toBeUndefined();
    expect(rangeError({ open: '24:00', close: '07:00' })).toBe('Giờ có dạng HH:MM (00:00–23:59).');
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
