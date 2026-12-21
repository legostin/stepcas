// demo: every example on the demo page (demo/examples.js) solves with steps in both languages, the generated tasks
// behind «Random task» solve too, and a view is plain data that crosses postMessage.
const { test, before } = require('node:test');
const assert = require('node:assert/strict');

let run;
let randomTask;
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
