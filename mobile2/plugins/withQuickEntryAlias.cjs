const fs = require('node:fs');
const path = require('node:path');
const {
    AndroidConfig,
    withAndroidManifest,
    withDangerousMod,
    withMainActivity,
} = require('expo/config-plugins');

/**
 * Вторая иконка лаунчера «Приступ» (быстрая запись).
 *
 * Перенос `mobile/plugins/activity-alias` под mobile2: activity-alias с той же
 * MainActivity, своим фоном адаптивной иконки и тем же foreground/monochrome,
 * что у основной. Запуск через alias превращается в deep link
 * `<expo.scheme>://quick`, который разбирает Expo Router (`app/quick.tsx`).
 * Все моды идемпотентны.
 */

const ALIAS_NAME = '.QuickEntryAlias';
const COLOR_PATTERN = /^#[0-9A-Fa-f]{6}$/;

/** @param {{ iconBackgroundColor?: unknown, label?: unknown } | undefined} props */
function validateQuickEntryOptions(props, scheme) {
    const { iconBackgroundColor, label = 'Приступ' } = props ?? {};

    if (typeof iconBackgroundColor !== 'string' || !COLOR_PATTERN.test(iconBackgroundColor)) {
        throw new Error('withQuickEntryAlias: iconBackgroundColor must be a #RRGGBB color');
    }

    if (typeof label !== 'string' || label.trim() === '') {
        throw new Error('withQuickEntryAlias: label must be a non-empty string');
    }

    if (typeof scheme !== 'string' || !/^[a-z][a-z0-9+.-]*$/.test(scheme)) {
        throw new Error('withQuickEntryAlias: expo.scheme must be a single lowercase URI scheme');
    }

    return { iconBackgroundColor, label, quickUri: `${scheme}://quick` };
}

function aliasNode(label) {
    return {
        $: {
            'android:name': ALIAS_NAME,
            'android:label': label,
            'android:icon': '@mipmap/ic_launcher_quick',
            'android:roundIcon': '@mipmap/ic_launcher_quick',
            'android:enabled': 'true',
            'android:exported': 'true',
            'android:targetActivity': '.MainActivity',
        },
        'intent-filter': [
            {
                action: [{ $: { 'android:name': 'android.intent.action.MAIN' } }],
                category: [{ $: { 'android:name': 'android.intent.category.LAUNCHER' } }],
            },
        ],
    };
}

/**
 * onCreate/onNewIntent при запуске через alias превращают лаунчерный intent в
 * deep link: ДО super ставят ACTION_VIEW и data = quickUri (на холодном старте
 * RN считает intent ссылкой только при ACTION_VIEW). Настоящий deep link
 * (data != null) не затирается.
 */
function patchMainActivity(source, quickUri) {
    if (source.includes('stampQuickIntent')) {
        return source;
    }

    const classAnchor = 'class MainActivity : ReactActivity() {';
    const onCreateAnchor = 'override fun onCreate(savedInstanceState: Bundle?) {';

    if (!source.includes(classAnchor) || !source.includes(onCreateAnchor)) {
        throw new Error('withQuickEntryAlias: unexpected MainActivity template, onCreate anchor not found');
    }

    const stampBlock = [
        '  override fun onNewIntent(intent: Intent) {',
        '    stampQuickIntent(intent)',
        '    super.onNewIntent(intent)',
        '  }',
        '',
        '  private fun stampQuickIntent(intent: Intent?) {',
        '    val component = intent?.component ?: return',
        `    if (component.className == "$packageName${ALIAS_NAME}" && intent.data == null) {`,
        '      intent.action = Intent.ACTION_VIEW',
        `      intent.data = Uri.parse("${quickUri}")`,
        '    }',
        '  }',
        '',
    ].join('\n');

    return insertImports(source, ['import android.content.Intent', 'import android.net.Uri'])
        .replace(onCreateAnchor, `${onCreateAnchor}\n    stampQuickIntent(intent)`)
        .replace(classAnchor, `${classAnchor}\n${stampBlock}`);
}

function insertImports(source, imports) {
    const lines = source.split('\n');
    const missing = imports.filter((line) => !lines.includes(line));

    if (missing.length === 0) {
        return source;
    }

    const lastImport = lines.map((line) => line.startsWith('import ')).lastIndexOf(true);

    if (lastImport === -1) {
        throw new Error('withQuickEntryAlias: MainActivity import block not found');
    }

    lines.splice(lastImport + 1, 0, ...missing);

    return lines.join('\n');
}

