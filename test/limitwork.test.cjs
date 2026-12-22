// Limits in student work. The independent labels include false identities
// that have the right limit and mistakes hidden by a correct final line.
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
let E;
before(async () => {
    E = await import('../src/index.js');
});
function grade(text, kind = 'correct', complete = true, line = null, code) {
    for (const lang of ['en', 'ru']) {
        const r = E.localize(E.checkSolution(text, { lang }), lang);
        const where = [text, lang, r.checks.map((c) => c.code)].join(' ');
        assert.deepEqual([r.kind, r.complete, r.firstIssueLine], [kind, complete, line], where);
        if (code) assert.equal(r.checks.find((c) => c.line === line)?.code ?? r.code, 'lim-' + code, where);
        for (const c of r.checks) {
            assert.match(c.feedback, lang === 'ru' ? /[а-яё]/i : /[a-z]/i, where);
            assert.doesNotMatch(c.feedback, /calculus\.|NaN|^undefined$/);
        }
        if (!complete && kind === 'correct') assert.ok(r.hint, where);
    }
}
const bad = (text, line, code) => grade(text, 'incorrect', false, line, code);
test('punctured identities, equivalents and equal limits are three different claims', () => {
    grade('lim((x^2-4)/(x-2),x,2)\nx^2-4=(x-2)*(x+2)\n=x+2\n=4');
    grade('lim(x→2) (x^2-4)/(x-2)\n=lim(x→2) 2x=4');
    bad('lim((x^2-4)/(x-2),x,2)\n=2x\n=4', 2, 'identityError');
    grade('lim((sqrt(x+4)-2)/x,x,0)\n=1/(sqrt(x+4)+2)\n=1/4');
    const sine = 'lim(sin(x)/x,x,0)';
    grade(sine + '\nsin(x) ~ x\n=lim(tan(x)/x,x,0)=1');
    bad(sine + '\nsin(x)=x\n1', 2, 'identityError');
    bad(sine + '\nsin(x) ~ 2x\n1', 2, 'equivalentError');
    bad(sine + '\n=lim(2x/x,x,0)=1', 2, 'rewriteError');
    bad('lim(x,x,0)\n1+x=lim(x,x,0)=0', 2, 'identityError');
    bad('lim((x-sin(x))/x^3, x, 0)\nsin(x) ~ x\n=lim((x-x)/x^3, x, 0)\n=1/6', 3, 'rewriteError');
    grade('lim((x-sin(x))/x^3, x, 0)\nx-sin(x) ~ x^3/6\nL=1/6');
    grade('lim(sin(3t)/t; t; 0)\n=3');
    assert.deepEqual(E.checkStep('lim(1/x, x, 0+)', '+∞', { steps: false }).steps, []);
});
test('an indeterminate form is progress, and each derivative in the rule is checked', () => {
    const q = 'lim((e^x-1-x)/x^2, x, 0)';
    grade(q + '\n=[0/0]', 'correct', false);
    bad(q + '\nL=0/0', 2, 'indeterminate');
    bad(q + '\n[∞/∞]', 2, 'formError');
    grade(q + '\n[0/0]\nlhopital((e^x-1)/(2x))\n[0/0]\nлопиталь(e^x/2)\n=1/2');
    bad(q + '\nlhopital((e^x+1)/(2x))\n=1/2', 2, 'numerator');
    bad(q + '\nlhopital((e^x-1)/x)\n=1/2', 2, 'denominator');
    bad('lim((x+1)/(x+1),x,0)\nlhopital(1/1)\n1', 2, 'hopitalForm');
    grade('lim(x*ln(x),x,0+)\n[0·∞]\n=lim(ln(x)/(1/x),x,0+)\n[∞/∞]\nlhopital((1/x)/(-1/x^2))\n=-x\n=0');
    grade('lim(x^x,x,0+)\n[0^0]\n=lim(e^(x*ln(x)),x,0+)\n=1');
    grade('lim((1+1/x)^x,x,inf)\n[1^∞]\n=e');
    grade('lim(sqrt(x^2+x)-x,x,inf)\n[∞-∞]\n=1/2');
    grade('lim(x^(1/x),x,inf)\n[∞^0]\n=1');
});
test('left and right calculations have independent contexts and physical line numbers', () => {
    const q = '\r\n  lim(abs(x)/x, x, 0)\r\n\r\n  слева:\r\n      abs(x)=-x\r\n      L=-1\r\n\r\n  справа:\r\n      abs(x)=x\r\n      L=1';
    grade(q, 'correct', false);
    grade(q + '\nне существует');
    bad(q.replace('abs(x)=-x', 'abs(x)=x') + '\ndoes not exist', 5, 'identityError');
    bad(q + '\nL=0', 11, 'differentSides');
    const r = E.checkSolution(q);
    assert.deepEqual(
        r.checks.map((c) => [c.line, c.caseLine]),
        [
            [4, undefined],
            [5, 4],
            [6, 4],
            [8, undefined],
            [9, 8],
            [10, 8],
        ],
    );
    grade('lim(1/x, x, 0)\nleft:\nright:\ndne', 'correct', false);
    grade('lim(1/x, x, 0)\nlim(1/x, x, 0-)=-inf\nlim(1/x, x, 0+)=inf\nL=dne');
    bad('lim(1/x,x,0-)\n=lim(1/x,x,0+)\n-inf', 2, 'direction');
    bad('lim(1/x,x,0-)\n∞', 2, 'sign');
    bad('lim((x^2-1)/(x-1),x,1)\n=lim(x+1,x,1+1/10^25)\n=2', 2, 'point');
    bad('lim(x^2,x,0)\n=lim(sqrt(x),x,0)\n=0', 2, 'lostSide');
});
test('an absent real side cannot certify a number or a cancellation', () => {
    for (const [q, side] of [
        ['sqrt(-x)', 'right'],
        ['sqrt(-x^2)', 'both'],
        ['sqrt(x)/sqrt(x)', 'left'],
        ['ln(x)', 'left'],
    ]) {
        const r = E.limit(q, 'x', 0, { side });
        assert.equal(r.ok, false, q);
        assert.equal(r.code, 'no-approach', q);
        grade('lim(' + q + ', x, 0' + (side === 'left' ? '-' : side === 'right' ? '+' : '') + ')\n0', 'unsupported', null, 1, 'absent');
    }
    grade('lim(sqrt(x),x,0)\n=0');
    grade('lim(sqrt(x),x,0)\n=lim(sqrt(x),x,0+)\n=0');
    grade('lim(1/x,x,0-)\nleft=-inf');
    bad('lim(sqrt(x),x,0)\nleft=0', 2, 'absent');
    grade('lim(a*x,x,0)\n0', 'invalid', null, 1, 'variable');
    grade('lim(sin(x),x,0)\nlim(sin(t),t,0)\n0', 'invalid', null, 2, 'variable');
    grade('lim(sin(sin(1/x)),x,0)\n0', 'unsupported', null, 1, 'unknown');
});
test('samples by repeated roots agree with the cancelled polynomial on both sides', () => {
    const r = E.limit('(-5x^3+125x^2-1015x+2695)/(x-7)^2', 'x', 7);
    assert.equal(r.table.length, 12);
    for (const { x, fx } of r.table) assert.ok(Math.abs(fx - (55 - 5 * x)) < 1e-12, x + ' -> ' + fx);
    assert.ok(r.steps.find((t) => t.rule === 'table').tex.en.includes('20.000035'));
});

