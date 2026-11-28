export interface StoredMoment {
    occurredAtMs: number;
    localDate: string;
    localTime: string;
    utcOffsetSeconds: number;
    timeZone: string;
}

interface LocalIdentity {
    id: string;
    createdAtMs: number;
}

export interface LocalSeizure extends LocalIdentity, StoredMoment {
    comment: string | null;
}

export type MedicationUnit = 'pil' | 'mg' | 'ml' | 'drop';
export type MedicationStatus = 'planned' | 'active' | 'finished';

export interface MedicationFields {
    name: string;
    dosage: string;
    unit: MedicationUnit;
    startDate: string;
    endDate: string | null;
    intakeDays: number;
    breakDays: number;
}

export interface LocalMedication extends LocalIdentity, MedicationFields {}

export interface ListedMedication extends LocalMedication {
    status: MedicationStatus;
}

export interface DateRange {
    from?: string;
    to?: string;
}

export interface MedicationFilter extends DateRange {
    today: string;
    q?: string;
    status?: MedicationStatus;
}

export interface CreateSeizureInput extends LocalSeizure {
    nowMs: number;
}

export type SeizureChanges = { comment?: string | null } & (
    | { moment: StoredMoment; nowMs: number }
    | { moment?: never; nowMs?: never }
);

export type CreateMedicationInput = LocalMedication;
export type MedicationChanges = Partial<MedicationFields>;

export interface SeizureRepository {
    create(input: CreateSeizureInput): Promise<LocalSeizure>;
    getById(id: string): Promise<LocalSeizure | null>;
    update(id: string, changes: SeizureChanges): Promise<LocalSeizure>;
    delete(id: string): Promise<boolean>;
    list(range?: DateRange): Promise<LocalSeizure[]>;
}

export interface MedicationRepository {
    create(input: CreateMedicationInput): Promise<LocalMedication>;
    getById(id: string): Promise<LocalMedication | null>;
    update(id: string, changes: MedicationChanges): Promise<LocalMedication>;
    delete(id: string): Promise<boolean>;
    list(filter: MedicationFilter): Promise<ListedMedication[]>;
    suggestNames(query: string): Promise<string[]>;
}

export interface LocalRepositories {
    seizures: SeizureRepository;
    medications: MedicationRepository;
}

export type LocalErrorCode =
    | 'validation'
    | 'not_found'
    | 'conflict'
    | 'unavailable'
    | 'incompatible_schema';

export type ValidationIssue =
    | 'date'
    | 'time'
    | 'time_zone'
    | 'skipped_time'
    | 'stored_moment'
    | 'future_moment';

export class LocalDataError extends Error {
    constructor(
        readonly code: LocalErrorCode,
        readonly issue?: ValidationIssue,
    ) {
        super(code);
        this.name = 'LocalDataError';
    }
}
