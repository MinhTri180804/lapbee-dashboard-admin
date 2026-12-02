import { renderHook } from '@testing-library/react';
import { http as mock, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { problem } from '@/test/msw/problem';
import { server } from '@/test/msw/server';
import { createTestQueryClient, createWrapper } from '@/test/render';
import { useMediaWriters } from './media-writers';
import { validateImageFile } from './validate-image-file';

const BASE = 'http://localhost/admin/v1';

function folder(id: string, name: string, parentId: string | null) {
  return { id, parentId, name, depth: parentId ? 2 : 1, mediaCount: 0, version: 1 };
}

function setup() {
  const qc = createTestQueryClient();
  const { result } = renderHook(() => useMediaWriters(), { wrapper: createWrapper(qc) });
  return { writers: result.current, qc };
}

describe('ensureFolderPath', () => {
  it('creates only the missing child under the existing parent', async () => {
    const posts: unknown[] = [];
    server.use(
      mock.get(`${BASE}/media/folders`, () =>
        HttpResponse.json({ items: [folder('p1', 'Bài viết', null)] }),
      ),
      mock.post(`${BASE}/media/folders`, async ({ request }) => {
        const body = await request.json();
        posts.push(body);
        return HttpResponse.json(folder('c1', 'cach-ve-sinh', 'p1'), { status: 201 });
      }),
    );
    const { writers } = setup();
    expect(await writers.ensureFolderPath(['Bài viết', 'cach-ve-sinh'])).toBe('c1');
    expect(posts).toEqual([{ name: 'cach-ve-sinh', parentId: 'p1' }]);
  });

  it('does not POST when the whole path exists (trim, case-insensitive)', async () => {
    let posted = false;
    server.use(
      mock.get(`${BASE}/media/folders`, () =>
        HttpResponse.json({
          items: [folder('p1', 'Bài viết', null), folder('c1', 'Cach-Ve-Sinh', 'p1')],
        }),
      ),
      mock.post(`${BASE}/media/folders`, () => {
        posted = true;
        return HttpResponse.json({}, { status: 201 });
      }),
    );
    const { writers } = setup();
    expect(await writers.ensureFolderPath([' bài viết ', 'cach-ve-sinh'])).toBe('c1');
    expect(posted).toBe(false);
  });

  it('reloads and reuses the folder on FOLDER_NAME_TAKEN', async () => {
    let lists = 0;
    server.use(
      mock.get(`${BASE}/media/folders`, () => {
        lists += 1;
        return HttpResponse.json({
          items: lists === 1 ? [] : [folder('p1', 'Bài viết', null)],
        });
      }),
      mock.post(`${BASE}/media/folders`, () => problem(409, 'FOLDER_NAME_TAKEN')),
    );
    const { writers } = setup();
    expect(await writers.ensureFolderPath(['Bài viết'])).toBe('p1');
    expect(lists).toBe(2);
  });

  it('matches an existing folder the way the backend keys names (no accents, đ → d)', async () => {
    let posted = false;
    server.use(
      mock.get(`${BASE}/media/folders`, () =>
        HttpResponse.json({
          items: [folder('p1', 'Bai viet', null), folder('c1', 'Do  Dung', 'p1')],
        }),
      ),
      mock.post(`${BASE}/media/folders`, () => {
        posted = true;
        return HttpResponse.json({}, { status: 201 });
      }),
    );
    const { writers } = setup();
    expect(await writers.ensureFolderPath(['Bài viết', 'Đồ dùng'])).toBe('c1');
    expect(posted).toBe(false);
  });

  it('reuses the existing folder on FOLDER_NAME_TAKEN for a later path segment', async () => {
    let lists = 0;
    const posts: unknown[] = [];
    server.use(
      mock.get(`${BASE}/media/folders`, () => {
        lists += 1;
        return HttpResponse.json({
          items:
            lists === 1
              ? [folder('p1', 'Bài viết', null)]
              : [folder('p1', 'Bài viết', null), folder('c1', 'cach-ve-sinh', 'p1')],
        });
      }),
      mock.post(`${BASE}/media/folders`, async ({ request }) => {
        posts.push(await request.json());
        return problem(409, 'FOLDER_NAME_TAKEN');
      }),
    );
    const { writers } = setup();
    expect(await writers.ensureFolderPath(['Bài viết', 'cach-ve-sinh'])).toBe('c1');
    expect(posts).toEqual([{ name: 'cach-ve-sinh', parentId: 'p1' }]);
    expect(lists).toBe(2);
  });

  it('rethrows FOLDER_NAME_TAKEN when the reload still has no match', async () => {
    server.use(
      mock.get(`${BASE}/media/folders`, () => HttpResponse.json({ items: [] })),
      mock.post(`${BASE}/media/folders`, () => problem(409, 'FOLDER_NAME_TAKEN')),
    );
    const { writers } = setup();
    await expect(writers.ensureFolderPath(['Bài viết'])).rejects.toMatchObject({
      code: 'FOLDER_NAME_TAKEN',
    });
  });
});

describe('uploadMediaFile', () => {
  it('posts the file with folderId and returns the media summary', async () => {
    let folderId: unknown;
    server.use(
      mock.post(`${BASE}/media`, async ({ request }) => {
        const form = await request.formData();
        folderId = form.get('folderId');
        return HttpResponse.json(
          {
            id: 'm1',
            url: 'https://cdn.lapbee.test/m1.jpg',
            width: 10,
            height: 20,
            name: 'a.jpg',
          },
          { status: 201 },
        );
      }),
    );
    const { writers } = setup();
    const res = await writers.uploadMediaFile(
      new File(['x'], 'a.jpg', { type: 'image/jpeg' }),
      'f1',
    );
    expect(folderId).toBe('f1');
    expect(res).toEqual({
      mediaId: 'm1',
      url: 'https://cdn.lapbee.test/m1.jpg',
      width: 10,
      height: 20,
    });
  });
});

describe('validateImageFile', () => {
  it('rejects files over 10 MB', () => {
    const big = new File(['x'], 'a.png', { type: 'image/png' });
    Object.defineProperty(big, 'size', { value: 11 * 1024 * 1024 });
    expect(validateImageFile(big)).toBe('Ảnh vượt quá 10 MB.');
  });
  it('rejects gif', () => {
    expect(validateImageFile(new File(['x'], 'a.gif', { type: 'image/gif' }))).toBe(
      'Chỉ nhận ảnh JPEG, PNG, WebP hoặc AVIF.',
    );
  });
  it('accepts a small webp', () => {
    expect(validateImageFile(new File(['x'], 'a.webp', { type: 'image/webp' }))).toBeNull();
  });
});
