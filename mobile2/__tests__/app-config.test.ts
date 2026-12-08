import { readFileSync } from 'node:fs';
import { URL } from 'node:url';
import { describe, expect, it } from 'vitest';

const appConfig = JSON.parse(readFileSync(new URL('../app.json', import.meta.url), 'utf8'));
const packageConfig = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));

describe('mobile2 project identity', () => {
    it('has its own Android package, link scheme and initial versions', () => {
        expect(appConfig.expo).toMatchObject({
            name: 'НейроЛог',
            slug: 'neurolog-local',
            scheme: 'neurolog-local',
            version: '0.1.0',
            android: {
                package: 'com.alex8bits.seizure.local',
                versionCode: 1,
                allowBackup: false,
            },
            experiments: { typedRoutes: true },
        });
    });

    it('starts Expo Router from its own private npm package', () => {
        expect(packageConfig).toMatchObject({
            name: 'seizure-mobile2',
            private: true,
            version: '0.1.0',
            main: 'expo-router/entry',
        });
    });

    it('allows Internet only for RuStore Pay and keeps Expo updates and emoji font loading off', () => {
        expect(appConfig.expo.android.blockedPermissions ?? []).not.toContain('android.permission.INTERNET');
        // DOCX goes through the system save dialog (SAF): no storage, overlay or vibration permissions.
        expect(appConfig.expo.android.blockedPermissions).toEqual(expect.arrayContaining([
            'android.permission.READ_EXTERNAL_STORAGE',
            'android.permission.WRITE_EXTERNAL_STORAGE',
            'android.permission.SYSTEM_ALERT_WINDOW',
            'android.permission.VIBRATE',
        ]));
        expect(appConfig.expo).toMatchObject({
            updates: { enabled: false },
            plugins: expect.arrayContaining([
                './plugins/withAndroidPrivacy.cjs',
                './plugins/withReleaseSigning.cjs',
            ]),
        });
    });

    it('configures RuStore Pay with the Console application, SKU and its own callback scheme', () => {
        const ruStorePay = appConfig.expo.plugins.find(
            (plugin: unknown) => Array.isArray(plugin) && plugin[0] === './plugins/withRuStorePay.cjs',
        );

        expect(ruStorePay?.[1]).toEqual({
            consoleAppId: '2063796544',
            productId: 'support_project',
            payScheme: 'neurologlocalpay',
        });
    });
});
