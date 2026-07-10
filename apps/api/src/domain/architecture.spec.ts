import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const DOMAIN_DIR = __dirname;

/**
 * The hexagon's inner boundary, enforced rather than merely documented.
 *
 * The domain must stay framework-free so it can be unit tested without a Nest
 * container, a database, or a network. A single stray import is enough to lose
 * that property, and it is the kind of thing code review misses.
 */
const FORBIDDEN_IMPORTS = [
  '@nestjs',
  '@prisma',
  'prisma',
  'axios',
  'express',
  'class-validator',
  'class-transformer',
];

function collectTypeScriptFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const fullPath = join(dir, entry);
    if (statSync(fullPath).isDirectory()) {
      return collectTypeScriptFiles(fullPath);
    }
    return entry.endsWith('.ts') && !entry.endsWith('.spec.ts')
      ? [fullPath]
      : [];
  });
}

const domainFiles = collectTypeScriptFiles(DOMAIN_DIR);

const importedModules = (source: string): string[] =>
  [...source.matchAll(/(?:from|require\()\s*['"]([^'"]+)['"]/g)].map(
    (match) => match[1],
  );

describe('domain layer boundary', () => {
  it('contains source files to check', () => {
    expect(domainFiles.length).toBeGreaterThan(0);
  });

  it.each(domainFiles)('%s imports no framework or infrastructure', (file) => {
    const imports = importedModules(readFileSync(file, 'utf8'));

    const frameworkImports = imports.filter((moduleId) =>
      FORBIDDEN_IMPORTS.some(
        (forbidden) =>
          moduleId === forbidden || moduleId.startsWith(`${forbidden}/`),
      ),
    );
    expect(frameworkImports).toEqual([]);

    const outwardImports = imports.filter(
      (moduleId) =>
        moduleId.startsWith('.') &&
        (moduleId.includes('infrastructure') ||
          moduleId.includes('application')),
    );
    expect(outwardImports).toEqual([]);
  });
});
