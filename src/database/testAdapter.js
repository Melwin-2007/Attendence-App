/**
 * Async wrapper around Node's built-in node:sqlite (DatabaseSync) so Jest tests
 * execute the exact same database functions written for expo-sqlite.
 *
 * Also guards against calling outer `db` methods inside withExclusiveTransactionAsync:
 * every query inside the transaction callback MUST run on `txn`.
 */
import { DatabaseSync } from 'node:sqlite';

const DEFAULT_BUSY_TIMEOUT_MS = 5000;

function toPlainRow(row) {
  if (!row) return null;
  return { ...row };
}

function normalizeParams(params) {
  if (params.length === 1 && Array.isArray(params[0])) {
    return params[0];
  }
  return params;
}

/**
 * Applies the mandatory SQLite PRAGMAs matching connection.js.
 * @param {object} db
 */
function applyPragmasSync(rawDb) {
  rawDb.exec('PRAGMA foreign_keys = ON;');
  rawDb.exec('PRAGMA journal_mode = WAL;');
  rawDb.exec(`PRAGMA busy_timeout = ${DEFAULT_BUSY_TIMEOUT_MS};`);
}

/**
 * Wraps a DatabaseSync instance in the async expo-sqlite compatible interface.
 *
 * @param {DatabaseSync} rawDb
 * @param {{ applyPragmas?: boolean }} [options]
 */
export function wrapDatabaseSync(rawDb, { applyPragmas = true } = {}) {
  if (applyPragmas) {
    applyPragmasSync(rawDb);
  }

  let activeTransaction = false;
  let closed = false;

  function assertOpen() {
    if (closed) {
      throw new Error('Database connection is closed.');
    }
  }

  function createRunner(isTxnHandle) {
    function assertAllowed() {
      assertOpen();
      if (activeTransaction && !isTxnHandle) {
        throw new Error(
          'Query executed on outer `db` inside withExclusiveTransactionAsync. Use `txn` instead.'
        );
      }
    }

    return {
      async execAsync(sql) {
        assertAllowed();
        rawDb.exec(sql);
      },

      async runAsync(sql, ...params) {
        assertAllowed();
        const stmt = rawDb.prepare(sql);
        const result = stmt.run(...normalizeParams(params));
        return {
          lastInsertRowId: Number(result.lastInsertRowid),
          changes: Number(result.changes),
        };
      },

      async getFirstAsync(sql, ...params) {
        assertAllowed();
        const stmt = rawDb.prepare(sql);
        const row = stmt.get(...normalizeParams(params));
        return toPlainRow(row);
      },

      async getAllAsync(sql, ...params) {
        assertAllowed();
        const stmt = rawDb.prepare(sql);
        const rows = stmt.all(...normalizeParams(params));
        return rows.map((row) => ({ ...row }));
      },
    };
  }

  const outerRunner = createRunner(false);
  const txnRunner = createRunner(true);

  return {
    ...outerRunner,

    async withExclusiveTransactionAsync(task) {
      assertOpen();
      if (activeTransaction) {
        throw new Error('Nested withExclusiveTransactionAsync is not supported.');
      }

      rawDb.exec('BEGIN EXCLUSIVE;');
      activeTransaction = true;
      try {
        const result = await task(txnRunner);
        rawDb.exec('COMMIT;');
        return result;
      } catch (error) {
        try {
          rawDb.exec('ROLLBACK;');
        } catch (_rollbackError) {
          // Preserve the original failure that triggered rollback.
        }
        throw error;
      } finally {
        activeTransaction = false;
      }
    },

    async closeAsync() {
      if (closed) return;
      closed = true;
      rawDb.close();
    },

    /** Direct handle access for Node backup/test assertions only. */
    _raw: rawDb,
  };
}

/**
 * Opens an in-memory or file-backed node:sqlite database wrapped for async DB functions.
 *
 * @param {string} [filename=':memory:']
 * @param {{ applyPragmas?: boolean }} [options]
 */
export function openTestDatabase(filename = ':memory:', options = {}) {
  const rawDb = new DatabaseSync(filename);
  return wrapDatabaseSync(rawDb, options);
}
