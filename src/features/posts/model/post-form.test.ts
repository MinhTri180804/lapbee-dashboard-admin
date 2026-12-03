import { act, renderHook } from '@testing-library/react';
import { useForm } from 'react-hook-form';
import { describe, expect, it } from 'vitest';
import { useRebasingForm } from '@/shared/form/use-rebasing-form';
import { ProblemError } from '@/shared/api/errors';
import { postDetail } from '@/test/fixtures/posts';
import {
  diffPostForm,
  hasLocalImages,
  isPostFormDirty,
  POST_FORM_LEAVES,
  postErrorPaths,
  toPostForm,
  type PostForm,
} from './adapters';
import type { Block } from './blocks';
import { localImagesIn, localMediaId, replaceLocalImages, type LocalImage } from './local-images';

const base = (): PostForm => toPostForm(postDetail(1));

function localImage(key: string): LocalImage {
  return {
    key,
    file: new File(['x'], `${key}.png`, { type: 'image/png' }),
    previewUrl: `blob:http://localhost/${key}`,
  };
}

function localBlock(image: LocalImage, id = `blk-${image.key}`): Block {
  return {
    id,
    type: 'image',
    data: {
      file: { mediaId: localMediaId(image.key), url: image.previewUrl },
      caption: '',
      withBorder: false,
      stretched: false,
      withBackground: false,
    },
  };
}

describe('toPostForm', () => {
  it('maps the detail dto, cover as a media value with its full url', () => {
    const form = base();
    expect(form).toMatchObject({
      title: 'Bài viết số 1',
      slug: 'bai-viet-so-1',
      slugLocked: false,
      excerpt: '',
      categoryId: postDetail(1).categoryId,
      date: '2026-11-20',
      featured: false,
      alt: 'Ảnh bìa',
      kw: '',
      meta: '',
      noindex: false,
      cover: {
        kind: 'media',
        mediaId: '00000000-0000-4000-a000-0000000000c1',
        url: 'https://cdn.example/cover.jpg',
      },
    });
    expect(form.content.blocks.map((b) => b.type)).toEqual(['header', 'paragraph', 'image']);
    expect(form.content.time).toBe(1764000000000);
    expect(form.content.version).toBe('2.31.0');
  });

  it('has a null cover when the post has none', () => {
    expect(toPostForm(postDetail(1, { coverMediaId: null, cover: null })).cover).toBeNull();
  });

  it('keeps a cover that is gone from the library as missing, so it can be removed', () => {
    const gone = postDetail(1, { cover: null });
    expect(toPostForm(gone).cover).toEqual({
      kind: 'missing',
      mediaId: '00000000-0000-4000-a000-0000000000c1',
    });
  });
});

