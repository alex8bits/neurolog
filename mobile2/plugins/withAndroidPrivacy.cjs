const { copyFile, mkdir } = require('node:fs/promises');
const path = require('node:path');
const { AndroidConfig, withAndroidManifest, withDangerousMod } = require('expo/config-plugins');

const STARTUP_PROVIDER = 'androidx.startup.InitializationProvider';
const EMOJI_INITIALIZER = 'androidx.emoji2.text.EmojiCompatInitializer';
const BACKUP_RULES = {
    'android:fullBackupContent': 'seizure_backup_rules',
    'android:dataExtractionRules': 'seizure_data_extraction_rules',
};

/** @type {import('expo/config-plugins').ConfigPlugin} */
const withAndroidPrivacy = (config) => {
    config = withDangerousMod(config, ['android', async (config) => {
        const destination = path.join(config.modRequest.platformProjectRoot, 'app', 'src', 'main', 'res', 'xml');
        await mkdir(destination, { recursive: true });

        for (const resource of Object.values(BACKUP_RULES)) {
            const filename = `${resource}.xml`;
            const source = require.resolve(`./${filename}`);
            await copyFile(source, path.join(destination, filename));
        }

        return config;
    }]);

    return withAndroidManifest(config, (config) => {
        const { modResults } = config;
        const application = AndroidConfig.Manifest.getMainApplicationOrThrow(modResults);
        AndroidConfig.Manifest.ensureToolsAvailable(modResults);

        for (const [attribute, resource] of Object.entries(BACKUP_RULES)) {
            application.$[attribute] = `@xml/${resource}`;
        }

        const providers = application.provider ??= [];
        let startupProvider = providers.find((provider) => provider.$['android:name'] === STARTUP_PROVIDER);

        if (!startupProvider) {
            startupProvider = {
                $: {
                    'android:name': STARTUP_PROVIDER,
                    'android:authorities': '${applicationId}.androidx-startup',
                    'android:exported': 'false',
                },
            };
            providers.push(startupProvider);
        }

        startupProvider['meta-data'] = [
            ...(startupProvider['meta-data'] ?? []).filter((entry) => entry.$['android:name'] !== EMOJI_INITIALIZER),
            { $: { 'android:name': EMOJI_INITIALIZER, 'tools:node': 'remove' } },
        ];

        return config;
    });
};

module.exports = withAndroidPrivacy;
