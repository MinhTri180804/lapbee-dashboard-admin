import type { Settings } from './types';

export type OpeningHoursDto = NonNullable<Settings['openingHours']>;
export type TimeRange = OpeningHoursDto['defaultHours'];
export type Weekday = OpeningHoursDto['days'][number]['day'];

/** One day of the opening hours form. `hours` is kept while `custom` is off, unused. */
export type DayForm = {
  day: Weekday;
  isOpen: boolean;
  /** `false`: the day follows the common hours (`hours: null` on the wire). */
  custom: boolean;
  hours: TimeRange;
  closedReason: string;
};

/**
 * The opening hours as the settings form holds them. `configured: false` stands for
 * `openingHours: null`: the fields still hold the defaults the form starts from.
 */
export type OpeningHoursForm = {
  configured: boolean;
  defaultHours: TimeRange;
  closedReason: string;
  days: DayForm[];
};

/** Monday to Sunday, the order the API requires. */
export const WEEKDAYS: readonly Weekday[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

export const DAY_LABEL: Record<Weekday, string> = {
  mon: 'Thứ 2',
  tue: 'Thứ 3',
  wed: 'Thứ 4',
  thu: 'Thứ 5',
  fri: 'Thứ 6',
  sat: 'Thứ 7',
  sun: 'Chủ nhật',
};

export const DEFAULT_HOURS: TimeRange = { open: '08:00', close: '20:00' };

export const TIME_FORMAT_ERROR = 'Giờ có dạng HH:MM, phút chia hết cho 5.';
export const RANGE_ERROR = 'Giờ đóng cửa phải sau giờ mở cửa.';

const STEP = 5;
const LAST_MINUTE = 23 * 60 + 55;

function format(total: number): string {
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/** A time the API accepts: `HH:MM` 24-hour, minutes a multiple of 5. */
export function isTimeValue(value: string): boolean {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value);
  return match !== null && Number(match[2]) % STEP === 0;
}

/**
 * What an admin typed, as `HH:MM`, or null when it is not a time: `8`, `08`, `830`, `0830`,
 * `8:30`, `8h30`, `8.30` and `8 30` all read as a time. Minutes are not rounded.
 */
export function parseTime(raw: string): string | null {
  const text = raw
    .trim()
    .toLowerCase()
    .replace(/[h.\s]+/g, ':')
    .replace(/:$/, '');
  let h: number;
  let m: number;
  const parts = /^(\d{1,2}):(\d{1,2})$/.exec(text);
  if (parts) {
    h = Number(parts[1]);
    m = Number(parts[2]);
  } else if (/^\d{1,4}$/.test(text)) {
    const split = text.length <= 2 ? text.length : text.length - 2;
    h = Number(text.slice(0, split));
    m = Number(text.slice(split) || '0');
  } else {
    return null;
  }
  if (h > 23 || m > 59) return null;
  return format(h * 60 + m);
}

/** The hour and minute of a time (`08:30` → `08`, `30`), both '' when `value` is not a time. */
export function splitTime(value: string): { h: string; m: string } {
  const match = /^(\d{2}):(\d{2})$/.exec(value);
  return match ? { h: match[1] ?? '', m: match[2] ?? '' } : { h: '', m: '' };
}

/** A time from its parts, each padded with a leading zero (`8`, `` → `08:00`), or null if empty. */
export function joinTime(h: string, m: string): string | null {
  if (h === '' && m === '') return null;
  return `${h.padStart(2, '0')}:${m.padStart(2, '0')}`;
}

/**
 * Up to 2 typed digits of an hour (`max` 23) or a minute (`max` 59). A first digit above the
 * tens of `max` stands alone (`8` → `08`); a pair above `max` is refused (the first digit stays).
 * `done` says the part is full, so typing moves on.
 */
export function typePart(
  typed: string,
  max: 23 | 59,
): { value: string; done: boolean; rejected: boolean } {
  const digits = typed.replace(/\D/g, '').slice(0, 2);
  const first = digits.charAt(0);
  if (first === '') return { value: '', done: false, rejected: false };
  if (Number(first) > Math.floor(max / 10))
    return { value: `0${first}`, done: true, rejected: false };
  if (digits.length === 1) return { value: first, done: false, rejected: false };
  if (Number(digits) > max) return { value: first, done: false, rejected: true };
  return { value: digits, done: true, rejected: false };
}

/** `value` moved by `steps` 5-minute steps within the day, or null when it is not a time. */
export function stepTime(value: string, steps: number): string | null {
  const time = parseTime(value);
  if (time === null) return null;
  const [h, m] = time.split(':').map(Number) as [number, number];
  const total = h * 60 + m;
  // Off-grid minutes snap to the grid in the direction of the step.
  const snapped = steps > 0 ? Math.floor(total / STEP) * STEP : Math.ceil(total / STEP) * STEP;
  return format(Math.min(LAST_MINUTE, Math.max(0, snapped + steps * STEP)));
}

/** Same-day shifts only: `close` must come after `open` (`HH:MM` compares as text). */
export function isValidRange(range: TimeRange): boolean {
  return range.close > range.open;
}

/** The first problem of a range as typed, or undefined: a bad time, then close before open. */
export function rangeError(range: TimeRange): string | undefined {
  if (!isTimeValue(range.open) || !isTimeValue(range.close)) return TIME_FORMAT_ERROR;
  return isValidRange(range) ? undefined : RANGE_ERROR;
}

export function openingHoursToForm(dto: OpeningHoursDto | null): OpeningHoursForm {
  if (dto === null) {
    return {
      configured: false,
      defaultHours: { ...DEFAULT_HOURS },
      closedReason: '',
      days: WEEKDAYS.map((day) => ({
        day,
        isOpen: true,
        custom: false,
        hours: { ...DEFAULT_HOURS },
        closedReason: '',
      })),
    };
  }
  return {
    configured: true,
    defaultHours: { ...dto.defaultHours },
    closedReason: dto.closedReason,
    days: dto.days.map((d) => ({
      day: d.day,
      isOpen: d.isOpen,
      custom: d.hours !== null,
      hours: { ...(d.hours ?? dto.defaultHours) },
      closedReason: d.closedReason,
    })),
  };
}

/** The value sent in `PATCH /site/settings`: null when not configured (or cleared). */
export function openingHoursFromForm(form: OpeningHoursForm): OpeningHoursDto | null {
  if (!form.configured) return null;
  return {
    defaultHours: { ...form.defaultHours },
    closedReason: form.closedReason,
    days: form.days.map((d) => ({
      day: d.day,
      isOpen: d.isOpen,
      hours: d.custom ? { ...d.hours } : null,
      closedReason: d.closedReason,
    })),
  };
}

/**
 * The form path for the part of a `PATCH /site/settings` error path after `openingHours.`.
 * Errors without a control of their own (`days`, `days.0.day`, the whole value) go to the
 * day list's `root`.
 */
export function openingHoursFormPath(rest: readonly string[]): string {
  const [head, index, field, sub, ...extra] = rest;
  const listRoot = 'openingHours.days.root';
  if (extra.length > 0) return listRoot;
  if (head === 'closedReason' && index === undefined) return 'openingHours.closedReason';
  if (head === 'defaultHours' && field === undefined) {
    return index === 'open' ? 'openingHours.defaultHours.open' : 'openingHours.defaultHours.close';
  }
  if (head !== 'days' || index === undefined || !/^\d+$/.test(index) || Number(index) > 6) {
    return listRoot;
  }
  const day = `openingHours.days.${index}`;
  if (field === 'isOpen' && sub === undefined) return `${day}.isOpen`;
  if (field === 'closedReason' && sub === undefined) return `${day}.closedReason`;
  if (field === 'hours') {
    return sub === 'open' ? `${day}.hours.open` : `${day}.hours.close`;
  }
  return listRoot;
}

/** "Thứ 7", "Khung giờ chung" or "Lý do nghỉ chung", for a path after `openingHours.`. */
export function openingHoursPartLabel(rest: readonly string[]): string | null {
  const [head, index] = rest;
  if (head === 'defaultHours') return 'Khung giờ chung';
  if (head === 'closedReason') return 'Lý do nghỉ chung';
  if (head === 'days' && index !== undefined && /^\d+$/.test(index)) {
    const day = WEEKDAYS[Number(index)];
    return day ? DAY_LABEL[day] : null;
  }
  return null;
}
