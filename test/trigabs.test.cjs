// Absolute values on a circle — signs, poles and complete families.
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
let E;
before(async () => {
    E = await import('../src/index.js');
});

function checkAnswer(result, q) {
    for (const lang of ['ru', 'en']) {
        const line = E.localize(result, lang).answer.text;
        assert.equal(E.checkSolution([q, line], { lang }).complete, true, q + ' → ' + line);
    }
}

test('the two absolute-value cases produce families, never a finite list of sampled roots', () => {
    for (const [q, expected, period, count] of [
        ['|sin(x)|=1/3', 'x=±asin(1/3)+pi*n', 'pi', 2],
        ['|tan(x)|=1', 'x=pi/4+pi*n/2', 'pi/2', 1],
        ['|sin(x)|=|cos(x)|', 'x=pi/4+pi*n/2', 'pi/2', 1],
        ['|sin(x)|=cos(x)', 'x=±pi/4+2pi*k', '2pi', 2],
        ['|sin(x)|+|cos(x)|=1', 'x=pi*n/2', 'pi/2', 1],
        ['|sin(x)|+|cos(x)|=sqrt(2)', 'x=pi/4+pi*n/2', 'pi/2', 1],
        ['|sin(x)|=0', 'x=pi*n', 'pi', 1],
        ['|cos(2x)|=sqrt(2)/2', 'x=pi/8+pi*n/4', 'pi/4', 1],
        ['2|sin(x)|=1', 'x=±pi/6+pi*n', 'pi', 2],
        ['|tan(x)|=1000000000000000000000', 'x=±atan(1000000000000000000000)+pi*k', 'pi', 2],
    ]) {
        const r = E.solveEquation(q);
        assert.equal(r.kind, 'roots', q);
        assert.equal(r.families.length, count, q);
        assert.ok(
            r.families.every((f) => E.toText(f.period) === period),
            q,
        );
        assert.ok(
            r.roots.every((root) => root.family && !root.approxOnly),
            q,
        );
        assert.equal(E.checkSolution([q, expected]).complete, true, q);
        checkAnswer(r, q);
        const short = E.solveTrig(q, 'x', { steps: false });
        assert.deepEqual(short.steps, []);
        checkAnswer(short, q);
    }
    for (const rhs of ['-1', '1.00000000000000000001']) assert.equal(E.solveEquation('|sin(x)|=' + rhs).kind, 'none');
});

test('closed-window selection includes boundary roots and can return intervals of equality', () => {
    const r = E.solveEquation('|sin(x)|=1/3', 'x', { interval: '[0;2pi]' });
    assert.ok(E.IntervalSet.points(r.inInterval.map((x) => x.node)).equals('{asin(1/3);pi-asin(1/3);pi+asin(1/3);2pi-asin(1/3)}'));
    for (const [task, expected] of [
        ['|sin(x)|=sin(x)', '[0;pi] U {2pi}'],
        ['|sin(x)|=-sin(x)', '{0} U [pi;2pi]'],
        ['|tan(x)|=tan(x)', '[0;pi/2) U [pi;3pi/2) U {2pi}'],
    ]) {
        const result = E.solveEquation(task, 'x', { interval: '[0;2pi]' });
        assert.equal(result.kind, 'set', task);
        assert.ok(result.set.equals(expected), task);
        assert.equal(E.solveEquation(task).kind, 'unsupported', task);
        assert.equal(E.checkSolution([task + '; x∈[0;2pi]', expected]).complete, true, task);
    }
});

