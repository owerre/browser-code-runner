import { serve, table } from './serve.js';

const BASE = 'https://cdn.jsdelivr.net/npm/sql.js@1.14.2/dist/';

serve(
  async () => {
    // sql.js is a classic script, so it is loaded as text and given its own scope.
    const response = await fetch(`${BASE}sql-wasm.js`);
    if (!response.ok) throw new Error(`the download returned ${response.status}`);
    const initSqlJs = new Function(`${await response.text()}\nreturn initSqlJs;`)();
    return initSqlJs({ locateFile: (file) => BASE + file });
  },
  async (SQL, { code, setup }) => {
    const db = new SQL.Database(); // a new, empty database for every run
    try {
      if (setup) db.exec(setup);
      return { tables: db.exec(code).map(({ columns, values }) => table(columns, values)) };
    } finally {
      db.close();
    }
  },
);
