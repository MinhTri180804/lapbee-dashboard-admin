import { describe, expect, it } from 'vitest';
import { postFolderLabel } from './use-save-post';

describe('postFolderLabel', () => {
  it('names the post folder, and its cover folder', () => {
    expect(postFolderLabel('cach-ve-sinh')).toBe('Bài viết / cach-ve-sinh');
    expect(postFolderLabel('cach-ve-sinh', true)).toBe('Bài viết / cach-ve-sinh / Ảnh bìa');
  });

  it('says the folder is made on save while the post has no slug', () => {
    expect(postFolderLabel('')).toBe('Thư mục của bài (tạo khi lưu)');
    expect(postFolderLabel(' ', true)).toBe('Thư mục của bài / Ảnh bìa (tạo khi lưu)');
  });
});
