import { useEffect, useId, useRef, useState, type Ref } from 'react';
import { cx } from '@/shared/ui/cx';
import {
  completeDigits,
  parseTime,
  stepTime,
  timeDigits,
  typeDigits,
} from '../model/opening-hours';
import styles from './TimeInput.module.css';

export type TimeInputProps = {
  /** Accessible name; the label itself is not shown. */
  label: string;
  /** `HH:MM`, or whatever was stored. */
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  /** Called once all 4 digits are typed, e.g. to move on to the closing time. */
  onFilled?: () => void;
  invalid?: boolean;
  readOnly?: boolean;
  ref?: Ref<HTMLInputElement>;
  className?: string;
};

/** `0830` → `08:30`, `083` → `08:3`, `08` → `08:`. */
function display(digits: string): string {
  return digits.length < 2 ? digits : `${digits.slice(0, 2)}:${digits.slice(2)}`;
}

const SLOTS = [0, 1, 2, 3] as const;

/**
 * A time typed like an OTP code: 4 digit slots around a fixed colon. Digits fill the next slot
 * and impossible ones are refused (hour 24+, minutes off the 5-minute grid); a first hour digit
 * above 2 is a one-digit hour. Typing into a full field starts over; clicking a slot retypes from
 * there; Backspace removes the last digit; ↑ and ↓ move by 5 minutes; a pasted `8h30` is read.
 * Leaving a half-typed time completes it with zeros (`8` → `08:00`).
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
  const id = useId();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const slotRefs = useRef<(HTMLSpanElement | null)[]>([]);
  /** Digits being typed; null while the field shows `value`. */
  const [draft, setDraft] = useState<string | null>(null);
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

  const digits = draft ?? timeDigits(value);
  const shown = display(digits);

  const commit = (next: string | null) => {
    if (next !== null && next !== value) onChange(next);
    setDraft(null);
  };

  const type = (typed: string) => {
    // A field showing its value starts over; a draft goes on.
    const result = typeDigits(draft ?? '', typed);
    if (result.rejected) setRefused(true);
    if (result.digits.length === 4) {
      commit(completeDigits(result.digits));
      onFilled?.();
    } else {
      setDraft(result.digits);
    }
  };

  const setRefs = (node: HTMLInputElement | null) => {
    inputRef.current = node;
    if (typeof ref === 'function') ref(node);
    else if (ref) ref.current = node;
  };

  return (
    <div className={cx(styles.root, className)}>
      <label htmlFor={id} className={styles.srOnly}>
        {label}
      </label>
      <div
        className={styles.box}
        data-focused={focused ? '' : undefined}
        data-invalid={invalid ? '' : undefined}
        data-refused={refused ? '' : undefined}
        data-readonly={readOnly ? '' : undefined}
      >
        <input
          ref={setRefs}
          id={id}
          className={styles.input}
          value={shown}
          placeholder="HH:MM"
          inputMode="numeric"
          autoComplete="off"
          spellCheck={false}
          readOnly={readOnly}
          aria-invalid={invalid ? true : undefined}
          onMouseDown={(e) => {
            if (readOnly) return;
            // A click on a slot retypes from there; elsewhere the field just takes focus.
            const i = slotRefs.current.findIndex((el) => {
              const r = el?.getBoundingClientRect();
              return r !== undefined && r.width > 0 && e.clientX >= r.left && e.clientX <= r.right;
            });
            if (i < 0) return;
            e.preventDefault();
            setDraft(digits.slice(0, Math.min(i, digits.length)));
            inputRef.current?.focus();
          }}
          onFocus={() => {
            setFocused(true);
          }}
          onBlur={() => {
            setFocused(false);
            if (draft !== null) commit(completeDigits(draft));
            onBlur?.();
          }}
          onKeyDown={(e) => {
            if (readOnly || e.ctrlKey || e.metaKey || e.altKey) return;
            if (/^\d$/.test(e.key)) {
              e.preventDefault();
              type(e.key);
            } else if (e.key === 'Backspace' || e.key === 'Delete') {
              e.preventDefault();
              setDraft(digits.slice(0, -1));
            } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
              const from = draft !== null ? completeDigits(draft) : value;
              const next = from === null ? null : stepTime(from, e.key === 'ArrowUp' ? 1 : -1);
              if (next === null) return;
              e.preventDefault();
              commit(next);
            } else if (e.key === 'Escape') {
              setDraft(null);
            } else if (e.key === 'Enter') {
              e.preventDefault();
              if (draft !== null) commit(completeDigits(draft));
            } else if (e.key.length === 1) {
              // Only digits go in; the colon is fixed.
              e.preventDefault();
            }
          }}
          onChange={(e) => {
            // Soft keyboards that send no key codes land here.
            const typed = e.target.value.replace(/\D/g, '');
            if (typed.length > digits.length) type(typed.slice(digits.length));
            else setDraft(typed.slice(0, Math.max(0, digits.length - 1)));
          }}
          onPaste={(e) => {
            if (readOnly) return;
            e.preventDefault();
            const time = parseTime(e.clipboardData.getData('text'));
            if (time === null) setRefused(true);
            else commit(time);
          }}
        />
        <span className={styles.slots} aria-hidden="true">
          {SLOTS.map((i) => (
            <span key={i} className={styles.slotWrap}>
              {i === 2 ? <span className={styles.colon}>:</span> : null}
              <span
                ref={(node) => {
                  slotRefs.current[i] = node;
                }}
                className={styles.slot}
                data-filled={digits[i] !== undefined ? '' : undefined}
                data-active={
                  focused && !readOnly && i === Math.min(draft === null ? 0 : digits.length, 3)
                    ? ''
                    : undefined
                }
              >
                {digits[i] ?? '–'}
              </span>
            </span>
          ))}
        </span>
      </div>
    </div>
  );
}
