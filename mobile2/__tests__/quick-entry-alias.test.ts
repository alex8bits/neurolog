import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const { patchMainActivity, validateQuickEntryOptions } = require('../plugins/withQuickEntryAlias.cjs') as {
    patchMainActivity: (source: string, quickUri: string) => string;
    validateQuickEntryOptions: (props: unknown, scheme: unknown) => { quickUri: string };
};

const TEMPLATE = `package com.alex8bits.seizure.local
import android.os.Build
import android.os.Bundle

import com.facebook.react.ReactActivity

class MainActivity : ReactActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(null)
  }
}
`;

describe('quick entry launcher alias plugin', () => {
    it('turns the alias launch into the app quick deep link once', () => {
        const { quickUri } = validateQuickEntryOptions({ iconBackgroundColor: '#B93A2E' }, 'neurolog-local');
        const patched = patchMainActivity(TEMPLATE, quickUri);

        expect(quickUri).toBe('neurolog-local://quick');
        expect(patched).toContain('Uri.parse("neurolog-local://quick")');
        expect(patched).toContain('override fun onCreate(savedInstanceState: Bundle?) {\n    stampQuickIntent(intent)');
        expect(patched).toContain('import android.content.Intent');
        expect(patchMainActivity(patched, quickUri)).toBe(patched);
    });

    it('rejects a bad color and a template without onCreate', () => {
        expect(() => validateQuickEntryOptions({ iconBackgroundColor: 'red' }, 'neurolog-local')).toThrow(/#RRGGBB/);
        expect(() => patchMainActivity('class Other {}', 'neurolog-local://quick')).toThrow(/onCreate anchor/);
    });
});
