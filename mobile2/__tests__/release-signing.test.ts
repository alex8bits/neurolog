import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const { applyReleaseSigning } = require('../plugins/withReleaseSigning.cjs') as {
    applyReleaseSigning: (contents: string) => string;
};

const TEMPLATE = `android {
    signingConfigs {
        debug {
            storeFile file('debug.keystore')
            storePassword 'android'
            keyAlias 'androiddebugkey'
            keyPassword 'android'
        }
    }
    buildTypes {
        debug {
            signingConfig signingConfigs.debug
        }
        release {
            // Caution! In production, you need to generate your own keystore file.
            signingConfig signingConfigs.debug
            minifyEnabled enableMinifyInReleaseBuilds
        }
    }
}
`;

describe('release signing plugin', () => {
    it('signs release with the MOBILE2_RELEASE_* key and keeps debug on the debug key', () => {
        const result = applyReleaseSigning(TEMPLATE);

        expect(result).toContain('storeFile file(findProperty(\'MOBILE2_RELEASE_STORE_FILE\'))');
        expect(result).toContain(
            'signingConfig findProperty(\'MOBILE2_RELEASE_STORE_FILE\') ? signingConfigs.release : signingConfigs.debug',
        );
        expect(result.match(/signingConfig signingConfigs\.debug/g)).toHaveLength(1);
        expect(applyReleaseSigning(result)).toBe(result);
    });

    it('fails on an unexpected template instead of leaving the debug key', () => {
        expect(() => applyReleaseSigning('android {}\n')).toThrow(/unexpected app\/build\.gradle template/);
    });
});
