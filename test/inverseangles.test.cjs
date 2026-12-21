// Exact inverse angles in both solution families and repeating intervals.
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
let E;
before(async () => {
    E = await import('../src/index.js');
});

test('all four principal branches give exact boundary points with a rational period', () => {
    for (const [q, period, base] of [
        ['sin(x)>1/3', '2pi', '(asin(1/3); pi-asin(1/3))'],
        ['cos(x)<=-1/3', '2pi', '[pi-acos(1/3);pi+acos(1/3)]'],
        ['tan(2x)>=2', 'pi/2', '[atan(2)/2;pi/4)'],
        ['cot(-2x)<-3', 'pi/2', '(0;acot(3)/2)'],
        ['sin(x+1)>=1/3', '2pi', '[0;pi-asin(1/3)-1] U [2pi+asin(1/3)-1;2pi)'],
        ['1/3<=sin(x)<2/3', '2pi', '[asin(1/3);asin(2/3)) U (pi-asin(2/3);pi-asin(1/3)]'],
        ['sin(x)>sqrt(2)/3', '2pi', '(asin(sqrt(2)/3);pi-asin(sqrt(2)/3))'],
    ]) {
        const r = E.solveInequality(q);
        assert.equal(r.kind, 'periodic', q);
        assert.equal(E.toText(r.periodic.period), period);
        assert.ok(E.intervalEquals(r.periodic.base, base), q);
        if (!q.startsWith('1/3'))
            for (const rule of ['inverse-angle', 'inverse-branches'])
                assert.ok(
                    r.steps.some((s) => s.rule === rule),
                    q,
                );
        for (const lang of ['en', 'ru']) {
            const answer = E.localize(r, lang).answer.text;
            const work = E.checkSolution([q, answer], { lang });
            assert.equal(work.complete, true, q + ' → ' + answer);
            assert.doesNotThrow(() => JSON.stringify(work.steps));
        }
    }
});

test('equations compare reflected families, sign, parity and the coefficient of the angle', () => {
    const cases = [
        ['sin(x)=1/3', 'x=(-1)^n*asin(1/3)+pi*n'],
        ['sin(x)=-1/3', 'x=(-1)^(n+1)*asin(1/3)+pi*n'],
        ['cos(2x)=1/3', '2x=±acos(1/3)+2pi*k', 'x=±acos(1/3)/2+pi*k'],
        ['tan(3x-1)=2', 'x=(1+atan(2)+pi*k)/3'],
        ['cot(x)=-3', 'x=-acot(3)+pi*m'],
        ['sin(x)=3/5', 'x=(-1)^k*asin(3/5)+pi*k', 'x=(-1)^k*atan(3/4)+pi*k', 'x=(-1)^k*acos(4/5)+pi*k'],
        ['cos(x)=1/3', 'x=±(pi/2-asin(1/3))+2pi*k'],
        ['tan(x)=2', 'x=pi/2-atan(1/2)+pi*n'],
    ];
    for (const rows of cases) assert.equal(E.checkSolution(rows).complete, true, rows.join('\n'));
    for (const [q, b, code] of [
        ['sin(x)=1/3', 'x=asin(1/3)+2pi*k', 'lost-series'],
        ['sin(x)=1/3', 'x=pi/6+2pi*n', 'changed-series'],
        ['cos(2x)=1/3', 'x=±acos(1/3)/2+2pi*k', 'lost-series'],
        ['sin(x)=1/3', 'x=0', 'finite-answer'],
        ['sin(x)>1/3', 'x∈[asin(1/3);pi-asin(1/3)]+2pi*k', 'extra-boundary'],
    ])
        assert.equal(E.checkStep(q, b).checks[0].code, code, q);
});

