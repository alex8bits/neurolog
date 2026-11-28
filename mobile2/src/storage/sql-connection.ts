export type SqlParameter = string | number | null;

export interface SqlExecutor {
    get<T>(sql: string, params?: readonly SqlParameter[]): Promise<T | null>;
    all<T>(sql: string, params?: readonly SqlParameter[]): Promise<T[]>;
    run(sql: string, params?: readonly SqlParameter[]): Promise<number>;
    exec(sql: string): Promise<void>;
}

export interface SqlConnection extends SqlExecutor {
    transaction<T>(work: () => Promise<T>): Promise<T>;
    close(): Promise<void>;
}
