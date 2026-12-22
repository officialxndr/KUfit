import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import AppleAi, { type AppleAiField, type PrintedLine } from '../../../modules/hale-apple-ai';

/**
 * Apple Intelligence: the model built into iPhone 15 Pro and newer. Nothing to download, works
 * offline, photos stay on the phone.
 *
 * Its memory is small (about 4,000 tokens for everything), so these prompts are far shorter than the
 * ones for the downloaded model. The label's text is read first and always sent, because the text
 * reader is better at digits; on iOS 27 the photo goes along, which settles what belongs to what.
 */

/** 'missing' = not an iPhone, or a build without the module. */
export type AppleAiState = 'ready' | 'off' | 'downloading' | 'unsupported' | 'missing';
export interface AppleAiStatus { state: AppleAiState; photos: boolean }

export function appleAiStatus(): AppleAiStatus {
  if (!AppleAi) return { state: 'missing', photos: false };
  try {
    return AppleAi.status() as AppleAiStatus;
  } catch {
    return { state: 'unsupported', photos: false };
  }
}

/** Follows the iPhone's setting: someone may leave to switch Apple Intelligence on and come back. */
export function useAppleAiStatus(): AppleAiStatus {
  const [status, setStatus] = useState(appleAiStatus);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') setStatus(appleAiStatus()); });
    return () => sub.remove();
  }, []);
  return status;
}

/** Why it can't be used right now, in words. Null when it can. */
export function appleAiProblem(state: AppleAiState): string | null {
  switch (state) {
    case 'ready': return null;
    case 'off': return 'Turn on Apple Intelligence in your iPhone’s settings first.';
    case 'downloading': return 'Your iPhone is still getting Apple Intelligence ready. Try again later.';
    default: return 'It needs an iPhone 15 Pro or newer with iOS 26.';
  }
}

const MAX_TEXT = 2400;

/** Pure: put printed lines back into the rows they were printed in, so "Protein" meets its "3g". */
export function toRows(lines: PrintedLine[]): string {
  const rows: { mid: number; h: number; parts: PrintedLine[] }[] = [];
  for (const line of [...lines].sort((a, b) => a.y + a.h / 2 - (b.y + b.h / 2))) {
    const mid = line.y + line.h / 2;
    const row = rows[rows.length - 1];
    if (row && Math.abs(mid - row.mid) < Math.min(row.h, line.h) * 0.6) row.parts.push(line);
    else rows.push({ mid, h: line.h, parts: [line] });
  }
  return rows
    .map((r) => r.parts.sort((a, b) => a.x - b.x).map((p) => p.text.trim()).join('  '))
    .join('\n')
    .slice(0, MAX_TEXT);
}

const LABEL_FIELDS: AppleAiField[] = [
  { name: 'servingSize', kind: 'number', about: 'Weight of one serving in grams, or ml for drinks. Not servings per container.' },
  { name: 'servingUnit', kind: 'text', about: 'g or ml' },
  { name: 'servingText', kind: 'text', about: 'One serving in words, like 2 cookies' },
  { name: 'calories', kind: 'number', about: 'kcal in one serving' },
  { name: 'fat', kind: 'number', about: 'Total fat, grams' },
  { name: 'saturatedFat', kind: 'number', about: 'Saturated fat, grams' },
  { name: 'sodium', kind: 'number', about: 'Sodium, milligrams' },
  { name: 'carbs', kind: 'number', about: 'Total carbohydrate, grams' },
  { name: 'fiber', kind: 'number', about: 'Dietary fiber, grams' },
  { name: 'sugar', kind: 'number', about: 'Total sugars, grams. Not added sugars.' },
  { name: 'protein', kind: 'number', about: 'Protein, grams' },
];

const LABEL_RULES = [
  'You copy numbers from a nutrition label.',
  'Use the amounts for one serving. If there is only a per 100 g or per 100 ml column, use it and set servingSize to 100.',
  'Never use a percent (% Daily Value) as an amount.',
  'If the label gives salt instead of sodium, sodium in mg is salt in grams times 400.',
  'If energy is only in kJ, divide by 4.184.',
  'Leave out anything the label does not show. Never guess.',
].join('\n');

const MEAL_FIELDS: AppleAiField[] = [
  { name: 'breakdown', kind: 'text', about: 'Each food, how much of it, and its calories, in one short line' },
  { name: 'name', kind: 'text', about: 'Short name of the meal' },
  { name: 'calories', kind: 'number', about: 'Total kcal of everything shown' },
  { name: 'protein', kind: 'number', about: 'Total grams' },
  { name: 'carbs', kind: 'number', about: 'Total grams' },
  { name: 'fat', kind: 'number', about: 'Total grams' },
];

const MEAL_RULES = [
  'You estimate the nutrition of all the food in a photo, not of one serving.',
  'Name each food, judge how much there is from the plate, hands or cutlery, and count oil, cheese and sauces.',
  'For scale: a slice of pizza is about 285 kcal, a cup of cooked rice or pasta 200, a palm of chicken 200, a spoon of oil 110.',
  'Give one number per field.',
].join('\n');

function ready(): NonNullable<typeof AppleAi> {
  const { state } = appleAiStatus();
  const why = appleAiProblem(state);
  if (!AppleAi || why) throw new Error(why ?? 'Apple Intelligence isn’t available.');
  return AppleAi;
}

/** Read a label. Returns the model's JSON; `parseVisionJson` checks it. */
export async function appleLabelJson(imageUri: string): Promise<string> {
  const ai = ready();
  const text = toRows(await ai.readLines(imageUri));
  const withText = text ? `Printed text, row by row:\n${text}` : '';
  if (appleAiStatus().photos) {
    try {
      return await ai.ask(LABEL_RULES, `Copy the numbers from this nutrition label.\n${withText}`, imageUri, LABEL_FIELDS);
    } catch (e) {
      if (!text) throw e; // otherwise the text alone may still do
    }
  }
  if (!text) throw new Error('There was no text to read in the photo.');
  return ai.ask(LABEL_RULES, `Copy the numbers from this nutrition label.\n${withText}`, null, LABEL_FIELDS);
}

/** Guess a meal. Only where the model can see photos (iOS 27). */
export async function appleMealJson(imageUri: string): Promise<string> {
  return ready().ask(MEAL_RULES, 'Estimate the calories and macros of all the food in this photo.', imageUri, MEAL_FIELDS);
}
