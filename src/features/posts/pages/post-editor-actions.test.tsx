import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http as mock, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createQueryClient } from '@/app/query-client';
import { categoriesFixture } from '@/test/fixtures/categories';
import { postDetail, postId } from '@/test/fixtures/posts';
import { problem } from '@/test/msw/problem';
import { server } from '@/test/msw/server';
import { renderWithProviders } from '@/test/render';
import type { PostDto } from '../model/adapters';
import type { Block, EditorDoc } from '../model/blocks';
import { fake, resetFake } from '@/test/fake-block-editor';
import { PostEditorPage } from './PostEditorPage';

const BASE = 'http://localhost/admin/v1';
const ID = postId(1);
const NEW_ID = postId(9);

vi.mock('../components/editor/BlockEditor', () => import('@/test/fake-block-editor'));

let blobs = 0;
const revoked: string[] = [];

beforeEach(() => {
  resetFake();
  blobs = 0;
  revoked.length = 0;
  URL.createObjectURL = () => {
    blobs += 1;
    return `blob:preview-${String(blobs)}`;
  };
  URL.revokeObjectURL = (url: string) => {
    revoked.push(url);
  };
});

/** jsdom has no blob urls; the ones set above are put back as they were (absent here). */
const blobApi: Partial<Record<string, PropertyDescriptor>> = Object.getOwnPropertyDescriptors(URL);

afterEach(() => {
  for (const key of ['createObjectURL', 'revokeObjectURL']) {
    const original = blobApi[key];
    if (original) Object.defineProperty(URL, key, original);
    else Reflect.deleteProperty(URL, key);
  }
});

type Body = Record<string, unknown>;

/** A post the server stores from a body: the sent fields over `base`, image urls filled in. */
function stored(base: PostDto, body: Body, version: number): PostDto {
  const { coverMediaId, content, ...rest } = body;
  delete rest.version;
  const next: PostDto = { ...base, ...(rest as Partial<PostDto>), version };
  if (content !== undefined) {
    const doc = content as EditorDoc;
    next.content = {
      ...base.content,
      blocks: doc.blocks.map((b) => ({
        id: b.id ?? '',
        type: b.type,
        data: Object.fromEntries(Object.entries(b.data).filter(([key]) => key !== 'saved')),
      })),
    };
  }
  if (coverMediaId !== undefined) {
    next.coverMediaId = coverMediaId as string | null;
    next.cover = null;
  }
  return next;
}

type Log = {
  current: PostDto;
  requests: string[];
  patches: Body[];
  creates: Body[];
  publishes: Body[];
  unpublishes: Body[];
  deletes: string[];
};

/**
 * Serves post 1 (or nothing for a new post) with every write: PATCH, create, publish, unpublish
 * and delete answer with the stored post, recording what they got. Each `fail` answer wins.
 */
function servePost(
  initial: PostDto = postDetail(1),
  fail: {
    patch?: () => Response | undefined;
    publish?: () => Response | undefined;
  } = {},
) {
  const log: Log = {
    current: initial,
    requests: [],
    patches: [],
    creates: [],
    publishes: [],
    unpublishes: [],
    deletes: [],
  };
  server.events.on('request:start', ({ request }) => {
    const url = new URL(request.url);
    log.requests.push(`${request.method} ${url.pathname.replace('/admin/v1', '')}`);
  });
  server.use(
    mock.get(`${BASE}/categories`, () => HttpResponse.json(categoriesFixture)),
    mock.get(`${BASE}/posts/:id`, () => HttpResponse.json(log.current)),
    mock.post(`${BASE}/posts`, async ({ request }) => {
      const body = (await request.json()) as Body;
      log.creates.push(body);
      log.current = stored(
        postDetail(9, {
          title: '',
          slug: '',
          slugLocked: false,
          coverMediaId: null,
          cover: null,
          alt: '',
          excerpt: '',
          categoryId: null,
          category: null,
          content: { time: 1, version: '2.31.0', editorVersion: '2.31.0', blocks: [] },
        }),
        body,
        1,
      );
      return HttpResponse.json(log.current, { status: 201 });
    }),
    mock.patch(`${BASE}/posts/:id`, async ({ request }) => {
      const body = (await request.json()) as Body;
      log.patches.push(body);
      const failed = fail.patch?.();
      if (failed) return failed;
      log.current = stored(log.current, body, log.current.version + 1);
      return HttpResponse.json(log.current);
    }),
    mock.post(`${BASE}/posts/:id/publish`, async ({ request }) => {
      log.publishes.push((await request.json()) as Body);
      const failed = fail.publish?.();
      if (failed) return failed;
      log.current = {
        ...log.current,
        status: 'published',
        slugLocked: true,
        publishedAt: '2026-12-01T03:00:00.000Z',
        version: log.current.version + 1,
      };
      return HttpResponse.json(log.current);
    }),
    mock.post(`${BASE}/posts/:id/unpublish`, async ({ request }) => {
      log.unpublishes.push((await request.json()) as Body);
      log.current = { ...log.current, status: 'draft', version: log.current.version + 1 };
      return HttpResponse.json(log.current);
    }),
    mock.delete(`${BASE}/posts/:id`, ({ request }) => {
      log.deletes.push(new URL(request.url).search);
      return new HttpResponse(null, { status: 204 });
    }),
  );
  return log;
}

