import { useEffect, useState } from 'react';

const SEARCH_DELAY_MS = 300;

/** A pending query has no visible results until the typing pause ends. */
export function useMedicationSearch(input: string): string | null {
    const query = input.trim();
    const [settled, setSettled] = useState('');

    useEffect(() => {
        const timer = setTimeout(() => setSettled(query), query === '' ? 0 : SEARCH_DELAY_MS);

        return () => clearTimeout(timer);
    }, [query]);

    if (query === '') {
        return '';
    }

    return query === settled ? query : null;
}
