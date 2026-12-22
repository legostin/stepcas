// Differentiation in the same student-work protocol as algebra and equations.
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const tasks = require('../bench/gen/generated.json').filter((t) => t.op === 'diff');
let E;
before(async () => {
    E = await import('../src/index.js');
});

function grade(text, kind = 'correct', complete = true, line = null) {
    for (const lang of ['en', 'ru']) {
        const r = E.localize(E.checkSolution(text, { lang }), lang);
        assert.deepEqual([r.kind, r.complete, r.firstIssueLine], [kind, complete, line], text + ' (' + lang + ') ' + r.checks.map((c) => c.code));
        for (const c of r.checks) {
            assert.equal(typeof c.feedback, 'string');
            assert.doesNotMatch(c.feedback, /^undefined$|NaN|calculus\./);
            assert.match(c.feedback, lang === 'ru' ? /[а-яё]/i : /[a-z]/i);
        }
        if (kind === 'correct' && !complete) assert.ok(r.hint);
    }
}

test('derivative references record progress without granting credit for repeating the goal', () => {
    grade("f(x)=x^2\nf'=f'", 'correct', false);
    const product = "f(x)=x^2*sin(x)\nf'=(x^2)'sin(x)+x^2*(sin(x))'";
    grade(product, 'correct', false);
    grade(product + '\n=2x*sin(x)+x^2*cos(x)');
    grade("y=x^2*sin(x)\n u=x^2\n v=sin(x)\n u′=2x\n v′=cos(x)\ndy/dx=u'v+uv'");
    grade('d/dt(t^2)\n2t');
    grade("f(x)=x^2\nu=x\nu'=2\nf'=2x", 'incorrect', false, 3);
    grade("f(x)=x^2\nf'=u'", 'invalid', null, 2);
    grade("f(x)=x^2\nf'=2x=3x=2x", 'incorrect', false, 2);
    grade("f(x)=x^2\nf'=2x+sin(pi*x)", 'incorrect', false, 2);
});

test('grading retains physical lines, later correct steps and the specific rule behind an error', () => {
    const chain = "\r\n  f(x)=sin(x^2+1)\r\n\r\n   u=x^2+1\r\n   u'=2x\r\n\r\n f'=cos(u)\r\n =2x*cos(x^2+1)";
    grade(chain, 'incorrect', false, 7);
    const r = E.checkSolution(chain);
    assert.deepEqual(
        r.checks.map((c) => [c.line, c.kind]),
        [
            [4, 'correct'],
            [5, 'correct'],
            [7, 'incorrect'],
            [8, 'correct'],
        ],
    );
    assert.equal(r.checks[2].code, 'diff-chainFactor');
    for (const [src, answer, reason] of [
        ['x^2*e^x', '2x*e^x', 'missingTerm'],
        ['(x+1)/(x-1)', '-2/(x-1)', 'squareDenominator'],
        ['cos(3x)', '3sin(3x)', 'sign'],
        ['x^2', '2x^2/x', 'lostDomain'],
    ]) {
        const pair = E.checkStep('f(x)=' + src, "f'=" + answer, { steps: false });
        assert.deepEqual([pair.kind, pair.checks[0].code, pair.steps], ['incorrect', 'diff-' + reason, []]);
    }
});

test('higher and partial derivatives use the requested order and variable', () => {
    const first = 'f(x)=x*e^x; f″(x)\nf′=(x+1)*e^x';
    grade(first, 'correct', false);
    grade(first + "\nf''=(x+2)*e^x");
    grade("f(x)=sin(x); f''''(x)\nf''''=sin(x)");
    grade("f(x,y)=x^2 y+y^3; df/dy\nu=x^2 y\nv=y^3\ndu/dy=x^2\ndv/dy=3y^2\ndf/dy=u'+v'");
    grade('f(x,y)=xy; ∂f/∂x\n∂f/∂x=x', 'incorrect', false, 2);
    grade('f(x,y)=xy; df/dx\ndf/dy=x', 'invalid', null, 2);
});

test('a formula cannot silently shrink the domain or restore a hole', () => {
    grade("f(x)=ln(x)\nD(f)=(0;+inf)\nf'=1/x");
    grade("f(x)=ln(x)\nD(f)=[0;+inf)\nf'=1/x", 'incorrect', false, 2);
    grade("f(x)=sqrt(2x+1)\nD(f)=[-1/2;+inf)\nD(f')=(-1/2;+inf)\nf'=1/sqrt(2x+1)");
    grade("f(x)=sqrt(x)\nf'(0)=0", 'incorrect', false, 2);
    grade("f(x)=(x^2-1)/(x-1)\nf(x)=x+1\nf'=1\nf'(1)=1", 'incorrect', false, 4);
    grade("f(x)=ln(cos(x))\nf'=-tan(x)");
    grade("f(x)=abs(x)\nf'=x/abs(x)\nf'(0)=0", 'incorrect', false, 3);
    grade("f(x)=abs(x); f'(0)\nf'(0)=0", 'unsupported', null, 1);
    grade("f(x)=x*abs(x)\nf'=2abs(x)\nf'(0)=0");
    grade("f(x)=sqrt(x^6)\nf'=3x*abs(x)\nf'(0)=0");
    grade("f(x)=floor(x)\nf'=0", 'unsupported', null, 1);
});

