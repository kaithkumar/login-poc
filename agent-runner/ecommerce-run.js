const { spawnSync } = require('node:child_process');
const { mkdirSync, readFileSync, writeFileSync } = require('node:fs');
const { createInterface } = require('node:readline/promises');
const { chat, MODEL, printTotalUsage } = require('./ollama');
const { STEP_SCHEMA: stepsSchema, parseSteps } = require('./steps-schema');
const { startBrowser } = require('./browser');
const { exploreWithTools, latestPageStates } = require('./agent');

function parseArgs(argv) {
    const args = {};
    for (let i=0; i<argv.length; i++) {
        if (argv[i] === "--url" && argv[i+1]) {
            args.url = argv[++i];
            continue;
        }
        if (argv[i] === "--task" && argv[i+1]) {
            args.task = argv[++i];
            continue;
        }
        if (argv[i] === "--spec" && argv[i+1]) {
            args.spec = argv[++i];
            continue;
        }
        if(!argv[i].startsWith("--") && !args.url) {
            args.url = argv[i];
        }
    }
    return args;
}

/**
 * Reads a Spec Kit style spec.md. The site URL comes from its "**Site**:" line and the task from
 * its "**Input**:" line; the whole file is also handed to the planner as the source of truth.
 */
function loadSpec(path) {
    let text;
    try {
        text = readFileSync(path, 'utf-8');
    } catch (e) {
        console.error(`Cannot read spec file ${path}: ${e.message}`);
        process.exit(1);
    }
    const site = text.match(/\*\*Site\*\*:\s*(https?:\/\/\S+)/i);
    const input = text.match(/\*\*Input\*\*:\s*(.+)$/im);
    return {
        text,
        url: site && site[1],
        task: input && input[1].trim().replace(/^["“]|["”]$/g, ''),
    };
}

const cli = parseArgs(process.argv.slice(2));
const spec = cli.spec ? loadSpec(cli.spec) : null;
const url = cli.url || (spec && spec.url);
const task = cli.task || (spec && spec.task);
const specText = spec ? spec.text : '';

const USAGE =
    'Usage: node ecommerce-run.js <url> --task "<description of the flow>"\n' +
    '       node ecommerce-run.js --spec specs/<feature>/spec.md   (--url / --task override the spec)';

if (cli.spec && (!url || !task)) {
    console.error(`${cli.spec} must contain a "**Site**: <url>" line and a "**Input**: <task>" line (or pass --url / --task).\n${USAGE}`);
    process.exit(1);
}

if (!url || !task) {
    console.error(USAGE);
    process.exit(1);
}

const PLAN = 'specs/ecommerce.plan.md';
const STEPS_JSON = 'pages/generated/ecommerce-steps.json';
const PAGE_FILE = 'pages/generated/EcommercePage.js';
const SPEC_FILE = 'tests/generated/ecommerce.spec.js';
const DRAFT='Status: DRAFT - awaiting human approval';
const APPROVED= 'Status: APPROVED';
const MAX_HEAL = 0;
const MAX_RESEARCH_STEPS = Number(process.env.MAX_STEPS || 40);
const BLOCKER_RE =   /captcha|verification code|one[- ]time|\botp\b|unusual activity|not a robot|robot check|puzzle|age.?gate|must.*sign.?in|login.?required|ERR_HTTP2_PROTOCOL_ERROR|ERR_ACCESS_DENIED|Access Denied/i;

const agentPrompt = (name) => readFileSync(`agents/${name}.md`, 'utf-8')



function specTemplate (stepsObj) {
    const safeTask = stepsObj.task.replace(/[^a-zA-Z0-9]/g, '');
     return `const { expect, test } = require('@playwright/test');
const { EcommercePage } = require('../../pages/generated/EcommercePage');;

test.describe('E-commerce: ${safeTask}', () => {

  test('TC-001: ${safeTask}', async ({ page }) => {
    const ep = new EcommercePage(page);

    for (const { id, description } of ep.steps) {
      await test.step(\`\${id}: \${description}\`, async () => {
        await ep.runStep(id);
      });
    }
  });
});
`;
}

