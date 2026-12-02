import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http as mock, HttpResponse } from 'msw';
import { useImperativeHandle, useState, type ComponentType } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { categoriesFixture } from '@/test/fixtures/categories';
import { postDetail, postId } from '@/test/fixtures/posts';
import { problem } from '@/test/msw/problem';
import { server } from '@/test/msw/server';
import { renderWithProviders } from '@/test/render';
import { isProblem } from '@/shared/api/errors';
import type { BlockEditorProps } from '../components/editor/BlockEditor';
import { useUpdatePost } from '../hooks/use-post-mutations';
import { diffPostForm, postKeys, toPostForm, type PostDto } from '../model/adapters';
import type { Block, EditorDoc } from '../model/blocks';
import { PostEditorPage, type PostEditorApi } from './PostEditorPage';

const BASE = 'http://localhost/admin/v1';
const ID = postId(1);

/** What the fake editor saw: its props and every `render` call. */
const fake = vi.hoisted(() => ({
  initial: [] as unknown[],
  readOnly: [] as boolean[],
  renders: [] as unknown[],
}));

/**
 * Editor.js saves a doc a little differently from the one it loaded (task 3 review): the fake
 * marks every block it saves, so a page that compared with the loaded doc would look dirty.
 */
function normalise(doc: EditorDoc): EditorDoc {
  return {
    time: 1,
    version: '2.31.0',
    blocks: doc.blocks.map((b) => ({ ...b, data: { ...b.data, saved: true } }) as unknown as Block),
  };
}

vi.mock('../components/editor/BlockEditor', () => ({
  BlockEditor: function FakeBlockEditor({
    initial,
    readOnly,
    onChange,
    onTouched,
    onSettled,
    ref,
  }: BlockEditorProps) {
    const [doc, setDoc] = useState(initial);
    const [last, setLast] = useState(() => JSON.stringify(normalise(initial).blocks));
    fake.readOnly.push(readOnly);
    if (fake.initial.at(-1) !== initial) fake.initial.push(initial);
    useImperativeHandle(ref, () => ({
      render(next) {
        fake.renders.push(next);
        setDoc(next);
        setLast(JSON.stringify(normalise(next).blocks));
        return Promise.resolve();
      },
      flush() {
        if (readOnly) return Promise.resolve(null);
        const saved = normalise(doc);
        const blocks = JSON.stringify(saved.blocks);
        if (blocks !== last) {
          setLast(blocks);
          onChange(saved, { settled: true });
        }
        return Promise.resolve(saved);
      },
      focusBlock: () => undefined,
    }));
    /** An edit as Editor.js reports it: touched at once, then the saved doc. */
    const edit = (blocks: Block[]) => {
      onTouched?.();
      const next = { ...doc, blocks };
      setDoc(next);
      const saved = normalise(next);
      setLast(JSON.stringify(saved.blocks));
      onChange(saved, { settled: true });
    };
    return (
      <div data-testid="block-editor" data-readonly={String(readOnly)}>
        <output aria-label="Khối trong editor">{doc.blocks.map((b) => b.id).join(',')}</output>
        <button
          type="button"
          disabled={readOnly}
          onClick={() => {
            edit([
              ...doc.blocks,
              { id: `n${String(doc.blocks.length)}`, type: 'paragraph', data: { text: 'Mới' } },
            ]);
          }}
        >
          Thêm khối (giả)
        </button>
        <button
          type="button"
          disabled={readOnly}
          onClick={() => {
            // Typed and deleted within the debounce: the saved doc did not change.
            onTouched?.();
            setTimeout(() => onSettled?.(), 10);
          }}
        >
          Gõ rồi xoá (giả)
        </button>
        <button
          type="button"
          disabled={readOnly}
          onClick={() => {
            // A save that started before a newer edit: its doc is not the last word.
            onTouched?.();
            onChange(normalise(doc), { settled: false });
          }}
        >
          Gõ trong lúc lưu (giả)
        </button>
        <button
          type="button"
          onClick={() => {
            onSettled?.();
          }}
        >
          Lưu tự động xong (giả)
        </button>
        <button
          type="button"
          disabled={readOnly}
          onClick={() => {
            edit(doc.blocks.slice(0, -1));
          }}
        >
          Bỏ khối cuối (giả)
        </button>
        <button
          type="button"
          disabled={readOnly}
          onClick={() => {
            edit(
              doc.blocks.map((b, i) =>
                i === 0 ? ({ ...b, data: { ...b.data, text: 'Đã sửa' } } as Block) : b,
              ),
            );
          }}
        >
          Sửa khối đầu (giả)
        </button>
      </div>
    );
  },
}));

