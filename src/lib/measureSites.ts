import type { BodyMeasurement } from '@/types';

export type SiteKey =
  | 'neck' | 'shoulders' | 'chest' | 'leftArm' | 'rightArm' | 'waist'
  | 'hips' | 'leftThigh' | 'rightThigh' | 'leftCalf' | 'rightCalf';

/** Every tape-measure spot, top to bottom, with how to measure it. */
export const SITES: { key: SiteKey; label: string; hint: string }[] = [
  { key: 'neck', label: 'Neck', hint: 'Just below the Adam’s apple, with the tape sloping slightly down to the front.' },
  { key: 'shoulders', label: 'Shoulders', hint: 'Around the widest point of your shoulders, arms relaxed.' },
  { key: 'chest', label: 'Chest', hint: 'Around the fullest part of the chest, level with the nipples.' },
  { key: 'leftArm', label: 'Left arm', hint: 'Around the largest part of the upper arm. Relaxed or flexed, as long as it’s the same every time.' },
  { key: 'rightArm', label: 'Right arm', hint: 'Around the largest part of the upper arm. Relaxed or flexed, as long as it’s the same every time.' },
  { key: 'waist', label: 'Waist', hint: 'Around the navel, relaxed. Don’t suck in.' },
  { key: 'hips', label: 'Hips', hint: 'Around the widest point of your hips and glutes.' },
  { key: 'leftThigh', label: 'Left thigh', hint: 'Around the largest part of the upper thigh.' },
  { key: 'rightThigh', label: 'Right thigh', hint: 'Around the largest part of the upper thigh.' },
  { key: 'leftCalf', label: 'Left calf', hint: 'Around the largest part of the calf.' },
  { key: 'rightCalf', label: 'Right calf', hint: 'Around the largest part of the calf.' },
];
export const siteLabel = (k: SiteKey) => SITES.find((s) => s.key === k)!.label;

/** Readings of one spot, newest first (`entries` are newest first). */
export function siteReadings(entries: BodyMeasurement[], key: SiteKey): { date: string; cm: number }[] {
  return entries.filter((m) => m[key] != null).map((m) => ({ date: m.date, cm: m[key] as number }));
}
