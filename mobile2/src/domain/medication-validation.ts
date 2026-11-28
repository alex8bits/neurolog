import { isYmd } from './local-time';
import type { MedicationFields, MedicationUnit } from './local-types';

const UNITS: readonly MedicationUnit[] = ['pil', 'mg', 'ml', 'drop'];
const MAX_SCALED_DOSAGE = 99_999_999_999;

export const DOSAGE_FRACTION_DIGITS = 5;

type NormalizedMedicationFields = Omit<MedicationFields, 'dosage'> & { dosageScaled: number };

type MedicationValidation =
    | { valid: true; fields: NormalizedMedicationFields }
    | { valid: false; field: keyof MedicationFields };

function scaleDosage(value: string): number | null {
    const parts = typeof value === 'string' ? /^(\d+)(?:[.,](\d{1,5}))?$/.exec(value.trim()) : null;

    if (!parts) {
        return null;
    }

    const [, integer, fraction = ''] = parts;
    const scaled = Number(`${integer}${fraction.padEnd(DOSAGE_FRACTION_DIGITS, '0')}`);

    return scaled >= 1 && scaled <= MAX_SCALED_DOSAGE ? scaled : null;
}

function isCycleDays(days: number): boolean {
    return Number.isInteger(days) && days >= 1 && days <= 365;
}

export function validateMedicationFields(input: MedicationFields): MedicationValidation {
    const { name, dosage, unit, startDate, endDate, intakeDays, breakDays } = input;
    const displayName = typeof name === 'string' ? name.trim() : '';

    if (displayName === '' || Array.from(displayName).length > 255) {
        return { valid: false, field: 'name' };
    }

    if (!UNITS.includes(unit)) {
        return { valid: false, field: 'unit' };
    }

    if (!isYmd(startDate)) {
        return { valid: false, field: 'startDate' };
    }

    if (endDate !== null && (!isYmd(endDate) || endDate < startDate)) {
        return { valid: false, field: 'endDate' };
    }

    if (!isCycleDays(intakeDays)) {
        return { valid: false, field: 'intakeDays' };
    }

    if (!(intakeDays === 1 && breakDays === 0) && !isCycleDays(breakDays)) {
        return { valid: false, field: 'breakDays' };
    }

    const dosageScaled = scaleDosage(dosage);

    if (dosageScaled === null) {
        return { valid: false, field: 'dosage' };
    }

    return { valid: true, fields: { name: displayName, dosageScaled, unit, startDate, endDate, intakeDays, breakDays } };
}
