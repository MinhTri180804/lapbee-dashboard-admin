import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type ClipboardEvent,
  type FocusEvent,
  type KeyboardEvent,
  type Ref,
} from 'react';
import { cx } from '@/shared/ui/cx';
import { joinTime, parseTime, splitTime, stepTime, typePart } from '../model/opening-hours';
import styles from './TimeInput.module.css';

export type TimeInputProps = {
  /** Accessible name of the box; the inputs are "<label> (giờ)" and "<label> (phút)". */
  label: string;
  /** `HH:MM`, or whatever was stored. */
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  /** Called once the minutes are typed, e.g. to move on to the closing time. */
  onFilled?: () => void;
  invalid?: boolean;
  readOnly?: boolean;
  /** The hour input: the one focused for an error. */
  ref?: Ref<HTMLInputElement>;
  className?: string;
};

type Parts = { h: string; m: string };

const SEPARATORS = new Set([':', '.', 'h', 'H', ' ']);

function caretAt(input: HTMLInputElement, where: 'start' | 'end'): boolean {
  const { selectionStart, selectionEnd, value } = input;
  if (selectionStart !== selectionEnd) return false;
  return where === 'start' ? selectionStart === 0 : selectionStart === value.length;
}

function focusPart(input: HTMLInputElement | null, select: boolean) {
  if (!input) return;
  input.focus();
  if (select) input.select();
  else input.setSelectionRange(input.value.length, input.value.length);
}

/**
 * A time as one box of two inputs around a fixed colon: hours 00–23, then minutes 00–59.
 * A full hour moves on to the minutes (`8` alone is `08`; `:` also moves on); a value out of
 * range is refused with a shake. Backspace on empty minutes goes back to the hour; ↑ and ↓
 * move the hour by 1 or the minutes by 5; a pasted `8h30` fills both. Leaving the box pads
 * what was typed with zeros (`8`, `` → `08:00`).
 */
