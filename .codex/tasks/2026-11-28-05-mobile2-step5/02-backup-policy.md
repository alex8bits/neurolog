# 02. Закрепить правила резервирования и переноса

- **Глубина рассуждений:** high
- **Зависимости** — 01. Обе задачи меняют один config plugin.

## Цель и контекст

Штатный backup и D2D исключают данные приложения. `allowBackup=false` уже задан, SQLite хранится в `noBackupFilesDir/journal`, временный отчёт в `cacheDir`. Некоторые OEM при таком флаге всё равно выполняют D2D. [ADR](../../thoughts/design/2026-11-28-05-mobile2-step5.md) · [SQLite](../../../mobile2/src/storage/expo-sqlite.ts#L6-L19) · [DOCX](../../../mobile2/modules/report-docx/android/src/main/java/expo/modules/reportdocx/ReportDocxModule.kt#L33-L44) · [Правила Android](https://developer.android.com/identity/data/autobackup)

## Изменения и контракт

1. Сохранить `allowBackup=false` и закрытые каталоги. Через config plugin подключить `android:fullBackupContent` для API 24–30 и `android:dataExtractionRules` для API 31+. Генерировать или копировать ресурсы из версионируемых исходников в `app/src/main/res/xml` при prebuild.
2. Для legacy XML исключить применимые домены. В современном XML задать отдельные блоки `cloud-backup` и `device-transfer`, охватив обычные и device-protected домены согласно Android. Проверить правила `cross-platform-transfer` для Android 16 QPR2, учитывая, что дорожная карта предусматривает только Android-приложение и не задаёт соответствующий iOS bundle. Сохранить исключённые системные каталоги как самостоятельную защиту SQLite и DOCX. [Документация Android](https://developer.android.com/identity/data/autobackup#configure-cross-platform-transfers)
3. Проверить парсинг XML и ссылки на ресурсы в APK. Убедиться, что повторный и чистый prebuild дают одинаковую политику. Сценарии копирования и восстановления выполняются в задаче 05.

## Файлы и критерии приёмки

`mobile2/plugins/withAndroidPrivacy.cjs`, ресурсные шаблоны при их выделении рядом с плагином. Итоговый манифест содержит `allowBackup=false` и ссылки на оба правила, политики облака и D2D явно исключают файлы, схема и расположение SQLite и экспортных временных файлов совпадают с контрактом шагов 2 и 4. Готовый файл в пользовательской папке следует правилам ОС.
