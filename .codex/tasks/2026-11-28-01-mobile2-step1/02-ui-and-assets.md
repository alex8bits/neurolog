# 02. Тема, ресурсы и выбор периода

- **Глубина рассуждений:** low
- **Зависимости** — исходники можно переносить параллельно с задачей 01. Проверка импортов требует её зависимостей и настройки алиаса `@`.

## Цель

Подготовить ресурсы, тему и компоненты, которыми воспользуются экраны шага 1.

## Контекст

Токены темы и UI-примитивы используют React Native. `PeriodPicker` получает значение и callback через props, использует нативный DateTimePicker и локальные календарные функции. [ADR, интерфейс](../../thoughts/design/2026-11-28-01-mobile2-step1.md#L53-L59) · [mobile/app.json:9](../../../mobile/app.json#L9-L22) · [mobile/src/theme/tokens.ts:2](../../../mobile/src/theme/tokens.ts#L2-L64) · [mobile/src/components/PeriodPicker.tsx:1](../../../mobile/src/components/PeriodPicker.tsx#L1-L34)

## Изменения и контракт

1. Перенести исходные `icon.png`, `splash-icon.png`, `adaptive-icon.png` в `mobile2/assets/images/` с теми же именами. В `src/theme/tokens.ts` сохранить используемые токены цветов, размеров и Manrope.
2. Перенести `AppText`, `BaseButton`, `PrimaryButton`, `OutlineButton` и `SegmentedControl` в `src/components/ui/`. Сохранить именованные экспорты. Для кнопок сохранить `title: string` и поддержку нативных `disabled` и `onPress`. Состояние недоступности должно быть доступно экранному диктору. [mobile/src/components/ui/BaseButton.tsx:6](../../../mobile/src/components/ui/BaseButton.tsx#L6-L46)
3. Перенести `PeriodPicker({ value, onChange })` в `src/components/PeriodPicker.tsx` и сохранить управляемый контракт `value: PeriodFilter`, `onChange: (next: PeriodFilter) => void`. Пресеты — `today | last7 | last30 | all`. Для `{ kind: 'custom', from, to }` границы имеют формат `YYYY-MM-DD`. Валидный выбор допускает равные даты, обратный диапазон блокирует применение. Использовать только необходимые локальные функции форматирования, разбора и проверки дат. [mobile/src/utils/period.ts:13](../../../mobile/src/utils/period.ts#L13-L19) · [mobile/src/utils/period.ts:57](../../../mobile/src/utils/period.ts#L57) · [mobile/src/utils/time.ts:53](../../../mobile/src/utils/time.ts#L53) · [mobile/src/utils/ymd.ts:8](../../../mobile/src/utils/ymd.ts#L8)

## Границы

Задача владеет `mobile2/assets/` и `mobile2/src/`. Конфигурации и установка зависимостей принадлежат задаче 01, экранные файлы и загрузка шрифтов — задаче 03. Из исходного проекта используются только файлы, нужные навигационному каркасу. Карточки с DTO API, статусы очереди, заглушки недоступности сети и генератор PNG не входят в граф импортов.

## Предполагаемые файлы

`mobile2/assets/images/{icon,splash-icon,adaptive-icon}.png`, `mobile2/src/theme/tokens.ts`, `mobile2/src/components/ui/{AppText,BaseButton,PrimaryButton,OutlineButton,SegmentedControl}.tsx`, `mobile2/src/components/PeriodPicker.tsx`, `mobile2/src/utils/{period,time,ymd}.ts`.

## Проверка

- Все три PNG совпадают с исходными и находятся по путям из Expo-конфигурации.
- После задачи 01 проходят `npm run lint:check` и `npm run types:check` для перенесённых исходников. Импорты разрешаются внутри `mobile2/` и его npm-зависимостей.
- Экран отчёта из задачи 03 может использовать `PeriodPicker` без адаптера или провайдера. Проверку применимости равных дат и отказа для обратного диапазона включить в задачу 04.
