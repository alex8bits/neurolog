# Базовая линия автономности Android перед RuStore Pay

28 ноября 2026 года

## Проверенный артефакт

| Параметр | Значение |
| --- | --- |
| APK | `mobile2/.smoke-logs/step5-release.apk`, 104 056 909 байт |
| SHA-256 | `724184b1fcb41a55a74f518f412e80e504af6f284f16a86fb13b03f8d3a67fc2` |
| Пакет и версия | `com.alex8bits.seizure.local`, `0.1.0` (`versionCode=1`) |
| Android | `minSdk=24`, `targetSdk=36`, `debuggable=false` |
| ABI | `arm64-v8a`, `armeabi-v7a`, `x86`, `x86_64` |
| Подпись | APK Signature Scheme v2, один тестовый сертификат Android Debug. SHA-256 сертификата `fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c` |
| SHA-256 `package-lock.json` | `7849926f57ba13015d59d29d825098492ed891fc5638ca22060683af8f947b87` |

На обоих эмуляторах SHA-256 установленного APK совпал с исходным. Платёжного SDK в базовой сборке нет. Сравнение с исходными снимками подтвердило, что `mobile/`, сервер и остальные файлы вне `mobile2/` сохранили прежнее состояние, включая пользовательские правки.

```powershell
git status --short --untracked-files=all -- . ':!mobile2'
git diff --no-ext-diff -- . ':!mobile2'
```

## Воспроизводимая сборка и проверка APK

Среда проверки — Windows, Node 22.23.2, npm 11.12.1, JDK 17.0.20.1+1, Gradle 9.3.1, Android Build Tools 36.0.0 и NDK 27.1.12297006. Используется отдельная копия на коротком пути для CMake и Ninja. Копируйте исходники `mobile2` вместе с lock-файлом, config plugins и локальными модулями из `modules/`. Установите зависимости по lock-файлу через `npm ci --include=dev`. Сборка базовой линии использовала изолированное дерево зависимостей, хеши ключевых входов сверены. Для CLI установите `JAVA_HOME` и `ANDROID_HOME` по вашей установке.

В изолированной копии выполните проверки TypeScript и генерацию Android. Сборка release использует встроенный бандл Hermes. Общее правило `blockedPermissions` попадает в main-манифест и влияет также на debug и debugOptimized после prebuild, поэтому Metro по сети может быть недоступен. Сгенерированные debug-накладки разрешают cleartext и добавляют `SYSTEM_ALERT_WINDOW`, своих деклараций `INTERNET` у них нет. Объединённый debug-манифест отдельно не собирался.

```powershell
npm run lint:check
npm run types:check
npm test
$env:CI = '1'
$env:EXPO_NO_TELEMETRY = '1'
$env:NODE_ENV = 'production'
npx.cmd expo prebuild --platform android --clean --no-install
npm ls --omit=dev --all --json
npx.cmd expo-modules-autolinking resolve --platform android --json
npx.cmd expo-modules-autolinking react-native-config --platform android --json
Set-Location android
.\gradlew.bat :app:assembleRelease --build-cache --max-workers=2 --console=plain
.\gradlew.bat :report-docx:testReleaseUnitTest --rerun --build-cache --max-workers=2 --console=plain
.\gradlew.bat :app:dependencies --configuration releaseRuntimeClasspath --max-workers=2 --console=plain
```

Lint и проверка типов прошли. Vitest — 95 из 95, 16 файлов. Чистый prebuild и release-сборка прошли, Gradle собрал APK за 15 мин 34 с. Нативная задача с `--rerun` выполнила 17 из 17 тестов за 14 с. `npm ls` сохранил дерево с `ELSPROBLEMS` по peer-требованию `typescript >=5.8.0` у `2g` из Expo CLI при установленном `5.6.3`. В sourcemap релиза `2g` отсутствует. Воспроизводимость prebuild подтверждена в двух копиях. Команды `npm run prebuild -- --no-install --clean` и затем `npm run prebuild -- --no-install --no-clean` дали побайтно одинаковые main XML и оба файла правил. Команда `aapt2 compile --dir android/app/src/main/res/xml -o backup-rules-compiled.zip` успешно скомпилировала правила. [Аудит артефакта](../.smoke-logs/step5-release-audit.md) · [Воспроизводимость prebuild](../.smoke-logs/step5-prebuild-repro.txt)

