// demo: every example on the demo page (demo/examples.js) solves with steps in both languages, the generated tasks
// behind «Random task» solve too, and a view is plain data that crosses postMessage.
const { test, before } = require('node:test');
const assert = require('node:assert/strict');

let run;
let randomTask;
function derivativeInput(t, lang) {
    const v = t.v ?? 'x';
    const vars = t.kind === 'partial' ? (t.task.includes('z') ? 'x,y,z' : 'x,y') : v;
    const q = 'f(' + vars + ')=' + t.task;
    if (t.kind === 'partial') return q + '; df/d' + v;
    if (t.kind === 'tangent') return q + '; ' + (lang === 'ru' ? 'касательная' : 'tangent') + '(' + t.at + ')';
    if (t.kind === 'slope') return q + "; f'(" + t.at + ')';
    if (t.order) return q + '; f' + "'".repeat(t.order) + '(' + v + ')';
    return q;
}
let MODES;
let EXAMPLES;
before(async () => {
    ({ run, randomTask } = await import('../demo/run.js'));
    ({ MODES } = await import('../demo/modes.js'));
    ({ EXAMPLES } = await import('../demo/examples.js'));
});

test('every mode has examples, and every example solves with steps in English and Russian', () => {
    for (const m of MODES) {
        assert.ok(EXAMPLES[m.id]?.length >= 5, `${m.id}: at least five examples`);
        for (const ex of EXAMPLES[m.id]) {
            for (const lang of ['en', 'ru']) {
                const v = run(m.id, ex.f, lang);
                const where = `${m.id} ${JSON.stringify(ex.f)} (${lang})`;
                assert.ok(v.ok, `${where}: ${v.reason}`);
                assert.equal(typeof v.answerTex, 'string', `${where}: the answer in TeX`);
                assert.ok(v.steps.length > 0, `${where}: steps`);
            }
        }
    }
});

test('an example’s fields are fields of its mode', () => {
    for (const m of MODES) {
        const keys = new Set(m.fields.map((f) => f.key));
        for (const ex of EXAMPLES[m.id]) for (const k of Object.keys(ex.f)) assert.ok(keys.has(k), `${m.id}: unknown field ${k}`);
    }
});

test('Random task: generated tasks fill the form and solve', () => {
    for (const m of MODES.filter((x) => x.families)) {
        for (let seed = 1; seed <= 2 * m.families.length; seed++) {
            const t = randomTask(m.id, seed);
            const v = run(m.id, t.fields, 'en');
            if (m.id === 'check') {
                assert.equal(v.kind, 'start');
                assert.equal(v.answerText, null);
                assert.equal(v.reason, null);
                assert.ok(v.hint);
                assert.equal(v.steps.length, 1);
                continue;
            }
            assert.ok(v.ok, `${m.id} seed ${seed} ${JSON.stringify(t.fields)}: ${v.reason}`);
        }
    }
});

test('a view is plain data: it survives structuredClone, and failures carry a reason', () => {
    const v = run('integral', { q: 'x cos x' }, 'en');
    assert.deepEqual(structuredClone(v), v);
    const bad = run('equation', { q: '2x + = 3' }, 'en');
    assert.equal(bad.ok, false);
    assert.equal(bad.pos, 5);
    assert.equal(typeof bad.reason, 'string');
    const nt = run('numbers', { q: '1, 2, 3', op: 'gcd' }, 'en');
    assert.equal(nt.ok, false);
    assert.match(nt.reason, /Type 2 numbers/);
});

test('student work: the view carries local feedback, absolute error positions and no engine objects', () => {
    const v = run('check', { q: 'x(x-2)=0\nx-2=0\nx=2' }, 'ru');
    assert.equal(v.kind, 'incorrect');
    assert.equal(v.firstIssueLine, 2);
    assert.match(v.steps[1].text, /потеряли корень/);
    assert.deepEqual(
        v.steps.map((s) => s.verdict),
        ['start', 'incorrect', 'correct'],
    );
    assert.deepEqual(structuredClone(v), v);
    const q = 'x=2\n\n2x + = 4';
    const invalid = run('check', { q }, 'en');
    assert.equal(invalid.pos, q.lastIndexOf('='));
    assert.equal(invalid.firstIssueLine, 3);
    assert.equal(invalid.steps[1].line, 3);
    assert.equal(run('check', { q: 'sqrt(x+6)=x\nx+6=x^2' }, 'en').kind, 'conditional');
});

test('practice mode keeps the full system visible after a numbered edit', () => {
    const v = run('check', { q: 'x+y=5 и x-y=1\n1) 2x=6' }, 'ru');
    assert.equal(v.kind, 'correct');
    assert.equal(v.complete, false);
    assert.match(v.hint, /1\)/);
    assert.match(v.steps[1].tex, /cases.*2.*6.*y/);
    const q = 'x+y=5 и x-y=1\n1) 2x=6\n2) 3-y+=1';
    assert.equal(run('check', { q }, 'ru').pos, q.lastIndexOf('='));
});

test('practice offers nonlinear systems and explains missing pairs in both languages', () => {
    const seed = MODES.find((m) => m.id === 'check').families.indexOf('nonlinear-system');
    assert.ok(seed >= 0);
    const { fields } = randomTask('check', seed);
    assert.match(fields.q, / and /);
    for (const lang of ['en', 'ru']) {
        const problem = run('check', fields, lang);
        assert.equal(problem.kind, 'start');
        assert.equal(problem.answerText, null);
        assert.match(problem.hint, lang === 'en' ? /linear equation/ : /линейного уравнения/);
        const v = run('check', { q: 'x+y=5 and xy=6\n2) x=2' }, lang);
        assert.equal(v.firstIssueLine, 2);
        assert.match(v.steps[1].text, lang === 'en' ? /Missing solutions/ : /Потеряны решения/);
        assert.deepEqual(structuredClone(v), v);
    }
});

test('indented feedback keeps the original line numbers and absolute input offsets', () => {
    for (const newline of ['\n', '\r\n', '\r']) {
        const q = ['', 'x+y=5 и xy=6', '', 'x=2:', '  y=3', '', 'x=3:', '\ty+=2'].join(newline);
        const v = run('check', { q }, 'ru');
        assert.equal(v.firstIssueLine, 8);
        assert.equal(v.pos, q.lastIndexOf('='));
        assert.equal(v.steps.at(-1).depth, 1);
        assert.equal(v.steps.at(-2).header, true);
        assert.equal(v.steps.at(-1).line, 8);
        assert.deepEqual(structuredClone(v), v);
    }
});

