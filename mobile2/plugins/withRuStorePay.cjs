const { withGradleProperties, withProjectBuildGradle } = require('expo/config-plugins');

/**
 * Подключение RuStore Pay SDK к единственной релизной сборке.
 *
 * Значения задаются опциями плагина в app.json и проверяются на prebuild:
 * - consoleAppId — Console Application ID карточки (`console_app_id_value`);
 * - productId — SKU расходуемого товара, попадает в BuildConfig модуля
 *   `modules/rustore-pay` и не приходит из JS;
 * - payScheme — отдельная схема банковского возврата
 *   (`<payScheme>://rustore/sdkPay/back`), не совпадающая со схемой Expo Router.
 *
 * Плагин записывает значения в android/gradle.properties, а модуль
 * `modules/rustore-pay/android/build.gradle` превращает их в meta-data,
 * intent-filter и BuildConfig. Maven-репозиторий RuStore добавляется
 * в корневой build.gradle с фильтром только на группы `ru.rustore.*`.
 */

const REPOSITORY_URL = 'https://nexus-external.rustore.ru/repository/maven-rustore-exposed';
const MARKER = '// mobile2-rustore-pay-repository';

const GRADLE_PROPERTIES = {
    consoleAppId: 'mobile2RuStoreConsoleAppId',
    productId: 'mobile2RuStoreProductId',
    payScheme: 'mobile2RuStorePayScheme',
};

const REPOSITORY_BLOCK = `    ${MARKER}
    exclusiveContent {
      forRepository {
        maven { url = uri('${REPOSITORY_URL}') }
      }
      filter { includeGroupByRegex('ru\\\\.rustore\\\\..*') }
    }
`;

const ALLPROJECTS_REPOSITORIES = /^(allprojects \{\n {2}repositories \{\n)/m;

/**
 * @param {unknown} options plugin options from app.json
 * @param {string | undefined} appScheme expo.scheme
 * @returns {{ consoleAppId: string, productId: string, payScheme: string }}
 */
function validateRuStorePayOptions(options, appScheme) {
    const { consoleAppId, productId, payScheme } = /** @type {Record<string, unknown>} */ (options ?? {});

    if (typeof consoleAppId !== 'string' || !/^[0-9]+$/.test(consoleAppId)) {
        throw new Error('withRuStorePay: consoleAppId must be the numeric Console Application ID from RuStore Console');
    }

    if (typeof productId !== 'string' || !/^[A-Za-z0-9._-]+$/.test(productId)) {
        throw new Error('withRuStorePay: productId must be the non-empty SKU of the consumable product');
    }

    if (typeof payScheme !== 'string' || !/^[a-z][a-z0-9+.-]*$/.test(payScheme)) {
        throw new Error('withRuStorePay: payScheme must be a lowercase URI scheme (RFC 3986)');
    }

    if (payScheme === appScheme) {
        throw new Error('withRuStorePay: payScheme must differ from expo.scheme handled by Expo Router');
    }

    return { consoleAppId, productId, payScheme };
}

/**
 * @param {string} contents root android/build.gradle
 * @returns {string}
 */
function applyRuStoreRepository(contents) {
    if (contents.includes(MARKER)) {
        return contents;
    }

    if (!ALLPROJECTS_REPOSITORIES.test(contents)) {
        throw new Error('withRuStorePay: unexpected android/build.gradle template, allprojects repositories not found');
    }

    return contents.replace(ALLPROJECTS_REPOSITORIES, `$1${REPOSITORY_BLOCK}`);
}

/** @type {import('expo/config-plugins').ConfigPlugin<{ consoleAppId: string, productId: string, payScheme: string }>} */
const withRuStorePay = (config, options) => {
    const values = validateRuStorePayOptions(options, typeof config.scheme === 'string' ? config.scheme : undefined);

    config = withGradleProperties(config, (config) => {
        const keys = new Set(Object.values(GRADLE_PROPERTIES));
        config.modResults = config.modResults.filter((item) => item.type !== 'property' || !keys.has(item.key));

        for (const [option, key] of Object.entries(GRADLE_PROPERTIES)) {
            config.modResults.push({ type: 'property', key, value: values[/** @type {keyof typeof values} */ (option)] });
        }

        return config;
    });

    return withProjectBuildGradle(config, (config) => {
        if (config.modResults.language !== 'groovy') {
            throw new Error('withRuStorePay: only Groovy android/build.gradle is supported');
        }

        config.modResults.contents = applyRuStoreRepository(config.modResults.contents);

        return config;
    });
};

module.exports = withRuStorePay;
module.exports.validateRuStorePayOptions = validateRuStorePayOptions;
module.exports.applyRuStoreRepository = applyRuStoreRepository;
