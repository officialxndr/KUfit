import { beforeEach, expect, jest, test } from '@jest/globals';

jest.mock('../../../modules/hale-apple-ai', () => ({ __esModule: true, default: { status: jest.fn(), readLines: jest.fn(), ask: jest.fn() } }));
jest.mock('@/lib/imagePrep', () => ({ prepareVisionImage: async (u: string) => u }));
jest.mock('@/lib/nutritionOcr', () => ({ recognizeNutritionLabel: async () => ({ calories: 1 }) }));
jest.mock('@/lib/llm/modelManager', () => ({ isModelReady: () => false, modelPaths: () => null }));
jest.mock('@/lib/llm/gemma', () => ({ describeImageJson: async () => '{}' }));
jest.mock('@/lib/llm/remoteConsent', () => ({ ensureRemoteAiConsent: async () => false }));
jest.mock('expo-file-system/legacy', () => ({}));

import AppleAi from '../../../modules/hale-apple-ai';
import { toRows } from '@/lib/llm/appleAi';
import { labelAddsUp, scanLabel } from '@/lib/nutritionVision';
import { estimateMeal } from '@/lib/mealVision';

const mockAi = AppleAi as any;
const cfg = { provider: 'apple' as const, modelId: null, thinking: false };
const line = (text: string, x: number, y: number, h = 0.03) => ({ text, x, y, w: 0.2, h });
const LABEL = [line('230', 0.7, 0.21), line('Calories', 0.1, 0.2), line('Protein', 0.1, 0.5), line('3g', 0.4, 0.505)];
const status = (state: string, photos = false) => mockAi.status.mockReturnValue({ state, photos });

beforeEach(() => {
  jest.clearAllMocks();
  mockAi.readLines.mockResolvedValue(LABEL);
  mockAi.ask.mockResolvedValue('{"calories":230,"protein":3}');
});

test('puts printed lines back in their rows', () => {
  expect(toRows(LABEL)).toBe('Calories  230\nProtein  3g');
  expect(toRows([])).toBe('');
});

test('without photo support only the text is sent', async () => {
  status('ready');
  const res = await scanLabel('file:///a.jpg', cfg);
  expect(res).toEqual({ parsed: { calories: 230, protein: 3 }, usedAi: true });
  expect(mockAi.ask).toHaveBeenCalledTimes(1);
  expect(mockAi.ask.mock.calls[0][1]).toContain('Protein  3g');
  expect(mockAi.ask.mock.calls[0][2]).toBeNull();
});

test('with photo support the photo goes too, and text alone is the second try', async () => {
  status('ready', true);
  mockAi.ask.mockRejectedValueOnce(new Error('no'));
  const res = await scanLabel('file:///a.jpg', cfg);
  expect(res.usedAi).toBe(true);
  expect(mockAi.ask.mock.calls.map((c: any[]) => c[2])).toEqual(['file:///a.jpg', null]);
});

test('a failure falls back to the basic reader and says why', async () => {
  status('ready');
  mockAi.ask.mockRejectedValue(new Error('busy'));
  expect(await scanLabel('file:///a.jpg', cfg)).toEqual({ parsed: { calories: 1 }, usedAi: false, aiError: 'busy' });
});

test('switched off on the iPhone means the basic reader, without asking', async () => {
  status('off');
  expect((await scanLabel('file:///a.jpg', cfg)).usedAi).toBe(false);
  expect(mockAi.ask).not.toHaveBeenCalled();
});

test('meals need a model that can see', async () => {
  status('ready', false);
  expect((await estimateMeal('file:///a.jpg', cfg)).estimate).toBeNull();
  status('ready', true);
  mockAi.ask.mockResolvedValue('{"name":"Pasta","calories":620,"protein":20,"carbs":90,"fat":18}');
  expect((await estimateMeal('file:///a.jpg', cfg)).estimate).toEqual({ name: 'Pasta', calories: 620, protein: 20, carbs: 90, fat: 18 });
});

test('spots calories that cannot match the macros', () => {
  expect(labelAddsUp({ calories: 230, protein: 3, carbs: 37, fat: 8, fiber: 4 })).toBe(true);
  expect(labelAddsUp({ calories: 230, protein: 3, carbs: 37, fat: 80 })).toBe(false);
  expect(labelAddsUp({ calories: 5, protein: 0, carbs: 0, fat: 0 })).toBe(true);
  expect(labelAddsUp({ calories: 200, protein: 1 })).toBe(true);
});
