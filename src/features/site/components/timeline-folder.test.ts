import { describe, expect, it } from 'vitest';
import { timelineFolder } from './TimelineForm';

describe('timelineFolder', () => {
  it('puts photos in the year folder under Hành trình', () => {
    expect(timelineFolder(' 2012 ')).toEqual(['Hành trình', '2012']);
  });

  it('falls back to Hành trình without a valid year', () => {
    expect(timelineFolder('')).toEqual(['Hành trình']);
    expect(timelineFolder('99')).toEqual(['Hành trình']);
    expect(timelineFolder(undefined)).toEqual(['Hành trình']);
  });
});
