export const MEDICATION_UNIT_OPTIONS = [
    { value: 'pil', label: 'таб.' },
    { value: 'mg', label: 'мг' },
    { value: 'ml', label: 'мл' },
    { value: 'drop', label: 'кап.' },
] as const;

/** Trim the canonical string without converting it to a decimal number. */
export function formatDosage(dosage: string): string {
    const [whole, fraction = ''] = dosage.split('.');
    const significantFraction = fraction.replace(/0+$/, '');

    return significantFraction ? `${whole},${significantFraction}` : whole;
}