export function TimeInput({
  label,
  value,
  onChange,
  onBlur,
  onFilled,
  invalid = false,
  readOnly = false,
  ref,
  className,
}: TimeInputProps) {
  const hourRef = useRef<HTMLInputElement | null>(null);
  /** The part just focused: its first digit starts it over. */
  const fresh = useRef(false);
  const minuteRef = useRef<HTMLInputElement | null>(null);
  /** The parts being typed; null while the box shows `value`. */
  const [draft, setDraftState] = useState<Parts | null>(null);
  /** `draft` for handlers that run before the next render, e.g. a blur while typing. */
  const draftRef = useRef<Parts | null>(null);
  const setDraft = (next: Parts | null) => {
    draftRef.current = next;
    setDraftState(next);
  };
  const [focused, setFocused] = useState(false);
  const [refused, setRefused] = useState(false);

  useEffect(() => {
    if (!refused) return;
    const timer = setTimeout(() => {
      setRefused(false);
    }, 400);
    return () => {
      clearTimeout(timer);
    };
  }, [refused]);

  const parts = draft ?? splitTime(value);

  /** Shows `next`, and saves it once both parts are full. */
  const update = (next: Parts) => {
    setDraft(next);
    if (next.h.length === 2 && next.m.length === 2) {
      const time = `${next.h}:${next.m}`;
      if (time !== value) onChange(time);
    }
  };

  /** Saves what was typed, padded, and goes back to showing `value`. */
  const finish = () => {
    const typed = draftRef.current;
    if (typed !== null) {
      const time = joinTime(typed.h, typed.m);
      if (time !== null && time !== value) onChange(time);
    }
    setDraft(null);
  };

  const setTime = (time: string) => {
    setDraft(splitTime(time));
    if (time !== value) onChange(time);
  };

  const setHourRefs = (node: HTMLInputElement | null) => {
    hourRef.current = node;
    if (typeof ref === 'function') ref(node);
    else if (ref) ref.current = node;
  };

  /** A digit typed into a part: a full or selected part starts over. */
  const typeInto = (part: 'h' | 'm', digit: string) => {
    const current = parts[part];
    const replace = current.length >= 2 || fresh.current;
    fresh.current = false;
    const result = typePart((replace ? '' : current) + digit, part === 'h' ? 23 : 59);
    if (result.rejected) setRefused(true);
    const next = { ...parts, [part]: result.value };
    update(next);
    if (!result.done) return;
    if (part === 'h') {
      focusPart(minuteRef.current, true);
    } else {
      // A one-digit hour is padded now; a full one was saved by `update`.
      if (next.h.length === 1) {
        const time = joinTime(next.h, next.m);
        if (time !== null && time !== value) onChange(time);
      }
      onFilled?.();
    }
  };

  /** `8:` or `8h` moves on to the minutes. */
  const moveToMinutes = () => {
    if (parts.h === '') return;
    update({ ...parts, h: parts.h.padStart(2, '0') });
    focusPart(minuteRef.current, true);
  };

  const onKeyDown = (part: 'h' | 'm', e: KeyboardEvent<HTMLInputElement>) => {
    if (readOnly || e.ctrlKey || e.metaKey || e.altKey) return;
    const input = e.currentTarget;
    if (/^\d$/.test(e.key)) {
      e.preventDefault();
      typeInto(part, e.key);
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      const up = e.key === 'ArrowUp';
      if (part === 'h') {
        const hour = Math.min(23, Math.max(0, Number(parts.h || '0') + (up ? 1 : -1)));
        update({ h: String(hour).padStart(2, '0'), m: parts.m.padStart(2, '0') });
      } else {
        const next = stepTime(joinTime(parts.h, parts.m) ?? '00:00', up ? 1 : -1);
        if (next !== null) setTime(next);
      }
    } else if (part === 'h' && SEPARATORS.has(e.key)) {
      e.preventDefault();
      moveToMinutes();
    } else if (part === 'h' && e.key === 'ArrowRight' && caretAt(input, 'end')) {
      e.preventDefault();
      focusPart(minuteRef.current, false);
    } else if (
      part === 'm' &&
      (e.key === 'ArrowLeft' || e.key === 'Backspace') &&
      caretAt(input, 'start')
    ) {
      e.preventDefault();
      focusPart(hourRef.current, false);
    } else if (e.key === 'Escape') {
      setDraft(null);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      finish();
    } else if (e.key.length === 1) {
      // Only digits go in.
      e.preventDefault();
    }
  };

  /** Deletions, and input that comes without a key: soft keyboards, dictation, autofill. */
  const onInput = (part: 'h' | 'm', e: ChangeEvent<HTMLInputElement>) => {
    const native = e.nativeEvent as InputEvent;
    if (native.inputType.startsWith('insert') && native.data) {
      // Typed text: feed it as if each character came from a key.
      const ch = native.data.slice(-1);
      if (/\d/.test(ch)) typeInto(part, ch);
      else if (part === 'h' && SEPARATORS.has(ch)) moveToMinutes();
      return;
    }
    update({ ...parts, [part]: e.target.value.replace(/\D/g, '').slice(0, 2) });
  };

  const onPaste = (e: ClipboardEvent<HTMLInputElement>) => {
    if (readOnly) return;
    e.preventDefault();
    const time = parseTime(e.clipboardData.getData('text'));
    if (time === null) setRefused(true);
    else setTime(time);
  };

  const common = {
    inputMode: 'numeric' as const,
    autoComplete: 'off',
    spellCheck: false,
    readOnly,
    placeholder: '--',
    className: styles.part,
    'aria-invalid': invalid ? true : undefined,
    onPaste,
    onFocus: (e: FocusEvent<HTMLInputElement>) => {
      fresh.current = true;
      if (!readOnly) e.currentTarget.select();
    },
  };

  return (
    <div
      role="group"
      aria-label={label}
      className={cx(styles.box, className)}
      data-focused={focused ? '' : undefined}
      data-invalid={invalid ? '' : undefined}
      data-refused={refused ? '' : undefined}
      data-readonly={readOnly ? '' : undefined}
      onFocus={() => {
        setFocused(true);
      }}
      onBlur={(e) => {
        // Moving between the hour and the minutes stays in the box.
        if (e.currentTarget.contains(e.relatedTarget)) return;
        setFocused(false);
        finish();
        onBlur?.();
      }}
    >
      <input
        {...common}
        ref={setHourRefs}
        aria-label={`${label} (giờ)`}
        value={parts.h}
        onKeyDown={(e) => {
          onKeyDown('h', e);
        }}
        onChange={(e) => {
          onInput('h', e);
        }}
      />
      <span className={styles.colon} aria-hidden="true">
        :
      </span>
      <input
        {...common}
        ref={minuteRef}
        aria-label={`${label} (phút)`}
        value={parts.m}
        onKeyDown={(e) => {
          onKeyDown('m', e);
        }}
        onChange={(e) => {
          onInput('m', e);
        }}
      />
    </div>
  );
}
