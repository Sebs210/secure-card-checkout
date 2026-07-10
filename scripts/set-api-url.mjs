#!/usr/bin/env node
/**
 * Points the release build of the mobile app at a deployed backend.
 *
 * The URL cannot come from an environment variable: React Native has no process
 * environment at runtime, and pulling in react-native-config would add a native
 * dependency for a single constant. So it is compiled in, and this script is
 * what rewrites it before `gradlew assembleRelease`.
 *
 * Usage: node scripts/set-api-url.mjs https://xxxx.lambda-url.us-east-1.on.aws/
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const CONFIG_PATH = join(
  dirname(fileURLToPath(import.meta.url)),
  '..',
  'apps',
  'mobile',
  'src',
  'app',
  'config.ts',
);

const raw = process.argv[2];
if (!raw) {
  console.error('Usage: node scripts/set-api-url.mjs <https://...>');
  process.exit(1);
}

let url;
try {
  url = new URL(raw);
} catch {
  console.error(`Not a valid URL: ${raw}`);
  process.exit(1);
}
if (url.protocol !== 'https:') {
  console.error('Refusing a non-HTTPS URL: the app posts card tokens over it.');
  process.exit(1);
}

// Trailing slashes would produce `https://host//products`.
const normalized = `${url.origin}${url.pathname.replace(/\/+$/, '')}`;

const source = readFileSync(CONFIG_PATH, 'utf8');
// Tolerant of Prettier wrapping the declaration across two lines.
const pattern = /(export const PRODUCTION_API_URL =\s*')([^']*)(')/;

if (!pattern.test(source)) {
  console.error(`Could not find PRODUCTION_API_URL in ${CONFIG_PATH}`);
  process.exit(1);
}

const previous = source.match(pattern)[2];
writeFileSync(CONFIG_PATH, source.replace(pattern, `$1${normalized}$3`), 'utf8');

console.log(`PRODUCTION_API_URL: ${previous}\n                 -> ${normalized}`);
console.log('\nNow rebuild the APK:');
console.log('  cd apps/mobile/android && ./gradlew assembleRelease');