test('limits distinguish tiny jumps and close poles from exact equality and infinity', () => {
    for (const q of ['abs(x)/(10^25*x)', 'sgn(x)/10^25', 'floor(x)/10^25']) {
        const r = E.limit(q, 'x', 0);
        assert.equal(r.value, 'dne', q);
        assert.ok(r.sides.left && r.sides.right, q);
        grade('lim(' + q + ', x, 0)\ndne');
        bad('lim(' + q + ', x, 0)\n0', 2, 'differentSides');
    }
    for (const [q, at, want] of [
        ['1/(x-1-1/10^25)', 1, '-10^25'],
        ['1/(x^2+1/10^25)', 0, '10^25'],
        ['floor(x+1/10^25)', 0, '0'],
        ['(1+1/10^25)^x', 'inf', 'inf'],
        ['(1-1/10^25)^x', 'inf', '0'],
        ['(e/x)^x', 'inf', '0'],
        ['cos(7x)^(8/x^2)', 0, 'e^(-196)'],
    ]) {
        const r = E.limit(q, 'x', at);
        assert.equal(r.approx, undefined, q);
        if (want === 'inf') assert.equal(r.value, want);
        else assert.ok(E.equivalent(r.value, E.parse(want)), q);
        grade('lim(' + q + ', x, ' + at + ')\n' + want);
    }
});
test('high order cancellation has exact coefficients with a first unknown power', () => {
    const problems = [
        ['(sin(x)-x+x^3/6-x^5/120)/x^7', '-1/5040'],
        ['(tan(x)-x-x^3/3-2x^5/15)/x^7', '17/315'],
        ['(e^x-1-x-x^2/2-x^3/6-x^4/24-x^5/120)/x^6', '1/720'],
        ['(sin(x)-x+x^3/6-x^5/120+x^7/5040)/x^9', '1/362880'],
    ];
    for (const [q, key] of problems) {
        const r = E.limit(q, 'x', 0);
        assert.equal(r.method, 'local-expansion', q);
        assert.ok(r.steps.some((t) => t.rule === 'leading-term'));
        assert.ok(r.steps.at(-1).final);
        for (const lang of ['en', 'ru']) {
            const text = E.localize(r, lang).answer.text;
            grade('lim(' + q + ', x, 0)\n' + text);
            assert.equal(E.toText(E.simplify(r.value)), E.toText(E.simplify(E.parse(key))));
        }
        bad('lim(' + q + ', x, 0)\n' + key + '+1/10^25', 2);
    }
    grade('lim((sin(x)-x+x^3/6-x^5/120+x^7/5040-x^9/362880)/x^11,x,0)\n0', 'unsupported', null, 1);
});
test('generated limits accept exact keys and both localized solver answers, rejecting a perturbation', () => {
    const tasks = require('../bench/gen/generated.json').filter((t) => t.op === 'limit');
    assert.ok(tasks.length >= 396);
    checkGenerated(tasks);
});

