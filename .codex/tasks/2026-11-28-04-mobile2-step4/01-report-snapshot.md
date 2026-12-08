# 01. Локальный снимок отчёта за период

- **Глубина рассуждений:** high
- **Зависимости** — контракт хранения шага 2 и период шага 3.

## Цель и контекст

Получить итоговые числа и группы приступов одним чтением SQLite. Пикер и репозиторий уже определяют календарные и включительные границы. [ADR](../../thoughts/design/2026-11-28-04-mobile2-step4.md#L11-L15) · [Периоды](../../../mobile2/src/utils/period.ts#L15-L54) · [Репозиторий](../../../mobile2/src/storage/seizure-repository.ts#L111-L131) · [Группировка журнала](../../../mobile2/src/features/journal/journal-history.ts#L13-L27)

## Изменения и границы

- Добавить `readReport(seizures: Pick<SeizureRepository, 'list'>, filter: PeriodFilter, today: string): Promise<ReportSnapshot>`. Точный контракт снимка — `range: DateRange`, `periodLabel: string`, `totalEntries: number`, `daysWithSeizures: number`, `days: ReadonlyArray<ReportDay>`. `ReportDay` содержит `date: string` и `entries: ReadonlyArray<{ time: string; comment: string | null }>`. Поля снимка и групп доступны только для чтения.
- Вызвать `periodToRange`, затем один `list(range)`. Сохранить порядок репозитория и даты `localDate`, взять `HH:mm` из `localTime`, посчитать оба итога из групп. Использовать одну подпись периода для экрана и DOCX. Пресеты включают сегодня, `all` проходит без границ, произвольный диапазон учитывает обе даты без обрезки по сегодня.
- Предполагаемые файлы — `mobile2/src/features/report/report-snapshot.ts`, `mobile2/__tests__/report-snapshot.test.ts`. Экран, модуль Android, SQLite и общий пикер вне этой задачи.

## Критерии приёмки

- Тесты фиксируют один вызов репозитория и его параметры для пресетов, «Всё», диапазона с равными датами и диапазона с датой после сегодня. Обратные даты дают ошибку перед чтением.
- На строках внутри и вне диапазона подтвердить включительность SQLite. Проверить нулевой снимок, несколько приступов в день, совпадающее отображаемое время, исходный порядок, сохранённые дату и время при смене пояса, комментарии и ошибку чтения.
