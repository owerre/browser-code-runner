import { loadPyodide } from 'https://cdn.jsdelivr.net/pyodide/v0.27.7/full/pyodide.mjs';
import { MAX_OUTPUT, serve } from './serve.js';

serve(
  () => loadPyodide(),
  async (pyodide, { code, setup }) => {
    let output = '';
    const decoder = new TextDecoder();
    const write = (bytes) => {
      if (output.length < MAX_OUTPUT) output += decoder.decode(bytes, { stream: true });
      return bytes.length;
    };
    pyodide.setStdout({ write });
    pyodide.setStderr({ write });

    // A new namespace each time, so one run cannot see another run's variables.
    const globals = pyodide.toPy({ __name__: '__main__' });
    try {
      for (const source of [setup, code]) {
        if (!source) continue;
        await pyodide.loadPackagesFromImports(source);
        await pyodide.runPythonAsync(source, { globals, filename: 'main.py' });
      }
    } catch (error) {
      throw Object.assign(new Error(tidy(error.message)), { output: clip(output) });
    } finally {
      globals.destroy();
    }
    return { output: clip(output) };
  },
);

const clip = (text) => (text.length > MAX_OUTPUT ? `${text.slice(0, MAX_OUTPUT)}\n[output cut]` : text);

// Hide Pyodide's own frames, so the traceback starts at the user's code.
function tidy(message) {
  const lines = message.trimEnd().split('\n');
  const first = lines.findIndex((line) => line.includes('File "main.py"'));
  return first > 0 ? ['Traceback (most recent call last):', ...lines.slice(first)].join('\n') : message.trimEnd();
}
