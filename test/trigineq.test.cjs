// An interval on a single turn is not the entire answer. Check both the
// descriptor and the math that a student can copy back into the editor.
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
let E;
before(async () => {
    E = await import('../src/index.js');
});

function checkPeriod(q, period, base) {
    const r = E.solveInequality(q, null, { steps: false });
    assert.equal(r.kind, 'periodic', q);
    assert.equal(r.set, null);
    assert.deepEqual(r.steps, []);
    assert.equal(E.toText(r.periodic.period), period, q);
    assert.ok(E.intervalEquals(r.periodic.base, base), q + ' → ' + base);
    for (const lang of ['en', 'ru']) {
        const answer = E.localize(r, lang).answer.text;
        assert.equal(E.checkSolution(q + '\n' + answer, { lang }).complete, true, q + ' → ' + answer);
    }
}

test('fold full turns, reflect the endpoints of negative slopes and keep isolated extrema', () => {
    checkPeriod('sin(x)>=1/2', '2pi', '[pi/6;5pi/6]');
    checkPeriod('cos(x)>1/2', '2pi', '[0;pi/3) U (5pi/3;2pi)');
    checkPeriod('cot(-2x)<1', 'pi/2', '(0;3pi/8)');
    checkPeriod('sin(x+pi/6)>=1', '2pi', '{pi/3}');
    checkPeriod('tan(2x)>=1', 'pi/2', '[pi/8;pi/4)');
    checkPeriod('cos(x)<=-sqrt(2)/2', '2pi', '[3pi/4;5pi/4]');
    checkPeriod('sin(x)^2>=1/4', 'pi', '[pi/6;5pi/6]');
    checkPeriod('sin(x)cos(x)<=0', 'pi', '{0} U [pi/2;pi)');
    assert.ok(E.solveInequality('sin(x)>1').set.isEmpty());
    assert.ok(E.solveInequality('cos(x)>=-1').set.isAll());
    assert.ok(E.solveInequality('sin(x)>1.0000000000000001').set.isEmpty());
});

test('sign charts preserve holes after cancellation and nested division, including at the missing half-turn', () => {
    checkPeriod('sin(x)/sin(x)>0', 'pi', '(0;pi)');
    checkPeriod('1/(1/sin(x))>=0', '2pi', '(0;pi)');
    checkPeriod('(1+cos(x))/(1+cos(x))>=0', '2pi', '[0;pi) U (pi;2pi)');
    checkPeriod('tan(x)^2>=0', 'pi', '[0;pi/2) U (pi/2;pi)');
    checkPeriod('sin(x)^2/(1+cos(x))>0', 'pi', '(0;pi)');
    const r = E.solveInequality('tan(x)cos(x)>0', null, { interval: '[0;2pi]' });
    assert.ok(E.intervalEquals(r.set, '(0;pi/2) U (pi/2;pi)'));
    for (const rule of ['trig-rational-sign', 'trig-signs', 'trig-poles', 'trig-restrict'])
        assert.ok(
            r.steps.some((s) => s.rule === rule),
            rule,
        );
});

test('clip double inequalities, closed right endpoints, open left endpoints and ordinary inequalities', () => {
    for (const [q, interval, expected] of [
        ['1/2<=sin(x)<1', '[0;2pi]', '[pi/6;pi/2) U (pi/2;5pi/6]'],
        ['sin(x)>=0', '[-pi;pi)', '{-pi} U [0;pi)'],
        ['sin(x)>=0', '(-pi;2pi]', '[0;pi] U {2pi}'],
        ['x^2>=1', '[-1;2)', '{-1} U [1;2)'],
    ]) {
        const r = E.solveInequality(q, null, { interval });
        assert.equal(r.kind, 'set', q);
        assert.ok(E.intervalEquals(r.set, expected), q);
    }
});

