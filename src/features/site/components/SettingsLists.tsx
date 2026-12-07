import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { useFieldArray, useWatch, type Path, type UseFormReturn } from 'react-hook-form';
import { Button, IconButton, TextArea, TextField } from '@/shared/ui';
import { SECTION_ICONS } from '../model/section-icons';
import type { ProcessStep, SettingsForm } from '../model/types';
import { NO_UPDATE_TITLE } from './labels';
import { fieldError } from './Section';
import styles from './SettingsLists.module.css';

type ListProps = {
  form: UseFormReturn<SettingsForm>;
  readOnly: boolean;
};

/** "01", "02"… */
const ordinal = (i: number) => String(i + 1).padStart(2, '0');

/** Error set on a whole list, e.g. "Tối đa 8 mục." at `bizPoints`. */
function listError(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null) return undefined;
  const e = error as { message?: unknown; root?: { message?: unknown } };
  const message = e.message ?? e.root?.message;
  return typeof message === 'string' ? message : undefined;
}

type RowActionsProps = {
  index: number;
  count: number;
  noun: string;
  readOnly: boolean;
  onMove: (from: number, to: number) => void;
  onRemove: (index: number) => void;
};

function RowActions({ index, count, noun, readOnly, onMove, onRemove }: RowActionsProps) {
  const n = ordinal(index);
  return (
    <div className={styles.actions}>
      <IconButton
        icon={ArrowUp}
        size="sm"
        label={`Đưa ${noun} ${n} lên`}
        disabled={readOnly || index === 0}
        onClick={() => {
          onMove(index, index - 1);
        }}
      />
      <IconButton
        icon={ArrowDown}
        size="sm"
        label={`Đưa ${noun} ${n} xuống`}
        disabled={readOnly || index === count - 1}
        onClick={() => {
          onMove(index, index + 1);
        }}
      />
      <IconButton
        icon={Trash2}
        size="sm"
        label={`Xoá ${noun} ${n}`}
        disabled={readOnly}
        onClick={() => {
          onRemove(index);
        }}
      />
    </div>
  );
}

function AddButton(props: {
  label: string;
  count: number;
  max: number;
  readOnly: boolean;
  onAdd: () => void;
}) {
  const full = props.count >= props.max;
  return (
    <div className={styles.addRow}>
      <Button
        variant="secondary"
        size="sm"
        icon={Plus}
        disabled={props.readOnly || full}
        title={props.readOnly ? NO_UPDATE_TITLE : undefined}
        onClick={props.onAdd}
      >
        {props.label}
      </Button>
      <span className="lb-label">
        {full ? `Đã đủ ${String(props.max)} mục` : `${String(props.count)} / ${String(props.max)}`}
      </span>
    </div>
  );
}

export const BIZ_POINTS_MAX = 8;
export const ENTRIES_MAX = 6;

/** The business block's ticked points: short lines, up to 8. */
export function PointList({ form, readOnly }: ListProps) {
  const { control, register, formState } = form;
  const { fields, append, remove, move } = useFieldArray({ control, name: 'bizPoints' });
  const errors = formState.errors.bizPoints;
  const whole = listError(errors);
  return (
    <div className={styles.list}>
      {fields.length > 0 ? (
        <ol className={styles.points}>
          {fields.map((f, i) => (
            <li key={f.id} className={styles.point}>
              <span className={styles.no} aria-hidden="true">
                {ordinal(i)}
              </span>
              <TextField
                label={`Lợi ích ${ordinal(i)}`}
                className={styles.hideLabel}
                readOnly={readOnly}
                {...fieldError(errors?.[i]?.text?.message)}
                {...register(`bizPoints.${String(i)}.text` as `bizPoints.${number}.text`)}
              />
              <RowActions
                index={i}
                count={fields.length}
                noun="lợi ích"
                readOnly={readOnly}
                onMove={move}
                onRemove={remove}
              />
            </li>
          ))}
        </ol>
      ) : (
        <p className={styles.empty}>Chưa có lợi ích nào.</p>
      )}
      {whole ? (
        <p role="alert" className={styles.error}>
          {whole}
        </p>
      ) : null}
      <AddButton
        label="Thêm lợi ích"
        count={fields.length}
        max={BIZ_POINTS_MAX}
        readOnly={readOnly}
        onAdd={() => {
          append({ text: '' });
        }}
      />
    </div>
  );
}

