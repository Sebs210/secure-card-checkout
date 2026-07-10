import React from 'react';
import { StyleSheet, View } from 'react-native';
import { radius } from '../theme';

export interface ProductArtworkProps {
  /** The `imageUrl` field of a product; a key, not a URL. */
  artwork: string;
  size?: number;
  testID?: string;
}

/**
 * Product illustrations drawn from primitives instead of loaded from files.
 *
 * There is no bitmap to decode and nothing to fetch, so the catalog paints on
 * its first frame with no layout shift and no placeholder — which is exactly
 * what "images that render fast" asks for. It also keeps the APK small.
 */
const PALETTES: Record<string, [string, string]> = {
  keyboard: ['#DDE7F0', '#2E4A66'],
  headphones: ['#E7E2F5', '#4C3D8F'],
  mouse: ['#DFF2E8', '#1F7A54'],
  monitor: ['#FDE8D7', '#9A4A18'],
  webcam: ['#E3EEF9', '#1D5C8F'],
  dock: ['#EDE7E2', '#5A4A3F'],
};

export function ProductArtwork({
  artwork,
  size = 96,
  testID = 'product-artwork',
}: ProductArtworkProps) {
  const [background, ink] = PALETTES[artwork] ?? ['#E8EDF2', '#4A5A6A'];

  return (
    <View
      testID={`${testID}-${artwork}`}
      accessible
      accessibilityRole="image"
      accessibilityLabel={`${artwork} illustration`}
      style={[
        styles.frame,
        { width: size, height: size, backgroundColor: background },
      ]}
    >
      {renderShape(artwork, ink, size)}
    </View>
  );
}

function renderShape(
  artwork: string,
  ink: string,
  size: number,
): React.ReactNode {
  const unit = size / 100;

  switch (artwork) {
    case 'keyboard':
      return (
        <View
          style={[
            styles.keyboardBody,
            { backgroundColor: ink, width: 68 * unit, height: 40 * unit },
          ]}
        >
          {[0, 1, 2].map(row => (
            <View key={row} style={styles.keyRow}>
              {[0, 1, 2, 3, 4].map(key => (
                <View
                  key={key}
                  style={[styles.key, { width: 8 * unit, height: 6 * unit }]}
                />
              ))}
            </View>
          ))}
        </View>
      );

    case 'headphones':
      return (
        <View
          style={{ width: 62 * unit, height: 56 * unit, alignItems: 'center' }}
        >
          <View
            style={[
              styles.headband,
              {
                borderColor: ink,
                width: 62 * unit,
                height: 40 * unit,
                borderWidth: 7 * unit,
              },
            ]}
          />
          <View style={styles.earcupRow}>
            <View
              style={[
                styles.earcup,
                { backgroundColor: ink, width: 14 * unit, height: 24 * unit },
              ]}
            />
            <View style={{ width: 20 * unit }} />
            <View
              style={[
                styles.earcup,
                { backgroundColor: ink, width: 14 * unit, height: 24 * unit },
              ]}
            />
          </View>
        </View>
      );

    case 'mouse':
      return (
        <View
          style={[
            styles.mouseBody,
            { backgroundColor: ink, width: 38 * unit, height: 58 * unit },
          ]}
        >
          <View
            style={[styles.mouseWheel, { height: 14 * unit, width: 4 * unit }]}
          />
        </View>
      );

    case 'monitor':
      return (
        <View style={{ alignItems: 'center' }}>
          <View
            style={[
              styles.monitorScreen,
              { backgroundColor: ink, width: 72 * unit, height: 44 * unit },
            ]}
          />
          <View
            style={[
              styles.monitorNeck,
              { backgroundColor: ink, width: 10 * unit, height: 10 * unit },
            ]}
          />
          <View
            style={[
              styles.monitorBase,
              { backgroundColor: ink, width: 40 * unit, height: 5 * unit },
            ]}
          />
        </View>
      );

    case 'webcam':
      return (
        <View
          style={[
            styles.webcamBody,
            { backgroundColor: ink, width: 54 * unit, height: 54 * unit },
          ]}
        >
          <View
            style={[
              styles.webcamLens,
              { width: 22 * unit, height: 22 * unit, borderWidth: 4 * unit },
            ]}
          />
        </View>
      );

    case 'dock':
    default:
      return (
        <View
          style={[
            styles.dockBody,
            { backgroundColor: ink, width: 70 * unit, height: 30 * unit },
          ]}
        >
          {[0, 1, 2, 3].map(port => (
            <View
              key={port}
              style={[styles.dockPort, { width: 10 * unit, height: 5 * unit }]}
            />
          ))}
        </View>
      );
  }
}

const styles = StyleSheet.create({
  frame: {
    borderRadius: radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },

  keyboardBody: {
    borderRadius: radius.sm,
    justifyContent: 'space-evenly',
    paddingVertical: 3,
  },
  keyRow: { flexDirection: 'row', justifyContent: 'space-evenly' },
  key: { backgroundColor: 'rgba(255,255,255,0.75)', borderRadius: 1.5 },

  headband: {
    borderTopLeftRadius: 999,
    borderTopRightRadius: 999,
    borderBottomWidth: 0,
  },
  earcupRow: { flexDirection: 'row', marginTop: -6 },
  earcup: { borderRadius: 999 },

  mouseBody: { borderRadius: 999, alignItems: 'center', paddingTop: 8 },
  mouseWheel: { backgroundColor: 'rgba(255,255,255,0.85)', borderRadius: 999 },

  monitorScreen: { borderRadius: radius.sm, borderWidth: 0 },
  monitorNeck: {},
  monitorBase: { borderRadius: 999 },

  webcamBody: {
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  webcamLens: {
    borderRadius: 999,
    borderColor: 'rgba(255,255,255,0.9)',
    backgroundColor: 'rgba(255,255,255,0.25)',
  },

  dockBody: {
    borderRadius: radius.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-evenly',
  },
  dockPort: { backgroundColor: 'rgba(255,255,255,0.8)', borderRadius: 1.5 },
});