Сохраните merger report из `android/app/build/outputs/logs/manifest-merger-release-report.txt`, merged и packaged XML из каталогов `android/app/build/intermediates/{merged,packaged}_manifests/release`, снимки автолинковки и граф Gradle. При проверке APK используйте исполняемые файлы Android SDK по указанным выше версиям. `$apk` задайте абсолютным путём к собранному файлу, `$rulePath` — путём внутри APK из таблицы ресурсов для каждого XML.

```powershell
Get-FileHash -Algorithm SHA256 -LiteralPath $apk
apksigner verify --verbose --print-certs $apk
apkanalyzer manifest print $apk
apkanalyzer manifest debuggable $apk
aapt dump badging $apk
aapt dump permissions $apk
aapt2 dump resources $apk
apkanalyzer resources xml --file $rulePath $apk
apkanalyzer dex code --class expo.modules.sqlite.BuildConfig $apk
```

Локальные помощники `step5-artifact.ps1`, `step5-verify-manifests.py` и `step5-verify-content.py` автоматизируют извлечение и сравнение базовой линии. Скрипты в `.smoke-logs/` привязаны к рабочему окружению. Перед повтором задайте в копиях помощников свои пути к SDK и сборке, а в сценариях устройства — выбранный тестовый AVD. При сравнении платёжной сборки сохраните исходные логи и результаты отдельно.

### Состав релиза

Три представления релизного манифеста согласованы. В merged и packaged XML совпадает весь файл. Expo удаляет декларацию `INTERNET` из шаблона и транзитивного Expo FileSystem. `expo.modules.updates.ENABLED=false`, URL обновлений и контроллер Expo Updates отсутствуют. Локальный плагин удаляет только метаданные `EmojiCompatInitializer` из провайдера AndroidX Startup и тем самым убирает путь к автоматической загрузке шрифта через системного посредника.

| Разрешение или компонент | Источник и доступ |
| --- | --- |
| `READ_EXTERNAL_STORAGE`, `WRITE_EXTERNAL_STORAGE` | Expo и Expo FileSystem 57.0.7. Обе декларации действуют до API 32 включительно (`maxSdkVersion=32`). Экспорт пользуется локальным URI с отдельным правом записи. |
| `SYSTEM_ALERT_WINDOW`, `VIBRATE` | Шаблон Expo. Штатные сценарии приложения не запрашивают оверлей и не вызывают API вибрации. |
| `com.alex8bits.seizure.local.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION` | AndroidX Core 1.18.0, signature-разрешение для динамических приёмников. |
| `MainActivity` | Экспортирована из шаблона Expo с `MAIN/LAUNCHER` и `VIEW/DEFAULT/BROWSABLE` для схемы `neurolog-local`. |
| `androidx.startup.InitializationProvider` | Не экспортирован. Запускает локальные `ProcessLifecycleInitializer` из AndroidX Lifecycle 2.10.0 и `ProfileInstallerInitializer` из ProfileInstaller 1.4.0. |
| `ProfileInstallReceiver` | Экспортирован, защищён `android.permission.DUMP`. Команды установки и сохранения профиля ART выполняются локально. |
| `FileSystemFileProvider` | Не экспортирован, `grantUriPermissions=true`. Разрешены `files-path` и `cache-path` при явной выдаче URI. В штатном экспорте используется отдельный системный SAF. |
| Прочие записи инициализации | SoLoader и AndroidX Core локально загружают нативные библиотеки и создают Android-компоненты. Метаданные `RNHeadlessAppLoader` имеются, объявленных Android services нет. |
| Android package visibility | Expo объявляет `VIEW https`, Expo FileSystem — `OPEN_DOCUMENT_TREE`, `report-docx` — `CREATE_DOCUMENT` и системные authority. Экспорт запускает `CREATE_DOCUMENT` с `EXTRA_LOCAL_ONLY`, проверяет системный пакет, authority и право записи. |

В APK присутствуют OkHttp 4.9.2, RN Networking/WebSocket, Expo Fetch, Asset, FileSystem и DomWebView. В исходниках проверены места запуска HTTP, WebSocket, фоновых задач и WebView. Штатные сценарии работают с локальным SQLite, системным SAF и встроенными ассетами. Сетевые строки в APK относятся к инфраструктуре и условным путям зависимостей, включая Metro, Expo Go, метаданные Manrope, справку и XML namespaces. Для пяти TTF Manrope совпали хеши с npm-пакетом. `USE_LIBSQL=false`. В Hermes и DEX поиск адреса сервера проекта, маршрутов API, обновления APK и признаков активной OTA, фоновых задач или телеметрии не дал совпадений. При сравнении проверяйте достижимость новых URL и транспортов из кода, манифеста и автолинковки. [Аудит артефакта](../.smoke-logs/step5-release-audit.md)

