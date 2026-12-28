import { expect, test } from '@playwright/test';

test.beforeEach(({ page }) => page.goto('/'));

/** Run each [code, options] in turn on one runner, inside the page. */
const runAll = (page, language, runs) =>
  page.evaluate(
    async ([language, runs]) => {
      const { createRunner } = await import('/src/runner.js');
      const runner = createRunner(language);
      const results = await Promise.all(runs.map(([code, options]) => runner.run(code, options)));
      runner.stop();
      return results;
    },
    [language, runs],
  );

test('python: prints, fails clearly and starts fresh each time', async ({ page }) => {
  const [hello, error, leak, setup] = await runAll(page, 'python', [
    ['secret = 7\nprint("héllo", secret)'],
    ['print("before")\n1 / 0'],
    ['print(secret)'],
    ['print(double(4))', { setup: 'def double(n):\n    return n * 2' }],
  ]);
  expect(hello).toMatchObject({ ok: true, output: 'héllo 7\n' });
  expect(error).toMatchObject({ ok: false, reason: 'error', output: 'before\n' });
  expect(error.error).toMatch(/^Traceback[\s\S]*main\.py", line 2[\s\S]*ZeroDivisionError/);
  expect(leak.error).toContain("name 'secret' is not defined");
  expect(setup.output).toBe('8\n');
});

test('python: an endless loop is stopped, and the next run works', async ({ page }) => {
  const [loop, after] = await runAll(page, 'python', [
    ['while True: pass', { timeout: 1000 }],
    ['print("still here")'],
  ]);
  expect(loop).toMatchObject({ ok: false, reason: 'timeout' });
  expect(after).toMatchObject({ ok: true, output: 'still here\n' });
});

test('python: huge output is cut', async ({ page }) => {
  const [result] = await runAll(page, 'python', [['for _ in range(5000): print("x" * 100)']]);
  expect(result.output.length).toBeLessThan(101_000);
  expect(result.output).toContain('[output cut]');
});

for (const language of ['sqlite', 'postgres']) {
  test(`${language}: returns tables, reports errors and starts empty`, async ({ page }) => {
    const [rows, missing, leak] = await runAll(page, language, [
      ['select name, n from t order by n; select 1 as one', { setup: "create table t (name text, n int); insert into t values ('b', 2), ('a', null), ('c', 1);" }],
      ['select * from nowhere'],
      ['select * from t'],
    ]);
    expect(rows.ok).toBe(true);
    expect(rows.tables[0].columns).toEqual(['name', 'n']);
    expect(rows.tables[0].rows).toContainEqual(['a', null]);
    expect(rows.tables[1].rows).toEqual([[1]]);
    expect(missing).toMatchObject({ ok: false, reason: 'error' });
    expect(missing.error).toContain('nowhere');
    expect(leak.ok).toBe(false);
  });
}

test('stop() ends a run that is in progress', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const { createRunner } = await import('/src/runner.js');
    const runner = createRunner('python');
    await runner.load();
    const running = runner.run('while True: pass', { timeout: 30_000 });
    setTimeout(() => runner.stop(), 300);
    return running;
  });
  expect(result).toMatchObject({ ok: false, reason: 'stopped' });
});

test('stop() while loading rejects the run', async ({ page }) => {
  const message = await page.evaluate(async () => {
    const { createRunner } = await import('/src/runner.js');
    const runner = createRunner('python');
    const running = runner.run('print(1)');
    setTimeout(() => runner.stop(), 20);
    return running.then(() => 'finished', (error) => error.message);
  });
  expect(message).toBe('Stopped.');
});

test('an unknown language is refused', async ({ page }) => {
  const message = await page.evaluate(async () => {
    const { createRunner } = await import('/src/runner.js');
    try { createRunner('cobol'); } catch (error) { return error.message; }
  });
  expect(message).toContain('Unknown language "cobol"');
});

test('the demo runs each language', async ({ page }) => {
  for (const [name, expected] of [['Python', '[0, 1, 1, 2, 3, 5, 8, 13, 21, 34, 55, 89]'], ['SQLite', 'Ada'], ['PostgreSQL', 'running']]) {
    await page.getByRole('button', { name, exact: true }).click();
    await page.getByRole('button', { name: 'Run', exact: true }).click();
    await expect(page.locator('#result')).toContainText(expected, { timeout: 40_000 });
  }
});