test('indent and outdent preserve the selection, blank lines and untouched text', async () => {
    const { lineBreak, indentLines } = await import('../demo/indent.js');
    for (const [text, insert] of [
        ['x=2:', '\n  '],
        ['  x=2:  ', '\n    '],
        ['  1)', '\n    '],
        ['  y=3', '\n  '],
        ['\t', '\n\t'],
        ['x=3', '\n'],
    ])
        assert.equal(lineBreak(text, text.length), insert);
    const edit = (value, start, end, outdent = false) => {
        const { a, b, replacement, left, right } = indentLines(value, start, end, outdent);
        return [value.slice(0, a) + replacement + value.slice(b), left, right];
    };
    const q = 'x=2:\ny=5-2\n\ny=3\nx=3:';
    const range = [q, q.indexOf('y'), q.indexOf('x=3')];
    const shifted = edit(...range);
    assert.equal(shifted[0], 'x=2:\n  y=5-2\n  \n  y=3\nx=3:');
    assert.deepEqual(edit(...shifted, true), range);
    assert.deepEqual(edit('  y=3', 1, 1, true), ['y=3', 0, 0]);
    assert.deepEqual(edit('\n', 0, 0), ['  \n', 2, 2]);
    assert.deepEqual(edit('\ty=2', 4, 4, true), ['y=2', 3, 3]);
});

test('a selected practice topic produces a fresh problem, bilingual guidance and a separate worked solution', async () => {
    const { TOPICS } = await import('../demo/practice.js');
    const E = await import('../src/index.js');
    assert.equal(new Set(TOPICS.map((t) => t.id)).size, TOPICS.length);
    for (const t of TOPICS) {
        assert.ok(t.en && t.ru && E.TASK_KINDS.includes(t.family));
        for (const lang of ['en', 'ru'])
            for (const seed of [2, 19, 37]) {
                const task = randomTask('check', seed, t.id, lang);
                const level = t.level ?? 1 + (Math.floor(seed / MODES.find((m) => m.id === 'check').families.length) % 3);
                const expected = E.generateTask(t.family, { seed, level });
                const count = { 3: '=3', 4: '=4', 'no-roots': '=0', 'one-root': '=1', 'two-roots': '=2', 'infinite-roots': '=∞', 'has-roots': '>=1' };
                const input =
                    expected.op === 'study'
                        ? 'study(' + expected.task + ', x)'
                        : expected.op === 'limit'
                          ? 'lim(' + expected.task + ', x, ' + expected.at + (expected.side === 'left' ? '-' : expected.side === 'right' ? '+' : '') + ')'
                          : ['integral', 'integrate'].includes(expected.op)
                            ? 'int(' + expected.task + ', x' + (expected.bounds ? ', ' + expected.bounds.join(', ') : '') + ')'
                            : expected.op === 'diff'
                              ? derivativeInput(expected, lang)
                              : expected.op === 'param'
                                ? expected.task + '; N' + count[expected.want]
                                : expected.interval
                                  ? expected.task + '; x∈[' + expected.interval.join('; ') + ']'
                                  : expected.task.replace(/;\s*/g, ' and ');
                assert.equal(task.fields.q, input);
                assert.equal(task.prompt, expected.prompt.in(lang));
                const view = run('check', task.fields, lang);
                assert.equal(view.kind, 'start', t.id);
                assert.ok(view.hint, t.id);
                assert.equal(view.answerText, null);
                assert.equal(view.steps.length, 1);
                assert.ok(view.worked, t.id);
                const solution = run(view.worked.mode, view.worked.fields, lang);
                assert.equal(solution.ok, true, t.id);
                assert.ok(solution.steps.length > 1, t.id);
                assert.equal(solution.practice, task.fields.q.replaceAll(' and ', lang === 'ru' ? ' и ' : ' and '));
            }
    }
});

test('a worked example only receives the first nonblank problem and preserves denominators', () => {
    for (const [input, mode, q] of [
        ['\r\n  x^2/x=y и x+y=0\r\n  1) x=y', 'system', 'x^2/x=y\nx+y=0'],
        ['2x=6\nx=999', 'equation', '2x=6'],
        ['\n1<2t<=4\n2t+ =4', 'inequality', '1<2t<=4'],
        ['x+y=4 ∧ xy=3\n(2,2)', 'system', 'x+y=4\nxy=3'],
    ]) {
        const v = run('check', { q: input }, 'ru');
        assert.equal(v.worked.mode, mode);
        assert.equal(v.worked.fields.q, q);
        assert.ok(run(mode, v.worked.fields, 'ru').ok);
        if (q.includes('x^2/x')) assert.equal(run(mode, v.worked.fields, 'en').kind, 'none');
    }
    for (const q of ['x=1 or x=2', '2x>0 and x<1', 'x+y=5 and xy=6 and x!=0', 'x+ = 2', '(x+1)^2']) assert.equal(run('check', { q }).worked, null, q);
    assert.equal(run('equation', { q: 'x^2-1' }).practice, 'x^2-1 = 0');
    assert.equal(run('equation', { q: 'x^2+1=0', complex: true }).practice, undefined);
    assert.equal(run('equation', { q: 'sin(x)=0', interval: '[0;pi]' }).practice, 'sin(x)=0; x∈[0;pi]');
    assert.equal(run('equation', { q: 'sin(x)=0', interval: '[0;1]' }).practice, 'sin(x)=0; x∈[0;1]');
});

test('the three quadratic practice topics suggest different first moves without revealing the solutions', () => {
    for (const [level, en, ru] of [
        [1, /Add the equations/, /Сложите/],
        [2, /twice equation/, /удвоенное/],
        [3, /Subtract equation/, /Вычтите/],
    ]) {
        const task = randomTask('check', 42, 'quadratic-system-' + level);
        assert.match(run('check', task.fields, 'en').hint, en);
        assert.match(run('check', task.fields, 'ru').hint, ru);
    }
    assert.match(run('check', { q: 'x^2+y^2=9 and xy=0' }).hint, /product is zero/);
});

