import { describe, expect, it } from 'vitest';
import { lastPage, rangeLabel } from './pagination';

describe('lastPage', () => {
  it('is at least 1 and rounds up', () => {
    expect(lastPage(0, 20)).toBe(1);
    expect(lastPage(20, 20)).toBe(1);
    expect(lastPage(21, 20)).toBe(2);
    expect(lastPage(45, 8)).toBe(6);
  });
});

describe('rangeLabel', () => {
  it('shows the range on the page', () => {
    expect(rangeLabel(2, 45, 20, 'mục')).toBe('Hiển thị 21–40 trên 45 mục');
    expect(rangeLabel(3, 45, 20, 'mục')).toBe('Hiển thị 41–45 trên 45 mục');
    expect(rangeLabel(2, 20, 8, 'bài')).toBe('Hiển thị 9–16 trên 20 bài');
  });

  it('shows only the count when nothing matches or past the last page', () => {
    expect(rangeLabel(1, 0, 8, 'bài')).toBe('0 bài');
    expect(rangeLabel(9, 45, 20, 'mục')).toBe('45 mục');
  });
});