describe('diffPostForm', () => {
  it('is empty when nothing changed', () => {
    expect(diffPostForm(base(), base())).toEqual({});
  });

  it('returns only the changed fields', () => {
    const current = { ...base(), title: 'Mới', featured: true, categoryId: null };
    expect(diffPostForm(base(), current)).toEqual({
      title: 'Mới',
      featured: true,
      categoryId: null,
    });
  });

  it('ignores the doc time and version', () => {
    const initial = base();
    const current = {
      ...initial,
      content: { ...initial.content, time: 1, version: '2.99.0' },
    };
    expect(diffPostForm(initial, current)).toEqual({});
  });

  it('ignores the key order inside block data', () => {
    const initial = base();
    const current = {
      ...initial,
      content: {
        ...initial.content,
        blocks: [
          { data: { level: 2, text: 'Mở đầu' }, type: 'header', id: 'b1' } as Block,
          ...initial.content.blocks.slice(1),
        ],
      },
    };
    expect(diffPostForm(initial, current)).toEqual({});
  });

  it('sends the whole content when blocks move', () => {
    const initial = base();
    const [a, b, c] = initial.content.blocks;
    if (!a || !b || !c) throw new Error('fixture');
    const current = { ...initial, content: { ...initial.content, blocks: [b, a, c] } };
    expect(diffPostForm(initial, current)).toEqual({ content: current.content });
  });

  it('sends coverMediaId for a new library cover or a removed one', () => {
    const picked: PostForm = {
      ...base(),
      cover: { kind: 'media', mediaId: '00000000-0000-4000-a000-0000000000c2', url: 'u' },
    };
    expect(diffPostForm(base(), picked)).toEqual({
      coverMediaId: '00000000-0000-4000-a000-0000000000c2',
    });
    expect(diffPostForm(base(), { ...base(), cover: null })).toEqual({ coverMediaId: null });
  });

  it('keeps a missing cover unless it is removed', () => {
    const initial = toPostForm(postDetail(1, { cover: null }));
    expect(diffPostForm(initial, { ...initial, title: 'x' })).toEqual({ title: 'x' });
    expect(diffPostForm(initial, { ...initial, cover: null })).toEqual({ coverMediaId: null });
  });

  it('sends a typed slug without slugLocked (a typed slug locks)', () => {
    const initial = base();
    expect(diffPostForm(initial, { ...initial, slug: 'tu-go', slugLocked: true })).toEqual({
      slug: 'tu-go',
    });
  });

  it('never sends the auto slug of an unlocked post', () => {
    const initial = base();
    expect(
      diffPostForm(initial, { ...initial, slug: 'tu-tieu-de-moi', title: 'Tự tiêu đề mới' }),
    ).toEqual({ title: 'Tự tiêu đề mới' });
  });

  it('sends only slugLocked:false for "Tự tạo lại" after a typed slug', () => {
    const initial = { ...base(), slug: 'tu-go', slugLocked: true };
    expect(diffPostForm(initial, { ...initial, slug: 'bai-viet-so-1', slugLocked: false })).toEqual(
      { slugLocked: false },
    );
  });

  it('sends slugLocked:true when only the lock changes', () => {
    const initial = base();
    expect(diffPostForm(initial, { ...initial, slugLocked: true })).toEqual({ slugLocked: true });
  });

  it('throws while a cover from the computer is not uploaded', () => {
    const current: PostForm = { ...base(), cover: { kind: 'local', image: localImage('k1') } };
    expect(() => diffPostForm(base(), current)).toThrow(/local/i);
  });

  it('throws while an image block from the computer is not uploaded', () => {
    const initial = base();
    const current = {
      ...initial,
      content: {
        ...initial.content,
        blocks: [...initial.content.blocks, localBlock(localImage('k2'))],
      },
    };
    expect(() => diffPostForm(initial, current)).toThrow(/local/i);
  });
});

describe('isPostFormDirty', () => {
  it('is false for the same form and true for a change', () => {
    expect(isPostFormDirty(base(), base())).toBe(false);
    expect(isPostFormDirty(base(), { ...base(), kw: 'pin' })).toBe(true);
  });

  it('is true, without throwing, while a local image is waiting', () => {
    const current: PostForm = { ...base(), cover: { kind: 'local', image: localImage('k') } };
    expect(hasLocalImages(current)).toBe(true);
    expect(isPostFormDirty(base(), current)).toBe(true);
    expect(hasLocalImages(base())).toBe(false);
  });
});

describe('postErrorPaths', () => {
  it('splits field, block and other errors', () => {
    const error = new ProblemError({
      type: 'about:blank',
      title: 'Unprocessable Entity',
      status: 422,
      code: 'POST_INVALID',
      detail: 'x',
      errors: [
        { path: 'title', message: 'Tiêu đề không được để trống.' },
        { path: 'categoryId', message: 'Hãy chọn chuyên mục.' },
        { path: 'coverMediaId', message: 'Ảnh không tồn tại.' },
        { path: 'content.blocks.3.data.file', message: 'Ảnh không tồn tại.' },
        { path: 'content.blocks.0.data.text', message: 'Quá dài.' },
        { path: 'content', message: 'Nội dung không hợp lệ.' },
        { path: 'somethingElse', message: 'Lạ.' },
      ],
    });
    expect(postErrorPaths(error)).toEqual({
      fields: {
        title: 'Tiêu đề không được để trống.',
        categoryId: 'Hãy chọn chuyên mục.',
        coverMediaId: 'Ảnh không tồn tại.',
      },
      blocks: [
        { index: 3, message: 'Ảnh không tồn tại.' },
        { index: 0, message: 'Quá dài.' },
      ],
      other: ['Nội dung không hợp lệ.', 'Lạ.'],
    });
  });

  it('keeps the first message of a field', () => {
    const error = new ProblemError({
      type: 'about:blank',
      title: 'Bad Request',
      status: 400,
      code: 'VALIDATION_FAILED',
      detail: 'x',
      errors: [
        { path: 'slug', message: 'Một.' },
        { path: 'slug', message: 'Hai.' },
      ],
    });
    expect(postErrorPaths(error).fields).toEqual({ slug: 'Một.' });
  });
});

