// Auxiliary angles must preserve the quadrant, the frequency and the domain.
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
let E;
before(async () => {
    E = await import('../src/index.js');
});

function checkArc(task, period, base) {
    const detailed = E.solveInequality(task, 'x');
    const fast = E.solveInequality(task, 'x', { steps: false });
    for (const r of [detailed, fast]) {
        assert.equal(r.kind, 'periodic', task);
        assert.equal(E.toText(r.periodic.period), period, task);
        assert.ok(E.intervalEquals(r.periodic.base, base), task);
    }
    for (const lang of ['ru', 'en']) {
        const answer = E.localize(detailed, lang).answer.text;
        assert.equal(E.localize(fast, lang).answer.text, answer);
        assert.equal(E.checkSolution([task, answer], { lang }).complete, true, task + ' → ' + answer);
    }
}

test('the signs of both coefficients determine the shifted arcs including the seam', () => {
    checkArc('3sin(x)+4cos(x)>3', '2pi', '[0;pi/2) U (5pi/2-2atan(4/3);2pi)');
    checkArc('3sin(x)+4cos(x)>=4', '2pi', '[0;pi-2atan(4/3)]');
    checkArc('-3sin(x)+4cos(x)>=0', '2pi', '[0;atan(4/3)] U [pi+atan(4/3);2pi)');
    checkArc('sin(x)-2cos(x)>=0', '2pi', '[atan(2);pi+atan(2)]');
    checkArc('-3sin(x)-4cos(x)<=-5', '2pi', '{atan(3/4)}');
    checkArc('2sin(x)>=1-cos(x)', '2pi', '[0;pi-2atan(1/2)]');
});

test('rotation handles negative slopes, radians, chains and explicit poles', () => {
    checkArc('3sin(-2x+1)+4cos(2x-1)>=3', 'pi', '[0;1/2-pi/4+atan(4/3)] U [1/2+3pi/4;pi)');
    checkArc('sin(x+1)+2cos(x+1)>1', '2pi', '[0;pi/2-1) U (5pi/2-2atan(2)-1;2pi)');
    checkArc('-3<=3sin(x)+4cos(x)<=3', 'pi', '[pi/2;3pi/2-2atan(4/3)]');
    checkArc('(sin(x)-2cos(x))/cos(x)>=0', 'pi', '[atan(2);pi/2)');
    const original = '(tan(x)-2)cos(x)>=0';
    assert.equal(E.checkStep(original, 'sin(x)-2cos(x)>=0; cos(x)!=0').kind, 'correct');
    assert.equal(E.checkStep(original, 'sin(x)-2cos(x)>=0').checks[0].code, 'extra-boundary');
});

test('an extremum can be a singleton, a hole or outside the range by an exact fraction', () => {
    checkArc('sin(x)+cos(x)>=sqrt(2)', '2pi', '{pi/4}');
    checkArc('3sin(x)+4cos(x)!=5', '2pi', '[0;atan(3/4)) U (atan(3/4);2pi)');
    for (const suffix of ['>5', '>=5.00000000000000000001', '<-5']) assert.ok(E.solveInequality('3sin(x)+4cos(x)' + suffix).set.isEmpty());
    assert.ok(E.solveInequality('3sin(x)+4cos(x)>=-5').set.isAll());
    assert.ok(E.solveInequality('3sin(x)+4cos(x)>=4', 'x', { interval: '[0;2pi]' }).set.equals('[0;pi-2atan(4/3)] U {2pi}'));
});

test('equation and inequality solutions show the amplitude and both coordinates in both languages', () => {
    for (const r of [E.solveEquation('3sin(x)+4cos(x)=3'), E.solveInequality('3sin(x)+4cos(x)>3')]) {
        for (const lang of ['ru', 'en']) {
            const steps = E.localize(r, lang).steps;
            const rule = (key) => steps.find((s) => s.rule === key);
            assert.match(rule('trig-amplitude').tex, /R = .* = 5/);
            assert.match(rule('trig-phase').tex, /\\cos.*\\frac\{3\}\{5\}.*\\sin.*\\frac\{4\}\{5\}/);
            assert.match(rule('trig-phase').text, lang === 'en' ? /quadrant/ : /четверть/);
            assert.match(rule('auxiliary-angle').tex, /5\\sin/);
            assert.match(E.localize(E.checkSolution('3sin(x)+4cos(x)>3', { lang }), lang).hint, lang === 'en' ? /shifted sine/ : /сдвиг синуса/);
        }
    }
});

test('each amplitude equality and coordinate is checked on its physical line', () => {
    const lines = [
        '3sin(x)+4cos(x)>3',
        '',
        '   R=sqrt(3^2+4^2)=5',
        '\tφ=acos(3/R)',
        '   cos(φ)=3/R; sin(φ)=4/R',
        '',
        'R sin(x+φ)>3',
        'α=asin(3/R)',
        'x∈(α-φ;pi-α-φ)+2pi*k',
    ];
    for (const [word, lang] of [
        ['пусть', 'ru'],
        ['let', 'en'],
    ]) {
        const work = lines.join('\r\n').replace('R=sqrt', word + ' R=sqrt');
        const good = E.checkSolution(work, { lang });
        assert.equal(good.complete, true);
        assert.deepEqual(
            good.checks.slice(0, 3).map((c) => c.code),
            ['amplitude', 'angle-name', 'angle-coordinate'],
        );
        for (const [bad, line, code] of [
            [work.replace('4^2', '5^2'), 3, 'wrong-amplitude'],
            [work.replace('=5', '=-5'), 3, 'wrong-amplitude'],
            [work.replace('4/R', '-4/R'), 5, 'wrong-coordinate'],
            [work.replace('x+φ', 'x-φ'), 7, 'changed-arcs'],
        ]) {
            const r = E.checkSolution(bad, { lang });
            assert.equal(r.firstIssueLine, line, bad);
            assert.equal(r.checks.find((c) => c.line === line).code, code);
        }
    }
    assert.equal(E.checkSolution(lines.slice(0, 5)).complete, false);
    assert.equal(E.checkSolution('3sin(x)+4cos(x)>3\nR=5\nR=6').firstIssueLine, 3);
});