test('100 fresh seeds at each of the 30 limit levels preserve exact answers and reject errors', () => {
    const cases = [];
    for (const kind of E.TASK_KINDS.filter((k) => k.startsWith('lim-')))
        for (let level = 1; level <= 3; level++)
            for (let seed = 703123; seed < 703223; seed++) {
                cases.push({ ...E.generateTask(kind, { seed, level }), id: kind + ' ' + level + ' ' + seed });
            }
    assert.ok(cases.length >= 3000);
    checkGenerated(cases);
});

function checkGenerated(tasks) {
    for (const t of tasks) {
        const problem = 'lim(' + t.task + ', x, ' + t.at + (t.side === 'left' ? '-' : t.side === 'right' ? '+' : '') + ')\n';
        const r = E.limit(t.task, 'x', t.at, { side: t.side });
        assert.ok(r.ok && r.value != null && r.method !== 'numeric', t.id);
        const key = t.answer.value;
        grade(problem + key);
        for (const lang of ['en', 'ru']) assert.equal(E.checkSolution(problem + E.localize(r, lang).answer.text, { lang }).complete, true, t.id);
        const error = key === 'dne' ? '0' : key === 'inf' ? '-inf' : key === '-inf' ? 'inf' : '(' + key + ')+1/10^25';
        bad(problem + error, 2);
    }
}