function writeProject(l) {
  mkdirSync('pages/generated', { recursive: true });
  mkdirSync('tests/generated', { recursive: true });
  writeFileSync(STEPS_JSON, JSON.stringify(l, null, 2) + '\n');
  writeFileSync(PAGE_FILE, buildPageFile(l));
  writeFileSync(SPEC_FILE, specTemplate(l));
}


function buildPageFile(stepsObj) {
    const { steps, task,  checkoutUrlNot, cardConfirmText } = stepsObj;
    // A locator that matches several elements breaks Playwright's strict mode, so take the first match.
    // An explicit position (.nth(N) or .last()) is kept as written. Scope the locator (banner / main) when
    // the same label appears in several places; do not filter on visibility: a link whose children are all
    // absolutely positioned (icon + badge + label) has a 0x0 box and counts as "not visible" to Playwright.
    const withThis = (locator) => `this.${/\.(first\(\)|last\(\)|nth\(\d+\))$/.test(locator) ? locator : `${locator}.first()`}`
    const caseBlocks = steps.map((s) => {
        let body;
        switch (s.action) {
            case 'navigate':
                body = `await this.page.goto(${JSON.stringify(s.value)});`;
                break;
            case 'click':
                body = `await this.click(${withThis(s.locator)});`;
                break;
            case 'hover':
                body = `await ${withThis(s.locator)}.hover();`;
                break;
            case 'remember':
                body = `this.memo[${JSON.stringify(s.value)}] = (await ${withThis(s.locator)}.innerText()).trim();`;
                break;
            case 'verify_remembered':
                body = `await expect(this.page.locator('body')).toContainText(this.memo[${JSON.stringify(s.value)}]);`;
                break;
            case 'click_available':
                // Needs every matching option, so no .first() here.
                body = `await this.clickAvailable(this.${s.locator.replace(/\.(first|last)\(\)$/, '')});`;
                break;
            case 'select_option':
                body = `await ${withThis(s.locator)}.selectOption(${JSON.stringify(s.value)});`;
                break;
            case 'fill':
                body = `await ${withThis(s.locator)}.fill(${JSON.stringify(s.value)});`;
                break;
            case 'verify_text':
                body = `await expect(${withThis(s.locator)}).toContainText(${JSON.stringify(s.value)});`;
                break;
            case 'verify_visible':
                body = `await expect(${withThis(s.locator)}).toBeVisible();`;
                break;
            case 'verify_url_not':
                body = `expect(this.page.url()).not.toContain(${JSON.stringify(s.value)});`;
                break;
            case 'script':
                body = `{\nconst page = this.page;\n${s.value}\n}`;
                break;
            case 'wait':
                body = `await this.page.waitForTimeout(${Number(s.value) * 1000});`;
                break;
            default:
                body = ` // 'Unknown action: ${s.action}';`;
        }
        return `case ${JSON.stringify(s.id)}:\n  ${body}\n  break;`;
    });

    // Steps that click something, so they may open a tab.
    const mayOpenTabIds = steps.filter((s) => ['click', 'click_available', 'script'].includes(s.action)).map((s) => s.id);

    const stepsMetaJson = JSON.stringify(steps.map((s) => ({ id: s.id, description: s.description })), null, 6);

const cartNotLines = [];
if(checkoutUrlNot) cartNotLines.push(` * checkoutUrlNot : /${checkoutUrlNot}/i`);
if(cardConfirmText) cartNotLines.push(` * cardConfirmText : ${JSON.stringify(cardConfirmText)}`);
const cartNote = cartNotLines.length? `\n${cartNotLines.join('\n')}\n*` : '';


    return `const { expect } = require('@playwright/test');

/**
 * GENERATED by agent-runner/ecommerce-run.js
 * Task: ${task}
 * ${cartNote}
 * Re-run "npm run agent:ecommerce" to regenerate
 * */
class EcommercePage {
    constructor(page) {
        this.page = page;
        this.memo = {}; // text read from the page at run time by 'remember' steps
        this.newTab = null;
        // Any tab opened during a step (by a click, or by a click inside a script) is remembered here.
        page.context().on('page', (tab) => { this.newTab = tab; });
    }

    get steps() {
        return ${stepsMetaJson};
    }

    /**
     * Clicks. Some links have no box of their own (their icon, badge and label are all absolutely
     * positioned), so Playwright calls them "not visible" even though they are on screen. For those,
     * send the click to the element directly instead of failing.
     */
    async click(locator) {
        try {
            await locator.click();
        } catch (error) {
            const noBox = /element is not visible/.test(String(error.message)) && (await locator.count()) > 0
                && !(await locator.boundingBox().catch(() => null))?.width;
            if (!noBox) throw error;
            await locator.dispatchEvent('click');
        }
    }

    /**
     * Clicks the first option that can really be chosen. Sites often grey out unavailable sizes or
     * colours with a CSS class only (no disabled attribute), so isEnabled() alone says "yes" for them.
     */
    async clickAvailable(options) {
        const isAvailable = (el) => {
            const node = el.closest('button, [role="button"], [role="radio"], label, li') || el;
            const bad = /disabled|unavailable|sold|out-?of-?stock/i;
            return !node.disabled && node.getAttribute('aria-disabled') !== 'true'
                && !bad.test(String(node.className || '')) && !bad.test(String(el.className || ''));
        };
        const pick = async () => {
            const total = await options.count();
            for (let i = 0; i < total; i++) {
                const option = options.nth(i);
                if ((await option.isVisible()) && (await option.evaluate(isAvailable))) return option;
            }
            return null;
        };
        await expect.poll(async () => (await pick()) !== null, { message: 'an available option', timeout: 10000 }).toBe(true);
        await this.click(await pick());
    }

    /**
     * Runs one step. If the step opened a new tab (product cards often do), every later step runs
     * on that tab, not on the page that was clicked. This holds for every kind of step.
     */
    async runStep(stepId) {
        this.newTab = null;
        await this.execute(stepId);
        if (${JSON.stringify(mayOpenTabIds)}.includes(stepId) && !this.newTab) {
            // The tab can show up a moment after the click returns.
            await this.page.context().waitForEvent('page', { timeout: 1000 }).catch(() => {});
        }
        if (this.newTab) {
            await this.newTab.waitForLoadState('domcontentloaded');
            this.page = this.newTab;
            this.newTab = null;
        }
    }

    async execute(stepId) {
        switch (stepId) {
            ${caseBlocks.join('\n')}
            default:
                throw new Error('Unknown step ID: ' + stepId);
        }
    }
}
module.exports = { EcommercePage };
`;
}   

