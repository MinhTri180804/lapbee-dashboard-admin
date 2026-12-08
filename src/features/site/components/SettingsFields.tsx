import { useWatch, type UseFormReturn } from 'react-hook-form';
import { CharCount, TextArea, TextField } from '@/shared/ui';
import type { SettingsForm } from '../model/types';
import { SETTINGS_LABEL, SETTINGS_PLACEHOLDER } from './labels';
import { Field, fieldError } from './Section';

const PLACEHOLDERS: Partial<Record<keyof SettingsForm, string>> = SETTINGS_PLACEHOLDER;

/** Settings fields holding plain text. */
export type SettingsTextKey = {
  [K in keyof SettingsForm]: SettingsForm[K] extends string ? K : never;
}[keyof SettingsForm];

export type SettingsTextProps = {
  form: UseFormReturn<SettingsForm>;
  name: SettingsTextKey;
  readOnly: boolean;
  /** Server warnings keyed by path, e.g. `settings.teamSeoTitle`. */
  warnings: Map<string, string>;
  /** Rows of a textarea; a single-line input when omitted. */
  rows?: number;
  hint?: string;
  placeholder?: string;
  /** Recommended length, shown as a counter. */
  max?: number;
};

/** One text setting: label, error, server warning and an optional length counter. */
export function SettingsText(props: SettingsTextProps) {
  const { form, name, readOnly, rows, max } = props;
  const message = form.formState.errors[name]?.message;
  const placeholder = props.placeholder ?? PLACEHOLDERS[name];
  const common = {
    label: SETTINGS_LABEL[name],
    readOnly,
    ...(props.hint ? { hint: props.hint } : {}),
    ...(placeholder ? { placeholder } : {}),
    ...fieldError(message),
    ...form.register(name),
  };
  return (
    <Field
      warning={props.warnings.get(`settings.${name}`)}
      extra={max ? <Counter form={form} name={name} max={max} /> : undefined}
    >
      {rows ? <TextArea rows={rows} {...common} /> : <TextField {...common} />}
    </Field>
  );
}

function Counter({
  form,
  name,
  max,
}: {
  form: UseFormReturn<SettingsForm>;
  name: SettingsTextKey;
  max: number;
}) {
  const value = useWatch({ control: form.control, name });
  return <CharCount value={value} max={max} />;
}

/** A page's own SEO title and description, counted against 60 and 160 characters. */
export function SeoFields({
  title,
  desc,
  ...rest
}: Omit<SettingsTextProps, 'name' | 'rows' | 'max'> & {
  title: SettingsTextKey;
  desc: SettingsTextKey;
}) {
  return (
    <>
      <SettingsText {...rest} name={title} max={60} />
      <SettingsText {...rest} name={desc} rows={3} max={160} />
    </>
  );
}