test('intersect inner bounds and unite outer bounds while keeping both original domains', () => {
    for (const [q, period, base] of [
        ['|sin(x)|>=1/3', 'pi', '[asin(1/3);pi-asin(1/3)]'],
        ['1/3>|sin(x)|', 'pi', '[0;asin(1/3)) U (pi-asin(1/3);pi)'],
        ['-3|cos(x)|+2>1', 'pi', '(acos(1/3);pi-acos(1/3))'],
        ['|sin(x)|>=|cos(x)|', 'pi', '[pi/4;3pi/4]'],
        ['|sin(x)|+|cos(x)|>1', 'pi/2', '(0;pi/2)'],
        ['|tan(x)|>=1', 'pi', '[pi/4;pi/2) U (pi/2;3pi/4]'],
        ['|tan(x)|>=-1', 'pi', '[0;pi/2) U (pi/2;pi)'],
        ['|cot(x)|>1', 'pi', '(0;pi/4) U (3pi/4;pi)'],
        ['|tan(x)|!=0', 'pi/2', '(0;pi/2)'],
        ['0<|cos(x)|<=1/2', 'pi', '[pi/3;pi/2) U (pi/2;2pi/3]'],
        ['|sin(x)|^2/|sin(x)|>=0', 'pi', '(0;pi)'],
        ['|sin(x)|^(-1)*|sin(x)|^2>=0', 'pi', '(0;pi)'],
        ['|3sin(x)+4cos(x)|<=2', 'pi', '[pi-atan(4/3)-asin(2/5);pi-atan(4/3)+asin(2/5)]'],
    ]) {
        const r = E.solveInequality(q);
        assert.equal(r.kind, 'periodic', q);
        assert.equal(E.toText(r.periodic.period), period, q);
        assert.ok(r.periodic.base.equals(base), q);
        checkAnswer(r, q);
    }
    assert.ok(E.solveInequality('|sin(x)|+|cos(x)|>=1').set.isAll());
    assert.ok(E.solveInequality('|sin(x)|<0').set.isEmpty());
    assert.notEqual(E.checkStep('|tan(x)|>=0', 'ℝ').kind, 'correct');
});

test('student work keeps physical lines, both sign branches, and a nonnegative right side', () => {
    const q = '|sin(x)|=1/3';
    for (const lang of ['ru', 'en']) {
        const or = lang === 'ru' ? ' или ' : ' or ';
        const lines = [q, '', '  sin(x)=1/3' + or + 'sin(x)=-1/3', '', '  α=asin(1/3)', 'x=±α+pi*k'];
        assert.equal(E.checkSolution(lines.join('\r\n'), { lang }).complete, true);
        const bad = E.checkSolution(lines.join('\n').replace(or + 'sin(x)=-1/3', ''), { lang });
        assert.equal(bad.firstIssueLine, 3);
        assert.equal(bad.checks[0].code, 'lost-series');
        assert.match(E.localize(bad, lang).checks[0].feedback, lang === 'ru' ? /оба знака/ : /both signs/);
        const extra = E.localize(E.checkStep('|sin(x)|=cos(x)', 'sin(x)^2=cos(x)^2'), lang);
        assert.match(extra.checks[0].feedback, /\\cos.*\\ge 0/);
        const r = E.localize(E.solveInequality('|sin(x)|+|cos(x)|>1'), lang);
        const cases = r.steps.find((s) => s.rule === 'trig-absolute');
        assert.equal(cases.sub.length, 4);
        assert.match(cases.text, lang === 'ru' ? /знак/ : /sign/);
    }
    assert.equal(E.checkStep('|sin(x)|=cos(x)', 'sin(x)^2=cos(x)^2').checks[0].code, 'extra-series');
    assert.equal(E.checkStep('|tan(x)|>=1', 'x∈[pi/4;3pi/4]+pi*k').checks[0].code, 'extra-boundary');
});

test('all six generated topics agree with the geometric keys in both languages', () => {
    for (const level of [1, 2, 3])
        for (const family of ['abs-trig-eq', 'abs-trig-ineq']) {
            for (const task of E.generateSet(family, { level, seed: 19, count: 8 })) {
                const { task: q, interval, answer } = task;
                const solve = task.op === 'solve' ? E.solveEquation : E.solveInequality;
                const r = solve(q, 'x', { interval, steps: false });
                assert.ok(r.ok, q);
                const start = q + (interval ? '; x∈[0;2pi]' : '');
                if (answer.families) {
                    const expected = answer.families.map(([b, p]) => 'x=' + b + '+(' + p + ')*n').join(' or ');
                    assert.equal(E.checkSolution([q, expected]).complete, true, q);
                }
                if (answer.base) {
                    assert.equal(E.toText(r.periodic.period), answer.period, q);
                    assert.ok(r.periodic.base.equals(answer.base), q);
                }
                if (answer.set) assert.ok(r.set.equals(answer.set), q);
                if (answer.roots) {
                    assert.ok(E.IntervalSet.points(r.inInterval.map((r) => r.node)).equals('{' + answer.roots.join(';') + '}'), q);
                    assert.equal(E.checkSolution([start, answer.roots.join(';')]).complete, true, q);
                } else checkAnswer(r, start);
            }
        }
});
