import { useWindowDimensions } from 'react-native';

/**
 * One place for responsive decisions. Two sizes only, following both platforms' guidance:
 *   - narrow: any phone, and the outside screen of a foldable
 *   - wide:   an unfolded phone or a tablet (600pt and up) → side rail + two columns
 * Always read the window live (never `Dimensions.get` at module level): a foldable changes size
 * while the app is running.
 */
export const WIDE = 600;
export const MAX_CONTENT = 1080;

export function useLayout() {
  const { width, height } = useWindowDimensions();
  const wide = width >= WIDE;
  return { width, height, wide, short: height < 700, tiny: width < 350 };
}
