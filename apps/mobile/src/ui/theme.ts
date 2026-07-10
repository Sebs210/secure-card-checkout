import { Dimensions, PixelRatio, Platform } from 'react-native';

/**
 * Design tokens and the responsive scale.
 *
 * The baseline is the iPhone SE (2020): 750x1334 physical pixels at @2x, which
 * is 375x667 in density-independent points. It is the smallest screen the app
 * must fit, so every size is authored for it and grown from there — never the
 * other way round, which is how text ends up clipped on small phones.
 */
export const BASELINE_WIDTH = 375;
export const BASELINE_HEIGHT = 667;

/** Beyond this, scaling up further just wastes space on tablets. */
const MAX_SCALE = 1.35;
const MIN_SCALE = 1;

export function scaleFor(windowWidth: number): number {
  const ratio = windowWidth / BASELINE_WIDTH;
  return Math.min(Math.max(ratio, MIN_SCALE), MAX_SCALE);
}

/** Horizontal scale, rounded to the device pixel grid to avoid blurry edges. */
export function scaleSize(size: number, windowWidth: number): number {
  return PixelRatio.roundToNearestPixel(size * scaleFor(windowWidth));
}

/**
 * Type scales more gently than layout: doubling a font on a tablet is ugly, and
 * the OS font-size setting already multiplies on top of whatever we return.
 */
export function scaleFont(size: number, windowWidth: number): number {
  const damped = 1 + (scaleFor(windowWidth) - 1) * 0.5;
  return PixelRatio.roundToNearestPixel(size * damped);
}

export const isLandscape = (width: number, height: number): boolean =>
  width > height;

export const palette = {
  ink: '#0B1420',
  inkMuted: '#5A6B7F',
  inkFaint: '#93A2B4',

  surface: '#FFFFFF',
  surfaceSunken: '#F2F5F8',
  surfaceRaised: '#FFFFFF',

  // The backdrop's back layer, per Material's backdrop component.
  backLayer: '#0B1420',
  backLayerInk: '#FFFFFF',
  scrim: 'rgba(11, 20, 32, 0.55)',

  brand: '#12B76A',
  brandPressed: '#0E9455',
  brandSoft: '#E7F8F0',

  danger: '#D92D20',
  dangerSoft: '#FEE4E2',
  warning: '#DC6803',
  success: '#12B76A',

  border: '#E2E8F0',
  borderStrong: '#CBD5E1',

  disabled: '#CBD5E1',
  disabledInk: '#94A3B8',
} as const;

/** A 4pt rhythm. Every margin and padding is one of these. */
export const spacing = {
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  xxxl: 48,
} as const;

export const radius = {
  sm: 6,
  md: 10,
  lg: 16,
  xl: 24,
  pill: 999,
} as const;

export const typography = {
  display: { size: 30, lineHeight: 36, weight: '700' },
  title: { size: 22, lineHeight: 28, weight: '700' },
  heading: { size: 18, lineHeight: 24, weight: '600' },
  body: { size: 15, lineHeight: 22, weight: '400' },
  bodyStrong: { size: 15, lineHeight: 22, weight: '600' },
  caption: { size: 13, lineHeight: 18, weight: '400' },
  overline: { size: 11, lineHeight: 14, weight: '600' },
} as const;

export const elevation = {
  card: Platform.select({
    ios: {
      shadowColor: palette.ink,
      shadowOpacity: 0.06,
      shadowRadius: 12,
      shadowOffset: { width: 0, height: 4 },
    },
    android: { elevation: 2 },
    default: {},
  }),
  sheet: Platform.select({
    ios: {
      shadowColor: palette.ink,
      shadowOpacity: 0.18,
      shadowRadius: 24,
      shadowOffset: { width: 0, height: -6 },
    },
    android: { elevation: 16 },
    default: {},
  }),
} as const;

/** Below this, a touch target is unreliable. Apple says 44, Material says 48. */
export const MIN_TOUCH_TARGET = 48;

export const initialWindow = Dimensions.get('window');
