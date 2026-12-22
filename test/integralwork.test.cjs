// Exact grading of handwritten integrals, separately from the numerical solver cross-check.
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const tasks = require('../bench/gen/generated.json').filter((t) => t.op === 'integrate' || t.op === 'integral');
let E;
before(async () => {
    E = await import('../src/index.js');
});

function grade(text, kind = 'correct', complete = true, line = null, code) {
    for (const lang of ['ru', 'en']) {
        const r = E.localize(E.checkSolution(text, { lang }), lang);
        const where = lang + ' ' + text + ' ' + r.checks.map((c) => c.code);
        assert.deepEqual([r.kind, r.complete, r.firstIssueLine], [kind, complete, line], where);
        if (code) assert.equal(r.checks.find((c) => c.line === line)?.code, 'int-' + code, where);
        for (const c of r.checks) {
            assert.match(c.feedback, lang === 'ru' ? /[а-яё]/i : /[a-z]/i, where);
            assert.doesNotMatch(c.feedback, /calculus\.|NaN|^undefined$/);
        }
        if (kind === 'correct' && !complete) assert.ok(r.hint);
    }
}
const bad = (text, line, code) => grade(text, 'incorrect', false, line, code);

test('a single primitive is progress, a family needs a free additive constant', () => {
    grade('int(2x, x)\nF(x)=x^2\nF′(x)=2x', 'correct', false);
    grade('∫ 2x dx\nF(x)=x^2\nF′(x)=2x\nI=F(x)+C');
    grade('int(2x, x)\nx^2-10-3C');
    grade('I=integral(3t^2; t)\n=t^3+C');
    grade('∫ dx\nx+C');
    grade('int(2x,x)\nI=x^2+C\nI=2*int(x,x)', 'correct', false);
    grade('int(2x,x,0,1)\nI=1\nI=[x^2]_0^1', 'correct', false);
    bad('int(2x, x)\nx^2+2C-2C', 2, 'cancelledC');
    bad('int(2x, x)\nx^2+C*x', 2, 'variableC');
    bad('int(2x, x)\nx^2+C\n=x^2', 3, 'droppedC');
    bad('int(2x, x)\nI=x^2=x^2+1=x^2+C', 2, 'definitionError');
    bad('int(2x, x)\nx^2+x/10^25+C', 2, 'primitiveError');
    bad('int(x, x)\nI=x*int(1, x)', 2, 'variableFactor');
    grade('int(2x, x)\nI=x^2+C^2', 'unsupported', null, 2);
    const pair = E.checkStep('int(2x, x)', 'x^2+C', { steps: false });
    assert.deepEqual([pair.complete, pair.steps], [true, []]);
});

test('substitution checks the differential, coefficient and return to the original variable', () => {
    const start = 'int(x*e^(x^2), x)\n u=x^2\n du=2x dx';
    const partial = start + '\nI=int(e^u, u)/2\n=e^u/2+C';
    grade(partial, 'correct', false);
    grade(partial + '\n=e^(x^2)/2+C');
    bad(start + '\nI=int(e^u, u)', 4, 'subError');
    bad(partial + '\n=e^x/2+C', 6, 'primitiveError');
    grade(start + '\nI=int(x*e^u, u)', 'invalid', null, 4);
    const text = '\r\n  int(2x*cos(x^2), x)\r\n\r\n    u=x^2\r\n    du=x dx\r\n\r\nI=sin(x^2)+C';
    bad(text, 5, 'differentialError');
    assert.deepEqual(
        E.checkSolution(text).checks.map((c) => [c.line, c.kind]),
        [
            [4, 'correct'],
            [5, 'incorrect'],
            [7, 'correct'],
        ],
    );
});

test('parts, linearity and multiple integrals on a line', () => {
    const start = 'int(x*cos(x), x)\n u=x\n dv=cos(x) dx\n du=dx';
    grade(start + '\nv=sin(x)\nI=u*v-∫ v du\n=x*sin(x)+cos(x)+C');
    bad(start + '\nv=-sin(x)', 5, 'vError');
    bad(start + '\nv=sin(x)\nI=u*v+∫ v du', 6, 'partsError');
    bad('int(x*cos(x), x)\nu=x\ndv=sin(x) dx', 3, 'uvError');
    grade('∫ x^2*e^x dx\nI=x^2*e^x-2*int(x*e^x, x)\n=x^2*e^x-2x*e^x+2*int(e^x, x)\n=(x^2-2x+2)*e^x+C');
    bad('int(2x, x)\nI=0/x+int(2x,x)', 2, 'lostDomain');
});

test('the original interval determines the required primitive domain', () => {
    grade('int(1/x, x)\nln(abs(x))+C');
    grade('int(tan(x), x)\n-ln(abs(cos(x)))+C');
    bad('int(1/x, x)\nln(x)+C', 2, 'lostDomain');
    bad('int(2x, x)\nx^3/x+C', 2, 'lostDomain');
    grade('int(1/x, x, 1, 2)\nF(x)=ln(x)\nI=F(2)-F(1)=ln(2)');
    grade('int(1/x, x, -1, 1)\nF(x)=ln(abs(x))\ndiverges');
    bad('int(1/x, x, -1, 1)\nF(x)=ln(abs(x))\nI=F(1)-F(-1)=0', 3, 'pole');
    grade('int(1/x, x, 1, inf)\nрасходится');
    bad('int(1/x, x, 1, inf)\nI=0', 2, 'tail');
});