async function browse(agent, maxSteps, hint='') {
    const browser = await startBrowser(url, {});
    try {
        return await exploreWithTools({
            system: agentPrompt(agent),
            user: `Site URL: ${url}\nTask: ${task}\n` +
                (specText ? `\nSpec (source of truth for the flow and its acceptance criteria):\n\n${specText}\n` : '') +
                (hint ? `Hint: ${hint}\n` : ''),
            browser,
            maxSteps,
            requireSignInForm: false,
        });
    }
    finally {
        await browser.close();
    }
    }   

function saveResearchLog(attempts) {
    const out = attempts.map((a, i) => `=== Attempt ${i + 1} \n\n` +
        a.observations.map((o, n) => `--- ## ${n + 1}  ${o.tool} ${JSON.stringify(o.args)}\n\n${o.text.slice(0, 700)}\n`)
        .join('\n') +
        `\n\nFinal answer:\n\n${a.text}\n`).join('\n');
        writeFileSync('specs/ecommerce-research-log.md', out);
}


const observedText = (observations) => observations.map((o) => o.text).join('\n\n');

function madeResearchProgress(observations) {
  return observations.some((o) => !/^(?:Blocked|Error):/i.test(o.text.trim()));
}

function looksLikeLeakedToolCalls(text){
    const lines =  text.trim().split('\n').filter(Boolean);
    if(!lines.length) return false;
    return lines.every((l) => /^\{\s*"name"\s*:\s*"[^"]+"\s*,\s*"arguments"\s*/.test(l.trim()));
}

function planLooksUsable(attempt){
    if(!madeResearchProgress(attempt.observations)) return false;
    if(!attempt.text) return false;
    if(looksLikeLeakedToolCalls(attempt.text)) return false;
    if(!/###\s*Test cases/i.test(attempt.text)) return false;
    return true;
}

function setStatus(line) {
    const lines = readFileSync(PLAN, 'utf-8').split('\n');
    if (lines[0].startsWith("Status:")) {
        lines[0] = line;
    }
    else lines.unshift(line, '');
    writeFileSync(PLAN, lines.join('\n'));
}

async function humanApproval() {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  let closed = false;
  rl.on('close', () => {
    closed = true;
  });
  try {
    for (;;) {
      console.log(`\n----- ${PLAN} -----\n${readFileSync(PLAN, 'utf8')}\n-----`);
      let answer = 'n';
      try {
        answer = (
          await rl.question('Approve this plan?  [y] approve   [r] I edited the file, show it again   [n] reject: ')
        )
          .trim()
          .toLowerCase();
      } catch {
        if (closed) answer = 'n'; // no human available: never auto-approve
      }
      if (answer === 'y') {
        setStatus(APPROVED);
        console.log('Plan approved.');
        return;
      }
      if (answer === 'n') {
        console.log('Plan not approved. Nothing was generated.');
        process.exit(0);
      }
    }
  } finally {
    rl.close();
  }
}

function requireApproved() {
  const first = readFileSync(PLAN, 'utf8').split('\n')[0].trim();
  if (first !== APPROVED) {
    throw new Error(`Plan is not approved (first line is "${first}"). Refusing to generate.`);
  }
}

async function askForSteps(system, user)  { 
    const messages = [
        {role: 'system', content: system},
        {role: 'user', content: user},
    ];
    let lastError = '';
    for(let attempt=1; attempt <=3; attempt++)
    {
        const raw = await chat(messages, stepsSchema)
        try{
            return startAtUrl(parseSteps(raw));
        }
        catch(e){
            lastError = e.message
            messages.push(
                {role: 'assistant', content: raw},
                {role: 'user', content: `Your answer was rejected:\n${lastError}\nAnswer again with corrected JSON only.`},

            );
        }
    }
    throw new Error(`The model did not return valid steps after 3 tries:\n${lastError}`)
}


// The test begins on a blank page, so the first step must load the site URL.
function startAtUrl(stepsObj) {
    if (stepsObj.steps[0].action === 'navigate') return stepsObj;
    const steps = [
        { id: '', description: 'Open the site URL', action: 'navigate', locator: '', value: url },
        ...stepsObj.steps,
    ].map((s, i) => ({ ...s, id: `S${String(i + 1).padStart(2, '0')}` }));
    return { ...stepsObj, steps };
}


function runTest() {
  const config = process.env.PW_CONFIG || 'playwright.config.js';
  const r = spawnSync('npx', ['playwright', 'test', SPEC_FILE, '-c', config, '--reporter=line'], {
    encoding: 'utf8',
    env: { ...process.env, BASE_URL: url },
    timeout: 5 * 60_000,
  });
  return { ok: r.status === 0, output: `${r.stdout || ''}${r.stderr || ''}` };
}


async function main() {
  console.log(`Model: ${MODEL}   Target: ${url}  Task: ${task}`);
  mkdirSync('specs', { recursive: true });

  console.log('\n[1/4] Planner agent is researching the site through Playwright MCP...');
  const attempts = [await browse('ecommerce-planner', MAX_RESEARCH_STEPS)];
  if (!planLooksUsable(attempts[0])) {
    console.log('      did not produce a usable plan yet. Trying again with a navigation hint...');
    attempts.push(
      await browse(
        'ecommerce-planner',
        MAX_RESEARCH_STEPS,
        'Your previous attempt did not finish with a usable plan.' +
          `Try browser_find with a keyword from the task (e.g. "${task.split('>')[0].trim()}")`,+
          'copy the ref and interact with it, then keep following the task step by step. '+
          'When you are done researching, answer with the markdown plan only - never with toll call JSON.'
      ),
    );
  }

  const research = attempts[attempts.length - 1];
  saveResearchLog(attempts);
  if (!madeResearchProgress(research.observations)) {
    throw new Error(
      'The planner never completed a successful action on the site, so any plan would be guess work.\n' +
        '      See specs/ecommerce-research-log.md for what it did.\n' +
        '      Possible causes: labels in the task differ from the task, the site uses a login wall,\n' +
        '      the site showed a bot check, or the model needs a larger MAX_STEPS or OLLAMA_NUM_CTX.',
    );
  }
  if (!research.text || looksLikeLeakedToolCalls(research.text)){
    throw new Error(
        'The planner did not return a Markdown plan (its final answer was empty or looked like raw tool calls).\n' +
        'See specs/ecommerce-research-log.md for what it did, and consider raising MAX_STEPS or OLLAMA_NUM_CTX.',
    );
  }
  if(!/###\s*Test cases/i.test(research.text)){
    console.log('WARNING: the plan is missing a "### Test cases" section;  reveiew it carefully before approving')
  }
  const states = latestPageStates(research.observations);
  if (!states) throw new Error('The planner never captured a page snapshot, so there is nothing to build locators from.');


  if (BLOCKER_RE.test(observedText(research.observations))) {
    console.log('      WARNING: a CAPTCHA or verification step may be present. Automation may not be possible.');
  }

  writeFileSync(PLAN, `${DRAFT}\n\n${research.text}\n`);

  console.log('\n[2/4] Waiting for human approval...');
  await humanApproval();

  console.log('\n[3/4] Generator agent is building the step list');
  requireApproved();


  const approvedPlan = readFileSync(PLAN, 'utf8');


  let stepsObj = await askForSteps(
    agentPrompt('ecommerce-generator'),
    `Approved plan:\n${approvedPlan}\n\nPage states seen during research:\n${states}`,
  );
  writeProject(stepsObj);
  console.log(`      wrote ${PAGE_FILE}\n      wrote ${SPEC_FILE}`);


  console.log('\n[4/4] Running the test...');
  let result = runTest();

  for (let attempt = 1; !result.ok && attempt <= MAX_HEAL; attempt++) {
    if (BLOCKER_RE.test(result.output)) {
      console.log('      Stopped: the failure looks like a CAPTCHA or verification step, which is not a locator problem.');
      break;
    }
    console.log(`      Test failed. Healer attempt ${attempt} of ${MAX_HEAL}: the Inspector agent looks at the site again...`);

    const failingStepHint = extractFailingStepHint(result.output, stepsObj)
    const fresh = await browse('ecommerce-inspector', 15, failingStepHint);

    if (BLOCKER_RE.test(observedText(fresh.observations)) || /^BLOCKED/i.test(fresh.text)) {
      console.log('      Stopped: a CAPTCHA or verification step is showing.');
      break;
    }

    const freshStates = latestPageStates(fresh.observations);
    if (!freshStates) {
      console.log('      Stopped: the inspector could not capture any page state.');
      break;
    }
    const healed = await askForSteps(
      agentPrompt('ecommerce-healer'),
      `Current steps:\n${JSON.stringify(stepsObj, null, 2)}\n\nFailure output (tail):\n${result.output.slice(-3000)}\n\nFresh page states:\n${freshStates}`,
    );
    if (JSON.stringify(healed) === JSON.stringify(stepsObj)) {
      console.log('      The healer found nothing to change. The failure is probably not a locator problem.');
      break;
    }
    stepsObj = healed;
    writeProject(stepsObj);
    result = runTest();
  }


  console.log(result.ok ? '\nPASSED: TC-001 works successfully.' : `\nFAILED. Last output:\n${result.output.slice(-1500)}`);
  process.exitCode = result.ok ? 0 : 1;
  printTotalUsage();
}

function extractFailingStepHint(output, stepsObj){
    const idMatch = output.match(/\b(S\d{2})\b/);
    if(idMatch){
        const failId = idMatch[1];
        const step = stepsObj.steps.find((s)=> s.id ===failId)
        if(step){
            return(
                `   The failing step is ${step.id}: "${step.description}" (action: ${step.action}).\n` +
                `   Navigate to the site, replay steps up to just before ${step.id},  `+
                `   then capture a screenshot of the page where the failure occurs.  `
            )
        }
    }
    
  return 'Navigate to the site and replay the shopping journey upto the point of failure. capture a snapshot'
}

main().catch((e) => {
    console.error(`\nError: ${e.message}`);
    printTotalUsage();
    process.exit(1);
})