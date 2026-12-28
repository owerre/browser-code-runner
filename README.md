# Browser Code Runner

Run Python, SQLite and PostgreSQL in the browser, with no server.

**[Try the live demo](https://owerre.github.io/browser-code-runner/)**

<picture><source media="(prefers-color-scheme: dark)" srcset="./img/demo-dark.png"><img src="./img/demo-light.png" alt="The demo running a PostgreSQL query" width="100%"></picture>

```js
import { createRunner } from './src/runner.js';

const python = createRunner('python');
const result = await python.run('print(sum(range(10)))');

result.output; // "45\n"
```

It's three small workers and one file of plain JavaScript. There's no build step and nothing to install.

## Use it

Copy the `src` folder into your project and serve it from your own site. Browsers only start workers from the same address as the page, so linking to it from a CDN won't work.

### SQL

```js
const sql = createRunner('postgres'); // or 'sqlite'

const { tables } = await sql.run('select * from users where age > 30', {
  setup: "create table users (name text, age int); insert into users values ('Ada', 36), ('Olu', 28)",
});

tables[0].columns; // ["name", "age"]
tables[0].rows;    // [["Ada", 36]]
```

### Options

| Option | Default | What it does |
| --- | --- | --- |
| `setup` | `''` | Code to run first, such as creating tables |
| `timeout` | `5000` | Stops the run after this many milliseconds. The first download doesn't count |

### Results

| Field | What it holds |
| --- | --- |
| `ok` | `true` if the code finished |
| `output` | What Python printed |
| `tables` | One `{ columns, rows, truncated }` for each SQL query that returns rows |
| `error` | The error message, when `ok` is `false` |
| `reason` | `'error'`, `'timeout'` or `'stopped'` |
| `ms` | How long the run took |

Mistakes in the code you run come back as results. `run()` only throws if the language can't be loaded, or if you call `stop()` while it is loading.

`load()` downloads a language ahead of time. `stop()` ends the current run and frees its memory.

## How it works

- **The page never freezes.** Code runs in a web worker, away from the page.
- **Endless loops can be stopped.** Nothing can interrupt `while True: pass` politely, so the runner ends the whole worker and starts a new one for the next run.
- **Every run starts fresh.** Python gets a new namespace and SQL gets a new, empty database.
- **PostgreSQL stays one step ahead.** Starting it is slow, so the worker prepares the next empty database after each run.
- **Results are capped** at 100,000 characters and 1,000 rows, so one mistake can't fill the page.

Built on [Pyodide](https://pyodide.org), [sql.js](https://sql.js.org) and [PGlite](https://pglite.dev), which load from a CDN on first use.

## Before you rely on it

- **It isn't a security sandbox.** Code in a worker can still make network requests from your site's address. Let people run their own code, but don't run a stranger's code on someone else's behalf.
- **The first run is a large download,** mainly for Python. Call `load()` early if you can.
- **Python's modules are shared between runs.** Variables are reset, but a change to an imported module stays until the worker restarts.
- **`input()` isn't supported.**

## Develop

```sh
npm install
npx playwright install chromium
npm start   # opens the demo on http://localhost:4173
npm test
```

## About

Written by [Solomon Owerre](https://github.com/Owerre). [CodeBaobab](https://codebaobab.com) uses the same approach to run its practice problems.

[MIT license](LICENSE)
