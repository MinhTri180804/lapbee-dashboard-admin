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

/** `00:00` to `23:55` in 5-minute steps, the times the API accepts. */
export const TIME_OPTIONS: readonly string[] = Array.from({ length: 24 * 12 }, (_, i) => {
  const h = Math.floor(i / 12);
  const m = (i % 12) * 5;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
});

/** Same-day shifts only: `close` must come after `open` (`HH:MM` compares as text). */
export function isValidRange(range: TimeRange): boolean {
  return range.close > range.open;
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