test('copied answers work verbatim for every solver example linked to practice, in both languages', () => {
    let count = 0;
    for (const mode of ['system', 'equation', 'inequality', 'parameter', 'derivative', 'integral', 'limit', 'study']) {
        for (const { f } of EXAMPLES[mode])
            for (const lang of ['en', 'ru']) {
                const r = run(mode, f, lang);
                if (mode === 'derivative' || mode === 'integral' || mode === 'limit' || mode === 'study') assert.ok(r.practice, f.q);
                if (!r.practice) continue;
                count++;
                const result = run('check', { q: r.practice + '\n' + r.answerText }, lang);
                assert.equal(result.complete, true, r.practice + ' → ' + r.answerText);
            }
    }
    assert.ok(count >= 98);
});

test('differentiation practice preserves the goal and identifies the first wrong line', () => {
    const errors = new Map([
        ['A missing inner derivative', 5],
        ['The missing product term', 6],
        ['Product of the derivatives', 6],
        ['Forgot the denominator squared', 7],
        ['A reversed quotient numerator', 2],
        ['A hidden error in an equality chain', 4],
        ['The derivative at the endpoint', 4],
        ['The cancelled hole still matters', 5],
        ['An extra hole at zero', 2],
        ['The sign of a cosine derivative', 4],
        ['One factor lost on the third derivative', 4],
        ['The base also varies', 2],
        ['Partial derivative in the wrong variable', 2],
        ['The value is not the slope', 4],
        ['A tangent through the wrong point', 6],
        ['Incorrect intercept', 5],
        ['A sign at the corner', 3],
        ['Exact coefficient in the power rule', 2],
    ]);
    const examples = EXAMPLES.check.filter(({ f }) => /^f\(|\ndy\/dx/.test(f.q));
    assert.ok(examples.length >= 38);
    for (const lang of ['en', 'ru']) {
        for (const { f, tag } of examples) {
            const r = run('check', f, lang);
            assert.equal(r.firstIssueLine, errors.get(tag) ?? null, tag);
            assert.equal(r.complete, !errors.has(tag), tag);
            assert.equal(r.worked?.mode, 'derivative', tag);
            const solved = run(r.worked.mode, r.worked.fields, lang);
            assert.ok(solved.ok, tag);
            assert.ok(run('check', { q: f.q.split('\n')[0] + '\n' + (f.q.startsWith('y=') ? 'dy/dx=' : '') + solved.answerText }, lang).complete, tag);
        }
        for (const fields of [{ tangent: true }, { n: '2', at: '1' }, { q: 'xy', at: '1' }]) {
            const r = run('derivative', { q: 'x^2', ...fields }, lang);
            assert.equal(r.kind, 'invalid');
            assert.equal(/[а-яё]/i.test(r.reason), lang === 'ru');
        }
    }
});

test('integral examples open the correct worked problem, preserve limits and point to the first mistake', () => {
    const errors = new Map([
        ['A coefficient in the power rule', 2],
        ['The constant vanished', 3],
        ['A variable coefficient of C', 2],
        ['A hidden change by one', 2],
        ['A factor must be constant', 2],
        ['A missing factor in the differential', 3],
        ['A missing half in the new integral', 5],
        ['Only the positive half-line remains', 2],
        ['The domain before cancellation', 2],
        ['The sign in integration by parts', 6],
        ['A wrong primitive for dv', 5],
        ['The chosen factors do not match', 3],
        ['A constant of integration cannot fix this', 2],
        ['Subtracting in reverse', 5],
        ['A negative lower endpoint', 3],
        ['No C in a definite value', 3],
        ['A gap between two integrals', 2],
        ['The upper limit was left unchanged', 5],
        ['A mistake after the limits were changed', 5],
        ['Approaching from the wrong side', 3],
        ['A wrong limit at infinity', 3],
        ['Two infinite sides cannot cancel', 3],
        ['The sign before a logarithm', 2],
    ]);
    const examples = EXAMPLES.check.filter((ex) => /^(?:∫|int\()/.test(ex.f.q));
    assert.ok(examples.length >= 50);
    for (const lang of ['en', 'ru']) {
        for (const { f, tag } of examples) {
            const view = run('check', f, lang);
            assert.equal(view.firstIssueLine, errors.get(tag) ?? null, tag);
            assert.equal(view.complete, !errors.has(tag), tag);
            assert.equal(view.worked?.mode, 'integral', tag);
            const worked = run('integral', view.worked.fields, lang);
            assert.ok(worked.ok, tag);
            const problem = f.q.split('\n')[0];
            assert.ok(run('check', { q: problem + '\n' + worked.answerText }, lang).complete, tag);
        }
        for (const f of [
            { q: 'x', a: '0' },
            { q: 'x', b: '1' },
        ]) {
            const r = run('integral', f, lang);
            assert.equal(r.kind, 'invalid');
            assert.equal(/[а-яё]/i.test(r.reason), lang === 'ru');
        }
        assert.ok(!run('integral', { q: 'e^(-x^2)', a: '0', b: '1' }, lang).practice);
    }
});

test('limit practice keeps the variable, point and side, including errors inside a branch', () => {
    const errors = new Map([
        ['The sign after cancellation', 3],
        ['A changed approach point', 2],
        ['The same limit hides a false equality', 3],
        ['A minus instead of a plus', 3],
        ['Dropping the absolute value', 2],
        ['An equivalent is not an identity', 2],
        ['A missing factor of two', 2],
        ['A cancellation after a valid equivalent', 4],
        ['A wrong indeterminate form', 2],
        ['Check the inner derivative', 3],
        ['Check the derivative below the bar', 3],
        ['No indeterminacy here', 2],
        ['A mistake inside the left branch', 4],
        ['The sign from the right', 2],
        ['Using only the value at the point', 4],
        ['The side changed', 2],
        ['Oscillation mistaken for zero', 2],
        ['Nearby sides are still different', 4],
        ['A seventh-order sign error', 2],
        ['A tiny error in the final value', 3],
    ]);
    const items = EXAMPLES.check.filter(({ f }) => /^lim\(/.test(f.q));
    assert.ok(items.length >= 48);
    for (const lang of ['en', 'ru']) {
        for (const { tag, f } of items) {
            const view = run('check', f, lang);
            assert.equal(view.firstIssueLine, errors.get(tag) ?? null, tag);
            assert.equal(view.complete, !errors.has(tag), tag);
            assert.equal(view.worked?.mode, 'limit', tag);
            const worked = run('limit', view.worked.fields, lang);
            assert.ok(worked.ok, tag);
            assert.ok(run('check', { q: f.q.split('\n')[0] + '\n' + worked.answerText }, lang).complete, tag);
        }
        const start = run('check', { q: '\n  lim(1/t, t, 0-)\n  +inf' }, lang);
        assert.deepEqual(start.worked.fields, { q: '1/t', v: 't', at: '0', side: 'left' });
        assert.equal(start.firstIssueLine, 3);
    }
});

function fakeWorkers() {
    const workers = [];
    function create() {
        const w = {
            sent: [],
            postMessage(message) {
                this.sent.push(message);
            },
            terminate() {
                this.stopped = true;
            },
            receive(data) {
                this.onmessage({ data });
            },
        };
        workers.push(w);
        return w;
    }
    return { workers, create };
}

test('a failed worker load retries once and retains the exact draft and queued requests', async () => {
    const { engineClient } = await import('../demo/engine.js');
    const { create, workers } = fakeWorkers();
    const ask = engineClient({ create });
    const draft = { type: 'solve', lang: 'ru', fields: { q: 'x+y=5 и xy=6\n\nx=2:\n  y=5-2' } };
    const a = ask(draft);
    const b = ask({ type: 'random' });
    assert.equal(workers.length, 1);
    workers[0].onerror();
    assert.ok(workers[0].stopped);
    workers[0].receive({ ready: true });
    assert.equal(workers[1].sent.length, 0);
    workers[1].receive({ ready: true });
    workers[1].receive({ ready: true });
    assert.deepEqual(workers[1].sent, [
        { ...draft, id: 1 },
        { type: 'random', id: 2 },
    ]);
    workers[1].receive({ id: 2, task: 'B' });
    workers[1].receive({ id: 1, view: 'A' });
    assert.equal((await a).view, 'A');
    assert.equal((await b).task, 'B');
});

test('permanent worker errors settle the queue, and a manual retry starts cleanly', async () => {
    const { engineClient } = await import('../demo/engine.js');
    const { create, workers } = fakeWorkers();
    const ask = engineClient({ create });
    const pending = [ask({ type: 'solve' }), ask({ type: 'random' })];
    workers[0].onerror();
    workers[1].onerror();
    assert.equal(workers.length, 2);
    assert.deepEqual(await Promise.all(pending), [{ unavailable: true }, { unavailable: true }]);
    const retry = ask({ type: 'solve' });
    workers[2].receive({ ready: true });
    workers[1].receive({ id: 3, view: 'stale' });
    workers[2].receive({ id: 3, view: 'ok' });
    assert.equal((await retry).view, 'ok');
    const next = ask({});
    workers[2].onerror();
    assert.equal((await next).unavailable, true);
});

test('startup and computation timeouts both settle requests and terminate the failed worker', async () => {
    const { engineClient } = await import('../demo/engine.js');
    const { create, workers } = fakeWorkers();
    const ask = engineClient({ create, startupMs: 5, taskMs: 5 });
    assert.equal((await ask({})).unavailable, true);
    assert.equal(workers.length, 2);
    const job = ask({});
    workers[2].receive({ ready: true });
    assert.equal((await job).timeout, true);
    assert.ok(workers.every((w) => w.stopped));
});

test('nested radicals have bilingual branch explanations, sign feedback and a substitution hint', () => {
    const byTag = (tag) => EXAMPLES.check.find((e) => e.tag === tag).f;
    for (const lang of ['ru', 'en']) {
        const task = randomTask('check', 47, 'nested-system-2', lang);
        const start = run('check', task.fields, lang);
        assert.match(start.hint, lang === 'ru' ? /неотрицательные/ : /nonnegative/);
        const solution = run(start.worked.mode, start.worked.fields, lang);
        const explanations = solution.steps.map((s) => s.text).join(' ');
        assert.match(explanations, lang === 'ru' ? /отрицательным/ : /negative/);
        assert.match(explanations, lang === 'ru' ? /оба знака/ : /both signs/);
        for (const tag of ['Use the square', 'Via a biquadratic', 'Four intersections', 'Separate irrational cases', 'Equal radicals']) {
            const checked = run('check', byTag(tag), lang);
            assert.equal(checked.complete, true, tag);
            assert.deepEqual(structuredClone(checked), checked);
        }
        const error = run('check', byTag('Missing a sign'), lang);
        assert.equal(error.firstIssueLine, 5);
        assert.match(error.steps.at(-1).text, lang === 'ru' ? /поменять знак/ : /Reverse the sign/);
    }
});

test('sign conditions, candidate feedback and complete worked examples in both languages', () => {
    const byTag = (tag) => EXAMPLES.check.find((e) => e.tag === tag).f;
    for (const lang of ['en', 'ru']) {
        for (const tag of ['Sum and difference', 'Keep the sign', 'Check after squaring', 'The negative branch', 'Two principal roots']) {
            const r = run('check', byTag(tag), lang);
            assert.equal(r.complete, true, tag);
            assert.deepEqual(structuredClone(r), r);
        }
        const pending = run('check', byTag('Extra candidates'), lang);
        assert.equal(pending.kind, 'conditional');
        assert.equal(pending.firstIssueLine, 2);
        assert.match(pending.hint, lang === 'ru' ? /оба исходных уравнения/ : /both original equations/);
        assert.match(pending.steps[1].text, lang === 'ru' ? /квадрат/ : /Squaring/);
        const solved = run(pending.worked.mode, pending.worked.fields, lang);
        assert.equal(solved.steps.filter((s) => s.title.includes('y \\ge 0')).length, 2);
        const root = run('system', { q: 'x=root(2;4); y=sqrt(2)' }, lang);
        assert.equal(root.practice, lang === 'ru' ? 'x=root(2;4) и y=sqrt(2)' : 'x=root(2;4) and y=sqrt(2)');
        assert.equal(run('check', { q: root.practice + '\n' + root.answerText }, lang).complete, true);
    }
});

test('combined radicals give bilingual next moves, complete cases, warnings and a precise division error', () => {
    const byTag = (tag) => EXAMPLES.check.find((t) => t.tag === tag).f;
    for (const lang of ['ru', 'en']) {
        for (const tag of [
            'Move the constant',
            'Add the equations',
            'Sum of two roots',
            'Square twice',
            'Two absolute values',
            'Eight intersections',
            'One sign too many',
            'A coefficient that can vanish',
        ]) {
            const { q } = byTag(tag);
            const r = run('check', { q: lang === 'ru' ? q.replaceAll(' and ', ' и ').replaceAll(' or ', ' или ') : q }, lang);
            assert.equal(r.complete, true, tag);
            assert.ok(r.worked, tag);
            assert.deepEqual(structuredClone(r), r);
        }
        const c = run('check', byTag('A lost restriction'), lang);
        assert.equal(c.kind, 'conditional');
        assert.equal(c.firstIssueLine, 2);
        const loss = run('check', byTag('Wrong division'), lang);
        assert.equal(loss.firstIssueLine, 2);
        assert.match(loss.steps[1].text, lang === 'ru' ? /делении/ : /Dividing/);
        const start = run('check', { q: 'sqrt(x)+sqrt(y)=5 and sqrt(x)-sqrt(y)=1' }, lang);
        assert.match(start.hint, lang === 'ru' ? /неизвестными/ : /unknowns/);
        const solution = run(start.worked.mode, start.worked.fields, lang);
        assert.match(solution.steps[0].text, lang === 'ru' ? /неотрицательным/ : /nonnegative/);
        const isolate = run('check', { q: 'x^2=4 and y=5-2sqrt(x+2)' }, lang);
        assert.match(isolate.hint, lang === 'ru' ? /Перепишите/ : /Rewrite/);
        assert.match(run('check', { q: 'x*sqrt(y)=x and x+y=3' }, lang).hint, lang === 'ru' ? /перед делением/ : /before dividing/);
    }
});

test('catalog search understands both languages and common mathematical notation', async () => {
    const { searchExamples } = await import('../demo/catalog.js');
    for (const m of MODES) assert.deepEqual(searchExamples(m.id, '  '), [{ id: m.id, indices: EXAMPLES[m.id].map((_, i) => i) }]);
    const hits = (q) => searchExamples('system', q).flatMap(({ id, indices }) => indices.map((i) => [id, EXAMPLES[id][i].tag]));
    const eight = [
        ['system', 'Eight intersections'],
        ['check', 'Eight intersections'],
    ];
    for (const q of ['Eight intersections', 'ВОСЕМЬ точек', '|x| + |y| = 7', 'abs(x)+abs(y)=7', 'x² + y² = 25 и |x|+|y|=7'])
        assert.deepEqual(hits(q), eight, q);
    const roots = hits('sqrt(x)+sqrt(y)=5 and x+y=13');
    assert.deepEqual(roots, [
        ['system', 'Sum of two roots'],
        ['check', 'Substitution and two pairs'],
        ['check', 'Sum of two roots'],
    ]);
    for (const q of ['√x + √y = 5 и x+y=13', 'sqrt(x)+sqrt(y)=5; x+y=13', '√(x)+√(y)=5 ∧ x+y=13']) assert.deepEqual(hits(q), roots, q);
    assert.deepEqual(hits('пусть t=x²'), hits('let t=x^2'));
    assert.ok(hits('замена переменной').some(([, name]) => name === 'Substitution and two pairs'));
    assert.deepEqual(hits('ошибка при делении'), hits('wrong division'));
    assert.deepEqual(hits('метод Крамера'), hits('Cramer'));
    assert.ok(hits('определитель').some(([id]) => id === 'matrices'));
    assert.ok(hits('корни четвертой степени').length);
    const vieta = hits('Виета');
    for (const q of ['Viète', 'Viete', 'Vieta']) assert.deepEqual(hits(q), vieta);
    assert.ok(vieta.some(([id, name]) => id === 'check' && name === 'Name both roots and use them in pairs'));
    assert.ok(vieta.some(([id, name]) => id === 'system' && name === 'Sum of cubes and product'));
    assert.ok(!vieta.some(([, name]) => name === 'Logarithmic substitution'));
    assert.deepEqual(hits('[no such example]'), []);
});

test('each verdict filter agrees with the actual grading of every example in both languages', async () => {
    const { REVIEWS, searchExamples } = await import('../demo/catalog.js');
    const covered = [];
    for (const { id: review } of REVIEWS.slice(1)) {
        const groups = searchExamples('check', '', review);
        assert.equal(groups.length, 1);
        assert.equal(groups[0].id, 'check');
        for (const i of groups[0].indices) {
            const task = EXAMPLES.check[i];
            covered.push(i);
            for (const lang of ['en', 'ru']) assert.equal(run('check', task.f, lang).kind, review, task.tag);
        }
    }
    assert.deepEqual(
        covered.sort((a, b) => a - b),
        EXAMPLES.check.map((_, i) => i),
    );
    assert.deepEqual(searchExamples('check', 'Eight intersections', 'incorrect'), []);
    const wrong = searchExamples('check', 'division', 'incorrect');
    assert.equal(EXAMPLES.check[wrong[0].indices[0]].tag, 'Wrong division');
});

test('three-variable practice opens a worked system and accepts its exact answer in both languages', async () => {
    const { TOPICS } = await import('../demo/practice.js');
    const { searchExamples } = await import('../demo/catalog.js');
    const topics = TOPICS.filter(({ family }) => family.startsWith('triple-'));
    assert.equal(topics.length, 42);
    const found = searchExamples('check', 'three unknowns');
    assert.deepEqual(found, searchExamples('check', 'три неизвестных'));
    assert.ok(found.find(({ id }) => id === 'check').indices.length >= 40);
    for (const { id } of topics) {
        for (const lang of ['ru', 'en']) {
            const { fields } = randomTask('check', 43, id, lang);
            const start = run('check', fields, lang);
            assert.match(start.hint, lang === 'ru' ? /[а-яё]/i : /^[A-Z]/, id);
            assert.equal(start.worked.mode, 'system', id);
            const solution = run('system', start.worked.fields, lang);
            assert.ok(solution.ok && solution.steps.length, id);
            const result = run('check', { q: fields.q + '\n' + solution.answerText }, lang);
            assert.equal(result.complete, true, id);
        }
    }
});

test('every mode has Russian controls, options, example labels and method labels', async () => {
    const { tabsRu, labelsRu, methodsRu } = await import('../demo/labels.js');
    const { exampleName } = await import('../demo/catalog.js');
    const common = new Set(['0/0', 'φ(n)', 'RSA', '2 × 2', '3 × 3', 'Ax = b']);
    for (const m of MODES) {
        assert.ok(tabsRu[m.id]);
        if (m.note) assert.ok(labelsRu[m.note], m.note);
        for (const fd of m.fields) {
            assert.ok(labelsRu[fd.label], fd.label);
            for (const [, name] of fd.options ?? []) assert.ok(labelsRu[name], name);
        }
        for (const ex of EXAMPLES[m.id]) {
            assert.equal(exampleName(m.id, ex, 'en'), ex.tag);
            if (!common.has(ex.tag)) assert.match(exampleName(m.id, ex, 'ru'), /[а-яё]/i, ex.tag);
            const method = run(m.id, ex.f, 'ru').method;
            if (method) assert.ok(methodsRu[method] ?? labelsRu[method], method);
        }
    }
});

test('localised calculator messages cover malformed input and special answers', () => {
    assert.match(run('matrices', { q: '1 2\n3', op: 'det' }, 'ru').reason, /одинаковое число/);
    assert.match(run('matrices', { q: '1 2\n2 4', op: 'inverse' }, 'ru').answerTex, /обратной матрицы нет/);
    assert.match(run('matrices', { q: '1 2\n2 4', op: 'inverse' }, 'en').answerTex, /no inverse/);
    assert.match(run('numbers', { q: '17', op: 'gcd' }, 'ru').reason, /Введите 2 числа/);
    for (const q of ['0', '1']) {
        assert.match(run('numbers', { q, op: 'prime' }, 'ru').answerTex, /ни простым, ни составным/);
        assert.match(run('numbers', { q, op: 'prime' }, 'en').answerTex, /neither prime nor composite/);
    }
});

test('the practice editor preserves temporary letters, gives a return hint and points to the bad sign', () => {
    for (const lang of ['en', 'ru']) {
        const q = EXAMPLES.check.find((e) => e.tag === 'Substitution with two cases').f.q;
        const draft = q.split('\n\n')[0];
        const v = run('check', { q: draft }, lang);
        assert.equal(v.complete, false);
        assert.match(v.hint, lang === 'ru' ? /исходным/ : /original/);
        assert.match(v.steps[2].tex, /t/);
        assert.doesNotMatch(v.steps[2].tex, /x/);
        assert.equal(v.worked.fields.q, q.split('\n')[0]);
        const wrong = run('check', { q: q.replace('x=±1', 'x=1') }, lang);
        assert.equal(wrong.firstIssueLine, 9);
        assert.equal(run('check', { q }, lang).complete, true);
    }
});

test('interval practice keeps the original endpoints and returns the selected roots for copying', () => {
    for (const lang of ['en', 'ru']) {
        for (const [q, iv, expected] of [
            ['sin(u)=0', '[0;2pi)', '0; pi'],
            ['cos(u)=0', '(-pi/2;pi/2)', '∅'],
        ]) {
            const source = q + '; u∈' + iv;
            const start = run('check', { q: '\n  ' + source + '\n u=0' }, lang);
            assert.deepEqual(start.worked.fields, { q, v: 'u', interval: iv });
            const answer = run('equation', start.worked.fields, lang);
            assert.equal(answer.practice, source);
            assert.equal(answer.answerText, expected);
            assert.match(answer.extras[0].tex, /mathbb/);
            assert.equal(answer.steps.at(-1).tex, answer.answerTex);
            assert.equal(run('check', { q: source + '\n' + answer.answerText }, lang).complete, true);
        }
        for (const [q, en, ru] of [
            ['sin(2x)=cos(x)', /double angle/, /двойного угла/],
            ['sin(3x)+sin(2x)+sin(x)=0', /outer angles/, /крайними углами/],
            ['sin(x)^2-sin(x)=0; x∈[0;2pi]', /quadratic/, /замену/],
            ['sin(x)=0; x∈[0;2pi)\nx=pi*k', /endpoints/, /конца/],
        ])
            assert.match(run('check', { q }, lang).hint, lang === 'en' ? en : ru);
    }
});

test('interval inequality practice keeps the variable and endpoints when opening a worked solution', () => {
    const first = 'sin(u)>=0; u∈[0;2pi]';
    for (const lang of ['en', 'ru']) {
        const start = run('check', { q: '  ' + first + '\n\n  u∈[2pi*k;pi+2pi*k]' }, lang);
        assert.equal(start.complete, false);
        assert.match(start.hint, lang === 'en' ? /brackets/ : /скобки/);
        assert.deepEqual(start.worked, { mode: 'inequality', fields: { q: 'sin(u)>=0', v: 'u', interval: '[0;2pi]' } });
        const answer = run(start.worked.mode, start.worked.fields, lang);
        assert.equal(answer.practice, first);
        assert.equal(run('check', { q: first + '\n' + answer.answerText }, lang).complete, true);
    }
});

test('level controls use the exact count at every height without exposing answers in the draft', () => {
    const cases = [
        ['x^3-3x=a', '3', [1, 2, 3, 2, 1]],
        ['x^4-2x^2=a', '4', [0, 2, 4, 3, 2]],
        ['x^2-4|x|=a', '4', [0, 2, 4, 3, 2]],
        ['x^3-6x=a', '3', [1, 2, 3, 2, 1]],
        ['x^3-3x/1000000000000=a', '3', [1, 2, 3, 2, 1]],
        ['(x^2+1)/x=a', 'two-roots', [2, 1, 0, 1, 2]],
        ['1/(x^2+1)=a', 'one-root', [0, 0, 2, 1, 0]],
        ['(x^2-1)/(x-1)=a', 'no-roots', [1, 0, 1]],
        ['x^4=ax', 'two-roots', [2, 1, 2]],
        ['|x+1|+|x-1|=a', 'infinite-roots', [0, Infinity, 2]],
    ];
    for (const [q, want, counts] of cases)
        for (const lang of ['ru', 'en']) {
            const view = run('parameter', { q, want }, lang);
            const p = structuredClone(view.plot);
            assert.ok(p, q);
            assert.deepEqual(
                p.states.map((s) => s.count),
                counts,
                q,
            );
            assert.ok(p.states[p.start].answer);
            assert.equal(run('check', { q: view.practice }, lang).plot, undefined);
            for (const state of p.states) {
                assert.equal(state.segments.length ? Infinity : state.dots.length, state.count);
                assert.ok(state.dots.every((d) => d.x > p.xmin && d.x < p.xmax));
                assert.ok(state.value > p.ymin && state.value < p.ymax);
                assert.equal(state.answer, counts[p.start] === state.count);
            }
        }
});

test('a pole breaks the curve, a hole removes a dot, and a fixed root is shown separately', () => {
    const graph = (q) => run('parameter', { q, want: 'one-root' }, 'en').plot;
    const pole = graph('x+1/x=a');
    assert.equal(pole.holes.length, 0);
    assert.ok(pole.curves.every((curve) => curve.every(([u]) => u > 0) || curve.every(([u]) => u < 0)));
    const line = graph('(x^2-1)/(x-1)=a');
    assert.deepEqual(line.holes, [{ x: 1, y: 2, label: '1' }]);
    assert.equal(line.states.find((s) => s.value === 2).dots.length, 0);
    assert.ok(graph('x^4=ax').states.every((s) => s.dots.some((d) => d.fixed && d.x === 0)));
    const cubic = graph('x^3-3x=a');
    const tangent = cubic.states.find((s) => s.value === 2);
    assert.equal(tangent.dots.filter((d) => d.extremum === 'max' && d.x === -1).length, 1);
    assert.ok(tangent.dots.some((d) => Math.abs(d.x - 2) < 1e-9));
    assert.equal(graph('x^2=a'), null);
    assert.equal(graph('x*e^(-x)=a'), null);
});

test('every generated graph has a drawable view and preserves the requested answer', async () => {
    const { generateTask } = await import('../src/index.js');
    for (const family of ['param-cubic', 'param-quartic', 'param-pole'])
        for (const level of [1, 2, 3])
            for (let seed = 1; seed <= 12; seed++) {
                const { task: q, want, param } = generateTask(family, { level, seed });
                const view = run('parameter', { q, want, param }, 'en');
                const p = view.plot;
                assert.ok(p, q);
                assert.equal(p.states.length, 5, q);
                assert.ok(p.states[p.start].answer, q);
                assert.ok(
                    p.curves.every((c) => c.every(([x, y]) => Number.isFinite(x) && Number.isFinite(y))),
                    q,
                );
            }
});

test('radical parameter practice grades copied answers, endpoints and sign checks in both languages', async () => {
    const E = await import('../src/index.js');
    for (const family of [
        'param-sqrt-line',
        'param-sqrt-arc',
        'param-sqrt-gap',
        'param-sqrt-inside',
        'param-sqrt-factor',
        'param-sqrt-quartic',
        'param-pair-sum',
        'param-pair-difference',
        'param-pair-ray',
    ]) {
        for (const level of [1, 2, 3])
            for (let seed = 1; seed <= 12; seed++) {
                const t = E.generateTask(family, { level, seed });
                const key = E.parseIntervalSet(t.answer.set);
                for (const lang of ['en', 'ru']) {
                    const view = run('parameter', { q: t.task, param: 'a', want: t.want }, lang);
                    assert.ok(view.plot, t.task);
                    assert.ok(view.steps.some((s) => s.rule === (family.startsWith('param-pair-') ? 'parameter-two-squares' : 'parameter-square')));
                    assert.ok(view.plot.states[view.plot.start].answer);
                    const result = run('check', { q: view.practice + '\n' + view.answerText }, lang);
                    assert.ok(result.complete, t.task);
                    assert.equal(run('check', { q: view.practice + '\n' + key.complement().toText(lang) }, lang).kind, 'incorrect');
                    assert.ok(E.parseIntervalSet(view.answerText, lang).equals(key));
                }
            }
    }
    const q = 'sqrt(2-x^2)=x+a';
    const view = run('parameter', { q, want: 'two-roots' }, 'ru');
    assert.deepEqual(
        view.plot.states.map((s) => s.count),
        [0, 1, 1, 2, 2, 1, 0],
    );
    assert.ok(view.plot.curves.flat().every(([x, y]) => Number.isFinite(x) && Number.isFinite(y)));
    for (const lang of ['ru', 'en']) {
        const draft = 'sqrt(x+3)=x+a; N=2\n\n  x+3=(x+a)^2\n3<=a<13/4';
        const pending = run('check', { q: draft }, lang);
        assert.equal(pending.firstIssueLine, 3);
        assert.equal(pending.kind, 'conditional');
        assert.equal(pending.worked.fields.q, 'sqrt(x+3)=x+a');
        assert.match(pending.hint, lang === 'ru' ? /Проверьте/ : /Check/);
        const done = run('check', { q: draft.replace('3<=a', '  x+a>=0\n3<=a') }, lang);
        assert.ok(done.complete);
    }
});

test('an inner parameter preserves fixed roots and quadratic preimages in the graph and the student editor', async () => {
    const { searchExamples } = await import('../demo/catalog.js');
    for (const lang of ['en', 'ru']) {
        const groups = searchExamples('check', lang === 'ru' ? 'параметр под корнем' : 'parameter inside square root');
        const nested = EXAMPLES.check.findIndex((e) => e.tag === 'Solve each value of t separately');
        assert.ok(groups.some((g) => g.indices.includes(nested)));
        const { q } = EXAMPLES.check[nested].f;
        const review = run('check', { q }, lang);
        assert.ok(review.complete);
        assert.equal(review.worked.fields.q, 'sqrt(a+x^2)=x^2-1');
        const wrong = run('check', { q: q.replace('x=±1', 'x=1') }, lang);
        assert.equal(wrong.firstIssueLine, 17);
        const b = run('parameter', review.worked.fields, lang);
        assert.deepEqual(
            b.plot.states.map((s) => s.count),
            [0, 2, 4, 4, 2],
        );
        assert.ok(b.steps.find((s) => s.rule === 'parameter-square').sub.some((s) => s.rule === 'parameter-preimages'));
        const shared = run('parameter', { q: 'sqrt(ax+1)=x+1', want: 'two-roots' }, lang);
        assert.ok(shared.steps.some((s) => s.rule === 'parameter-before-division'));
        assert.deepEqual(
            shared.plot.states.map((s) => s.count),
            [1, 2, 2, 1, 2],
        );
        assert.equal(shared.plot.states.find((s) => s.value === 2).dots[0].fixed, true);
        assert.ok(shared.plot.states.every((s) => s.dots.filter((d) => d.fixed).length === 1));
    }
});

test('function studies show an interactive range, preserve the task and keep the student draft free of answers', async () => {
    const { searchExamples } = await import('../demo/catalog.js');
    for (const lang of ['en', 'ru']) {
        const solved = run('study', { q: 'x+1/x' }, lang);
        assert.equal(solved.practice, 'study(x+1/x, x)');
        assert.deepEqual(
            solved.plot.states.map((s) => s.count),
            [2, 1, 0, 1, 2],
        );
        assert.deepEqual(
            solved.plot.states.map((s) => s.answer),
            [true, true, false, true, true],
        );
        assert.deepEqual(structuredClone(solved), solved);
        const draft = run('check', { q: solved.practice }, lang);
        assert.equal(draft.kind, 'start');
        assert.equal(draft.plot, undefined);
        assert.equal(draft.answerText, null);
        assert.deepEqual(draft.worked, { mode: 'study', fields: { q: 'x+1/x', v: 'x' } });
        const hole = run('study', { q: '(x^3-x^2)/(x-1)' }, lang).plot;
        assert.equal(hole.holes[0].x, 1);
        assert.equal(hole.states.find((s) => s.value === 1).count, 1);
        const jump = run('study', { q: 'atan(1/x)' }, lang).plot;
        assert.deepEqual(
            jump.holes.map((h) => [h.x, h.y, h.jump]),
            [
                [0, -Math.PI / 2, true],
                [0, Math.PI / 2, true],
            ],
        );
        assert.equal(jump.curves[0].at(-1)[1], -Math.PI / 2);
        assert.equal(jump.curves[1][0][1], Math.PI / 2);
        assert.equal(jump.states.find((s) => s.value === 0).count, 0);
        for (const { f } of EXAMPLES.study) {
            const result = run('study', f, lang);
            assert.ok(result.plot?.study, f.q);
            for (const s of result.plot.states) {
                assert.equal(s.answer, s.count !== 0, f.q);
                assert.equal(s.segments.length ? Infinity : s.dots.length, s.count, f.q);
            }
        }
        const [section] = searchExamples('study', lang === 'en' ? 'range' : 'область значений');
        assert.equal(section.id, 'study');
        assert.equal(section.indices.length, EXAMPLES.study.length);
    }
});
test('student studies locate the first mistake in the original text and keep the worked solution available', () => {
    const bad = new Map([
        ['Losing a stationary point', 5],
        ['A sign error before correct extrema', 4],
        ['An extremum has the wrong type', 3],
        ['A false intermediate derivative', 2],
        ['Growth continues through zero', 3],
        ['A horizontal tangent mistaken for a minimum', 3],
        ['No change of concavity', 5],
        ['A second derivative with a missing factor', 3],
        ['One minimum missing from a pair', 3],
        ['A denominator was cancelled too soon', 3],
        ['A finite limit at a missing point', 4],
        ['A hole mistaken for a pole', 3],
        ['Removing a height that is still attained', 3],
        ['An incorrect oblique asymptote', 3],
        ['A change of sign across a pole', 3],
        ['A closed endpoint at infinity', 3],
        ['A sign error on the left branch', 4],
        ['No derivative at a sharp peak', 3],
        ['A plateau mistaken for strict minima', 3],
        ['Endpoints lost from the domain', 2],
        ['Confusing the two domains', 3],
        ['A false zero after squaring', 2],
        ['Only the positive square root was restored', 6],
        ['A minimum that is only a limit', 3],
        ['An endpoint with no finite slope', 4],
        ['The wrong sign for arccosine', 3],
        ['A corner mistaken for a stationary point', 3],
        ['A missing derivative after cancellation', 3],
        ['A jump called a pole', 3],
        ['Taking the mean of unequal limits', 4],
        ['A missing point is no maximum', 3],
        ['The wrong asymptote intercept', 2],
        ['A logarithm lost its left branch', 2],
        ['A missing factor in logarithmic differentiation', 3],
        ['A slant asymptote with the wrong slope', 2],
        ['A missing product-rule term', 3],
        ['Forgetting to multiply by the function', 4],
        ['A variable base cannot be replaced by e', 2],
        ['An error within a substitution block', 5],
        ['Reversing the wrong inequality', 5],
        ['Correct the logarithmic derivative', 4],
        ['A lost minus sign in the exponent', 4],
        ['An unattained lower bound', 3],
        ['The wrong limit of a logistic curve', 3],
        ['A decimal in place of an exact maximum', 3],
        ['Approaching zero from the wrong side', 3],
        ['A logarithm at an excluded point', 3],
        ['A positive log argument is required', 2],
        ['A negative factor in a derivative', 3],
        ['Only one sine maximum was recorded', 4],
        ['Half a period is missing', 2],
        ['A closed endpoint on a rising arc', 3],
        ['A missing family of inflections', 3],
        ['The tangent poles have been restored', 2],
        ['A wrong sine maximum in a complete study', 4],
    ]);
    const studies = EXAMPLES.check.filter((e) => e.f.q.startsWith('study('));
    assert.ok(studies.length >= 36);
    for (const { tag, f, review } of studies) {
        for (const lang of ['en', 'ru']) {
            const view = run('check', f, lang);
            assert.equal(view.worked?.mode, 'study', tag);
            assert.equal(view.kind, review ?? 'correct', tag);
            assert.equal(view.firstIssueLine, bad.get(tag) ?? null, tag);
            assert.equal(view.complete, !bad.has(tag), tag);
            assert.equal(view.steps.length, f.q.split('\n').filter((s) => s.trim()).length, tag);
        }
    }
});