describe('localImagesIn', () => {
  it('finds the local images of image blocks and the cover', () => {
    const a = localImage('a');
    const b = localImage('b');
    const cover = localImage('c');
    const registry = new Map([a, b, cover].map((i) => [i.key, i]));
    const initial = base();
    const form: PostForm = {
      ...initial,
      cover: { kind: 'local', image: cover },
      content: {
        ...initial.content,
        blocks: [localBlock(b), ...initial.content.blocks, localBlock(a)],
      },
    };
    expect(localImagesIn(form, registry)).toEqual({ content: [b, a], cover });
  });

  it('finds nothing in a post of library images', () => {
    expect(localImagesIn(base(), new Map())).toEqual({ content: [], cover: null });
  });

  it('lists an image used by two blocks once', () => {
    const a = localImage('a');
    const initial = base();
    const form = {
      ...initial,
      content: { ...initial.content, blocks: [localBlock(a, 'x'), localBlock(a, 'y')] },
    };
    expect(localImagesIn(form, new Map([[a.key, a]])).content).toEqual([a]);
  });
});

describe('replaceLocalImages', () => {
  it('swaps local ids for the uploaded media and keeps library images', () => {
    const a = localImage('a');
    const b = localImage('b');
    const cover = localImage('c');
    const initial = base();
    const form: PostForm = {
      ...initial,
      cover: { kind: 'local', image: cover },
      content: {
        ...initial.content,
        blocks: [localBlock(a), ...initial.content.blocks, localBlock(b)],
      },
    };
    const uploaded = new Map([
      ['a', { mediaId: 'm-a', url: 'https://cdn.example/a.jpg', width: 10, height: 20 }],
      ['c', { mediaId: 'm-c', url: 'https://cdn.example/c.jpg', width: 30, height: 40 }],
    ]);
    const next = replaceLocalImages(form, uploaded);
    const [first, ...rest] = next.content.blocks;
    expect(first).toEqual({
      id: 'blk-a',
      type: 'image',
      data: {
        file: { mediaId: 'm-a', url: 'https://cdn.example/a.jpg', width: 10, height: 20 },
        caption: '',
        withBorder: false,
        stretched: false,
        withBackground: false,
      },
    });
    // The library image and the not yet uploaded `b` are untouched.
    expect(rest).toEqual([...initial.content.blocks, localBlock(b)]);
    expect(next.cover).toEqual({ kind: 'media', mediaId: 'm-c', url: 'https://cdn.example/c.jpg' });
    // Pure: the input form is unchanged.
    expect(form.cover).toEqual({ kind: 'local', image: cover });
  });

  it('makes a fully uploaded form diffable', () => {
    const a = localImage('a');
    const initial = base();
    const form = {
      ...initial,
      content: { ...initial.content, blocks: [localBlock(a)] },
    };
    const next = replaceLocalImages(
      form,
      new Map([['a', { mediaId: 'm-a', url: 'u', width: 1, height: 1 }]]),
    );
    expect(diffPostForm(initial, next)).toHaveProperty('content');
  });
});

describe('POST_FORM_LEAVES', () => {
  it('keeps a cover picked while a save ran, whole, when the save swapped the sent one', () => {
    const img1 = localImage('img1');
    const img2 = localImage('img2');
    const sent: PostForm = { ...base(), cover: { kind: 'local', image: img1 } };
    const { result } = renderHook(() => {
      const form = useForm<PostForm>({ defaultValues: structuredClone(sent) });
      const rebasing = useRebasingForm({ form, server: null, leaves: POST_FORM_LEAVES });
      return { form, ...rebasing };
    });
    act(() => {
      result.current.form.setValue('cover', { kind: 'local', image: img2 });
    });
    const stored: PostForm = {
      ...sent,
      cover: { kind: 'media', mediaId: 'm1', url: 'https://cdn.example/m1.jpg' },
    };
    act(() => {
      result.current.rebaseFromSent({ values: stored, version: 2 }, sent);
    });
    // By key and preview: jsdom's structuredClone drops the File (the page reads its registry).
    expect(result.current.form.getValues('cover')).toEqual({
      kind: 'local',
      image: { key: 'img2', file: expect.anything() as unknown, previewUrl: img2.previewUrl },
    });
  });
});