test('nearby rational inputs and decimal endpoints remain distinct below machine precision', () => {
    const q = 'sin(x)>0.50000000000000001';
    assert.equal(E.checkStep(q, 'sin(x)>1/2').kind, 'incorrect');
    assert.equal(E.checkStep('sin(x)=0.50000000000000001', 'x=(-1)^n*pi/6+pi*n').kind, 'incorrect');
    assert.equal(E.checkStep('sin(x)>=0; x∈[0;pi]', '[0;3.141592653589793]').kind, 'incorrect');
    const below = '0.33983690945412193',
        above = '0.33983690945412194';
    assert.equal(Number(below), Number(above));
    const clip = (bound) => E.solveInequality('sin(x)>=1/3', 'x', { interval: '[0;' + bound + ']' }).set;
    assert.ok(clip(below).isEmpty());
    assert.equal(clip(above).isFinite(), false);
    assert.equal(clip(above).contains('asin(1/3)'), true);
    assert.equal(clip(above).contains(below), false);
    assert.ok(!E.intervalEquals(clip(above), '{asin(1/3)}'));
    for (const c of [below, above]) {
        assert.equal(E.checkStep('sin(x)=1/3', 'x=(-1)^n*' + c + '+pi*n').kind, 'incorrect');
        assert.equal(E.checkStep('sin(x)>=1/3; x∈[0;pi]', '[' + c + ';pi-asin(1/3)]').kind, 'incorrect');
    }
    const almost = '0.5' + '0'.repeat(80) + '1';
    assert.equal(E.checkStep('sin(x)>' + almost, 'sin(x)>1/2').kind, 'incorrect');
});

test('inverse-angle bounds use the requested inclusions even when both cut through a period', () => {
    const range = '(asin(1/3);pi-asin(1/3)]';
    const r = E.solveEquation('sin(x)=1/3', 'x', { interval: range });
    assert.deepEqual(
        r.inInterval.map((x) => E.toText(x.node)),
        ['pi - arcsin(1/3)'],
    );
    assert.equal(E.checkSolution(['sin(x)=1/3; x∈' + range, 'x=(-1)^n*asin(1/3)+pi*n', '{pi-asin(1/3)}']).complete, true);
    assert.equal(E.checkStep('sin(x)=1/3; x∈' + range, '{asin(1/3);pi-asin(1/3)}').kind, 'incorrect');
    assert.equal(E.solveEquation('sin(x)=0', null, { interval: '[0;1]' }).inInterval.length, 1);
    const cut = E.solveInequality('sin(x)>1/3', null, { interval: '[0;1]' });
    assert.ok(cut.set.equals('(asin(1/3);1]'));
    assert.ok(E.solveInequality('sin(x)>1/3', null, { interval: '[0;1/3]' }).set.isEmpty());
});

test('an exact named angle works in indexed answers, inequalities and bounded lists', () => {
    for (const lines of [
        ['sin(x)=1/3', 'пусть α=arcsin(1/3)', 'x=α+2pi*k или x=pi-α+2pi*k', 'x=(-1)^n*α+pi*n'],
        ['cos(2x)=1/3', 'let alpha=arccos(1/3)', '2x=±α+2pi*k', 'x=±alpha/2+pi*k'],
        ['sin(x)>1/3', 'a=asin(1/3)', 'a+2pi*k<x<pi-a+2pi*k', 'x∈(a;pi-a)+2pi*k'],
        ['sin(x)=1/3; x∈[0;pi]', 'α=asin(1/3)', '{α;pi-α}'],
        ['1/3<=sin(x)<2/3', 'α=asin(1/3)', 'β=asin(2/3)', 'x∈[α;β)+2pi*k ∪ (pi-β;pi-α]+2pi*k'],
        ['1/3<=sin(x)<2/3; x∈[0;pi]', 'α=asin(1/3)', 'β=asin(2/3)', '[α;β) ∪ (pi-β;pi-α]'],
    ]) {
        const r = E.checkSolution(lines);
        assert.equal(r.complete, true, lines.join('\n'));
        assert.equal(r.checks[0].code, 'angle-name');
        assert.equal(E.checkSolution(lines.slice(0, 2)).complete, false);
    }
    const wrong = E.checkSolution('sin(x)=1/3\n\n   α=asin(1/2)\n\n   x=(-1)^n*α+pi*n');
    assert.equal(wrong.firstIssueLine, 5);
    assert.equal(wrong.kind, 'incorrect');
    assert.notEqual(E.checkSolution('sin(x)=1/3\nα=asin(2)\nx=(-1)^k*α+pi*k').kind, 'correct');
    assert.notEqual(E.checkStep('sin(x)=1/3', 'x=(-1)^k*α+pi*k').kind, 'correct');
});

