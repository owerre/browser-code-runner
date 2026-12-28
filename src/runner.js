const WORKERS = {
  python: './workers/python.js',
  sqlite: './workers/sqlite.js',
  postgres: './workers/postgres.js',
};

export const LANGUAGES = Object.keys(WORKERS);

/**
 * Create a runner for one language. Code runs in a web worker, so the page stays responsive
 * and a program that never ends can be stopped.
 */
export function createRunner(language) {
  if (!Object.hasOwn(WORKERS, language)) {
    throw new Error(`Unknown language "${language}". Use one of: ${LANGUAGES.join(', ')}.`);
  }

  let worker = null;
  let loading = null;
  let job = null; // the run in progress
  let queue = Promise.resolve();

  function start() {
    if (loading) return loading;
    const current = new Worker(new URL(WORKERS[language], import.meta.url), { type: 'module' });
    worker = current;
    loading = new Promise((resolve, reject) => {
      current.onmessage = ({ data }) => {
        if (data.type === 'ready') resolve();
        else if (data.type === 'failed') {
          shutDown();
          reject(new Error(`Could not load ${language}: ${data.error}`));
        } else if (job) job.finish(data.result);
      };
      current.onerror = (event) => {
        const message = event.message || 'the worker did not start';
        shutDown();
        reject(new Error(`Could not load ${language}: ${message}`));
        job?.finish({ ok: false, reason: 'error', error: message });
      };
      current.rejectLoading = reject;
    });
    return loading;
  }

  function shutDown() {
    worker?.terminate();
    worker = null;
    loading = null;
  }

  async function runNow(code, { setup = '', timeout = 5000 } = {}) {
    await start(); // the first download does not count against the timeout
    const began = performance.now();
    const result = await new Promise((resolve) => {
      const timer = setTimeout(() => {
        shutDown(); // the only way to stop a busy loop is to end its worker
        job.finish({ ok: false, reason: 'timeout', error: `Stopped after ${timeout} ms.` });
      }, timeout);
      job = {
        finish(value) {
          clearTimeout(timer);
          job = null;
          resolve(value);
        },
      };
      worker.postMessage({ code, setup });
    });
    return { output: '', tables: [], ...result, ms: Math.round(performance.now() - began) };
  }

  return {
    language,

    /** Download the language now, so the first run is quick. */
    load: () => start(),

    /** Run some code. Runs wait their turn, and each one starts fresh. */
    run(code, options) {
      const result = queue.then(() => runNow(code, options));
      queue = result.catch(() => {});
      return result;
    },

    /** Stop the current run and free the memory. The next run loads the language again. */
    stop() {
      const rejectLoading = worker?.rejectLoading;
      shutDown();
      rejectLoading?.(new Error('Stopped.'));
      job?.finish({ ok: false, reason: 'stopped', error: 'Stopped.' });
    },
  };
}
