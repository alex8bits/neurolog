import { readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import { expect, it } from 'vitest';

it('contains only the standalone application routes and layouts', () => {
    const appRoot = fileURLToPath(new URL('../app/', import.meta.url));
    const files = readdirSync(appRoot, { recursive: true, withFileTypes: true })
        .filter((entry) => !entry.isDirectory())
        .map((entry) => relative(appRoot, join(entry.parentPath, entry.name)).replaceAll('\\', '/'))
        .sort();

    expect(files).toEqual([
        '(journal)/medication.tsx',
        '(journal)/seizure.tsx',
        '(tabs)/_layout.tsx',
        '(tabs)/index.tsx',
        '(tabs)/medications.tsx',
        '(tabs)/report.tsx',
        '+not-found.tsx',
        '_layout.tsx',
        'about.tsx',
        'quick.tsx',
    ]);
});