## Проверка устройства и логов

Использовались отдельные тестовые профили. Сверьте API, QEMU, пакет, SHA-256 APK и UID, установите release, сбросьте данные только тестового пакета, сохраните и после проверки восстановите исходные настройки сети. Сценарий начинается в авиарежиме без Wi-Fi и сети по умолчанию. Пройдите холодный запуск пустого журнала, ручную и быструю запись, редактирование и удаление, создание и изменение препарата, выбор периода, отмену системного диалога, сохранение DOCX и перезапуск. Проверьте MIME, ZIP и XML, включая точные символы Unicode. Открывайте просмотрщик вне измерительного окна UID приложения.

Обе платформы прошли этот маршрут. На API 24 формы проверены с ASCII, кириллица, спецсимволы, перевод строки и emoji отдельно проверены в пути от синтетической SQLite-записи до XML DOCX. Точные файлы сценария форм и Unicode открыты в LibreOffice в авиарежиме через отдельный тестовый провайдер с точечным grant. Хеш, заголовок и поверхность рендеринга сверены. Кириллица и спецсимволы отображаются, emoji в LibreOffice на API 24 не виден, XML содержит исходный символ. На API 36 Unicode введён в поля через тестовую IME с `InputConnection.commitText`, которая заменяла клавиатуру на время теста. LibreOffice открыл точный файл из системных «Загрузок» в авиарежиме.

На API 24 реально отказано в записи после выбора системного назначения. Тест остановил процесс через `kill -STOP`, выставил новому целевому файлу `0444` и продолжил процесс через `kill -CONT`. Приложение показало ошибку, частичный файл удалён. На API 36 отдельно проверено отклонение стороннего локального назначения до `openDocument` и скрытие стороннего облачного корня. Реальный отказ после принятия URI разрешённого системного источника на API 36 без root остаётся открытым.

Офлайн-окна API 24 в секундах — холодный запуск 2,84, журнал 53,77, препараты 28,23, период 8,13, сохранение 8,01, отмена 4,31, отказ 6,99, перезапуск 19,44, отдельный путь Unicode от SQLite до DOCX 21,30. На API 36 офлайн-сценарии подтверждены по действиям и состояниям UI. Замеры трафика и длительности окон с доступной сетью приведены ниже.

Для API 24 подготовьте изолированный AVD userdebug с root, LibreOffice Viewer и seed probe, подписанный тем же сертификатом, что release. Для API 36 используйте штатный образ без root с LibreOffice, тестовой IME и тестовым SAF-провайдером. Проверка файлов и D2D на API 36 использует отдельный инспектор с подписью release и контрольный APK с `allowBackup=true`.

Команды воспроизведения выполняйте из `mobile2/`. Проверяйте цель перед запуском любого помощника. `$testAvd` задаётся локально для каждой версии API, `$sha` — SHA-256 проверяемого APK, `$uriDocxSha` и `$formDocxSha` — хеши сохранённых синтетических DOCX соответствующего прогона. Перед `step5-api24-view/check.py` запомните сетевые настройки и включите авиарежим с выключенными Wi-Fi и мобильными данными (`1/0/0`). После просмотра восстановите исходное состояние.

```powershell
adb -s $testAvd shell getprop ro.kernel.qemu
adb -s $testAvd shell getprop ro.build.version.sdk
adb -s $testAvd shell pm path com.alex8bits.seizure.local
adb -s $testAvd shell dumpsys package com.alex8bits.seizure.local
adb -s $testAvd shell dumpsys connectivity
python -u .smoke-logs/step5-api24-device.py --apk .smoke-logs/step5-release.apk --sha256 $sha
python -u .smoke-logs/step5-api24-view/check.py - $uriDocxSha unicode
python -u .smoke-logs/step5-api24-view/check.py - $formDocxSha ui-chain
python -u .smoke-logs/step5-api36-device.py $sha --phase offline
python -u .smoke-logs/step5-api36-device.py $sha --phase online
```