afterEach(() => {
  server.events.removeAllListeners('request:start');
});

function renderEditor(
  route = `/posts/${ID}`,
  permissions: string[] = ['*'],
  queryClient?: ReturnType<typeof createQueryClient>,
) {
  const page = <PostEditorPage />;
  return renderWithProviders(<p>Trang khác</p>, {
    route,
    session: { permissions },
    routes: [
      { path: '/posts', element: <h1>Danh sách bài</h1> },
      { path: '/posts/new', element: page },
      { path: '/posts/:id', element: page },
    ],
    ...(queryClient ? { queryClient } : {}),
  });
}

function titleField() {
  return screen.getByRole('textbox', { name: 'Tiêu đề bài viết' });
}

function button(name: string) {
  return screen.getByRole('button', { name });
}

async function loaded(title = 'Bài viết số 1') {
  expect(await screen.findByDisplayValue(title)).toBeInTheDocument();
  await waitFor(() => {
    expect(fake.initial.length).toBeGreaterThan(0);
  });
}

function clean() {
  expect(screen.queryByText('Có thay đổi chưa lưu')).not.toBeInTheDocument();
}

describe('post editor actions', () => {
  it('creates a new post once on a double click, then replaces the URL with its id', async () => {
    const log = servePost();
    const user = userEvent.setup();
    const { router } = renderEditor('/posts/new');
    expect(await screen.findByText('Bài mới')).toBeInTheDocument();
    await user.type(titleField(), 'Cách vệ sinh');
    await user.dblClick(button('Lưu nháp'));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(`/posts/${NEW_ID}`);
    });
    expect(router.state.historyAction).toBe('REPLACE');
    expect(log.creates).toEqual([{ title: 'Cách vệ sinh' }]);
    expect(await screen.findByText('Đã lưu bản nháp')).toBeInTheDocument();
    expect(await screen.findByText('Sửa bài')).toBeInTheDocument();
    await loaded('Cách vệ sinh');
    clean();
    expect(screen.getByText(/^Đã lưu · \d\d:\d\d$/)).toBeInTheDocument();
    expect(log.requests.filter((r) => r.startsWith('POST'))).toHaveLength(1);
  });

  it('publishing a new post that fails after the create keeps its errors on the new URL', async () => {
    const log = servePost(postDetail(1), {
      publish: () =>
        problem(422, 'POST_INVALID', {
          errors: [{ path: 'categoryId', message: 'Chọn chuyên mục trước khi xuất bản.' }],
        }),
    });
    const user = userEvent.setup();
    const { router } = renderEditor('/posts/new');
    expect(await screen.findByText('Bài mới')).toBeInTheDocument();
    await user.type(titleField(), 'Cách vệ sinh');
    await user.click(button('Xuất bản'));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(`/posts/${NEW_ID}`);
    });
    await loaded('Cách vệ sinh');
    expect(await screen.findByText('Chọn chuyên mục trước khi xuất bản.')).toBeInTheDocument();
    expect(log.creates).toHaveLength(1);
    expect(log.publishes).toEqual([{ version: 1 }]);
    clean();
    // The hand-over is read once: the history entry no longer carries it.
    await waitFor(() => {
      expect(router.state.location.state).toBeNull();
    });
    await user.click(button('Xuất bản'));
    await waitFor(() => {
      expect(log.publishes).toHaveLength(2);
    });
    expect(log.creates).toHaveLength(1);
    expect(log.patches).toHaveLength(0);
  });

  it('clears the category error once a category is chosen', async () => {
    servePost(postDetail(1), {
      publish: () =>
        problem(422, 'POST_INVALID', {
          errors: [{ path: 'categoryId', message: 'Chọn chuyên mục trước khi xuất bản.' }],
        }),
    });
    const user = userEvent.setup();
    renderEditor();
    await loaded();
    await user.click(button('Xuất bản'));
    expect(await screen.findByText('Chọn chuyên mục trước khi xuất bản.')).toBeInTheDocument();
    await user.selectOptions(
      screen.getByLabelText('Chuyên mục'),
      categoriesFixture.items[0]?.id ?? '',
    );
    expect(screen.queryByText('Chọn chuyên mục trước khi xuất bản.')).not.toBeInTheDocument();
  });

  it('saves a draft with only the changed fields', async () => {
    const log = servePost();
    const user = userEvent.setup();
    renderEditor();
    await loaded();
    expect(button('Lưu nháp')).toBeDisabled();
    await user.type(titleField(), ' mới');
    await user.click(button('Lưu nháp'));
    expect(await screen.findByText('Đã lưu bản nháp')).toBeInTheDocument();
    expect(log.patches).toEqual([{ version: 1, title: 'Bài viết số 1 mới' }]);
    expect(log.publishes).toEqual([]);
    clean();
    expect(screen.getByText(/^Đã lưu · \d\d:\d\d$/)).toBeInTheDocument();
  });

  it('publishes a dirty draft: PATCH, then publish with the version it returned', async () => {
    const log = servePost();
    const user = userEvent.setup();
    renderEditor();
    await loaded();
    await user.type(titleField(), ' mới');
    await user.click(button('Xuất bản'));
    expect(await screen.findByText('Đã xuất bản bài viết')).toBeInTheDocument();
    expect(log.patches).toEqual([{ version: 1, title: 'Bài viết số 1 mới' }]);
    expect(log.publishes).toEqual([{ version: 2 }]);
    expect(log.requests).toEqual(
      expect.arrayContaining([`PATCH /posts/${ID}`, `POST /posts/${ID}/publish`]),
    );
    expect(await screen.findByRole('button', { name: 'Gỡ xuất bản' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Lưu' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Xuất bản' })).not.toBeInTheDocument();
    clean();
  });

  it('publishes a clean draft without a PATCH', async () => {
    const log = servePost();
    const user = userEvent.setup();
    renderEditor();
    await loaded();
    await user.click(button('Xuất bản'));
    expect(await screen.findByText('Đã xuất bản bài viết')).toBeInTheDocument();
    expect(log.patches).toEqual([]);
    expect(log.publishes).toEqual([{ version: 1 }]);
  });

  it('PATCH saved, publish POST_INVALID: errors shown, clean at the new version, next click only publishes', async () => {
    let publishFails = true;
    const log = servePost(postDetail(1), {
      publish: () =>
        publishFails
          ? problem(422, 'POST_INVALID', {
              errors: [
                { path: 'title', message: 'Cần tiêu đề dài hơn.' },
                { path: 'content.blocks.2.data.file', message: 'Ảnh không còn trong thư viện.' },
                { path: 'other.thing', message: 'Lỗi khác.' },
              ],
            })
          : undefined,
    });
    const user = userEvent.setup();
    renderEditor();
    await loaded();
    await user.type(titleField(), ' mới');
    await user.click(button('Xuất bản'));
    const box = await screen.findByRole('alert', { name: 'Bài chưa xuất bản được' });
    expect(within(box).getByText('Khối 3: Ảnh không còn trong thư viện.')).toBeInTheDocument();
    expect(fake.focused).toEqual(['b3']);
    expect(titleField()).toHaveAccessibleDescription('Cần tiêu đề dài hơn.');
    const dialog = await screen.findByRole('dialog', { name: 'Bài chưa xuất bản được' });
    expect(within(dialog).getByText('Lỗi khác.')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Đóng' }));
    clean();
    expect(log.patches).toHaveLength(1);

    publishFails = false;
    await user.click(button('Xuất bản'));
    expect(await screen.findByText('Đã xuất bản bài viết')).toBeInTheDocument();
    expect(log.patches).toHaveLength(1);
    expect(log.publishes).toEqual([{ version: 2 }, { version: 2 }]);
    expect(screen.queryByRole('alert', { name: 'Bài chưa xuất bản được' })).not.toBeInTheDocument();
  });

  it('a publish conflict opens the conflict dialog and sends nothing again', async () => {
    const log = servePost(postDetail(1), { publish: () => problem(409, 'VERSION_CONFLICT') });
    const user = userEvent.setup();
    renderEditor(`/posts/${ID}`, ['*'], createQueryClient());
    await loaded();
    await user.click(button('Xuất bản'));
    expect(
      await screen.findByRole('dialog', { name: 'Dữ liệu đã thay đổi ở nơi khác' }),
    ).toBeInTheDocument();
    await new Promise((r) => setTimeout(r, 50));
    expect(log.publishes).toHaveLength(1);
    expect(log.patches).toHaveLength(0);
  });

  it('PATCH saved, publish VERSION_CONFLICT: clean at the PATCH version, dialog, nothing resent', async () => {
    const log = servePost(postDetail(1), { publish: () => problem(409, 'VERSION_CONFLICT') });
    const user = userEvent.setup();
    renderEditor(`/posts/${ID}`, ['*'], createQueryClient());
    await loaded();
    await user.type(titleField(), ' mới');
    await user.click(button('Xuất bản'));
    expect(
      await screen.findByRole('dialog', { name: 'Dữ liệu đã thay đổi ở nơi khác' }),
    ).toBeInTheDocument();
    await new Promise((r) => setTimeout(r, 50));
    expect(log.patches).toEqual([{ version: 1, title: 'Bài viết số 1 mới' }]);
    expect(log.publishes).toEqual([{ version: 2 }]);
    clean();
    expect(titleField()).toHaveValue('Bài viết số 1 mới');
    expect(screen.getByText(/^Đã lưu · \d\d:\d\d$/)).toBeInTheDocument();
  });

  it('gates the image sources on the media permissions, with a tooltip', async () => {
    servePost();
    const base = ['post.read', 'post.create', 'post.update', 'category.read'];
    const cases = [
      { perms: ['media.read', 'media.update'], upload: false, pick: true },
      { perms: ['media.read', 'media.upload'], upload: false, pick: true },
      { perms: ['media.upload', 'media.update'], upload: true, pick: false },
      { perms: ['media.read', 'media.upload', 'media.update'], upload: true, pick: true },
    ];
    for (const { perms, upload, pick } of cases) {
      const { unmount } = renderEditor('/posts/new', [...base, ...perms]);
      expect(await screen.findByText('Bài mới')).toBeInTheDocument();
      const local = button('Tải ảnh từ máy');
      const library = button('Chọn từ thư viện');
      if (upload) {
        expect(local).toBeEnabled();
        expect(local).not.toHaveAttribute('title');
      } else {
        expect(local).toBeDisabled();
        expect(local).toHaveAttribute('title', 'Bạn không có quyền tải ảnh lên');
      }
      if (pick) {
        expect(library).toBeEnabled();
        expect(library).not.toHaveAttribute('title');
      } else {
        expect(library).toBeDisabled();
        expect(library).toHaveAttribute('title', 'Bạn không có quyền xem thư viện ảnh');
      }
      const editor = screen.getByTestId('block-editor');
      expect(editor).toHaveAttribute('data-can-upload', String(upload));
      expect(editor).toHaveAttribute('data-can-pick', String(pick));
      unmount();
    }
  });

  it('a published post shows Lưu and Gỡ xuất bản; Lưu only PATCHes', async () => {
    const log = servePost(
      postDetail(1, { status: 'published', publishedAt: '2026-11-20T03:00:00.000Z' }),
    );
    const user = userEvent.setup();
    renderEditor();
    await loaded();
    expect(screen.queryByRole('button', { name: 'Lưu nháp' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Xuất bản' })).not.toBeInTheDocument();
    expect(button('Gỡ xuất bản')).toBeEnabled();
    await user.type(titleField(), ' mới');
    await user.click(button('Lưu'));
    expect(await screen.findByText('Đã lưu bài viết')).toBeInTheDocument();
    expect(log.patches).toEqual([{ version: 1, title: 'Bài viết số 1 mới' }]);
    expect(log.publishes).toEqual([]);
  });

  it('unpublishes after confirming', async () => {
    const log = servePost(
      postDetail(1, { status: 'published', publishedAt: '2026-11-20T03:00:00.000Z' }),
    );
    const user = userEvent.setup();
    renderEditor();
    await loaded();
    await user.click(button('Gỡ xuất bản'));
    const dialog = await screen.findByRole('dialog', { name: 'Gỡ bài Bài viết số 1?' });
    expect(
      within(dialog).getByText('Bài sẽ không còn hiện trên website. Bạn có thể xuất bản lại sau.'),
    ).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Gỡ xuất bản' }));
    expect(await screen.findByText('Đã gỡ bài viết')).toBeInTheDocument();
    expect(log.unpublishes).toEqual([{ version: 1 }]);
    expect(await screen.findByRole('button', { name: 'Xuất bản' })).toBeInTheDocument();
    clean();
  });

  it('deletes after confirming and goes back to the list', async () => {
    const log = servePost();
    const user = userEvent.setup();
    const { router } = renderEditor();
    await loaded();
    await user.click(button('Thao tác khác'));
    await user.click(screen.getByRole('menuitem', { name: 'Xoá bài' }));
    const dialog = await screen.findByRole('dialog', { name: 'Xoá bài Bài viết số 1?' });
    expect(
      within(dialog).getByText('Bài và lịch sử đường dẫn bị xoá hẳn, không lấy lại được.'),
    ).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Xoá' }));
    expect(await screen.findByRole('heading', { name: 'Danh sách bài' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/posts');
    expect(log.deletes).toEqual(['?version=1']);
    expect(await screen.findByText('Đã xoá bài viết')).toBeInTheDocument();
  });

  it('disables what the permissions do not allow, with a tooltip', async () => {
    servePost();
    const user = userEvent.setup();
    renderEditor(`/posts/${ID}`, ['post.read', 'post.update', 'category.read', 'media.read']);
    await loaded();
    await user.type(titleField(), ' mới');
    expect(button('Xuất bản')).toBeDisabled();
    expect(button('Xuất bản')).toHaveAttribute('title', 'Bạn không có quyền xuất bản bài');
    expect(button('Lưu nháp')).toBeEnabled();
    await user.click(button('Thao tác khác'));
    const remove = screen.getByRole('menuitem', { name: 'Xoá bài' });
    expect(remove).toBeDisabled();
    expect(remove).toHaveAttribute('title', 'Bạn không có quyền xoá bài');
  });

  it('disables saving without post.update', async () => {
    servePost();
    renderEditor(`/posts/${ID}`, ['post.read', 'post.publish', 'category.read']);
    await loaded();
    expect(button('Lưu nháp')).toBeDisabled();
    expect(button('Lưu nháp')).toHaveAttribute('title', 'Bạn không có quyền sửa bài');
  });

  describe('images from the computer', () => {
    type Upload = { name: string; folderId: string };

    function serveMedia({ failSecond = false }: { failSecond?: boolean } = {}) {
      const folders: Body[] = [];
      const uploads: Upload[] = [];
      const state = {
        failSecond,
        failAll: false,
        n: 0,
        release: null as (() => void) | null,
        hold: false,
      };
      let list: { id: string; parentId: string | null; name: string; depth: number }[] = [
        { id: 'f-root', parentId: null, name: 'Bài viết', depth: 1 },
      ];
      server.use(
        mock.get(`${BASE}/media/folders`, () =>
          HttpResponse.json({
            items: list.map((f) => ({ ...f, mediaCount: 0, version: 1 })),
          }),
        ),
        mock.post(`${BASE}/media/folders`, async ({ request }) => {
          const body = (await request.json()) as { name: string; parentId?: string };
          folders.push(body);
          const made = {
            id: body.name === 'Ảnh bìa' ? 'f-cover' : 'f-post',
            parentId: body.parentId ?? null,
            name: body.name,
            depth: 2,
          };
          list = [...list, made];
          return HttpResponse.json({ ...made, mediaCount: 0, version: 1 }, { status: 201 });
        }),
        mock.post(`${BASE}/media`, async ({ request }) => {
          const form = await request.formData();
          const file = form.get('file') as File;
          const folderId = form.get('folderId') as string;
          uploads.push({ name: file.name, folderId });
          if (state.hold) {
            await new Promise<void>((r) => {
              state.release = r;
            });
          }
          if (state.failAll || (state.failSecond && uploads.length === 2)) {
            return problem(413, 'MEDIA_TOO_LARGE');
          }
          state.n += 1;
          const id = `00000000-0000-4000-8000-0000000000${String(state.n).padStart(2, '0')}`;
          return HttpResponse.json(
            {
              id,
              folderId,
              name: file.name,
              alt: '',
              format: 'png',
              width: 100,
              height: 50,
              bytes: 1,
              url: `https://cdn.lapbee.test/${file.name}`,
              thumbUrl: `https://cdn.lapbee.test/t-${file.name}`,
              uploadedBy: null,
              createdAt: '2026-12-01T00:00:00Z',
              updatedAt: '2026-12-01T00:00:00Z',
              version: 1,
            },
            { status: 201 },
          );
        }),
      );
      return { folders, uploads, state };
    }

    async function pickCover(user: ReturnType<typeof userEvent.setup>, name = 'bia.png') {
      const input = screen.getByLabelText('Tải ảnh từ máy', { selector: 'input' });
      await user.upload(input, new File(['x'], name, { type: 'image/png' }));
      // The cover goes through the image editor (16:9) first.
      await user.click(screen.getByRole('button', { name: 'Dùng ảnh này' }));
    }

    function mediaIds(doc: unknown): string[] {
      return (doc as EditorDoc).blocks
        .filter((b): b is Extract<Block, { type: 'image' }> => b.type === 'image')
        .map((b) => b.data.file.mediaId);
    }

    it('uploads into the post folders, then creates the post with the real media', async () => {
      const log = servePost();
      const media = serveMedia();
      media.state.hold = true;
      const user = userEvent.setup();
      const { router } = renderEditor('/posts/new');
      expect(await screen.findByText('Bài mới')).toBeInTheDocument();
      await user.type(titleField(), 'Cách vệ sinh');
      await user.click(button('Thêm ảnh từ máy (giả)'));
      await user.click(button('Thêm ảnh từ máy (giả)'));
      await pickCover(user);
      await user.click(button('Lưu nháp'));
      expect(await screen.findByText('Đang tải ảnh 1/3')).toBeInTheDocument();
      expect(button('Xuất bản')).toBeDisabled();
      media.state.hold = false;
      media.state.release?.();
      await waitFor(() => {
        expect(router.state.location.pathname).toBe(`/posts/${NEW_ID}`);
      });
      expect(media.folders).toEqual([
        { name: 'cach-ve-sinh', parentId: 'f-root' },
        { name: 'Ảnh bìa', parentId: 'f-post' },
      ]);
      expect(media.uploads.map((u) => u.folderId)).toEqual(['f-post', 'f-post', 'f-cover']);
      expect(media.uploads.map((u) => u.name)).toEqual([
        expect.stringMatching(/^anh-\d+\.png$/) as unknown,
        expect.stringMatching(/^anh-\d+\.png$/) as unknown,
        'bia.png',
      ]);
      expect(log.creates).toHaveLength(1);
      const body = log.creates[0] ?? {};
      expect(mediaIds(body.content)).toEqual([
        '00000000-0000-4000-8000-000000000001',
        '00000000-0000-4000-8000-000000000002',
      ]);
      expect(body.coverMediaId).toBe('00000000-0000-4000-8000-000000000003');
      // Two content images, the image editor's own preview (3) and the cover: all revoked.
      expect(revoked.sort()).toEqual([
        'blob:preview-1',
        'blob:preview-2',
        'blob:preview-3',
        'blob:preview-4',
      ]);
      await loaded('Cách vệ sinh');
      clean();
    });

    it('uploads a cover into the folder chosen in the image editor', async () => {
      const log = servePost();
      const media = serveMedia();
      const user = userEvent.setup();
      const { router } = renderEditor('/posts/new');
      expect(await screen.findByText('Bài mới')).toBeInTheDocument();
      await user.type(titleField(), 'Cách vệ sinh');
      await user.click(button('Thêm ảnh từ máy (giả)'));
      const input = screen.getByLabelText('Tải ảnh từ máy', { selector: 'input' });
      await user.upload(input, new File(['x'], 'bia.png', { type: 'image/png' }));
      const editor = screen.getByRole('dialog', { name: 'Chỉnh ảnh' });
      expect(
        within(editor).getByText('Lưu vào: Bài viết / cach-ve-sinh / Ảnh bìa (mặc định)'),
      ).toBeInTheDocument();
      await user.click(within(editor).getByRole('button', { name: 'Đổi thư mục' }));
      const chooser = await screen.findByRole('dialog', { name: 'Chọn thư mục lưu' });
      await user.click(await within(chooser).findByRole('radio', { name: /^Bài viết/ }));
      await user.click(within(chooser).getByRole('button', { name: 'Chọn' }));
      await user.click(within(editor).getByRole('button', { name: 'Dùng ảnh này' }));
      await user.click(button('Lưu nháp'));
      await waitFor(() => {
        expect(router.state.location.pathname).toBe(`/posts/${NEW_ID}`);
      });
      // Only the content image needs the post's folder; no Ảnh bìa folder is made.
      expect(media.folders).toEqual([{ name: 'cach-ve-sinh', parentId: 'f-root' }]);
      expect(media.uploads.map((u) => [u.name, u.folderId])).toEqual([
        [expect.stringMatching(/^anh-\d+\.png$/) as unknown, 'f-post'],
        ['bia.png', 'f-root'],
      ]);
      expect(log.creates).toHaveLength(1);
      await loaded('Cách vệ sinh');
      clean();
    });

    it('stops on a failed upload, names the image, and uploads only the rest next time', async () => {
      const log = servePost();
      const media = serveMedia({ failSecond: true });
      const user = userEvent.setup();
      renderEditor();
      await loaded();
      await user.click(button('Thêm ảnh từ máy (giả)'));
      await user.click(button('Thêm ảnh từ máy (giả)'));
      await pickCover(user);
      await user.click(button('Lưu nháp'));
      const box = await screen.findByRole('alert', { name: 'Bài chưa lưu được' });
      // Blocks b1, b2, b3, then the two local images: the second is block 5.
      expect(within(box).getByText('Khối 5: Ảnh vượt quá 10 MB.')).toBeInTheDocument();
      expect(fake.focused).toEqual(['img4']);
      expect(log.patches).toEqual([]);
      expect(media.uploads).toHaveLength(2);

      media.state.failSecond = false;
      await user.click(button('Lưu nháp'));
      expect(await screen.findByText('Đã lưu bản nháp')).toBeInTheDocument();
      expect(media.uploads.map((u) => u.name)).toEqual([
        media.uploads[0]?.name,
        media.uploads[1]?.name,
        media.uploads[1]?.name,
        'bia.png',
      ]);
      expect(log.patches).toHaveLength(1);
      expect(mediaIds(log.patches[0]?.content)).toEqual([
        '00000000-0000-4000-a000-0000000000b3',
        '00000000-0000-4000-8000-000000000001',
        '00000000-0000-4000-8000-000000000002',
      ]);
      expect(log.patches[0]?.coverMediaId).toBe('00000000-0000-4000-8000-000000000003');
      expect(screen.queryByRole('alert', { name: 'Bài chưa lưu được' })).not.toBeInTheDocument();
      clean();
    });

    it('asks for a title first when there is no slug for the folder', async () => {
      const log = servePost();
      serveMedia();
      const user = userEvent.setup();
      renderEditor('/posts/new');
      expect(await screen.findByText('Bài mới')).toBeInTheDocument();
      await user.click(button('Thêm ảnh từ máy (giả)'));
      const before = log.requests.length;
      await user.click(button('Lưu nháp'));
      expect(
        await screen.findByText('Nhập tiêu đề trước khi lưu ảnh tải từ máy.'),
      ).toBeInTheDocument();
      expect(titleField()).toHaveAccessibleDescription(
        'Nhập tiêu đề trước khi lưu ảnh tải từ máy.',
      );
      expect(log.requests.slice(before)).toEqual([]);
    });

    it('cuts a long slug to a folder name of at most 100 characters, at a word', async () => {
      servePost();
      const media = serveMedia();
      const user = userEvent.setup();
      renderEditor('/posts/new');
      expect(await screen.findByText('Bài mới')).toBeInTheDocument();
      await user.type(
        titleField(),
        'Cách vệ sinh laptop đúng cách tại nhà cho người mới bắt đầu với những dụng cụ đơn giản và rẻ nhất hiện nay',
      );
      await user.click(button('Thêm ảnh từ máy (giả)'));
      await user.click(button('Lưu nháp'));
      expect(await screen.findByText('Đã lưu bản nháp')).toBeInTheDocument();
      const name =
        'cach-ve-sinh-laptop-dung-cach-tai-nha-cho-nguoi-moi-bat-dau-voi-nhung-dung-cu-don-gian-va-re-nhat';
      expect(media.folders).toEqual([{ name, parentId: 'f-root' }]);
      expect(name.length).toBeLessThanOrEqual(100);
    });

    it('a local image whose file is gone is named on its block, nothing is sent', async () => {
      const log = servePost();
      serveMedia();
      const user = userEvent.setup();
      renderEditor();
      await loaded();
      await user.click(button('Thêm ảnh mất tệp (giả)'));
      const before = log.requests.length;
      await user.click(button('Lưu nháp'));
      const box = await screen.findByRole('alert', { name: 'Bài chưa lưu được' });
      expect(within(box).getByText('Khối 4: Ảnh không còn, hãy chọn lại.')).toBeInTheDocument();
      expect(fake.focused).toEqual(['lost3']);
      expect(log.requests.slice(before)).toEqual([]);
      expect(button('Lưu nháp')).toBeEnabled();
    });

    it('a failed upload of an image no longer in the post is shown without a block number', async () => {
      const log = servePost();
      const media = serveMedia();
      media.state.hold = true;
      media.state.failAll = true;
      const user = userEvent.setup();
      renderEditor();
      await loaded();
      await user.click(button('Thêm ảnh từ máy (giả)'));
      await user.click(button('Lưu nháp'));
      expect(await screen.findByText('Đang tải ảnh 1/1')).toBeInTheDocument();
      await user.click(button('Bỏ khối cuối (giả)'));
      media.state.release?.();
      expect(await screen.findByText('Ảnh vượt quá 10 MB.')).toBeInTheDocument();
      expect(screen.queryByText(/Khối/)).not.toBeInTheDocument();
      expect(log.patches).toEqual([]);
    });

    it('keeps the page while a save runs: navigation is held with a toast, no dialog', async () => {
      servePost();
      const media = serveMedia();
      media.state.hold = true;
      const user = userEvent.setup();
      const { router } = renderEditor();
      await loaded();
      await user.click(button('Thêm ảnh từ máy (giả)'));
      await user.click(button('Lưu nháp'));
      expect(await screen.findByText('Đang tải ảnh 1/1')).toBeInTheDocument();
      await user.click(screen.getByRole('link', { name: 'Bài đăng' }));
      expect(await screen.findByText('Đang lưu bài, vui lòng đợi.')).toBeInTheDocument();
      expect(
        screen.queryByRole('dialog', { name: 'Bỏ thay đổi chưa lưu?' }),
      ).not.toBeInTheDocument();
      expect(router.state.location.pathname).toBe(`/posts/${ID}`);
      media.state.hold = false;
      media.state.release?.();
      expect(await screen.findByText('Đã lưu bản nháp')).toBeInTheDocument();
      await user.click(screen.getByRole('link', { name: 'Bài đăng' }));
      expect(await screen.findByRole('heading', { name: 'Danh sách bài' })).toBeInTheDocument();
    });

    it.each([
      { status: 'draft' as const, writes: ['Lưu nháp', 'Xuất bản'], done: 'Đã lưu bản nháp' },
      { status: 'published' as const, writes: ['Lưu', 'Gỡ xuất bản'], done: 'Đã lưu bài viết' },
    ])(
      'disables every write control while uploading ($status)',
      async ({ status, writes, done }) => {
        servePost(
          postDetail(1, {
            status,
            ...(status === 'published' ? { publishedAt: '2026-11-20T03:00:00.000Z' } : {}),
          }),
        );
        const media = serveMedia();
        media.state.hold = true;
        const user = userEvent.setup();
        renderEditor();
        await loaded();
        await user.click(button('Thêm ảnh từ máy (giả)'));
        await user.click(button(writes[0] ?? ''));
        expect(await screen.findByText('Đang tải ảnh 1/1')).toBeInTheDocument();
        for (const name of [...writes, 'Thao tác khác', 'Đổi ảnh', 'Bỏ ảnh']) {
          expect(button(name)).toBeDisabled();
        }
        expect(screen.getByLabelText('Tải ảnh từ máy', { selector: 'input' })).toBeDisabled();
        media.state.hold = false;
        media.state.release?.();
        expect(await screen.findByText(done)).toBeInTheDocument();
        expect(button('Thao tác khác')).toBeEnabled();
      },
    );

    it('publishes with an image from the computer: upload, PATCH, then publish', async () => {
      const log = servePost();
      serveMedia();
      const user = userEvent.setup();
      renderEditor();
      await loaded();
      await user.click(button('Thêm ảnh từ máy (giả)'));
      await user.click(button('Xuất bản'));
      expect(await screen.findByText('Đã xuất bản bài viết')).toBeInTheDocument();
      const writes = log.requests.filter((r) => !r.startsWith('GET'));
      expect(writes).toEqual([
        'POST /media/folders',
        'POST /media',
        `PATCH /posts/${ID}`,
        `POST /posts/${ID}/publish`,
      ]);
      expect(log.publishes).toEqual([{ version: 2 }]);
      clean();
    });
  });
});
