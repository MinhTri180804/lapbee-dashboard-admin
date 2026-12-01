import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRef, StrictMode } from 'react';
import type { EditorDoc } from '../../model/blocks';
import { BlockEditor, type BlockEditorHandle } from './BlockEditor';

const DOC: EditorDoc = {
  blocks: [{ id: 'c1', type: 'code', data: { code: 'echo', language: 'bash' } }],
};

function setup(props: { readOnly?: boolean; initial?: EditorDoc } = {}) {
  const onChange = vi.fn();
  const ref = createRef<BlockEditorHandle>();
  const view = render(
    <StrictMode>
      <BlockEditor
        ref={ref}
        initial={props.initial ?? DOC}
        readOnly={props.readOnly ?? false}
        onChange={onChange}
        pickFromLibrary={() => Promise.resolve(null)}
        addLocalImage={() => 'x'}
      />
    </StrictMode>,
  );
  return { ...view, onChange, ref };
}

it('creates a single editor under StrictMode and removes it on unmount', async () => {
  const { container, unmount } = setup();
  await screen.findByLabelText('Mã nguồn');
  await waitFor(() => {
    expect(container.querySelectorAll('.codex-editor')).toHaveLength(1);
  });
  expect(screen.getAllByLabelText('Mã nguồn')).toHaveLength(1);
  unmount();
  expect(container.querySelector('.codex-editor')).toBeNull();
});

it('sends the saved doc after an edit, debounced', async () => {
  const { onChange } = setup();
  const code = await screen.findByLabelText('Mã nguồn');
  await userEvent.type(code, ' 1');
  await waitFor(
    () => {
      expect(onChange).toHaveBeenLastCalledWith(
        expect.objectContaining({
          blocks: [
            expect.objectContaining({ type: 'code', data: { code: 'echo 1', language: 'bash' } }),
          ],
        }),
      );
    },
    { timeout: 3000 },
  );
  expect(onChange).toHaveBeenCalledTimes(1);
});

it('renders a new doc through the handle', async () => {
  const { ref } = setup();
  await screen.findByLabelText('Mã nguồn');
  await ref.current?.render({
    blocks: [{ id: 'c2', type: 'code', data: { code: 'ls', language: 'shell' } }],
  });
  expect(await screen.findByDisplayValue('ls')).toBeInTheDocument();
  expect(screen.queryByDisplayValue('echo')).toBeNull();
});

it('toggles read-only', async () => {
  const { rerender, onChange, ref } = setup({ readOnly: true });
  expect(await screen.findByLabelText('Mã nguồn')).toHaveAttribute('readonly');
  rerender(
    <StrictMode>
      <BlockEditor
        ref={ref}
        initial={DOC}
        readOnly={false}
        onChange={onChange}
        pickFromLibrary={() => Promise.resolve(null)}
        addLocalImage={() => 'x'}
      />
    </StrictMode>,
  );
  await waitFor(() => {
    expect(screen.getByLabelText('Mã nguồn')).not.toHaveAttribute('readonly');
  });
});