При повторе на API 24 после сбоя открытия SAF URI продолжите сценарий с `--continue-run` при сохранённых результатах, совпавших хешах и пройденном офлайн-перезапуске. Через провайдер тестовой оснастки откройте сохранённые файлы по проверенным хешам. SHA-256 точного файла формы в базовом прогоне — `0995c74c6e85a0109c6f890816efb554205749c1f0b56b8e9f94893874717b6f`, Unicode-файла — `d63fa8daf1adb41f0ae80ab83041a67eb6f1674775bd50aa152ae20a85f89e82`. На API 36 при отказе прямого shell Intent откройте файл через системные «Загрузки» с проверкой точного заголовка и поверхности рендеринга.

### Сетевые измерения

При включённой сети сняты исходящие счётчики до и после каждого окна. API 24 — `adb shell cat /proc/net/xt_qtaguid/stats`, строки `tag=0x0`, оба набора счётчиков, все интерфейсы. API 36 — `adb shell dumpsys netstats --poll` с ответом `Forced poll`, затем `adb shell dumpsys netstats --help`, таблица BPF `mAppUidStatsMap`. На API 24 была активна сеть по умолчанию, на API 36 она также имела статус `VALIDATED`. Положительный контроль подключался под отдельным shell UID `2000` к локальному хосту через `10.0.2.2`. API 24 получил HTTP 200 и прирост 273 байта / 5 пакетов за 0,13 с. На API 36 хост получил 6080 байт, счётчик вырос на 6588 байт / 11 пакетов. UID приложения в обоих контролях остался на 0 / 0.

| API | UID приложения | UID проверенных посредников |
| --- | ---: | --- |
| 24 | 10064 | DocumentsUI 10009, Downloads и Media 10010, ExternalStorage 10013 |
| 36 | 10219 | DocumentsUI 10103, ExternalStorage 10102, Downloads 10101, тестовый провайдер 10218 |

| Замер | API 24, с | API 36, с |
| --- | ---: | ---: |
| Холодный запуск | 13,50 | 7,72 |
| Уход на главный экран и фон | 45,28 | 40,12 |
| Возврат в активное состояние | 11,59 | 5,54 |
| Журнал | 54,32 | 126,30 вместе с препаратами и периодом |
| Препараты | 28,68 | В общем окне операций |
| Период | 8,42 | В общем окне операций |
| Системный SAF и сохранение | 7,26 | 49,83 вместе с отменой и отклонением назначения |
| Отмена SAF | 4,45 | В общем окне SAF |
| Отказ записи или отклонение назначения | 8,04 | В общем окне SAF, отклонение |
| Перезапуск и чтение | 19,77 | 5,03 |

Во всех окнах дельта каждого перечисленного UID — **0 исходящих байт и 0 пакетов**. Это наблюдение относится к измеренным UID и интервалам. Просмотрщик запускался за их пределами. Атрибуция основана на счётчиках UID, отдельный захват пакетов и адресатов не выполнялся. По завершении сеть и исходная IME восстановлены.

### Логи

На API 24 применён `adb logcat -b all -v threadtime -v uid` с границами окон и PID. Из 8215 строк 1037 отнесены к UID приложения, 417 связаны с SAF. На API 36 использованы `adb logcat -d -b main -b system -b crash -v epoch --uid=<uid>` и отдельно системная выборка с `-v uid`. Офлайн просмотрены 513 строк приложения и 147 SAF, онлайн 527 и 158. В UID приложения на обоих API совпадений по синтетическим полям, сериализованному payload и URI не обнаружено. На API 36 совпадений в системной выборке также нет. На API 24 системный UID Downloads/Media записал сгенерированное имя выходного файла с датой или периодом в `MediaScannerReceiver` при сохранении и в `DownloadManager` при принудительном отказе. При диагностике просмотрщика наблюдались системные записи о URI. Синтетические значения комментария, названия и дозы препарата в этих сообщениях отсутствуют. При повторе сохраняйте только сводки по UID, PID, операциям, тегам и числу совпадений.

## Файлы, облачная копия и перенос

У релиза `allowBackup=false`, `fullBackupContent=@xml/seizure_backup_rules` и `dataExtractionRules=@xml/seizure_data_extraction_rules`. В обоих XML исключены `path="."` для `root`, `file`, `database`, `sharedpref`, `external`, `device_root`, `device_file`, `device_database`, `device_sharedpref`. На API 31+ правила есть в секциях `cloud-backup` и `device-transfer`. Обе ссылки разрешились в реальные ресурсы APK.