test('wrong shifts show the original coefficients and the lost and added solutions for parsed and typed steps', () => {
    for (const op of ['=', '>']) {
        const lines = ['3sin(x)+4cos(x)' + op + '3', 'R=sqrt(3^2+4^2)=5', 'φ=atan(4/3)', 'cos(φ)=3/R;sin(φ)=4/R', 'R sin(x-φ)' + op + '3'];
        for (const work of [lines, lines.map((x) => E.parse(x))]) {
            const result = E.checkSolution(work);
            assert.equal(result.firstIssueLine, 5);
            for (const lang of ['ru', 'en']) {
                const last = E.localize(result, lang).checks.at(-1);
                assert.equal(last.code, op === '=' ? 'changed-series' : 'changed-arcs');
                assert.match(last.feedback, lang === 'ru' ? /сдвига.*\$3\$.*\$4\$.*Потеряно.*добавлено/ : /shifted.*\$3\$.*\$4\$.*loses.*adds/);
            }
        }
    }
});

test('the same wave may be written with cosine, an inverse tangent or a table shift', () => {
    const q = '3sin(x)+4cos(x)';
    const identity = E.checkSolution([q, 'R=5', 'φ=atan(4/3)', 'Rsin(x+φ)', '5cos(x-atan(3/4))']);
    assert.equal(identity.kind, 'correct');
    assert.equal(identity.complete, null);
    assert.equal(E.checkStep(q, '5sin(x+atan(3/4))').checks[0].code, 'value-changed');
    for (const lines of [
        [q + '>3', 'φ=atan(3/4)', '5cos(x-φ)>3', 'x∈(φ-acos(3/5);φ+acos(3/5))+2pi*k'],
        [q + '=3', 'φ=atan(4/3)', 'α=asin(3/5)', 'sin(α)=sin(x+φ)', 'x=(-1)^n*α+pi*n-φ'],
        ['sin(x)+cos(x)>=1', 'φ=pi/4', 'sqrt(2)sin(x+φ)>=1', 'x∈[0;pi/2]+2pi*k'],
        ['2sin(3x)+cos(3x)>1', 'φ=atan(1/2)', 'sin(3x+φ)>sin(φ)', 'x∈(0;(pi-2φ)/3)+2pi*k/3'],
        ['4sin(x)+3cos(x)=4; x∈[0;2pi]', 'φ=atan(3/4)', 'α=asin(4/5)', 'x=(-1)^n*α+pi*n-φ', '{α-φ;pi-α-φ}'],
    ])
        assert.equal(E.checkSolution(lines).complete, true, lines.join('\n'));
});

test('unsupported coefficients, nonlinear angles and hidden denominators never earn a false proof', () => {
    for (const [q, line] of [
        ['3sin(x^2)+4cos(x^2)>3', '5sin(x^2+atan(4/3))>3'],
        ['3sin(x)+4cos(2x)>3', '5sin(x+atan(4/3))>3'],
        ['3sin(x)+4cos(x)>3', 'R=sqrt(-25)'],
        ['(3sin(x)+4cos(x))*x/x>3', '5sin(x+atan(4/3))>3'],
        ['(3sin(x)+4cos(x))*sin(x)/sin(x)>3', '5sin(x+atan(4/3))>3'],
        ['3sin(x)+4cos(x)>3', 'R=5.000000000000000000001'],
    ])
        assert.notEqual(E.checkStep(q, line).kind, 'correct', q);
});

test('copy all six generated topics into the checker and validate the exact keys', () => {
    for (const level of [1, 2, 3])
        for (const family of ['phase-trig-eq', 'phase-trig-ineq']) {
            for (const t of E.generateSet(family, { level, count: 8, seed: 17 })) {
                const solve = t.op === 'solve' ? E.solveEquation : E.solveInequality;
                const r = solve(t.task, 'x', { interval: t.interval });
                const start = t.task + (t.interval ? '; x∈[0;2pi]' : '');
                assert.equal(r.ok, true, t.task);
                if (t.answer.base) assert.ok(E.intervalEquals(r.periodic.base, t.answer.base), t.task);
                if (t.answer.set) assert.ok(E.intervalEquals(r.set, t.answer.set), t.task);
                if (t.answer.roots) assert.ok(E.IntervalSet.points(r.inInterval.map((z) => z.node)).equals('{' + t.answer.roots.join(';') + '}'));
                if (t.answer.families) {
                    const key = t.answer.families.map(([b, p]) => 'x=' + b + '+(' + p + ')*n').join(' or ');
                    assert.equal(E.checkSolution([start, key]).complete, true, t.task + ' → ' + key);
                }
                for (const lang of ['ru', 'en']) {
                    const answer = r.inInterval ? r.inInterval.map((z) => E.toText(z.node, { lang })).join('; ') : E.localize(r, lang).answer.text;
                    assert.equal(E.checkSolution([start, answer], { lang }).complete, true, start + ' → ' + answer);
                }
            }
        }
});