beforeEach(() => {
  fake.initial.length = 0;
  fake.readOnly.length = 0;
  fake.renders.length = 0;
});

afterEach(() => {
  vi.unstubAllEnvs();
});

/** Serves post 1 (`current` can change between calls) and records every GET. */
function servePost(initial: PostDto = postDetail(1)) {
  const state = { current: initial, gets: 0 };
  server.use(
    mock.get(`${BASE}/posts/${ID}`, () => {
      state.gets += 1;
      return HttpResponse.json(state.current);
    }),
    mock.get(`${BASE}/categories`, () => HttpResponse.json(categoriesFixture)),
  );
  return state;
}

/** Task 6 adds the real buttons; this one saves the way it will: flush, diff, baseline version. */
function TestSave({ api }: { api: PostEditorApi }) {
  const update = useUpdatePost();
  return (
    <button
      type="button"
      onClick={() => {
        void api.flush().then((values) => {
          const body = {
            ...diffPostForm(api.baseline.initial, values),
            version: api.baseline.version,
          };
          update.mutate(
            { id: ID, body },
            {
              onSuccess: (dto) => {
                api.rebaseFromSent({ values: toPostForm(dto), version: dto.version }, values);
              },
              onError: (error) => {
                if (isProblem(error, 'VERSION_CONFLICT')) api.onConflict();
              },
            },
          );
        });
      }}
    >
      Lưu thử
    </button>
  );
}

/** Puts a server error under the title, as Task 6 will for `POST_INVALID`. */
function TitleError({ api }: { api: PostEditorApi }) {
  return (
    <button
      type="button"
      onClick={() => {
        api.form.setError('title', { message: 'Cần tiêu đề.' });
      }}
    >
      Lỗi tiêu đề
    </button>
  );
}

function renderEditor(
  route = `/posts/${ID}`,
  permissions: string[] = ['*'],
  Actions?: ComponentType<{ api: PostEditorApi }>,
) {
  const page = <PostEditorPage {...(Actions ? { Actions } : {})} />;
  return renderWithProviders(<p>Danh sách bài</p>, {
    route,
    session: { permissions },
    routes: [
      { path: '/posts', element: <h1>Danh sách bài</h1> },
      { path: '/posts/new', element: page },
      { path: '/posts/:id', element: page },
    ],
  });
}

function titleField() {
  return screen.getByRole('textbox', { name: 'Tiêu đề bài viết' });
}

async function loaded() {
  expect(await screen.findByDisplayValue('Bài viết số 1')).toBeInTheDocument();
  await waitFor(() => {
    expect(fake.initial.length).toBeGreaterThan(0);
  });
}

