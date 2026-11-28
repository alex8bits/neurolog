const { withAppBuildGradle } = require('expo/config-plugins');

/**
 * Подпись release постоянным ключом mobile2.
 *
 * Значения берутся из Gradle-свойств (обычно `~/.gradle/gradle.properties`,
 * вне репозитория): MOBILE2_RELEASE_STORE_FILE, MOBILE2_RELEASE_STORE_PASSWORD,
 * MOBILE2_RELEASE_KEY_ALIAS, MOBILE2_RELEASE_KEY_PASSWORD. Без них release
 * подписывается debug-ключом шаблона с предупреждением — такую сборку нельзя
 * загружать в RuStore. Ожидаемый SHA-256 сертификата — в
 * docs/rustore-product-approval.md.
 */

const MARKER = '// mobile2-release-signing';

const RELEASE_SIGNING_CONFIG = `    signingConfigs {
        ${MARKER}
        if (findProperty('MOBILE2_RELEASE_STORE_FILE')) {
            release {
                storeFile file(findProperty('MOBILE2_RELEASE_STORE_FILE'))
                storePassword findProperty('MOBILE2_RELEASE_STORE_PASSWORD')
                keyAlias findProperty('MOBILE2_RELEASE_KEY_ALIAS')
                keyPassword findProperty('MOBILE2_RELEASE_KEY_PASSWORD')
            }
        } else {
            logger.warn('mobile2: MOBILE2_RELEASE_STORE_FILE is not set, release is signed with the debug key')
        }
`;

const RELEASE_BUILD_TYPE = /(\n        release \{[^}]*?)signingConfig signingConfigs\.debug/;

/**
 * @param {string} contents app/build.gradle
 * @returns {string}
 */
function applyReleaseSigning(contents) {
    if (contents.includes(MARKER)) {
        return contents;
    }

    if (!contents.includes('    signingConfigs {\n') || !RELEASE_BUILD_TYPE.test(contents)) {
        throw new Error('withReleaseSigning: unexpected app/build.gradle template, signing config not found');
    }

    return contents
        .replace('    signingConfigs {\n', RELEASE_SIGNING_CONFIG)
        .replace(
            RELEASE_BUILD_TYPE,
            '$1signingConfig findProperty(\'MOBILE2_RELEASE_STORE_FILE\') ? signingConfigs.release : signingConfigs.debug',
        );
}

/** @type {import('expo/config-plugins').ConfigPlugin} */
const withReleaseSigning = (config) => withAppBuildGradle(config, (config) => {
    if (config.modResults.language !== 'groovy') {
        throw new Error('withReleaseSigning: only Groovy app/build.gradle is supported');
    }

    config.modResults.contents = applyReleaseSigning(config.modResults.contents);

    return config;
});

module.exports = withReleaseSigning;
module.exports.applyReleaseSigning = applyReleaseSigning;