test('left and right derivatives can agree at a zero of an absolute value', () => {
    for (const f of ['sin(x)*abs(x)', 'cos(abs(x))', 'abs(x^2+x^3)']) {
        const point = E.derivativeAt(f, 'x', 0);
        assert.equal(E.localize(point, 'en').answer.text, '0');
        for (const r of [point, E.tangentLine(f, 'x', 0)]) assert.ok(r.steps.some((s) => s.rule === 'one-sided'));
        grade('f(x)=' + f + "; f'(0)\nf'(0)=0");
    }
    grade("f(x)=x*abs(x)+x\nf'=2abs(x)+1\nf'(0)=1");
    grade("f(x)=(x^2)^(3/2)\nf'=3x*abs(x)\nf'(0)=0");
    grade("f(x)=sin(x)*abs(x)\nD(f')=R\nf'(0)=0\nf'=abs(x)*cos(x)+x*sin(x)/abs(x)", 'incorrect', false, 4);
    grade("f(x)=abs(x^2+x^3)\nf'(0)=0\nf'(-1)=0", 'incorrect', false, 3);
    grade("f(x)=x*abs(x)+abs(x)\nf'(0)=0", 'incorrect', false, 2);
    assert.equal(E.derivativeAt('3', 'x', 'ln(-1)').ok, false);
});

test('slopes and tangents check the ordinate, slope, intercept, and point-slope form', () => {
    grade("f(x)=x^3-2x; f'(-2)\nf'=3x^2-2", 'correct', false);
    grade("f(x)=x^3-2x; f'(-2)\nf'=3x^2-2\nf'(-2)=3*(-2)^2-2=10");
    grade("f(x)=sin(x); f'(pi)\nf'(pi)=cos(pi)=-1");
    const prefix = "f(x)=x^2; tangent(3)\nf(3)=9\nf'=2x\nk=f'(3)=6";
    grade(prefix, 'correct', false);
    grade(prefix + '\nb=9-3*k\ny=kx+b');
    grade(prefix + '\nb=9+3*k\ny=6x-9', 'incorrect', false, 5);
    grade(prefix + '\ny-9=6(x+3)', 'incorrect', false, 5);
    grade("f(x)=sqrt(x); касательная(4)\nf(4)=2\nf'(4)=1/4\ny-2=(x-4)/4\ny=x/4+1");
});

test('point solvers check original domains, corners, smooth joins and real odd roots', () => {
    for (const [f, a, code] of [
        ['(x^2-1)/(x-1)', 1, 'undefined'],
        ['tan(x)', 'pi/2', 'undefined'],
        ['sqrt(x)', 0, 'no-derivative'],
        ['abs(x)', 0, 'no-derivative'],
        ['cbrt(x)', 0, 'no-derivative'],
    ]) {
        for (const solve of [E.derivativeAt, E.tangentLine]) {
            const r = solve(f, 'x', a);
            assert.deepEqual([r.ok, r.code], [false, code], f);
        }
    }
    for (const [f, a, value] of [
        ['x*abs(x)', 0, '0'],
        ['(x-1)*abs(x-1)', 1, '0'],
        ['abs(x^3)', 0, '0'],
        ['sqrt(x^6)', -2, '-12'],
        ['cbrt(x)', -8, '1/12'],
        ['x^3-2x', -2, '10'],
    ]) {
        const r = E.derivativeAt(f, 'x', a);
        assert.deepEqual([r.kind, E.localize(r, 'en').answer.text], ['derivative', value], f);
        assert.ok(r.steps.some((s) => s.rule === 'substitute-point'));
        assert.ok(r.steps.at(-1).final);
        assert.deepEqual(E.derivativeAt(f, 'x', a, { steps: false }).steps, []);
    }
});

test('every generated differentiation key and solver answer passes, a change of 10^-25 fails', () => {
    assert.ok(tasks.length >= 288);
    for (const t of tasks) {
        const v = t.v ?? 'x';
        const vars = t.kind === 'partial' ? E.freeVars(E.parse(t.task)).join(',') : v;
        const head = 'f(' + vars + ')=' + t.task;
        const lhs = t.kind === 'partial' ? 'df/d' + v : t.kind === 'tangent' ? 'y' : 'f' + "'".repeat(t.order ?? 1) + '(' + (t.at ?? v) + ')';
        const task = head + (t.kind === 'tangent' ? '; tangent(' + t.at + ')' : t.kind || t.order ? '; ' + lhs : '');
        const answer =
            t.kind === 'partial'
                ? E.partialDerivative(t.task, v)
                : t.kind === 'tangent'
                  ? E.tangentLine(t.task, v, t.at)
                  : t.kind === 'slope'
                    ? E.derivativeAt(t.task, v, t.at)
                    : t.order
                      ? E.derivativeN(t.task, v, t.order)
                      : E.derivative(t.task, v);
        assert.ok(answer.ok, t.id);
        const start = task + '\n' + lhs + '=';
        grade(start + t.answer.expr);
        for (const lang of ['en', 'ru']) {
            const text = start + E.localize(answer, lang).answer.text;
            assert.ok(E.checkSolution(text, { lang }).complete, t.id + ' ' + text);
        }
        grade(start + '(' + t.answer.expr + ')+1/10^25', 'incorrect', false, 2);
    }
});
