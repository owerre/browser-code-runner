// Shared by every worker: load once, then answer one run at a time.
export const MAX_OUTPUT = 100_000; // characters
export const MAX_ROWS = 1_000;

export function serve(load, run) {
  const loading = load().then(
    (engine) => {
      postMessage({ type: 'ready' });
      return engine;
    },
    (error) => {
      postMessage({ type: 'failed', error: String(error?.message ?? error) });
      return null;
    },
  );

  onmessage = async ({ data }) => {
    const engine = await loading;
    if (!engine) return;
    let result;
    try {
      result = { ok: true, ...(await run(engine, data)) };
    } catch (error) {
      result = { ok: false, reason: 'error', output: error?.output ?? '', error: String(error?.message ?? error) };
    }
    postMessage({ type: 'done', result });
  };
}

export function table(columns, rows) {
  return { columns, rows: rows.slice(0, MAX_ROWS), truncated: rows.length > MAX_ROWS };
}