describe('PostEditorPage', () => {
  it('loads the post into the form and the editor, clean', async () => {
    const state = servePost();
    renderEditor();
    await loaded();
    expect(state.gets).toBe(1);
    expect(screen.getByText('Sửa bài')).toBeInTheDocument();
    expect(screen.getByText('Bản nháp')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Bài đăng' })).toHaveAttribute('href', '/posts');
    expect(titleField()).toHaveValue('Bài viết số 1');
    // Unlocked slug: the auto slug of the title.
    expect(screen.getByLabelText('Đường dẫn')).toHaveValue('bai-viet-so-1');
    expect(screen.getByRole('img', { name: 'Ảnh bìa' })).toHaveAttribute(
      'src',
      'https://cdn.example/cover.jpg',
    );
    expect(screen.getByLabelText('Văn bản thay thế cho ảnh bìa')).toHaveValue('Ảnh bìa');
    expect(screen.getByLabelText('Ngày đăng')).toHaveValue('2026-11-20');
    expect(fake.initial[0]).toEqual(
      expect.objectContaining({
        blocks: postDetail(1).content.blocks,
      }),
    );
    expect(screen.getByLabelText('Khối trong editor')).toHaveTextContent('b1,b2,b3');
    expect(screen.getByTestId('block-editor')).toHaveAttribute('data-readonly', 'false');
    expect(await screen.findByText(/từ · \d+ phút đọc/)).toBeInTheDocument();
    // The editor's own save of the loaded doc is the baseline: opening is never dirty.
    await act(() => Promise.resolve());
    expect(screen.queryByText('Có thay đổi chưa lưu')).not.toBeInTheDocument();
  });

  it('shows the not-found state for a 404', async () => {
    server.use(mock.get(`${BASE}/posts/${ID}`, () => problem(404, 'NOT_FOUND')));
    renderEditor();
    expect(await screen.findByText('Không tìm thấy bài viết.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Về danh sách bài' })).toHaveAttribute(
      'href',
      '/posts',
    );
    expect(screen.queryByTestId('block-editor')).not.toBeInTheDocument();
  });

  it('opens /posts/new empty, without a request', async () => {
    const state = servePost();
    renderEditor('/posts/new');
    expect(await screen.findByText('Bài mới')).toBeInTheDocument();
    expect(titleField()).toHaveValue('');
    expect(screen.getByLabelText('Khối trong editor')).toHaveTextContent('');
    expect(state.gets).toBe(0);
    expect(screen.queryByText('Có thay đổi chưa lưu')).not.toBeInTheDocument();
  });

  it('is read only without post.update', async () => {
    servePost();
    renderEditor(`/posts/${ID}`, ['post.read', 'category.read', 'media.read']);
    await loaded();
    expect(screen.getByText('Bạn không có quyền sửa bài')).toBeInTheDocument();
    expect(titleField()).toBeDisabled();
    expect(screen.getByLabelText('Đường dẫn')).toBeDisabled();
    expect(screen.getByLabelText('Từ khoá chính')).toBeDisabled();
    expect(screen.getByLabelText('Mô tả meta')).toBeDisabled();
    expect(screen.getByLabelText('Ngày đăng')).toBeDisabled();
    expect(screen.getByTestId('block-editor')).toHaveAttribute('data-readonly', 'true');
  });

  it('updates the SEO panel and the Google preview as the title is typed', async () => {
    vi.stubEnv('VITE_LANDING_URL', 'https://lapbee.vn');
    servePost();
    const user = userEvent.setup();
    renderEditor();
    await loaded();
    const google = screen.getByRole('region', { name: 'Hiển thị trên Google' });
    const seo = screen.getByRole('region', { name: 'Đánh giá SEO' });
    expect(within(google).getByText('Bài viết số 1 · LAPBEE')).toBeInTheDocument();
    const before = seo.textContent;
    await user.clear(titleField());
    await user.type(titleField(), 'Pin laptop bị phồng');
    expect(within(google).getByText('Pin laptop bị phồng · LAPBEE')).toBeInTheDocument();
    expect(
      within(google).getByText('lapbee.vn › bai-dang › pin-laptop-bi-phong'),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Đường dẫn')).toHaveValue('pin-laptop-bi-phong');
    expect(seo.textContent).not.toBe(before);
    expect(screen.getByText('Có thay đổi chưa lưu')).toBeInTheDocument();
  });

  it('asks before leaving with unsaved changes', async () => {
    servePost();
    const user = userEvent.setup();
    const { router } = renderEditor();
    await loaded();
    await user.type(titleField(), ' mới');
    await user.click(screen.getByRole('link', { name: 'Bài đăng' }));
    const dialog = await screen.findByRole('dialog', { name: 'Bỏ thay đổi chưa lưu?' });
    await user.click(within(dialog).getByRole('button', { name: 'Ở lại' }));
    expect(router.state.location.pathname).toBe(`/posts/${ID}`);
    await user.click(screen.getByRole('link', { name: 'Bài đăng' }));
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Bỏ thay đổi' }),
    );
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/posts');
    });
  });

  it('leaves a clean post without asking', async () => {
    servePost();
    const user = userEvent.setup();
    const { router } = renderEditor();
    await loaded();
    await user.click(screen.getByRole('link', { name: 'Bài đăng' }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/posts');
    });
  });

  it('marks the form dirty after an editor edit', async () => {
    servePost();
    const user = userEvent.setup();
    renderEditor();
    await loaded();
    await user.click(screen.getByRole('button', { name: 'Thêm khối (giả)' }));
    expect(screen.getByText('Có thay đổi chưa lưu')).toBeInTheDocument();
  });

  it('is clean again when an edit settles without changing the doc', async () => {
    servePost();
    const user = userEvent.setup();
    renderEditor();
    await loaded();
    await user.click(screen.getByRole('button', { name: 'Gõ rồi xoá (giả)' }));
    expect(screen.getByText('Có thay đổi chưa lưu')).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.queryByText('Có thay đổi chưa lưu')).not.toBeInTheDocument();
    });
  });

  it('stays dirty while an edit newer than the save is pending', async () => {
    servePost();
    const user = userEvent.setup();
    renderEditor();
    await loaded();
    await user.click(screen.getByRole('button', { name: 'Gõ trong lúc lưu (giả)' }));
    expect(screen.getByText('Có thay đổi chưa lưu')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Lưu tự động xong (giả)' }));
    expect(screen.queryByText('Có thay đổi chưa lưu')).not.toBeInTheDocument();
  });

  it('renders the server doc when the save came back changed (sanitised)', async () => {
    const state = servePost();
    server.use(
      mock.patch(`${BASE}/posts/${ID}`, async ({ request }) => {
        const body = (await request.json()) as { content: EditorDoc };
        // The backend dropped the new block's text markup and an unsafe link.
        const blocks = body.content.blocks.map((b) => ({
          id: b.id ?? '',
          type: b.type,
          data:
            b.id === 'n3'
              ? { text: 'Đã làm sạch' }
              : Object.fromEntries(Object.entries(b.data).filter(([key]) => key !== 'saved')),
        }));
        state.current = {
          ...state.current,
          version: 2,
          content: { ...state.current.content, blocks },
        };
        return HttpResponse.json(state.current);
      }),
    );
    const user = userEvent.setup();
    renderEditor(`/posts/${ID}`, ['*'], TestSave);
    await loaded();
    await user.click(screen.getByRole('button', { name: 'Thêm khối (giả)' }));
    await user.click(screen.getByRole('button', { name: 'Lưu thử' }));
    await waitFor(() => {
      expect(fake.renders).toHaveLength(1);
    });
    expect(fake.renders[0]).toEqual(
      expect.objectContaining({ blocks: state.current.content.blocks }),
    );
    await waitFor(() => {
      expect(screen.queryByText('Có thay đổi chưa lưu')).not.toBeInTheDocument();
    });
  });

  it('links the title error to the title field', async () => {
    servePost();
    const user = userEvent.setup();
    renderEditor(`/posts/${ID}`, ['*'], TitleError);
    await loaded();
    await user.click(screen.getByRole('button', { name: 'Lỗi tiêu đề' }));
    expect(titleField()).toHaveAttribute('aria-invalid', 'true');
    expect(titleField()).toHaveAccessibleDescription('Cần tiêu đề.');
  });

  it('keeps the editor as it is after a save that echoes the sent content', async () => {
    const state = servePost();
    const bodies: Record<string, unknown>[] = [];
    server.use(
      mock.patch(`${BASE}/posts/${ID}`, async ({ request }) => {
        const body = (await request.json()) as { content: EditorDoc };
        bodies.push(body);
        // The server's copy of the doc reads back without what the editor adds on save.
        const blocks = body.content.blocks.map((b) => ({
          id: b.id ?? '',
          type: b.type,
          data: Object.fromEntries(Object.entries(b.data).filter(([key]) => key !== 'saved')),
        }));
        state.current = {
          ...state.current,
          version: 2,
          content: { ...state.current.content, blocks },
        };
        return HttpResponse.json(state.current);
      }),
    );
    const user = userEvent.setup();
    renderEditor(`/posts/${ID}`, ['*'], TestSave);
    await loaded();
    await user.click(screen.getByRole('button', { name: 'Thêm khối (giả)' }));
    await user.click(screen.getByRole('button', { name: 'Lưu thử' }));
    await waitFor(() => {
      expect(screen.queryByText('Có thay đổi chưa lưu')).not.toBeInTheDocument();
    });
    expect(bodies).toHaveLength(1);
    expect(fake.renders).toHaveLength(0);
  });

  it('is clean again once an editor edit is undone', async () => {
    servePost();
    const user = userEvent.setup();
    renderEditor();
    await loaded();
    await user.click(screen.getByRole('button', { name: 'Thêm khối (giả)' }));
    expect(screen.getByText('Có thay đổi chưa lưu')).toBeInTheDocument();
    // The doc is back to the loaded one, as Editor.js saves it (normalised).
    await user.click(screen.getByRole('button', { name: 'Bỏ khối cuối (giả)' }));
    expect(screen.queryByText('Có thay đổi chưa lưu')).not.toBeInTheDocument();
  });

  describe('VERSION_CONFLICT', () => {
    function serveConflict() {
      const state = servePost();
      const bodies: Record<string, unknown>[] = [];
      server.use(
        mock.patch(`${BASE}/posts/${ID}`, async ({ request }) => {
          bodies.push((await request.json()) as Record<string, unknown>);
          if (bodies.length === 1) return problem(409, 'VERSION_CONFLICT');
          return HttpResponse.json({ ...state.current, version: state.current.version + 1 });
        }),
      );
      return { state, bodies };
    }

    /** Someone else saved version 2: new excerpt and a different content. */
    function otherSave(state: { current: PostDto }) {
      const first = postDetail(1);
      state.current = {
        ...first,
        version: 2,
        excerpt: 'Tóm tắt của người khác',
        content: {
          ...first.content,
          blocks: [{ id: 'x1', type: 'paragraph', data: { text: 'Bản của người khác' } }],
        },
      };
    }

    it('Tải lại keeps the typed title, loads the server content when it was not edited', async () => {
      const { state, bodies } = serveConflict();
      const user = userEvent.setup();
      const { queryClient } = renderEditor(`/posts/${ID}`, ['*'], TestSave);
      await loaded();
      await user.type(titleField(), ' mới');
      await user.click(screen.getByRole('button', { name: 'Lưu thử' }));
      await waitFor(() => {
        expect(bodies).toHaveLength(1);
      });
      expect(bodies[0]).toEqual({ version: 1, title: 'Bài viết số 1 mới' });
      otherSave(state);
      // The conflict dialog's "Tải lại" (the test QueryClient does not open it).
      await act(() => queryClient.invalidateQueries({ queryKey: postKeys.all }));
      await waitFor(() => {
        expect(fake.renders).toHaveLength(1);
      });
      expect(fake.renders[0]).toEqual(
        expect.objectContaining({ blocks: state.current.content.blocks }),
      );
      expect(screen.getByLabelText('Khối trong editor')).toHaveTextContent('x1');
      expect(titleField()).toHaveValue('Bài viết số 1 mới');
      expect(screen.getByLabelText('Tóm tắt')).toHaveValue('Tóm tắt của người khác');
      expect(queryClient.getQueryData(postKeys.detail(ID))).toEqual(state.current);
      await user.click(screen.getByRole('button', { name: 'Lưu thử' }));
      await waitFor(() => {
        expect(bodies).toHaveLength(2);
      });
      // Only the title: the server content was taken (normalised by the editor, not a change).
      expect(bodies[1]).toEqual({ version: 2, title: 'Bài viết số 1 mới' });
    });

    it('Tải lại keeps the edited content whole and does not render the server copy', async () => {
      const { state, bodies } = serveConflict();
      const user = userEvent.setup();
      const { queryClient } = renderEditor(`/posts/${ID}`, ['*'], TestSave);
      await loaded();
      await user.click(screen.getByRole('button', { name: 'Sửa khối đầu (giả)' }));
      await user.click(screen.getByRole('button', { name: 'Lưu thử' }));
      await waitFor(() => {
        expect(bodies).toHaveLength(1);
      });
      // Someone else changed the second block: merged block by block, it would win.
      const first = postDetail(1);
      state.current = {
        ...first,
        version: 2,
        excerpt: 'Tóm tắt của người khác',
        content: {
          ...first.content,
          blocks: first.content.blocks.map((b, i) =>
            i === 1 ? { ...b, data: { text: 'Đoạn của người khác' } } : b,
          ),
        },
      };
      // The conflict dialog's "Tải lại" (the test QueryClient does not open it).
      await act(() => queryClient.invalidateQueries({ queryKey: postKeys.all }));
      await waitFor(() => {
        expect(screen.getByLabelText('Tóm tắt')).toHaveValue('Tóm tắt của người khác');
      });
      expect(fake.renders).toHaveLength(0);
      expect(screen.getByLabelText('Khối trong editor')).toHaveTextContent('b1,b2,b3');
      await user.click(screen.getByRole('button', { name: 'Lưu thử' }));
      await waitFor(() => {
        expect(bodies).toHaveLength(2);
      });
      expect(bodies[1]?.version).toBe(2);
      const sent = (bodies[1]?.content as EditorDoc | undefined)?.blocks ?? [];
      expect(sent.map((b) => b.data)).toEqual([
        { text: 'Đã sửa', level: 2, saved: true },
        { text: 'Nội dung <b>chính</b>.', saved: true },
        expect.objectContaining({ caption: 'Ảnh minh hoạ', saved: true }),
      ]);
    });
  });
});
