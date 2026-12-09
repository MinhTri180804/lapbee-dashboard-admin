import { Plus, Trash2 } from 'lucide-react';
import { useFieldArray, useWatch, type Path, type UseFormReturn } from 'react-hook-form';
import { Button, IconButton, SortableFields, SortableItem, TextArea, TextField } from '@/shared/ui';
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

/** Error set on a whole list, at `bizPoints` itself rather than at one of its rows. */
function listError(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null) return undefined;
  const e = error as { message?: unknown; root?: { message?: unknown } };
  const message = e.message ?? e.root?.message;
  return typeof message === 'string' ? message : undefined;
}

/** Deletes a row; reordering is by dragging the row's handle. */
function DeleteButton(props: { label: string; readOnly: boolean; onRemove: () => void }) {
  return (
    <IconButton
      icon={Trash2}
      size="sm"
      label={props.label}
      disabled={props.readOnly}
      onClick={props.onRemove}
    />
  );
}

function AddButton(props: { label: string; count: number; readOnly: boolean; onAdd: () => void }) {
  return (
    <div className={styles.addRow}>
      <Button
        variant="secondary"
        size="sm"
        icon={Plus}
        disabled={props.readOnly}
        title={props.readOnly ? NO_UPDATE_TITLE : undefined}
        onClick={props.onAdd}
      >
        {props.label}
      </Button>
      <span className="lb-label">{`${String(props.count)} mục`}</span>
    </div>
  );
}

/** The business block's ticked points: short lines. */
export function PointList({ form, readOnly }: ListProps) {
  const { control, register, formState } = form;
  const { fields, append, remove, move } = useFieldArray({ control, name: 'bizPoints' });
  const errors = formState.errors.bizPoints;
  const whole = listError(errors);
  return (
    <div className={styles.list}>
      {fields.length > 0 ? (
        <SortableFields
          ids={fields.map((f) => f.id)}
          titleAt={(i) => `lợi ích ${ordinal(i)}`}
          onMove={move}
        >
          <ol className={styles.points}>
            {fields.map((f, i) => (
              <SortableItem
                key={f.id}
                id={f.id}
                title={`lợi ích ${ordinal(i)}`}
                disabled={readOnly}
                disabledTitle={NO_UPDATE_TITLE}
                className={styles.point}
              >
                {(handle) => (
                  <>
                    {handle}
                    <span className={styles.no} aria-hidden="true">
                      {ordinal(i)}
                    </span>
                    <TextField
                      label={`Lợi ích ${ordinal(i)}`}
                      placeholder="vd. Xuất hoá đơn VAT"
                      className={styles.hideLabel}
                      readOnly={readOnly}
                      {...fieldError(errors?.[i]?.text?.message)}
                      {...register(`bizPoints.${String(i)}.text` as `bizPoints.${number}.text`)}
                    />
                    <DeleteButton
                      label={`Xoá lợi ích ${ordinal(i)}`}
                      readOnly={readOnly}
                      onRemove={() => {
                        remove(i);
                      }}
                    />
                  </>
                )}
              </SortableItem>
            ))}
          </ol>
        </SortableFields>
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

/** Process steps or principles: icon, title, description and one extra line each. */
export function EntryList(props: EntryListProps) {
  const { form, readOnly, name, noun } = props;
  const { fields, append, remove, move } = useFieldArray({ control: form.control, name });
  const whole = listError(form.formState.errors[name]);
  return (
    <div className={styles.list}>
      {fields.length > 0 ? (
        <SortableFields
          ids={fields.map((f) => f.id)}
          titleAt={(i) => `${noun} ${ordinal(i)}`}
          onMove={move}
        >
          <ol className={styles.entries}>
            {fields.map((f, i) => (
              <SortableItem
                key={f.id}
                id={f.id}
                title={`${noun} ${ordinal(i)}`}
                disabled={readOnly}
                disabledTitle={NO_UPDATE_TITLE}
                className={styles.entry}
              >
                {(handle) => (
                  <>
                    <div className={styles.entryHead}>
                      <div className={styles.entryName}>
                        {handle}
                        <span className="lb-label">{`${noun} ${ordinal(i)}`}</span>
                      </div>
                      <DeleteButton
                        label={`Xoá ${noun} ${ordinal(i)}`}
                        readOnly={readOnly}
                        onRemove={() => {
                          remove(i);
                        }}
                      />
                    </div>
                    <EntryFields {...props} index={i} />
                  </>
                )}
              </SortableItem>
            ))}
          </ol>
        </SortableFields>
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
          placeholder="Tiêu đề ngắn"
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
        placeholder="Một câu mô tả ngắn."
        rows={2}
        readOnly={readOnly}
        {...fieldError(errors?.desc?.message)}
        {...register(`${name}.${String(index)}.desc` as `${EntryName}.${number}.desc`)}
      />
    </>
  );
}