type EntryName = 'processSteps' | 'principles';

export type EntryListProps = ListProps & {
  name: EntryName;
  /** Lower-case noun: "bước", "nguyên tắc". */
  noun: string;
  addLabel: string;
  /** The small extra line: a step's `badge`, a principle's `proof`. */
  extra: { key: 'badge' | 'proof'; label: string; placeholder: string };
  defaultIcon: ProcessStep['icon'];
};

/** Process steps or principles: icon, title, description and one extra line each, up to 6. */
export function EntryList(props: EntryListProps) {
  const { form, readOnly, name, noun } = props;
  const { fields, append, remove, move } = useFieldArray({ control: form.control, name });
  const whole = listError(form.formState.errors[name]);
  return (
    <div className={styles.list}>
      {fields.length > 0 ? (
        <ol className={styles.entries}>
          {fields.map((f, i) => (
            <li key={f.id} className={styles.entry}>
              <div className={styles.entryHead}>
                <span className="lb-label">{`${noun} ${ordinal(i)}`}</span>
                <RowActions
                  index={i}
                  count={fields.length}
                  noun={noun}
                  readOnly={readOnly}
                  onMove={move}
                  onRemove={remove}
                />
              </div>
              <EntryFields {...props} index={i} />
            </li>
          ))}
        </ol>
      ) : (
        <p className={styles.empty}>{`Chưa có ${noun.toLowerCase()} nào.`}</p>
      )}
      {whole ? (
        <p role="alert" className={styles.error}>
          {whole}
        </p>
      ) : null}
      <AddButton
        label={props.addLabel}
        count={fields.length}
        max={ENTRIES_MAX}
        readOnly={readOnly}
        onAdd={() => {
          const entry = { icon: props.defaultIcon, title: '', desc: '' };
          // Both lists share one shape but for the extra line's key.
          append(props.extra.key === 'badge' ? { ...entry, badge: '' } : { ...entry, proof: '' });
        }}
      />
    </div>
  );
}

function EntryFields(props: EntryListProps & { index: number }) {
  const { form, readOnly, name, index, extra, noun } = props;
  const { register, setValue, control, formState } = form;
  const n = ordinal(index);
  const iconPath = `${name}.${String(index)}.icon` as `${EntryName}.${number}.icon`;
  const icon = useWatch({ control, name: iconPath });
  const errors = formState.errors[name]?.[index] as
    | Partial<Record<'icon' | 'title' | 'desc' | 'badge' | 'proof', { message?: string }>>
    | undefined;
  return (
    <>
      <div className={styles.icons} role="group" aria-label={`Biểu tượng ${noun} ${n}`}>
        {SECTION_ICONS.map(({ name: iconName, Icon }) => (
          <button
            key={iconName}
            type="button"
            className={styles.tile}
            aria-label={iconName}
            aria-pressed={icon === iconName}
            title={readOnly ? NO_UPDATE_TITLE : iconName}
            disabled={readOnly}
            onClick={() => {
              setValue(iconPath, iconName, { shouldDirty: true });
            }}
          >
            <Icon size={18} aria-hidden="true" />
          </button>
        ))}
      </div>
      {errors?.icon?.message ? (
        <p role="alert" className={styles.error}>
          {errors.icon.message}
        </p>
      ) : null}
      <div className={styles.entryGrid}>
        <TextField
          label={`Tiêu đề · ${noun} ${n}`}
          readOnly={readOnly}
          {...fieldError(errors?.title?.message)}
          {...register(`${name}.${String(index)}.title` as `${EntryName}.${number}.title`)}
        />
        <TextField
          label={`${extra.label} · ${noun} ${n}`}
          placeholder={extra.placeholder}
          readOnly={readOnly}
          {...fieldError(errors?.[extra.key]?.message)}
          {...register(`${name}.${String(index)}.${extra.key}` as Path<SettingsForm>)}
        />
      </div>
      <TextArea
        label={`Mô tả · ${noun} ${n}`}
        rows={2}
        readOnly={readOnly}
        {...fieldError(errors?.desc?.message)}
        {...register(`${name}.${String(index)}.desc` as `${EntryName}.${number}.desc`)}
      />
    </>
  );
}
