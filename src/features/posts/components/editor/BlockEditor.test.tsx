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
  const onTouched = vi.fn();
  const onSettled = vi.fn();
  const ref = createRef<BlockEditorHandle>();
  const view = render(
    <StrictMode>
      <BlockEditor
        ref={ref}
        initial={props.initial ?? DOC}
        readOnly={props.readOnly ?? false}
        onChange={onChange}
        onTouched={onTouched}
        onSettled={onSettled}
        pickFromLibrary={() => Promise.resolve(null)}
        canUpload
        canPick
        addLocalImage={() => 'x'}
        editImage={() => Promise.resolve(null)}
        fetchRemoteImage={() => Promise.resolve('x')}
      />
    </StrictMode>,
  );
  return { ...view, onChange, onTouched, onSettled, ref };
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
        { settled: true },
      );
    },
    { timeout: 3000 },
  );
  expect(onChange).toHaveBeenCalledTimes(1);
});

it('renders a new doc through the handle without calling onChange', async () => {
  const { ref, onChange } = setup();
  await userEvent.type(await screen.findByLabelText('Mã nguồn'), ' 1');
  await ref.current?.render({
    blocks: [{ id: 'c2', type: 'code', data: { code: 'ls', language: 'shell' } }],
  });
  expect(await screen.findByDisplayValue('ls')).toBeInTheDocument();
  expect(screen.queryByDisplayValue(/echo/)).toBeNull();
  // Past Editor.js's batching (400 ms) and the debounce (300 ms) of the edit made before render.
  await new Promise((r) => setTimeout(r, 1000));
  expect(onChange).not.toHaveBeenCalled();
});

it('never calls onChange for a doc that was only loaded', async () => {
  const { onChange, onTouched } = setup();
  await screen.findByLabelText('Mã nguồn');
  await new Promise((r) => setTimeout(r, 1000));
  expect(onChange).not.toHaveBeenCalled();
  expect(onTouched).not.toHaveBeenCalled();
});

it('flushes the last edit at once', async () => {
  const { ref, onChange, onTouched } = setup();
  await userEvent.type(await screen.findByLabelText('Mã nguồn'), ' 1');
  const doc = await ref.current?.flush();
  expect(doc?.blocks).toEqual([
    expect.objectContaining({ type: 'code', data: { code: 'echo 1', language: 'bash' } }),
  ]);
  expect(onChange).toHaveBeenCalledTimes(1);
  expect(onChange).toHaveBeenLastCalledWith(doc, { settled: true });
  await waitFor(() => {
    expect(onTouched).toHaveBeenCalled();
  });
  // The debounced save that follows finds nothing new.
  await new Promise((r) => setTimeout(r, 1000));
  expect(onChange).toHaveBeenCalledTimes(1);
});

it('settles without onChange when an edit leaves the doc as it was', async () => {
  const { onChange, onTouched, onSettled } = setup();
  const code = await screen.findByLabelText('Mã nguồn');
  await userEvent.type(code, '1{Backspace}');
  await waitFor(
    () => {
      expect(onSettled).toHaveBeenCalled();
    },
    { timeout: 3000 },
  );
  expect(onTouched).toHaveBeenCalled();
  expect(onChange).not.toHaveBeenCalled();
});

it('focuses a block by id', async () => {
  const { ref } = setup({
    initial: {
      blocks: [
        { id: 'p1', type: 'paragraph', data: { text: 'Mở đầu' } },
        { id: 'c1', type: 'code', data: { code: 'echo', language: 'bash' } },
      ],
    },
  });
  const code = await screen.findByLabelText('Mã nguồn');
  const scroll = vi.fn();
  Element.prototype.scrollIntoView = scroll;
  ref.current?.focusBlock('c1');
  expect(scroll).toHaveBeenCalledTimes(1);
  expect(scroll.mock.contexts[0]).toBe(code.closest('.ce-block'));
  ref.current?.focusBlock('missing');
  expect(scroll).toHaveBeenCalledTimes(1);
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
        canUpload
        canPick
        addLocalImage={() => 'x'}
        editImage={() => Promise.resolve(null)}
        fetchRemoteImage={() => Promise.resolve('x')}
      />
    </StrictMode>,
  );
  await waitFor(() => {
    expect(screen.getByLabelText('Mã nguồn')).not.toHaveAttribute('readonly');
  });
});
