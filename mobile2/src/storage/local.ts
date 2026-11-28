import { randomUUID } from 'expo-crypto';
import { createDatabase } from './database';
import { openJournalConnection } from './expo-sqlite';
import { createLocalRepositories } from './repositories';

export const localRepositories = createLocalRepositories(createDatabase(openJournalConnection));

export function newLocalId(): string {
    return randomUUID();
}
