import { describe, expect, it } from '@jest/globals';
import { blockRows } from '../blockRows';

describe('blockRows', () => {
  it('spreads exercises evenly, four to a row at most', () => {
    const sizes = (n: number) => blockRows(Array.from({ length: n }, (_, i) => i)).map((r) => r.length);
    expect(sizes(0)).toEqual([]);
    expect(sizes(1)).toEqual([1]);
    expect(sizes(4)).toEqual([4]);
    expect(sizes(5)).toEqual([3, 2]);
    expect(sizes(9)).toEqual([3, 3, 3]);
    expect(sizes(10)).toEqual([4, 3, 3]);
  });
  it('keeps the order', () => expect(blockRows([1, 2, 3, 4, 5]).flat()).toEqual([1, 2, 3, 4, 5]));
});
