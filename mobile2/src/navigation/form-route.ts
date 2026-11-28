import type { useRouter } from 'expo-router';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type FormRouteId = { id: string | null; invalid: boolean };
type Router = ReturnType<typeof useRouter>;

/** Parse an optional Expo Router id. Repeated ids are invalid. */
export function parseFormRouteId(value: string | string[] | undefined): FormRouteId {
    if (value === undefined) return { id: null, invalid: false };

    if (typeof value !== 'string' || !UUID.test(value)) return { id: null, invalid: true };

    return { id: value, invalid: false };
}

export function returnFromForm(router: Router, fallback: '/' | '/medications'): void {
    if (router.canGoBack()) {
        router.back();
    } else {
        router.replace(fallback);
    }
}
