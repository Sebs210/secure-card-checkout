import {
  BASELINE_WIDTH,
  isLandscape,
  MIN_TOUCH_TARGET,
  scaleFont,
  scaleFor,
  scaleSize,
} from './theme';

describe('scaleFor', () => {
  // Everything is authored for the iPhone SE (2020) at 375x667 dp and grown
  // from there, never shrunk — that is how text avoids being clipped.
  it('is 1 at the baseline width', () => {
    expect(scaleFor(BASELINE_WIDTH)).toBe(1);
  });

  it('never shrinks below the baseline, however narrow the screen', () => {
    expect(scaleFor(320)).toBe(1);
    expect(scaleFor(100)).toBe(1);
  });

  it('grows on a wider screen', () => {
    expect(scaleFor(430)).toBeGreaterThan(1);
  });

  it('caps on a tablet rather than doubling everything', () => {
    expect(scaleFor(1024)).toBe(1.35);
    expect(scaleFor(2048)).toBe(1.35);
  });
});

describe('scaleSize', () => {
  it('leaves a size untouched at the baseline', () => {
    expect(scaleSize(16, BASELINE_WIDTH)).toBe(16);
  });

  it('grows layout proportionally', () => {
    expect(scaleSize(100, 750)).toBe(135);
  });
});

describe('scaleFont', () => {
  it('leaves type untouched at the baseline', () => {
    expect(scaleFont(15, BASELINE_WIDTH)).toBe(15);
  });

  // Type scales at half the rate of layout: doubling a font on a tablet is ugly,
  // and the OS font-size setting multiplies on top of whatever we return.
  it('scales more gently than layout', () => {
    const width = 750;
    expect(scaleFont(100, width)).toBeLessThan(scaleSize(100, width));
    expect(scaleFont(100, width)).toBeGreaterThan(100);
  });
});

describe('isLandscape', () => {
  it('is true when wider than tall', () => {
    expect(isLandscape(667, 375)).toBe(true);
  });

  it('is false in portrait and when square', () => {
    expect(isLandscape(375, 667)).toBe(false);
    expect(isLandscape(500, 500)).toBe(false);
  });
});

describe('MIN_TOUCH_TARGET', () => {
  it('is at least the 48dp Material demands', () => {
    expect(MIN_TOUCH_TARGET).toBeGreaterThanOrEqual(48);
  });
});
