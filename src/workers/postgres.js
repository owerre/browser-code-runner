import { PGlite } from 'https://cdn.jsdelivr.net/npm/@electric-sql/pglite@0.5.16/dist/index.js';
import { serve, table } from './serve.js';

// Starting PostgreSQL is slow, so one empty database is always being prepared for the next run.
async function prepare() {
  const db = new PGlite();
  await db.waitReady;
  return db;
}

let next = prepare();

serve(
  async () => {
    await next;
    return true;
  },
  async (_, { code, setup }) => {
    const db = await next;
    try {
      if (setup) await db.exec(setup);
      const results = await db.exec(code, { rowMode: 'array' });
      return {
        tables: results
          .filter(({ fields }) => fields.length)
          .map(({ fields, rows }) => table(fields.map((field) => field.name), rows)),
      };
    } finally {
      await db.close();
      next = prepare();
    }
  },
);
