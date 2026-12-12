// Small subset of D1, also implemented by the SQLite development server.
type Statement = {
  bind(...args: (string | number | null)[]): Statement;
  first<T>(): Promise<T | null>;
  run(): Promise<{ meta: { changes: number } }>;
};

export type Database = {
  prepare(sql: string): Statement;
  /** D1 commits the complete batch in order as a single transaction. */
  batch(statements: Statement[]): Promise<unknown>;
};