Android 16 QPR2 (API 36.1) добавляет отдельный режим `cross-platform-transfer` для iOS с параметрами `bundleId`, `teamId` и `contentVersion`. Базовая сборка выпускается только для Android, поэтому такого раздела и идентификаторов в правилах нет. Android исключает `no_backup` и `cache` независимо от XML. На системном образе 36.1 выполнение не проверялось. [Документация Android Auto Backup](https://developer.android.com/identity/data/autobackup#configure-cross-platform-transfers)

| Проверка | API 24 | API 36 |
| --- | --- | --- |
| Реальный путь БД | `no_backup/journal/journal.sqlite` по root-инспекции тестового эмулятора. | Тот же путь проверен отдельным инспектором, подписанным тестовым сертификатом. В контрольных снимках рядом с БД не было `-wal`, `-shm` и `-journal`. |
| Временный DOCX | Один `cache/report-docx-*.docx` при открытом picker. После успеха, отмены и фактического отказа его нет. После force-stop файл наблюдался и удалился на следующем запуске. | После успеха и отмены пусто. После force-stop и попытки Google D2D инспектор до Activity подтвердил один осиротевший файл, журнал и препарат. Следующая Activity удалила файл, обе записи в БД сохранились. |
| Экспорт в пользовательскую папку | Файл появляется в «Загрузках» вне закрытого каталога. | Файл в «Загрузках» сохранил SHA-256 `ab4d919f8a4a1d5ed3bce780e98ff43e0240e938aff2de5bcd4f04f2c4c8cbba` до и после D2D-эксперимента. Пакет после отказа не переустанавливали. |
| Облачное резервирование | Открыто. `bmgr list transports` вернул `No transports available`. | AOSP LocalTransport в режиме cloud отказал пакету с `Backup is not allowed`. Проверка выполнена в локальном тестовом режиме облачного копирования. |
| D2D через AOSP LocalTransport | Проверка современного D2D выполнялась на API 36. | Для релиза с БД, файлом в обычном `files/` и реальным осиротевшим DOCX получен `ERROR_PREFLIGHT` и `-1002` до появления архива. Отдельный контроль с `allowBackup=true` прошёл full backup, очистку данных и restore. `onUpdate`, `FULL_RESTORE`, `PACKAGE_RESTORE_FINISHED` и `restoreFinished: 0` подтверждены, контрольный файл восстановился побайтно. |
| Google D2D в тестовом режиме | Транспорт отсутствовал. | FullBackupAgent реально запустился. Транспорт сообщил `doesn't have any backup data`, отменил full backup и удалил частичный файл. Пакет завершился с `ERROR_PREFLIGHT` и `-1002`. |

Код AOSP LocalTransport возвращает `-1002` на preflight при размере `<=0`. Результат релиза согласуется с отсутствием данных для копии, размер устройство не вывело. Ни один D2D-транспорт не сформировал архив релиза. Списка файлов архива и наблюдения после успешного восстановления релиза до первой Activity нет. Положительный контроль backup/restore относится к AOSP LocalTransport. Для Google отдельно подтверждены запуск агента и результат отказа с явным сообщением об отсутствии данных. Политика приложения распространяется на его закрытые данные. Итоговый DOCX в пользовательском каталоге следует правилам ОС и файлового менеджера.

Для повтора выполните `python -u .smoke-logs/step5-files-backup.py $testAvd $sha` отдельно на API 24 и 36. На API 36 базовый сценарий завершился с кодом 1 на проверке, которая ожидала `Success` для пакета. До завершения сценарий зафиксировал отказ `ERROR_PREFLIGHT/-1002` и восстановил транспорт. Дополнительные прогоны `python -u .smoke-logs/step5-api36-backup-extra.py local` и `python -u .smoke-logs/step5-api36-backup-extra.py google` завершились с кодом 0 и подтвердили статус контроля и отказа. Запускайте их на сохранённом профиле сразу после preflight, до следующей Activity, пока осиротевший DOCX на месте. Для нового APK обновите `EXPECTED` в копии помощника либо используйте команды ниже вручную. Сохраните исходный транспорт, статус Backup Manager и настройки тестового режима.

```powershell
adb -s $testAvd shell bmgr enabled
adb -s $testAvd shell bmgr list transports
adb -s $testAvd shell settings get secure backup_local_transport_parameters
adb -s $testAvd shell bmgr transport com.android.localtransport/.LocalTransport
adb -s $testAvd shell bmgr enable true
adb -s $testAvd shell settings put secure backup_local_transport_parameters is_encrypted=true
adb -s $testAvd shell bmgr backupnow --monitor com.alex8bits.seizure.local
adb -s $testAvd shell settings put secure backup_local_transport_parameters 'is_encrypted=true,is_device_transfer=true'
adb -s $testAvd shell bmgr backupnow --monitor com.alex8bits.seizure.local
adb -s $testAvd shell bmgr backupnow --monitor local.step5.d2dcontrol
adb -s $testAvd shell bmgr list sets
adb -s $testAvd shell pm clear local.step5.d2dcontrol
adb -s $testAvd shell bmgr restore $restoreToken local.step5.d2dcontrol --monitor
adb -s $testAvd shell settings get secure backup_enable_d2d_test_mode
adb -s $testAvd shell settings put secure backup_enable_d2d_test_mode 1
adb -s $testAvd shell bmgr transport com.google.android.gms/.backup.migrate.service.D2dTransport
adb -s $testAvd shell bmgr backupnow --monitor com.alex8bits.seizure.local
adb -s $testAvd shell am instrument -w local.step5.inspect/.Inspect
```

Проверьте результат именно пакета, а также системные события, состав копии или восстановление контрольного файла. Если для релиза создана копия, восстановите на чистом профиле с той же подписью. До первой Activity проверьте наличие БД, её побочных файлов и временного DOCX, затем откройте приложение и проверьте записи и препараты. Общая строка `Backup finished with result: Success` требует подтверждения по конкретному пакету. В этом прогоне настройки обоих тестовых режимов, исходный транспорт и статус Backup Manager восстановлены. По завершении повтора удалите данные тестовой копии через `bmgr wipe` с именем тестового пакета и верните исходные параметры транспорта и включения.

Открытые проверки для следующей сборки — legacy backup на API 24 с доступным транспортом, отказ записи из разрешённого системного URI на API 36 и любой фактический перенос на другие устройства или OEM-транспорты. Проверка cloud на API 36 покрывает локальный режим AOSP. Настоящий облачный сервис и перенос на физическое устройство в этой базе не проверялись.

## Повторная приёмка после подключения RuStore Pay

1. Сохраните неизменный базовый APK и снимки проверки. Для платёжной сборки повторите с нуля `npm ci` по актуальному lock-файлу, clean prebuild и сборку release со встроенным JS в отдельной копии. Сохраните и сравните `app.json`, config plugins, lock, автолинковку, граф npm и `releaseRuntimeClasspath`, merger report, merged/packaged XML и манифест APK. Зафиксируйте хеши, версию, состав ABI, SDK, подпись и `debuggable`. Для каждого нового компонента укажите источник, условия старта, доступность, разрешения и выдачу URI. Сравните Hermes, DEX, URL, фоновые задачи, провайдеры, экспортируемые компоненты и конфигурацию OTA. Релизная сборка одна и содержит SDK. `INTERNET` в ней ожидается: укажите, что оно и прочие новые разрешения приходят из SDK.
2. Повторите офлайн-маршрут на API 24 и 36, включая чистый профиль, сообщения об ошибках, Unicode, DOCX, возврат и перезапуск. Повторите проверку логов и файлов. Проверьте облачный режим и рабочий D2D-транспорт положительным контролем. Зафиксируйте наблюдения до Activity и после запуска. Для каждого открытого сценария укажите причину и условия повтора.
3. Повторите положительный сетевой контроль. Снимите адресатов соединений UID приложения при холодном запуске, работе журнала, препаратов и отчёта, на экране поддержки, во время покупки и после выхода. Каждый адресат должен относиться к RuStore, платёжным посредникам или телеметрии SDK (`stats-dg.rustore.ru`, `apptracer.ru`). Общий трафик ОС не подтверждает обращения приложения.
4. Критерий приёмки (пересмотрено после уточнения границы данных владельцем) — обращения к серверу проекта и передача записей, препаратов, DOCX или сведений об использовании экранов блокируют приёмку. Служебная сеть SDK вне платёжного окна допустима. Сверьте исходное и итоговое рабочее дерево вне согласованной области теми же командами `git status` и `git diff`.