test('a named family keeps the same constant at both endpoints until subtraction', () => {
    const start = 'int(2x, x, 0, 2)\nF(x)=x^2+C';
    grade(start + '\nF(2)=4+C\nF(0)=C\nI=F(2)-F(0)=4+C-C=4');
    bad(start + '\nF(0)=0', 3, 'pointConstant');
    bad(start + '\nI=F(2)', 3, 'extraC');
    bad(start + '\nF(2)=4+2C', 3, 'pointConstant');
    grade('int(2x,x)\nF(x)=x^2+2C\nI=F(x)');
});

test('definite integrals keep ordered endpoints and one-sided limits', () => {
    grade('∫[0;pi] sin(x) dx\nF(x)=-cos(x)\nI=F(pi)-F(0)=2');
    grade('int(2x, x, 3, 1)\nI=-int(2x, x, 1, 3)\n=[x^2]_3^1\n=1-9=-8');
    grade('int(x^2, x, 0, 3)\nI=int(x^2, x, 0, 1)+int(x^2, x, 1, 3)\n=9');
    bad('int(2x, x, 3, 1)\nI=8', 2, 'reversed');
    bad('int(2x, x, 3, 1)\nI=-8+C', 2, 'extraC');
    bad('int(2x, x, 3, 1)\nF(x)=x^2\nF(3)=3\nI=-8', 3, 'pointError');
    grade('int(1/x^2,x,1,inf)\nF(x)=-1/x\nlim(F(x), x, inf)=0\nF(1)=-1\nI=0-(-1)=1');
    grade('int(1/sqrt(x), x, 0, 4)\nF(x)=2sqrt(x)\nlim(F(x), x, 0+)=0\nI=4');
    bad('int(1/sqrt(x), x, 0, 4)\nF(x)=2sqrt(x)\nlim(F(x), x, 0-)=0', 3, 'side');
    grade('int(e^(-x^2),x,0,1)\nI=0.746824132812427', 'unsupported', null, 2);
});

test('check the bounds after a change of variable even when the last line is correct', () => {
    const sub = 'int(2x*cos(x^2), x, 0, 2)\n u=x^2\n du=2x dx\n u(0)=0\n u(2)=4';
    const transform = sub + '\nI=int(cos(u), u, 0, 4)';
    grade(transform, 'correct', false);
    grade(transform + '\n=[sin(u)]_0^4\n=sin(4)');
    bad(sub + '\nI=int(cos(u),u,0,2)\nI=sin(4)', 6, 'upper');
    bad(transform + '\n=[sin(u)]_0^2\nI=sin(4)', 7, 'upper');
    bad(sub + '\nI=int(cos(u),u)', 6, 'boundCount');
});

test('exact bounds closer than one floating-point step stay distinct', () => {
    const b = '1+1/10^25';
    for (const [a, z, expected] of [
        [1, b, '1/10^25'],
        [b, 1, '-1/10^25'],
        [b, b, '0'],
    ]) {
        const r = E.integrateDefinite('1', 'x', a, z);
        assert.ok(r.exact);
        assert.equal(E.toText(E.simplify(r.value)), E.toText(E.simplify(E.parse(expected))));
        assert.ok(r.steps.at(-1).final);
        grade('int(1, x, ' + a + ', ' + z + ')\nI=' + expected);
    }
    bad('int(1, x, 1, 1+1/10^25)\nI=0', 2, 'arithmetic');
});

test('quartics and reciprocal waves have no spurious breaks at zero or odd multiples of pi', () => {
    for (const f of [
        '1/(x^4+1)',
        '3/(2x^4+x^2+2)',
        '1/(2x^4+3)',
        '1/(x^4+5x^2+1)',
        '(x^3+x^2+x+1)/(x^4-4x^2+6)',
        '1/(sin(x)+cos(x))',
        '2/(3sin(2x)-4cos(2x))',
    ]) {
        const r = E.integrate(f);
        assert.ok(r.ok, f);
        const F = (x) => E.evaluate(r.result, { x });
        for (const x of [-Math.PI, 0, Math.PI]) {
            assert.ok(Number.isFinite(F(x)), f);
            const slope = (F(x + 1e-5) - F(x - 1e-5)) / 2e-5;
            assert.ok(Math.abs(slope - E.evaluate(E.parse(f), { x })) < 1e-6, f);
        }
        const start = 'int(' + f + ', x)\n';
        grade(start + E.localize(r, 'en').answer.text);
        bad(start + '(' + E.toText(r.result) + ')+x/10^25+C', 2, 'primitiveError');
    }
});

test('all generated integral keys and solver answers work in both languages, tiny errors fail', () => {
    assert.ok(tasks.length >= 288);
    for (const t of tasks) {
        const definite = t.op === 'integral';
        const start = 'int(' + t.task + ', x' + (definite ? ', ' + t.bounds.join(', ') : '') + ')\n';
        const r = definite ? E.integrateDefinite(t.task, 'x', ...t.bounds) : E.integrate(t.task);
        assert.ok(r.ok && (!definite || r.exact), t.id);
        grade(start + (definite ? t.answer.value : t.answer.expr + '+C'));
        for (const lang of ['en', 'ru']) {
            const text = start + E.localize(r, lang).answer.text;
            assert.ok(E.checkSolution(text, { lang }).complete, text);
        }
        bad(start + (definite ? '(' + t.answer.value + ')+1/10^25' : '(' + t.answer.expr + ')+x/10^25+C'), 2);
    }
});