test('a quadratic in sine with non-table roots preserves both inverse images and restrictions', () => {
    const lines = ['9sin(x)^2>=1', 't=sin(x); -1<=t<=1', '9t^2>=1', 't∈[-1;-1/3]∪[1/3;1]', 'α=asin(1/3)', 'x∈[α;pi-α]+pi*k'];
    assert.equal(E.checkSolution(lines).complete, true);
    assert.equal(E.checkSolution(lines.join('\n').replace('[-1;-1/3]∪', '')).firstIssueLine, 4);
    assert.equal(E.checkStep('sin(x)=1/3', 't=sin(x);t>=1/2').checks[0].code, 'substitution-domain');
    assert.equal(E.checkSolution(['sin(x)=1/3', 't=sin(x);-1<=t<=1', 't=1/3', 'x=(-1)^n*asin(1/3)+pi*n']).complete, true);
    for (const [q, b] of [
        ['3sin(x)^2-4sin(x)+1<=0', 'x∈[asin(1/3);pi-asin(1/3)]+2pi*k'],
        ['sin(x)^2>=2/3', 'x∈[asin(sqrt(6)/3);pi-asin(sqrt(6)/3)]+pi*k'],
        ['sin(x)^2=1/9', 'x=±asin(1/3)+pi*n'],
    ])
        assert.equal(E.checkStep(q, b).complete, true, q);
    assert.notEqual(E.checkStep('sin(x)^3/sin(x)>=0', 'ℝ').kind, 'correct');
});

test('unresolved identities, non-affine angles and an excessive precision request do not earn a verdict', () => {
    for (const [q, b] of [
        ['tan(x)=1', 'x=atan(1/2)+atan(1/3)+pi*n'],
        ['sin(x)>pi/4', 'x∈(pi/4;3pi/4)+2pi*k'],
        ['sin(x^2)=1/3', 'x=asin(1/3)+2pi*k'],
        ['sin(x)=1/3', 'x=asin(1/3)+asin(1/3)*k'],
        ['sin(x)>0.5' + '0'.repeat(260) + '1', 'sin(x)>1/2'],
    ])
        assert.equal(E.checkStep(q, b).kind, 'unsupported', q);
});

test('both languages can copy generated answers back for all six inverse angle practice topics', () => {
    for (const family of ['inverse-trig-eq', 'inverse-trig-ineq'])
        for (const level of [1, 2, 3])
            for (let seed = 1; seed <= 14; seed++) {
                const t = E.generateTask(family, { level, seed });
                const solve = t.op === 'solve' ? E.solveEquation : E.solveInequality;
                const r = solve(t.task, 'x', { interval: t.interval });
                assert.equal(r.ok, true, t.task);
                const start = t.task + (t.interval ? '; x∈[' + t.interval.join(';') + ']' : '');
                if (t.answer.set) assert.ok(E.intervalEquals(r.set, t.answer.set), t.task);
                if (t.answer.base) assert.ok(E.intervalEquals(r.periodic.base, t.answer.base), t.task);
                if (t.answer.roots) assert.ok(E.IntervalSet.points(r.inInterval.map((a) => a.node)).equals('{' + t.answer.roots.join(';') + '}'));
                for (const lang of ['en', 'ru']) {
                    const answer =
                        t.interval && r.inInterval ? r.inInterval.map((x) => E.toText(x.node, { lang })).join('; ') : E.localize(r, lang).answer.text;
                    assert.equal(E.checkSolution([start, answer], { lang }).complete, true, start + ' → ' + answer);
                }
            }
});
