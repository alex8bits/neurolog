# 03. Собрать и проверить релизный APK

- **Глубина рассуждений:** high
- **Зависимости** — 01, 02.

## Цель и контекст

Доказать по артефакту, что конфигурация prebuild применяется и в релизе. В исходном APK `INTERNET` подтверждён через `aapt`, Expo FileSystem добавлял его транзитивно. [Исследование](../../thoughts/research/2026-11-28-05-mobile2-step5.md) · [ADR](../../thoughts/design/2026-11-28-05-mobile2-step5.md) · [npm-скрипты](../../../mobile2/package.json#L10-L17)

## Проверки и контракт результата

1. Из `mobile2/` выполнить `npm run lint:check`, `npm run types:check`, `npm test`, нативные тесты отчёта и assembleRelease после чистого prebuild в отдельной копии. Зафиксировать версию, SHA-256, package ID, minSdk, targetSdk, флаг debuggable и проверку сертификата `apksigner`. Для испытаний допустим тестовый сертификат release-варианта.
2. Сверить merger report, merged/packaged manifest и манифест внутри APK с помощью `apkanalyzer` или `aapt`. Проверить отсутствие `INTERNET`, активной OTA и EmojiCompat initializer, наличие обоих backup-ресурсов и состояние `allowBackup`. Для оставшихся permissions, exported components, providers, receivers, services и Startup metadata записать источник, назначение и доступ на запуск. Любые новые фоновые сетевые точки исправить с пересборкой.
3. Сверить lock-файл, автолинковку Expo, `releaseRuntimeClasspath`, JS bundle, DEX и встроенные ресурсы. Проверить серверные URL проекта, API/refresh/export/updater, runtime telemetry, фоновые задачи, сетевые fallback для ассетов и отсутствие активного libSQL. Зафиксировать происхождение и достижимость оставшихся транспортов и URL. Убедиться, что TTF Manrope встроены. Ожидаемая конфигурация допускает инертные транспорты и XML namespaces.

## Файлы и критерии приёмки

Рабочие результаты оставить в `mobile2/.smoke-logs/`. Исправления вносить в исходники, которые генерируют проверенный результат. Для задач 04 и 05 передать один проверенный подписанный APK, его SHA-256, инвентарь разрешений и компонентов. После любой пересборки обновить хеш и перепроверить затронутые результаты. [APK Analyzer](https://developer.android.com/tools/apkanalyzer)
