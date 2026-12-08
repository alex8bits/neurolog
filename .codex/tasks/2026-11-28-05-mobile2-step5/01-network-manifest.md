# 01. Закрепить сетевые ограничения Android

- **Глубина рассуждений:** medium
- **Зависимости** — нет. Входное состояние — приложение с локальным отчётом шага 4.

## Цель и контекст

Релизный prebuild воспроизводит отсутствие `INTERNET`, OTA и автоматического запроса скачиваемого шрифта. Сейчас разрешение приходит из шаблона и Expo FileSystem, а AndroidX Startup включает `EmojiCompatInitializer`. [ADR](../../thoughts/design/2026-11-28-05-mobile2-step5.md) · [Expo config](../../../mobile2/app.json#L11-L34) · [Манифест](../../../mobile2/android/app/build/intermediates/packaged_manifests/release/processReleaseManifestForPackage/AndroidManifest.xml#L11-L19) · [AndroidX](https://developer.android.com/reference/androidx/emoji2/text/EmojiCompatInitializer)

## Изменения и контракт

1. Включить `android.blockedPermissions: ["android.permission.INTERNET"]` и `updates.enabled: false` в Expo config. Сохранить package ID и локальный JS. Сборка по умолчанию может лишить Metro доступа в debug, это фиксируется в протоколе задачи 06.
2. Зарегистрировать локальный Android config plugin `plugins/withAndroidPrivacy.cjs` с контрактом Expo `ConfigPlugin`. Идемпотентно добавить `tools:node="remove"` для метаданных EmojiCompat под `androidx.startup.InitializationProvider`, используя фактическую authority шаблона. Сохранить другие записи провайдера и существующий manifest namespace. Повторное применение даёт один маркер.
3. Расширить текущий тест app config проверкой разрешения, updates и регистрации плагина. Проверить generated main XML и merger report после prebuild в рабочей копии. Не удалять RN Networking, встроенные TTF и системный SAF.

## Файлы и критерии приёмки

`mobile2/app.json`, `mobile2/plugins/withAndroidPrivacy.cjs`, `mobile2/__tests__/app-config.test.ts`. После prebuild объединённый релизный манифест не запрашивает `INTERNET`, `EXPO_UPDATES_ENABLED` имеет значение `false`, `EmojiCompatInitializer` отсутствует, остальная конфигурация Startup и системный выбор DOCX сохранены. [Механизм блокировки Expo](../../../mobile2/node_modules/@expo/config-plugins/build/android/Permissions.js#L48-L99)
