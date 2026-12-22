import { requireOptionalNativeModule } from 'expo-modules-core';

/**
 * Apple's on-device model (Foundation Models) and document reader (Vision). `null` off iPhone.
 * Deliberately dumb: prompts and fields come from `src/lib/llm/appleAi.ts`, so they can be tuned
 * with a JS reload instead of a rebuild.
 */
export interface AppleAiField {
  name: string;
  kind: 'number' | 'text';
  about: string;
}
/** One line of printed text. Left/top/width/height are 0 to 1, from the top left. */
export interface PrintedLine {
  text: string;
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface HaleAppleAiModule {
  /** state: 'ready' | 'off' | 'downloading' | 'unsupported'. photos: can look at a picture (iOS 27). */
  status(): { state: string; photos: boolean };
  readLines(imageUri: string): Promise<PrintedLine[]>;
  /** Answers as a JSON string holding only the given fields. `imageUri` needs `status().photos`. */
  ask(instructions: string, prompt: string, imageUri: string | null, fields: AppleAiField[]): Promise<string>;
}

export default requireOptionalNativeModule<HaleAppleAiModule>('HaleAppleAi');
