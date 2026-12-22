import { describe, expect, it } from '@jest/globals';
import { nextWeight, platesFor, warmupSets } from '../plates';
import { alternativesFor } from '../alternatives';
import type { Exercise } from '@/types';

describe('platesFor', () => {
  it('loads common weights', () => {
    expect(platesFor(225, 45, 'IMPERIAL').perSide).toEqual([45, 45]);
    expect(platesFor(185, 45, 'IMPERIAL').perSide).toEqual([45, 25]);
    expect(platesFor(100, 20, 'METRIC').perSide).toEqual([25, 15]);
    expect(platesFor(62.5, 20, 'METRIC').perSide).toEqual([20, 1.25]);
  });
  it('never goes over, and says what is missing', () => {
    expect(platesFor(187, 45, 'IMPERIAL')).toEqual({ perSide: [45, 25], total: 185, short: 2 });
    expect(platesFor(20, 45, 'IMPERIAL')).toEqual({ perSide: [], total: 45, short: 0 });
  });
});

describe('warmupSets', () => {
  it('ramps to the working weight', () => {
    expect(warmupSets(185, 45, 'IMPERIAL').map((s) => s.weight)).toEqual([45, 95, 130, 155]);
  });
  it('skips repeated and too-heavy steps on light days', () => {
    const s = warmupSets(55, 45, 'IMPERIAL').map((x) => x.weight);
    expect(s).toEqual([45]);
    expect(warmupSets(45, 45, 'IMPERIAL')).toEqual([]);
    expect(warmupSets(0, 0, 'METRIC')).toEqual([]);
  });
  it('has no bar set for dumbbells', () => {
    expect(warmupSets(60, 0, 'IMPERIAL').map((s) => s.weight)).toEqual([30, 40, 50]);
  });
});

describe('nextWeight', () => {
  const sets = (w: number, ...reps: number[]) => reps.map((r) => ({ weight: w, reps: r }));
  it('adds a little only when every set hit the goal', () => {
    expect(nextWeight(sets(185, 8, 8, 8), 8, 'IMPERIAL', false)).toBe(190);
    expect(nextWeight(sets(225, 5, 5), 5, 'IMPERIAL', true)).toBe(235);
    expect(nextWeight(sets(60, 8, 9), 8, 'METRIC', false)).toBe(62.5);
    expect(nextWeight(sets(185, 8, 7), 8, 'IMPERIAL', false)).toBeNull();
  });
  it('stays quiet on one set, bodyweight or mixed weights', () => {
    expect(nextWeight(sets(185, 8), 8, 'IMPERIAL', false)).toBeNull();
    expect(nextWeight(sets(0, 12, 12), 10, 'IMPERIAL', false)).toBeNull();
    expect(nextWeight([{ weight: 100, reps: 8 }, { weight: 110, reps: 8 }], 8, 'IMPERIAL', false)).toBeNull();
  });
});

describe('alternativesFor', () => {
  const ex = (id: string, name: string, equipment: string, p = ['Pectorals'], s = ['Triceps', 'Shoulders']) =>
    ({ id, name, equipment, musclesPrimary: p, musclesSecondary: s, instructions: [], tips: [], isCustom: false }) as Exercise;
  const bench = ex('1', 'Barbell Bench Press', 'Barbell');
  const all = [
    bench, ex('2', 'Barbell Wide Bench Press', 'Barbell'), ex('3', 'Dumbbell Bench Press', 'Dumbbell'),
    ex('4', 'Machine Chest Press', 'Machine'), ex('5', 'Cable Fly', 'Cable', ['Pectorals'], []), ex('6', 'Barbell Curl', 'Barbell', ['Biceps'], []),
  ];
  it('keeps the muscle, spreads the equipment, and drops unrelated lifts', () => {
    const r = alternativesFor(bench, all).map((e) => e.id);
    expect(r[0]).toBe('3');
    expect(r).not.toContain('1');
    expect(r).not.toContain('6');
  });
  it('leaves out exercises already in the workout', () => {
    expect(alternativesFor(bench, all, 5, ['3']).map((e) => e.id)).not.toContain('3');
  });
});
