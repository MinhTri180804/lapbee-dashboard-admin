import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useId } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { isProblem } from '@/shared/api/errors';
import { applyProblemToForm } from '@/shared/form/apply-problem-to-form';
import { messageFor } from '@/shared/form/error-messages';
import { Button, Dialog, TextField } from '@/shared/ui';
import { TOKEN_LIMIT_MESSAGE } from '../model/copy';
import styles from './CreateTokenDialog.module.css';

const schema = z.object({
  name: z.string().trim().min(1, 'Không được để trống.').max(100, 'Tên token tối đa 100 ký tự.'),
});
type Values = z.infer<typeof schema>;

export type CreateTokenDialogProps = {
  open: boolean;
  onClose: () => void;
  /** Rejects with the server's error; the dialog shows it under the field. */
  onSubmit: (name: string) => Promise<void>;
};

/** Name box for a new API token. */
export function CreateTokenDialog({ open, onClose, onSubmit }: CreateTokenDialogProps) {
  const formId = useId();
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { name: '' } });

  useEffect(() => {
    if (open) reset({ name: '' });
  }, [open, reset]);

  const submit = handleSubmit(async (values) => {
    try {
      await onSubmit(values.name);
    } catch (error) {
      if (isProblem(error, 'API_TOKEN_LIMIT')) {
        setError('name', { type: 'server', message: TOKEN_LIMIT_MESSAGE });
      } else if (!applyProblemToForm(error, setError, {}, ['name'])) {
        setError('root.server', { type: 'server', message: messageFor(error) });
      }
    }
  });

  const nameError = errors.name?.message;
  const rootError = errors.root?.server?.message;

  return (
    <Dialog
      open={open}
      title="Tạo token"
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Huỷ
          </Button>
          <Button variant="primary" type="submit" form={formId} loading={isSubmitting}>
            Tạo
          </Button>
        </>
      }
    >
      <form id={formId} className={styles.form} noValidate onSubmit={(e) => void submit(e)}>
        <TextField
          label="Tên token"
          placeholder="vd. Landing production"
          hint="Ví dụ: landing-prod"
          autoComplete="off"
          spellCheck={false}
          {...(nameError === undefined ? {} : { error: nameError })}
          {...register('name')}
        />
        {rootError ? (
          <p role="alert" className={styles.alert}>
            {rootError}
          </p>
        ) : null}
      </form>
    </Dialog>
  );
}