test('uncertified angles and large outputs never give a partial set or a rounded equality', () => {
    for (const [q, interval] of [['sin(x)>1/3'], ['sin(x)>0.50000000000000001'], ['sin(x*x)>0'], ['sin(x)>0', '[0;1000pi]'], ['cos(x)<0', '[0;1]']])
        assert.equal(E.solveInequality(q, null, { interval }).kind, 'unsupported', q);
    for (const answer of ['x∈(2pi*k;pi+2pi*j)', 'x∈(2pi*k;pi+2pi*k), k∈R', 'x∈(2pi*k;pi+4pi*k)', 'x∈(2pi*k;pi+2pi*k), j∈Z'])
        assert.notEqual(E.checkSolution('sin(x)>0\n' + answer).kind, 'correct', answer);
});

test('indexed intervals allow either orientation, negative shifts, and longer equivalent periods', () => {
    for (const line of ['π+2πn>x>2πn', 'x∈(0;pi)-2pi*j, j∈ℤ', 'x∈(0;pi)+4pi*k ∪ (2pi;3pi)+4pi*k'])
        assert.equal(E.checkSolution('sin(x)>0\n' + line).complete, true, line);
    for (const [q, line, code] of [
        ['sin(x)>0', 'x∈(0;pi)+4pi*k', 'lost-arcs'],
        ['sin(x)>0', 'x∈(0;pi)+pi*k', 'extra-arcs'],
        ['cos(x)>0', 'x∈(0;pi)+2pi*k', 'changed-arcs'],
        ['sin(x)>=0', 'x∈(0;pi)+2pi*k', 'missing-boundary'],
        ['tan(x)>=1', 'x∈[pi/4;pi/2]+pi*k', 'extra-boundary'],
        ['cos(x)>=0', '[-pi/2;pi/2]', 'period-required'],
    ]) {
        const r = E.checkSolution('\n   ' + q + '\n\n\t' + line);
        assert.equal(r.kind, 'incorrect', line);
        assert.equal(r.firstIssueLine, 4);
        assert.equal(r.checks[0].code, code, line);
    }
});

test('a periodic intermediate line still needs selection on the requested interval', () => {
    const work = 'sin(x)>=0; x∈[0;2pi]\nx∈[2pi*k;pi+2pi*k]';
    assert.equal(E.checkSolution(work).complete, false);
    assert.equal(E.checkSolution(work + '\n[0;pi]∪{2pi}').complete, true);
    assert.equal(E.checkSolution(work + '\n[0;pi]').firstIssueLine, 3);
    assert.equal(E.checkSolution(work + '\n[0;1.00000000000000000001pi]∪{2pi}').kind, 'incorrect');
});

test('return from a sine substitution and combine both indented branches without losing line numbers', () => {
    const substitution = '4sin(x)^2>=1\nt=sin(x); -1<=t<=1\n4t^2>=1\nt∈[-1;-1/2]∪[1/2;1]\nx∈[pi/6+pi*k;5pi/6+pi*k]';
    const cases =
        'sin(x)^2>=1/4\nsin(x)<=-1/2 or sin(x)>=1/2\n\nsin(x)<=-1/2:\n  x∈[7pi/6;11pi/6]+2pi*k\n\nsin(x)>=1/2:\n  x∈[pi/6;5pi/6]+2pi*k\n\nx∈[pi/6+pi*k;5pi/6+pi*k]';
    assert.equal(E.checkSolution(substitution).complete, true);
    assert.equal(E.checkSolution(substitution.replace('[-1;-1/2]∪', '')).firstIssueLine, 4);
    for (const join of [' or ', ' или ']) {
        const work = cases.replace(' or ', join);
        assert.equal(E.checkSolution(work).complete, true);
        assert.equal(E.checkSolution(work.replace('7pi/6', '8pi/6')).firstIssueLine, 5);
    }
});

