import { requireNativeModule } from 'expo';

interface JournalDirectoryModule {
    getJournalDirectory(): Promise<string>;
}

export async function getJournalDirectory(): Promise<string> {
    return requireNativeModule<JournalDirectoryModule>(
        'JournalDirectory',
    ).getJournalDirectory();
}