function densityDirs(resRoot) {
    return fs.readdirSync(resRoot).filter((entry) => /^mipmap-(mdpi|hdpi|xhdpi|xxhdpi|xxxhdpi)$/.test(entry));
}

function findResource(dir, name) {
    for (const ext of ['.webp', '.png']) {
        const candidate = path.join(dir, `${name}${ext}`);

        if (fs.existsSync(candidate)) {
            return candidate;
        }
    }

    return null;
}

/**
 * values/quick_entry_colors.xml — фон; mipmap-anydpi-v26/ic_launcher_quick.xml —
 * адаптивная иконка с foreground и monochrome основной. Для API 24–25 (без
 * адаптивных иконок) — копии legacy-иконки основной: там «Приступ» отличается
 * только подписью.
 */
function writeIconResources(platformProjectRoot, iconBackgroundColor) {
    const resRoot = path.join(platformProjectRoot, 'app', 'src', 'main', 'res');
    const dirs = densityDirs(resRoot);

    if (!dirs.some((dir) => findResource(path.join(resRoot, dir), 'ic_launcher_foreground'))) {
        throw new Error('withQuickEntryAlias: ic_launcher_foreground not found (android.adaptiveIcon.foregroundImage)');
    }

    const hasMonochrome = dirs.some((dir) => findResource(path.join(resRoot, dir), 'ic_launcher_monochrome'));

    fs.mkdirSync(path.join(resRoot, 'values'), { recursive: true });
    fs.writeFileSync(
        path.join(resRoot, 'values', 'quick_entry_colors.xml'),
        [
            '<?xml version="1.0" encoding="utf-8"?>',
            '<resources>',
            `    <color name="quick_entry_background">${iconBackgroundColor}</color>`,
            '</resources>',
            '',
        ].join('\n'),
    );

    fs.mkdirSync(path.join(resRoot, 'mipmap-anydpi-v26'), { recursive: true });
    fs.writeFileSync(
        path.join(resRoot, 'mipmap-anydpi-v26', 'ic_launcher_quick.xml'),
        [
            '<?xml version="1.0" encoding="utf-8"?>',
            '<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">',
            '    <background android:drawable="@color/quick_entry_background"/>',
            '    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>',
            ...(hasMonochrome ? ['    <monochrome android:drawable="@mipmap/ic_launcher_monochrome"/>'] : []),
            '</adaptive-icon>',
            '',
        ].join('\n'),
    );

    for (const dir of dirs) {
        const source = findResource(path.join(resRoot, dir), 'ic_launcher');

        if (source === null) {
            throw new Error(`withQuickEntryAlias: legacy ic_launcher not found in ${dir}`);
        }

        fs.copyFileSync(source, path.join(resRoot, dir, `ic_launcher_quick${path.extname(source)}`));
    }
}

/** @type {import('expo/config-plugins').ConfigPlugin<{ iconBackgroundColor: string, label?: string }>} */
const withQuickEntryAlias = (config, props) => {
    const options = validateQuickEntryOptions(props, config.scheme);

    config = withAndroidManifest(config, (config) => {
        const application = AndroidConfig.Manifest.getMainApplicationOrThrow(config.modResults);
        const aliases = application['activity-alias'] ?? [];

        if (!aliases.some((alias) => alias?.$?.['android:name'] === ALIAS_NAME)) {
            application['activity-alias'] = [...aliases, aliasNode(options.label)];
        }

        return config;
    });

    config = withDangerousMod(config, ['android', (config) => {
        if (!config.modRequest.introspect) {
            writeIconResources(config.modRequest.platformProjectRoot, options.iconBackgroundColor);
        }

        return config;
    }]);

    return withMainActivity(config, (config) => {
        if (config.modResults.language !== 'kt') {
            throw new Error('withQuickEntryAlias: Kotlin MainActivity expected');
        }

        config.modResults.contents = patchMainActivity(config.modResults.contents, options.quickUri);

        return config;
    });
};

module.exports = withQuickEntryAlias;
module.exports.patchMainActivity = patchMainActivity;
module.exports.validateQuickEntryOptions = validateQuickEntryOptions;
