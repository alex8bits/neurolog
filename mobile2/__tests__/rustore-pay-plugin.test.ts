import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const { applyRuStoreRepository, validateRuStorePayOptions } = require('../plugins/withRuStorePay.cjs') as {
    applyRuStoreRepository: (contents: string) => string;
    validateRuStorePayOptions: (options: unknown, appScheme?: string) => unknown;
};

const VALID = { consoleAppId: '2063796544', productId: 'support_project', payScheme: 'neurologlocalpay' };

const ROOT_GRADLE = `allprojects {
  repositories {
    google()
    mavenCentral()
  }
}
`;

describe('RuStore Pay plugin', () => {
    it('accepts the configured application, SKU and callback scheme', () => {
        expect(validateRuStorePayOptions(VALID, 'neurolog-local')).toEqual(VALID);
    });

    it.each([
        [{ ...VALID, consoleAppId: undefined }, /consoleAppId/],
        [{ ...VALID, consoleAppId: 'app-2063796544' }, /consoleAppId/],
        [{ ...VALID, productId: '' }, /productId/],
        [{ ...VALID, payScheme: 'neurolog_pay' }, /payScheme/],
        [{ ...VALID, payScheme: 'neurolog-local' }, /differ from expo\.scheme/],
        [undefined, /consoleAppId/],
    ])('fails prebuild on invalid options %#', (options, message) => {
        expect(() => validateRuStorePayOptions(options, 'neurolog-local')).toThrow(message);
    });

    it('adds the RuStore Maven repository once, limited to ru.rustore groups', () => {
        const result = applyRuStoreRepository(ROOT_GRADLE);

        expect(result).toContain("maven { url = uri('https://nexus-external.rustore.ru/repository/maven-rustore-exposed') }");
        expect(result).toContain(String.raw`includeGroupByRegex('ru\\.rustore\\..*')`);
        expect(applyRuStoreRepository(result)).toBe(result);
        expect(() => applyRuStoreRepository('android {}\n')).toThrow(/unexpected android\/build\.gradle template/);
    });
});
