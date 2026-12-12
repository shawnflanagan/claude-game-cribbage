/// <reference types="node" />
import { DatabaseSync } from 'node:sqlite';
import type { Database } from './database';

// Used by tests and the development server only. Exercise the same statements,
// constraints and transaction boundaries as the hosted D1 database.
export function localDatabase(schema: string): Database {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(schema);
  type Bound = ReturnType<Database['prepare']>;
  const execute = new WeakMap<Bound, () => number>();
  return {
    prepare(sql) {
      const statement = sqlite.prepare(sql);
      function bind(...args: (string | number | null)[]): Bound {
        const run = () => Number(statement.run(...args).changes);
        const bound: Bound = {
          bind,
          first<T>() {
            return Promise.resolve(
              (statement.get(...args) as T | undefined) ?? null,
            );
          },
          run() {
            return Promise.resolve({ meta: { changes: run() } });
          },
        };
        execute.set(bound, run);
        return bound;
      }
      return bind();
    },
    batch(statements) {
      sqlite.exec('BEGIN');
      try {
        for (const stmt of statements) {
          const run = execute.get(stmt);
          if (!run) throw new Error('Unknown statement');
          run();
        }
        sqlite.exec('COMMIT');
        return Promise.resolve();
      } catch (error) {
        sqlite.exec('ROLLBACK');
        throw error;
      }
    },
  };
}
