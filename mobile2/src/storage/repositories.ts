import type { LocalRepositories } from '@/domain/local-types';
import type { DatabaseExecutor } from './database';
import { createMedicationRepository } from './medication-repository';
import { createSeizureRepository } from './seizure-repository';

export function createLocalRepositories(database: DatabaseExecutor): LocalRepositories {
    return {
        seizures: createSeizureRepository(database),
        medications: createMedicationRepository(database),
    };
}