test('trigonometric identities preserve the domain and a wrong factor gets an exact counterexample', () => {
    for (const work of ['sin(x)^2+cos(x)^2\n1', 'sin(x)/sin(x)\n1;sin(x)!=0', 'tan(x)cos(x)\nsin(x);cos(x)!=0', 'cos(2x)\ncos(x)^2-sin(x)^2\n2cos(x)^2-1']) {
        const r = E.checkSolution(work);
        assert.equal(r.kind, 'correct', work);
        assert.equal(r.complete, null);
        assert.ok(r.checks.every((c) => c.code === 'identity'));
    }
    for (const work of ['tan(x)cos(x)\nsin(x)', 'sin(x)\ntan(x)cos(x)', 'sin(x)/sin(x)\n1']) {
        assert.equal(E.checkSolution(work).checks[0].code, 'domain-changed', work);
    }
    const bad = E.checkSolution('sin(2x)\nsin(x)cos(x)').checks[0];
    assert.equal(bad.code, 'value-changed');
    assert.equal(E.toText(bad.witness), 'pi/4');
});

test('generated answer keys agree with both public result shapes', () => {
    for (const level of [1, 2, 3])
        for (let seed = 1; seed <= 15; seed++) {
            const t = E.generateTask('trig-ineq', { level, seed });
            if (level < 3) checkPeriod(t.task, t.answer.period, t.answer.base);
            else {
                const r = E.solveInequality(t.task, null, { interval: t.interval, steps: false });
                assert.ok(E.intervalEquals(r.set, t.answer.set), t.task);
            }
        }
});

test('a set of function values is an intermediate step, including both signs after taking a square root', () => {
    const start = 'sin(x)^2>=1/4\n';
    const both = start + 'sin(x)∈[-1;-1/2]∪[1/2;1]';
    assert.equal(E.checkSolution(both).complete, false);
    assert.equal(E.checkSolution(both + '\nx∈[pi/6;5pi/6]+pi*k').complete, true);
    assert.equal(E.checkSolution(start + 'sin(x)∈[1/2;1]').checks[0].code, 'lost-arcs');
    assert.equal(E.checkSolution('cos(2x)>1/2\ncos(2x) in (1/2, 1]\nx∈(-pi/6;pi/6)+pi*k', { lang: 'en' }).complete, true);
    assert.equal(E.checkSolution('tan(x)∈ℝ\ncos(x)!=0').kind, 'correct');
    for (const line of ['sin(z)∈[0;1]', 'sin(x)∈x≥0', 'sin(x)∈[0;1]∪x=0']) assert.notEqual(E.checkSolution('sin(x)>=0\n' + line).kind, 'correct');
});

test('a quadratic in sine or cosine explains both signs, the allowed values and the corresponding angles', () => {
    for (const [q, n] of [
        ['sin(x)^2>=1/4', 2],
        ['-2sin(x)^2>=-1', 1],
        ['sin(x)^2-sin(x)<=0', 1],
        ['sin(x)^2>=1', 2],
        ['sin(x)^2>1', 0],
        ['cos(t)^2<1/2', 1],
    ]) {
        const r = E.solveInequality(q, null);
        const quick = E.solveInequality(q, null, { steps: false });
        for (const lang of ['en', 'ru']) {
            const view = E.localize(r, lang);
            assert.equal(view.answer.text, E.localize(quick, lang).answer.text);
            const byRule = (rule) => view.steps.find((s) => s.rule === rule);
            assert.ok(byRule('trig-values').tex.startsWith(q.includes('(t)') ? 'u =' : 't ='), q);
            assert.ok(byRule('trig-quadratic').sub[0].sub.length);
            assert.match(byRule('trig-quadratic').text, lang === 'en' ? /parabola/ : /параболы/);
            assert.equal(byRule('trig-back').sub?.length ?? 0, n, q);
            assert.ok(!byRule('trig-rational-sign'));
        }
    }
    const product = E.solveInequality('sin(x)cos(x)<0');
    assert.ok(product.steps.some((s) => s.rule === 'trig-rational-sign'));
    const hole = E.solveInequality('sin(x)^3/sin(x)>=0');
    assert.ok(hole.steps.some((s) => s.rule === 'trig-poles'));
    assert.ok(!hole.steps.some((s) => s.rule === 'trig-values'));
});
