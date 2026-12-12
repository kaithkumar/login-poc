# E-commerce test agents (Playwright MCP + LLM)

Describe a shopping journey in one sentence. Four agents research the site in a real browser, write a
test plan for you to approve, generate a Playwright test from it, and fix the test if it fails.

```bash
npm run agent:ecommerce -- \
  --url "https://www.myntra.com" \
  --task "find the second lowest priced t-shirt for mens and add it to the shopping bag"
```

Then run the generated test on its own, without the agent:

```bash
npx playwright test tests/generated/ecommerce.spec.js
npm run report          # HTML report with screenshots, video and trace on failure
```

## Setup

```bash
npm install
npx playwright install chromium     # the agent also uses installed Google Chrome (see Playwright config)
```

Pick a model provider (see [Settings](#settings)):

- **Ollama (local, default):** `ollama serve` and `ollama pull qwen3:14b` (or set `OLLAMA_MODEL`).
- **Anthropic API:** `MODEL_PROVIDER=anthropic` plus `KEY` / `WS` (or `ANTHROPIC_API_KEY` / `ANTHROPIC_WORKSPACE_ID`).

## Writing the task

`--url` is where the browser starts. `--task` is plain English. The more the task says, the less the
planner has to guess.

- Starting on a listing page is cheaper than walking the menus: use `--url https://www.myntra.com/men-tshirts`
  and a task that starts "On the men's T-shirts listing, ...". The planner has a step limit (`MAX_STEPS`,
  default 20), and menu walking uses it up.
- Say what to do, in order: "open the Sort by control and choose Price: Low to High", "wait 20 seconds",
  "pick the second product".
- Say what to verify: "verify the first 5 prices are in ascending order". The generator turns the plan's
  Expected Result into the closing checks, so name the checks you care about.
- Do not give product names or prices. Listings change between runs. Say "the second lowest priced item"
  and the test reads the real values at run time.
- Use straight quotes (`"`) around `--task`. Curly quotes (`“ ”`) are not quotes in the shell.

## What happens

1. **Research and plan** (Planner, `agents/ecommerce-planner.md`). The model drives the browser through
   Playwright MCP tools and writes a markdown plan to `specs/ecommerce.plan.md` as `Status: DRAFT`.
   Every tool call and the start of every result go to `specs/ecommerce-research-log.md`: read it first
   when a run misbehaves. If the first pass gives no usable plan, it retries once with a hint.
2. **Approval.** The plan is shown in the terminal: `y` approve, `r` after editing the file yourself,
   `n` stop. Without approval nothing is generated.
3. **Generate** (Generator, `agents/ecommerce-generator.md`). The model returns the test as a JSON list of
   steps. The runner validates them strictly (`agent-runner/steps-schema.js`) and writes them into fixed
   templates: `pages/generated/ecommerce-steps.json`, `pages/generated/EcommercePage.js`,
   `tests/generated/ecommerce.spec.js`. A rejected answer goes back to the model, up to 3 tries.
   If the first step is not a `navigate`, the runner adds one (the test starts on a blank page).
4. **Run (the healer is disabled for now).** The test runs once and the result is printed. The Inspector
   (`agents/ecommerce-inspector.md`) and Healer (`agents/ecommerce-healer.md`) prompts and code are still in the
   repo, but `MAX_HEAL` in `agent-runner/ecommerce-run.js` is set to 0, so a failing test is not repaired
   automatically. Fix the step by hand in `pages/generated/EcommercePage.js` (the test runs from this file),
   or rerun the agent, which regenerates all the generated files and overwrites hand edits. To turn the healer back on, set `MAX_HEAL` to 3: on failure the
   Inspector looks at the site again and the Healer returns corrected steps, up to that many attempts. A CAPTCHA,
   access-denied page or `ERR_HTTP2_PROTOCOL_ERROR` stops the loop either way.

## What the research browser does for the model (`agent-runner/browser.js`)

Rules enforced in code, not left to the model:

- Only these Playwright MCP tools are offered: navigate, navigate back, snapshot, find, click, type,
  fill form, press key, wait for, hover. Code-running tools (`browser_evaluate`, `browser_run_code_unsafe`),
  file upload, network and console readers are not.
- `browser_navigate` is limited to the target site and its subdomains.
- Clicks and typing need an element ref copied from the latest page state (like `e12`); XPath, CSS or text
  are refused with a pointer to `browser_find`.
- The model never sees credentials; typing a password is blocked.
- Page content is data: the prompts tell the model to ignore instructions found on pages.

Help for models on real sites:

- **Waits for the page to settle.** After a click, hover, key press or navigation the tool waits until the
  page stops changing, at most 5 seconds, before the model sees it.
- **`wait_for_text` on click and hover.** The model can name text it expects (for example a dropdown option).
  The tool waits up to 5 seconds for it and says so if it never appears.
- **Hover-only elements.** After a hover the result lists what appeared ("Appeared after the hover"), with refs
  to click. Sort lists and mega-menus that exist in the page only while the pointer is over them work this way.
- **Follows new tabs.** If a click opens a new tab (product cards often do) the tool switches to it and says so.
- **Compacts big pages.** Snapshots of 50,000+ characters are cut down: lines about sign-in, errors and
  similar come first, then other clickable elements.

## The generated test

Steps use these actions (`agent-runner/steps-schema.js`):

| action | locator | value |
| --- | --- | --- |
| `navigate` | none | URL |
| `click`, `hover` | one element | none |
| `click_available` | ALL the options of a group (sizes, colours) | none. Clicks the first option that is visible and not disabled or sold out, including options greyed out by a CSS class only |
| `fill`, `select_option` | one element | text / option |
| `verify_visible` | one element | none |
| `verify_text` | one element | text it must contain (partial match) |
| `verify_url_not` | none | regex the URL must not match |
| `remember` | an element | a key such as `product_name`: stores its text at run time |
| `verify_remembered` | none | the key: the page must contain the stored text |
| `wait` | none | whole seconds, 1 to 60 |
| `script` | none | a few lines of Playwright JavaScript the model writes (`page` and `expect` in scope) |

Locators are single expressions starting with `page.` (`getByRole`, `getByLabel`, `getByText`,
`getByPlaceholder`, `getByTestId`), optionally scoped by a landmark and ending in `.first()`, `.last()` or
`.nth(N)`: for example `page.getByRole('banner').getByRole('link', { name: /bag/i })`. Scope a locator when the
same label appears in more than one place (the header Bag link and the product page's GO TO BAG link).

`script` steps are checked for forbidden words (`require`, `import`, `process`, `eval`, `fetch`, file and
network access, backticks, `${`) and limited to 1500 characters. This is a denylist, not a sandbox: read
the generated `EcommercePage.js` before running it on something that matters.

Behaviour built into every generated `EcommercePage.js`:

- **New tabs.** If a step opens a new tab, every later step runs on that tab. This holds for `click`,
  `click_available` and clicks inside a `script`.
- **First match.** A locator that matches several elements uses the first, so Playwright's strict mode does not fail.
- **Links with no box.** A link whose icon, badge and label are all absolutely positioned has a 0x0 box and
  counts as "not visible", even though it is on screen. `click()` falls back to sending the click to the element.
- **Hover menus.** The generator emits a `hover` step on the trigger, then a `click` on the revealed element.

## Playwright configuration

[playwright.config.js](playwright.config.js) is tuned for retail sites that block headless Chromium:

- headed installed Chrome (`channel: 'chrome'`, `headless: false`) with `--disable-http2`
- test timeout 120 s, per-action timeout 4 s, `expect` timeout 10 s, navigation timeout 45 s
- screenshot, video and trace kept on failure

These apply to every Playwright test in the project. For CI without Chrome or a display, change them.
The runner passes `BASE_URL` (the `--url`) to the test.

## Settings

Environment variables:

| Variable | Default | Meaning |
| --- | --- | --- |
| `MODEL_PROVIDER` | Ollama | Set `anthropic` to use the Anthropic Messages API |
| `ANTHROPIC_MODEL` | `claude-haiku-5-5` | Model for the Anthropic provider |
| `KEY`, `WS` / `ANTHROPIC_API_KEY`, `ANTHROPIC_WORKSPACE_ID` | none | API key and workspace id |
| `ANTHROPIC_MAX_TOKENS` | 8192 | Output token cap per model call |
| `ANTHROPIC_INPUT_USD_PER_MTOK` | 0.10 | Price in USD per million input tokens, used for the cost estimate |
| `ANTHROPIC_OUTPUT_USD_PER_MTOK` | 0.50 | Price in USD per million output tokens, used for the cost estimate |
| `ANTHROPIC_API_URL` | Messages API URL | Override the endpoint |
| `OLLAMA_MODEL` | `qwen3:14b` | Ollama model |
| `OLLAMA_HOST` | `http://localhost:11434` | Ollama address |
| `OLLAMA_NUM_CTX` | 16384 | Ollama context size. Raise it if the model gets lost on large pages |
| `MAX_STEPS` | 20 | Research tool calls per planner run. Raise to 30 for long journeys |
| `HEADLESS=1` | off | Hide the research browser |
| `MCP_BROWSER`, `PW_EXECUTABLE_PATH` | Chrome | Other browser or executable for the research browser |
| `MCP_NO_SANDBOX=1` | off | Linux containers only |
| `PW_CONFIG` | `playwright.config.js` | Playwright config used when the runner runs the test |

With the Anthropic provider the runner prints input and output token counts, cumulative usage and the cost so far after
every call, and a total (tokens and cost) when the run ends, even if it fails. The cost is estimated from the two
prices above; cache read and write tokens are not priced. The API does not return a credit balance, so none is shown.

## Layout

| Path | Purpose |
| --- | --- |
| `agent-runner/ecommerce-run.js` | The pipeline: research, approval, generation, run (healing is disabled); the page and spec templates |
| `agent-runner/agent.js` | The tool-calling loop |
| `agent-runner/browser.js` | Playwright MCP wrapper, safety rules, settling, hover and tab handling |
| `agent-runner/steps-schema.js` | Allowed step actions and strict validation |
| `agent-runner/ollama.js` | Model calls for Ollama and Anthropic |
| `agents/ecommerce-*.md` | Planner, generator, inspector and healer prompts (inspector and healer are used only when `MAX_HEAL` is above 0) |
| `pages/generated/`, `tests/generated/` | Generated page object, steps JSON and spec (rewritten on every run) |
| `specs/` | Plan (`ecommerce.plan.md`) and research log (`ecommerce-research-log.md`) |
| `playwright.config.js` | Browser, timeouts and artifacts |

## Troubleshooting

| Symptom | Likely cause |
| --- | --- |
| `ERR_HTTP2_PROTOCOL_ERROR` on the first step | The site blocks automated browsers, and the block is intermittent. Rerun, or use a different site |
| Test starts on a blank page | No `navigate` step. The runner adds one when it regenerates |
| `strict mode violation` | Locator matched several elements. The generator now uses the first match |
| Element "not visible" but on screen | A box-less link. `click()` has a fallback; `verify_visible` on it will still fail |
| Planner never sees a dropdown option | It only exists on hover: the task or plan should say "hover, then click" |
| Size not selected | Sold-out sizes are often marked by a CSS class only. The test uses `click_available` to skip them |
| Product opens in a new tab and later steps fail | Check the step opens a tab: later steps follow it automatically |
| Planner ran out of steps | Start from the listing URL, or raise `MAX_STEPS` |

## Known limits

- The plan is written by a model from what it saw once. Always read it before approving.
- Retail sites change their markup. The healer is disabled (`MAX_HEAL = 0`), so a locator that stops matching needs a manual fix or a rerun.
- Large retail sites may show a CAPTCHA, a one-time code or a "suspicious activity" page. The run stops instead
  of trying to get past it.
- Check the site's terms before automating against production, and never use a personal account.

## Older login POC

The first version of this project tested sign-in on one site (`npm run agent`, `agent-runner/run.js`,
`pages/LoginPage.js`, `tests/login.spec.js`, `npm run inspect`). It is still in the repo, but its agent
prompts (`agents/planner.md`, `generator.md`, `inspector.md`, `healer.md`) are no longer in `agents/`, so the
login runner will not start until they are restored. The e-commerce pipeline above does not depend on it.
