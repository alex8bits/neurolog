# Совместимость RuStore Pay с автономным Android-клиентом

28 ноября 2026 года · [задача 02](../../.codex/tasks/2026-11-28-06-mobile2-step6/02-sdk-compatibility.md) · [ADR шага 6](../../.codex/thoughts/design/2026-11-28-06-mobile2-step6.md)

**Допуск к задачам 03–06 открыт (пересмотрено 28 ноября 2026).** Штатный Pay SDK 11.2.0 ставит метрику в очередь при запуске процесса до действия пользователя. В архиве подтверждены путь отправки и периодическая задача, сохраняемая при перезагрузке. Поддерживаемого способа это отключить нет. Исходный вывод «заблокировано» опирался на прежнюю формулировку дорожной карты, где сеть вне платежа запрещалась. Владелец уточнил границу данных: запрещены сервер проекта, учётные записи и передача данных журнала, а служебная телеметрия SDK в RuStore допустима. Поэтому используется штатный SDK с автоинициализацией. Неопределённость при обрыве до сохранения `purchaseId` закрывается правилом ADR: статус показывается как неизвестный, и пользователь может явно снять попытку. [ADR шага 6](../../.codex/thoughts/design/2026-11-28-06-mobile2-step6.md) · [Дорожная карта](../../docs/mobile2-roadmap.md) · [Kotlin/Java 11.2.0](https://www.rustore.ru/help/sdk/pay/kotlin-java/11-2-0)

## Версии и зависимости

В официальном Maven у `ru.rustore.sdk:pay` значения `latest` и `release` равны `11.2.0`. BOM `2026.10.01` выбирает ту же версию. Официальный React Native wrapper `ru.rustore.sdk-wrapper.react-native:pay:11.2.0` по POM и `.module` подключает этот же SDK при исполнении. Исторический BillingClient прекратил обработку платежей с 1 августа 2026 года согласно документации RuStore. Поддерживаемый способ отключить неплатёжную телеметрию по опубликованным инструкциям Kotlin/Java, React Native, зависимостям и миграции не найден. В байткоде `RuStorePayClientProvider` есть диагностическая подсказка о ручной инициализации через удаление провайдера. Публичная инструкция 11.2.0 описывает автоматическую инициализацию. Первый ручной вызов того же `provide` запускает тот же путь метрик с отложенной отправкой. [Maven metadata](https://nexus-external.rustore.ru/repository/maven-rustore-exposed/ru/rustore/sdk/pay/maven-metadata.xml) · [BOM](https://nexus-external.rustore.ru/repository/maven-rustore-exposed/ru/rustore/sdk/bom/2026.10.01/bom-2026.10.01.pom) · [React Native .module](https://nexus-external.rustore.ru/repository/maven-rustore-exposed/ru/rustore/sdk-wrapper/react-native/pay/11.2.0/pay-11.2.0.module) · [Миграция с BillingClient](https://www.rustore.ru/help/sdk/payments/kotlin-java/migration)

Проверены 13 пар POM/AAR из официального Maven RuStore и Maven Central. Gradle 9.3.1 с JDK 17 разрешил граф SDK в отдельном проекте с конфигурацией `sdkAudit` (`Usage.JAVA_RUNTIME`, принимает AAR и JAR). В отчёте отсутствуют строки `FAILED`. Итоговые версии общих зависимостей Expo и состав объединённого платежного манифеста остаются открытыми до сборки. Базовый `releaseRuntimeClasspath` шага 5 содержит Expo/RN, AndroidX и OkHttp 4.9.2. Pay, RuStore и Tracer в нём отсутствуют. [Pay POM](https://nexus-external.rustore.ru/repository/maven-rustore-exposed/ru/rustore/sdk/pay/11.2.0/pay-11.2.0.pom) · [Базовая линия Android](android-autonomy.md#состав-релиза)

| Артефакт | SHA-256 |
| --- | --- |
| `pay:11.2.0` AAR | `2794a0decc1ad2529f068e753180c16ade6f448c902cf4eb2b1701570132453c` |
| `pay:11.2.0` POM | `a79beecc889c43f00f99598a862980ff30e5c3e0dcd013581ebc432aa5204b5b` |
| `metrics:10.5.2` AAR | `a3810a34d24908dbf287604bf88dfca0be29b85153fdd6a22c0091837be28097` |
| React Native wrapper Pay 11.2.0 AAR | `6196e568a9680262a78d4047512bc3cc9b7dcac89dda6afa549c9154c8dbc74a` |
| `tracer-lite-crash-report:1.4.0` AAR | `d12973305bb7e18fe25f91f047b34f2399e5380d5e81ff9bb51dc56b58dd1e39` |

| Ветка графа | Наблюдения по POM, архивам и байткоду |
| --- | --- |
| Pay 11.2.0 | `INTERNET`, `ACCESS_NETWORK_STATE`. Включённый и неэкспортированный `RuStorePayContentProvider` с authority `${applicationId}.sdk.pay`. `PayActivity` с `singleTask`, без собственных intent filters и без явного `exported` в AAR. В `queries` указаны платёжный сервис и 171 пакет, в том числе Тестовый банк. |
| Imaging 10.5.2 | `INTERNET`, `ACCESS_NETWORK_STATE`. Включённый и неэкспортированный `ImageLoaderContentProvider` с authority `${applicationId}.sdk.imaging` создаёт загрузчик в `attachInfo`. В архиве есть HTTP-загрузчик по URL. Запрос при создании провайдера не установлен. |
| Metrics 10.5.2 | `INTERNET`, `ACCESS_NETWORK_STATE`, `RECEIVE_BOOT_COMPLETED`. Неэкспортированный `SendMetricsEventJobService` защищён `BIND_JOB_SERVICE`. |
| Analytics, installidentifier, userprofile 10.5.0 | У analytics есть `queries` для аналитического провайдера. В коде есть `bindService` к RuStore по действиям `ru.vk.store.provider.analytics.RemoteAnalyticsProvider`, `ru.vk.store.provider.RuStoreInstallIdentifierProvider` и `ru.vk.store.provider.user.RemoteUserProfileProvider`. Installidentifier объявляет `INTERNET`. Собственных Android-компонентов у этих трёх архивов нет. |
| Core и reactive 10.5.0 | Core добавляет видимость `ru.vk.store`, `ru.vk.store.qa` и `VIEW/BROWSABLE https`. В Core есть обработка внешних intents. Оба архива без собственных startup-компонентов. |
| Tracer 1.4.0 | `tracer-lite-crash-report → tracer-lite-commons → tracer-base → tracer-manifest` с ограничениями версий `tracer-platform`. Commons объявляет `INTERNET` и `ACCESS_NETWORK_STATE`. У четырёх AAR нет Android-компонентов. Pay может лениво создать `TracerCrashReportLite` и передать исключение, например при SSL-ошибке WebView. В конфигурации есть `sdk-api-rf.apptracer.ru` и `sdk-api.apptracer.ru`. |

Pay также тянет Kotlin, AndroidX Core, Activity, Fragment, Lifecycle, RecyclerView и Material. Декларации разрешений и дополнительных компонентов в платёжном APK подлежат проверке по merger report, включая `ACCESS_WIFI_STATE`, упомянутое в инструкции, но отсутствующее в проверенных 13 AAR. [Pay AAR](https://nexus-external.rustore.ru/repository/maven-rustore-exposed/ru/rustore/sdk/pay/11.2.0/pay-11.2.0.aar) · [Metrics AAR](https://nexus-external.rustore.ru/repository/maven-rustore-exposed/ru/rustore/sdk/metrics/10.5.2/metrics-10.5.2.aar) · [Tracer POM](https://repo.maven.apache.org/maven2/ru/ok/tracer/tracer-lite-crash-report/1.4.0/tracer-lite-crash-report-1.4.0.pom) · [Инструкция RuStore](https://www.rustore.ru/help/sdk/pay/kotlin-java/11-2-0)

## Запуск, делегирование и граница сети

1. `RuStorePayContentProvider.attachInfo` читает параметры приложения и вызывает `RuStorePayClientProvider.provide` при создании процесса. При первом вызове `provide` подписывается на цепочку `provide$1`, которая передаёт в `MetricsClient.send` событие `sdkInfo` с полями `sdkName`, `sdkType`, `sdkVersion`, `package_name` и доступным `appVersion`. JS в этом пути не участвует. [Pay AAR](https://nexus-external.rustore.ru/repository/maven-rustore-exposed/ru/rustore/sdk/pay/11.2.0/pay-11.2.0.aar)
2. Metrics присваивает событию UUID и сохраняет его в SQLite. В `internal.s` первый вызов отправки запускает обработку очереди и планирует JobScheduler. В `internal.z0` заданы период 1440 минут, `NETWORK_TYPE_ANY`, `setPersisted(true)` и ID задачи `88123556`. `SendMetricsEventJobService` запускает обработку очереди. `internal.e` и `internal.y` реализуют HTTPS POST с адресом по умолчанию `https://stats-dg.rustore.ru/v1/send_custom_event_batch`. Таким образом статически установлен путь до сетевого транспорта, в том числе с очередью, которая может отправляться после возврата сети или перезагрузки. Факт, время и UID реального соединения не измерялись. [Metrics AAR](https://nexus-external.rustore.ru/repository/maven-rustore-exposed/ru/rustore/sdk/metrics/10.5.2/metrics-10.5.2.aar) · [Android JobInfo.Builder](https://developer.android.com/reference/android/app/job/JobInfo.Builder)
3. Pay может связываться со службой `ru.vk.store.provider.RuStorePaymentInfoProvider` через Binder. Наряду с отдельными путями analytics, installidentifier и userprofile присутствует запуск внешнего приложения через `ACTION_VIEW`. У Pay есть собственные HTTP-клиенты и WebView. Поэтому отсутствие байтов на UID приложения само по себе не исключает вызовов через UID RuStore, браузера, WebView или банка. Фактический трафик и адресаты посредников по этим веткам не наблюдались. [Pay AAR](https://nexus-external.rustore.ru/repository/maven-rustore-exposed/ru/rustore/sdk/pay/11.2.0/pay-11.2.0.aar)

Граница по пересмотренному ADR: обращения SDK к RuStore, его платёжным посредникам и сервисам телеметрии SDK (metrics `stats-dg.rustore.ru`, Tracer `apptracer.ru`) допустимы в любое время. Запрещены обращения к серверу проекта и передача данных журнала, препаратов, DOCX и сведений об использовании экранов. В Pay найдены основные и резервные адреса `api-m.rustore.ru` и `api.rustore.ru` для каталога, платёжного шлюза и анонимной сессии. Их назначение следует из `BuildConfig`, фактический список адресов, включая эквайера, проверяется для каждого способа оплаты. Допустимые данные приложения ограничены фиксированным SKU, количеством 1, случайным `orderId`, идентификаторами пакета и RuStore-приложения, а для восстановления — идентификатором и статусом покупки. RuStore и банк могут обрабатывать необходимые авторизационные и платёжные данные в своём интерфейсе. Приложение не передаёт `developerPayload`, `appUserId`, `appUserEmail`, записи журнала, препараты и DOCX. Блокируют приёмку только обращения к серверу проекта и передача локальных данных. `INTERNET` входит в единственную релизную сборку с SDK. [ADR шага 6](../../.codex/thoughts/design/2026-11-28-06-mobile2-step6.md) · [Kotlin/Java 11.2.0](https://www.rustore.ru/help/sdk/pay/kotlin-java/11-2-0)

## Восстановление без сервера

| Сценарий | Что подтверждает контракт 11.2.0 |
| --- | --- |
| Старт и повтор того же SKU | `purchase(params, PreferredPurchaseType.ONE_STEP, …)` принимает потребляемый SKU и `orderId`. Одностадийный платёж проходит без отдельного подтверждения разработчика, расходуемый SKU допускает повторную покупку. Перед новым явным запуском нужен отдельный локальный `orderId` после разрешения предыдущей попытки. Гарантия идемпотентного повтора `purchase` с тем же `orderId` не указана. |
| SDK выдал ID | `PurchaseEventListener.onPurchaseCreated(purchaseId, invoiceId)` позволяет сохранить `purchaseId` раньше итогового ответа. При известном ID можно явно вызвать `getPurchase(purchaseId)`. Для `ProductPurchase` сверяются `purchaseId`, SKU и сохранённый `orderId`. `CONFIRMED` подтверждает списание. `PAID` означает холд для двухстадийной покупки. `INVOICE_CREATED`, `PROCESSING` и неизвестный исход требуют дальнейшей сверки. |
| Сохранён только `orderId` | `getPurchases(productType = CONSUMABLE_PRODUCT, purchaseStatus = null, acknowledgementState = null)` позволяет поискать точное совпадение SKU и `orderId` в возвращённом списке. У метода нет фильтра или запроса по одному `orderId`. Фильтр только по `CONFIRMED` скрыл бы другие доступные статусы. Документация не гарантирует полноту списка по незавершённым и окончательно неуспешным попыткам. При обрыве до `onPurchaseCreated` или до сохранения его результата остаётся окно неопределённости. |
| Пустой список, анонимная покупка, смена аккаунта, потеря сети | Пустой или недоступный ответ оставляет `pending`. Анонимный список связан с текущим устройством, а при авторизации SDK возвращает покупки соответствующего пользователя. Переключение контекста может скрыть попытку. При недоказанном результате запись сохраняется, и новая покупка не запускается автоматически. По ADR пользователь видит неизвестный статус и может явно снять попытку («Забыть платёж»), после чего новая покупка доступна по отдельному нажатию. Бессрочной блокировки нет. |
| Закрытие шторки и конец попытки | `ProductPurchaseCancelled` сообщает о закрытии до получения результата и может содержать `purchaseId`. Только совпавшая покупка с доказанным конечным статусом позволяет закрыть попытку. Для отрицательных исходов требуется подтвердить трактовку соответствующих `CANCELLED`, `REJECTED` или `EXPIRED` в песочнице. Принятое правило: `ProductPurchaseCancelled` без `purchaseId`, когда и `onPurchaseCreated` его не сообщал, закрывает попытку как отмену, потому что исключение строится из состояния шторки (`internal.ms`, поле `yk$b$a.a`), и без ID покупка и счёт не создавались. С известным `purchaseId` статус один раз проверяется через `getPurchase`, а недоказанный итог остаётся `pending`. |
| Банковский callback | Публичный пример вызывает `proceedIntent` при холодном `onCreate` с пустым `savedInstanceState` и при тёплом `onNewIntent`. В AAR `internal.a2` строит URI `<scheme>://rustore/sdkPay/back`. SDK проверяет наличие этой строки в URI и наличие в памяти `Sbp` или `SberPay` с `purchaseId`. Функция не извлекает IDs из URI, при пустом состоянии `internal.rd` сразу возвращается. Ссылка сама по себе не восстанавливает попытку после гибели процесса. Нужны точное сопоставление action, scheme, host и path на стороне приложения, локальная попытка и проверенный статус SDK. Параметры фактического callback и холодный возврат проверяются в песочнице. |

Клиентские возможности проверены по публичному API и опубликованным классам. Вызовы в песочнице не выполнялись. Серверный поиск по `invoiceId` требует этого ID. Вариант по `appUserId` требует передать этот идентификатор при покупке и авторизоваться в Public API, для чего используется приватный ключ разработчика. Список счетов по приложению и дате возвращает `orderId` для сверки. Он требует авторизации в Public API и находится за пределами клиентского сценария. [Список счетов в Public API](https://www.rustore.ru/help/work-with-rustore-api/api-subscription-payment/applications-appid-invoices) Возврат из банка по ссылке продолжает обработку платежа. Возмещение уже списанной суммы — отдельная операция RuStore Консоли. [API Kotlin/Java](https://www.rustore.ru/help/sdk/pay/kotlin-java/11-2-0) · [Анонимные платежи](https://www.rustore.ru/help/developers/monetization/without-rustore-app) · [Создание платного товара](https://www.rustore.ru/help/developers/monetization/create-paid-product-in-application) · [API по invoiceId](https://www.rustore.ru/help/work-with-rustore-api/api-subscription-payment/v2-purchase-invoiceid) · [API по appUserId](https://www.rustore.ru/help/work-with-rustore-api/api-subscription-payment/purchase-list-appuserid) · [Авторизация API](https://www.rustore.ru/help/work-with-rustore-api/api-authorization-process) · [Возмещение платежа](https://www.rustore.ru/help/developers/monetization/manage-payments)

## Устройство и оставшиеся прогоны

| ADB | Результат проверки |
| --- | --- |
| `emulator-5562`, `mobile2_step4_api36` | API 36, подключён. `pm path ru.vk.store` и поиск пакетов RuStore дали пустой результат. На момент проверки авиарежим включён, `tcpdump` в shell не найден, shell без root. |
| `emulator-5564`, `mobile2_step4_api24` | API 24, подключён. Те же проверки пакета дали пустой результат. На момент проверки авиарежим включён, `/system/xbin/tcpdump` доступен в root shell. |

Других устройств в `adb devices -l` не было. Для песочницы нужны устройство с RuStore, авторизованный VK ID с включённым тестовым режимом, приложение после первой модерации, Console Application ID и SKU. SDK в общем случае требует совпадения пакета и сертификата с опубликованным APK. Для первой, ещё не опубликованной карточки остаётся подтвердить, подходит ли модерация базового APK и какой сертификат применять для тестовой сборки. Тест СБП для разового товара требует Тестовый банк. Успешный и неуспешный сценарии выполняются только при видимой отметке «Тестовая покупка». Сценарий приёма платежей без RuStore использует тот же Pay SDK. Он доступен для реальных платежей, но публичная инструкция исключает тестирование без авторизации и вне RuStore. Для проверки анонимной покупки нужна подтверждённая RuStore среда без реальных списаний. Действия в Консоли, обращения в поддержку и платежи в рамках проверки не выполнялись. [Условия карточки и подписи](rustore-product-approval.md) · [Инструкция SDK](https://www.rustore.ru/help/sdk/pay/kotlin-java/11-2-0) · [Платежи без RuStore](https://www.rustore.ru/help/developers/monetization/without-rustore-app) · [Условия песочницы](https://www.rustore.ru/help/developers/monetization/sandbox) · [Тестовый режим](https://www.rustore.ru/help/developers/monetization/sandbox/enable-test-mode) · [Тестирование Pay SDK](https://www.rustore.ru/help/developers/monetization/sandbox/testing-sdk-pay)

SHA-256 базового release `mobile2/.smoke-logs/step5-release.apk` повторно совпал с `724184b1fcb41a55a74f518f412e80e504af6f284f16a86fb13b03f8d3a67fc2`. Платёжный release со встроенным JS, объединённый манифест и `releaseRuntimeClasspath` платёжного приложения на момент первичной проверки не собирались. Они получаются в задаче 03. Сравнение пока ограничено базовым APK и статически проверенным составом SDK. [Базовая линия Android](android-autonomy.md)

Для приёмки платёжной сборки выполните clean prebuild и release со встроенным JS. Сохраните различия APK, графа Gradle и итогового манифеста с базой шага 5 и укажите источник каждого нового разрешения и компонента. Сетевой замер подтверждает, что все соединения приложения и SDK идут к доменам RuStore, платёжных посредников и телеметрии SDK, а к серверу проекта нет ни одного. Нулевой трафик вне платёжного окна не требуется. В песочнице сверяйте разрешение каждой локальной попытки с тестовой историей, включая два успешных платежа одного SKU, отмену, отказ, обрыв до и после сохранения `purchaseId`, «Забыть платёж» и возвраты из Тестового банка. [Протокол шага 5](android-autonomy.md#повторная-приёмка-после-подключения-rustore-pay) · [Android Emulator](https://developer.android.com/studio/run/emulator-commandline)

## Воспроизведение статической проверки

В локальной временной папке `$env:TEMP\seizure-step6-sdk-e0def3ba` сохранены архивы и POM, извлечённые манифесты, `audit_archives.py`, `sdk-audit.log`, `pay-startup.txt`, `metrics-transport.txt` и `callback.txt`. Конфигурация Gradle и команды ниже позволяют повторить проверку после очистки этой папки.

В отдельном каталоге загрузите `maven-metadata.xml`, BOM, POM/AAR и RN `.module` по указанным ссылкам. Координаты веток задают Maven-путь `<group с / вместо .>/<artifact>/<version>/<artifact>-<version>.<расширение>`. Используйте Maven RuStore для `ru.rustore.*` и Maven Central для `ru.ok.tracer`. Из каждого AAR извлеките `classes.jar` и `AndroidManifest.xml` через `jar xf <artifact>.aar classes.jar AndroidManifest.xml` в отдельную папку.

Для графа Gradle создайте в отдельном каталоге `settings.gradle` с `rootProject.name = 'step6-rustore-dependency-audit'` и следующий `build.gradle`.

```groovy
plugins {
    id 'java-library'
}

configurations {
    sdkAudit {
        canBeConsumed = false
        canBeResolved = true
        extendsFrom implementation
        attributes.attribute(Usage.USAGE_ATTRIBUTE, objects.named(Usage, Usage.JAVA_RUNTIME))
    }
}

repositories {
    exclusiveContent {
        forRepository {
            maven { url = uri('https://nexus-external.rustore.ru/repository/maven-rustore-exposed') }
        }
        filter { includeGroupByRegex('ru\\.rustore\\..*') }
    }
    google()
    mavenCentral()
}

dependencies {
    implementation(platform('ru.rustore.sdk:bom:2026.10.01'))
    implementation('ru.rustore.sdk:pay')
}
```

Команда `gradle dependencies --configuration sdkAudit --max-workers=2 --console=plain` завершилась с кодом 0 и разрешила все ветки. Первая проба со стандартным `runtimeClasspath` плагина `java-library` вывела `FAILED` для Android AAR из-за требования JAR. В выводе `sdkAudit` проверяется отсутствие `FAILED` отдельно от кода выхода.

```powershell
Get-FileHash -Algorithm SHA256 -LiteralPath $payAar, $metricsAar, $baselineApk
javap -p -c -classpath $payJar ru.rustore.sdk.pay.RuStorePayContentProvider ru.rustore.sdk.pay.RuStorePayClientProvider 'ru.rustore.sdk.pay.RuStorePayClientProvider$provide$1'
javap -p -c -classpath $metricsJar ru.rustore.sdk.metrics.MetricsClient ru.rustore.sdk.metrics.internal.s ru.rustore.sdk.metrics.internal.z0 ru.rustore.sdk.metrics.internal.e ru.rustore.sdk.metrics.internal.y ru.rustore.sdk.metrics.internal.presentation.SendMetricsEventJobService
javap -p -c -classpath $payJar ru.rustore.sdk.pay.IntentInteractor ru.rustore.sdk.pay.internal.a2 ru.rustore.sdk.pay.internal.rd 'ru.rustore.sdk.pay.internal.qd$e' 'ru.rustore.sdk.pay.internal.qd$f'
javap -p -classpath $payJar ru.rustore.sdk.pay.PurchaseInteractor ru.rustore.sdk.pay.model.ProductPurchase ru.rustore.sdk.pay.callback.PurchaseEventListener
adb devices -l
adb -s $device shell getprop ro.build.version.sdk
adb -s $device shell pm path ru.vk.store
adb -s $device shell 'pm list packages -u | grep -Ei "rustore|ru[.]vk[.]store"'
adb -s $device shell settings get global airplane_mode_on
adb -s $device shell 'command -v tcpdump'
```

Для команды `Get-FileHash` задайте пути к указанным AAR и базовому APK. Для `javap` используйте извлечённые JAR, для ADB — серийный номер эмулятора. Для проверки делегирования сопоставьте `ru.rustore.sdk.pay.internal.v1`, `ru.rustore.sdk.analytics.AnalyticsEventProvider`, `InstallIdentifierProvider$retrieveInstallIdentifierInternal$1` и `UserProfileProvider$getUserProfileInternal$1` в соответствующих JAR.
