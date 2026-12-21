// A student's derivation can differ from the solver's. Test each local diagnosis and the verdict for the whole chain.
const { test, before } = require('node:test');
const assert = require('node:assert/strict');

let E;
before(async () => {
    E = await import('../src/index.js');
});

test('checkSolution accepts different methods, with one record per transition and the original ASTs', () => {
    const a = E.checkSolution('2(x-1) = 6\n2x-2 = 6\n2x = 8\nx = 4');
    const b = E.checkSolution(['2(x-1)=6', 'x-1=3', E.parse('x=4')]);
    for (const r of [a, b]) {
        assert.equal(r.kind, 'correct');
        assert.equal(r.valid, true);
        assert.equal(r.firstIssueLine, null);
        assert.equal(r.steps.length, r.checks.length + 1);
        assert.ok(r.steps.every((s) => E.stepType(s) && s.title instanceof E.Msg));
        assert.ok(E.nodeEquals(r.steps[0].data.node, E.parse('2(x-1)=6')));
        assert.equal(r.checks[0].fromLine, 1);
        assert.equal(r.checks[0].line, 2);
    }
    assert.deepEqual(
        a.checks.map((c) => c.code),
        ['simplified', 'balanced', 'same-solutions'],
    );
    assert.equal(E.checkStep('2x=8', '2x=8').checks[0].code, 'unchanged');
});

test('division by a factor loses a specific root, and a later correct line cannot erase the mistake', () => {
    const r = E.checkSolution('x(x-2)=0\n\nx-2=0\nx=2');
    assert.equal(r.ok, true);
    assert.equal(r.kind, 'incorrect');
    assert.equal(r.valid, false);
    assert.equal(r.firstIssueLine, 3);
    assert.deepEqual(
        r.checks.map((c) => c.kind),
        ['incorrect', 'correct'],
    );
    assert.equal(r.checks[0].code, 'division-by-zero');
    assert.ok(r.checks[0].lost.equals('{0}'));
    assert.match(E.localize(r, 'ru').checks[0].feedback, /корень \$x = 0\$/);
    assert.match(E.localize(r, 'en').checks[0].feedback, /divisor/);
    const other = E.checkStep('(t-1)(t+3)=0', 't+3=0');
    assert.equal(other.v, 't');
    assert.ok(other.checks[0].lost.equals('{1}'));
    const back = E.checkSolution('2x=6\nx=4\nx=3');
    assert.equal(back.valid, false);
    assert.equal(back.firstIssueLine, 2);
    assert.equal(back.checks[0].code, 'solutions-changed');
    assert.ok(back.checks[0].lost.equals('{3}'));
    assert.ok(back.checks[0].added.equals('{4}'));
});

test('a single equation may finish with roots in either order, empty, all or a guarded answer', () => {
    for (const s of ['x=±2', 'x=2; x=-2', 'x = -2 or x = 2', 'x=2 или x=-2', '{-2; 2}', 'x ∈ {2; -2}', '±2', 'x=2, -2'])
        assert.equal(E.checkStep('x^2=4', s).valid, true, s);
    assert.equal(E.checkStep('x^2=2', 'x=±sqrt(2)').valid, true);
    assert.equal(E.checkStep('x^2+1=0', 'нет решений').valid, true);
    assert.equal(E.checkStep('x^2-1=(x-1)(x+1)', 'R').valid, true);
    assert.equal(E.checkStep('x^2=4', 'x=2').checks[0].code, 'lost-solutions');
    assert.equal(E.checkStep('x=1', 'x=1; x=2').checks[0].code, 'extra-solutions');
    assert.equal(E.checkStep('sqrt(x+6)=x', 'x+6=x^2; x>=0').valid, true);
});

test('targeted feedback for signs and combined transformations', () => {
    assert.match(E.checkStep('x^2=9', 'x=3').checks[0].feedback.in('ru'), /оба знака/);
    assert.equal(E.checkStep('2x+3=7', '2x=7+3').checks[0].code, 'transfer-sign');
    assert.equal(E.checkSolution(['sqrt(x+6)=x', 'x^2-x-6=0', 'x=3']).valid, true);
    assert.equal(E.checkStep('x=1', 'x=±1; x>0').valid, true);
});

test('squaring is conditional until a later line removes exactly the extra candidates', () => {
    const q = ['sqrt(x+6)=x', 'x+6=x^2', 'x^2-x-6=0', '(x+2)(x-3)=0'];
    const r = E.checkSolution(q);
    assert.equal(r.kind, 'conditional');
    assert.equal(r.valid, null);
    assert.equal(r.firstIssueLine, 2);
    assert.ok(r.checks[0].added.equals('{-2}'));
    const filtered = E.checkSolution([...q, 'x=3']);
    assert.equal(filtered.valid, true);
    assert.equal(filtered.firstIssueLine, null);
    assert.equal(filtered.checks.at(-1).code, 'verified');
    for (const s of ['x=-2', '∅', 'x=4', '{3; 4}']) assert.equal(E.checkSolution([...q, s]).valid, false, s);
    assert.equal(E.checkSolution(['x=3', 'x^2=9', 'x=4', 'x=3']).valid, false);
});

test('inequalities distinguish reversal, missing boundaries, and interval notation', () => {
    const a = E.checkSolution('5-2x>9\n-2x>4\nx>-2');
    assert.equal(a.firstIssueLine, 3);
    assert.equal(a.checks[1].code, 'inequality-direction');
    assert.match(a.checks[1].feedback.in('en'), /negative/);
    assert.equal(E.checkStep('-2x>=6', 'x<=-3').valid, true);
    assert.equal(E.checkStep('-2x>=6', 'x>=-3').checks[0].code, 'inequality-direction');
    assert.ok(E.checkStep('x<=2', 'x<2').checks[0].lost.equals('{2}'));
    assert.equal(E.checkSolution('-1<2x+3<=7\n-2<x<=2\n(-2;2]').valid, true);
    assert.equal(E.checkStep('x^2>4', '(-inf, -2) U (2, +inf)', { lang: 'en' }).valid, true);
    assert.equal(E.checkStep('x^2>4', 'x < -2 или x > 2').valid, true);
    assert.equal(E.checkStep('x^2<=0', 'x=0').valid, true);
});

test('strict domains of expressions and restrictions on equations survive cancellation', () => {
    const a = '(x^2-1)/(x-1)';
    const r = E.checkStep(a, 'x+1');
    assert.equal(r.valid, false);
    assert.equal(r.checks[0].code, 'domain-changed');
    assert.ok(r.checks[0].added.equals('{1}'));
    assert.ok(E.checkStep('x+1', a).checks[0].lost.equals('{1}'));
    assert.equal(E.checkStep(a, 'x+1; x≠1').valid, true);
    assert.equal(E.checkStep('x/x', '1; x!=0').valid, true);
    assert.equal(E.checkStep('x/x=1', '1=1').checks[0].code, 'outside-domain');
    assert.equal(E.checkStep('x/x=1', 'x!=0').valid, true);
    assert.equal(E.checkStep('ln(x^2)', '2ln(x)').checks[0].code, 'domain-changed');
    assert.equal(E.checkStep('sqrt(x^2); x>=0', 'x; x>=0').valid, true);
    assert.equal(E.equivalent(a, 'x+1'), true);
});

test('arithmetic and symbolic counterexamples, without guessing from matching samples', () => {
    assert.equal(E.checkStep('0.1+0.2', '0.3').valid, true);
    assert.equal(E.checkStep('1/3', '0.3333333333333333').valid, false);
    assert.equal(E.checkStep('x=1', 'x=1.0000000000000001').valid, false);
    assert.equal(E.checkStep('x^2=2', 'x=±1.4142135623730951').valid, false);
    assert.equal(E.checkStep('(x+1)^2', 'x^2+2x+1').valid, true);
    assert.equal(E.checkStep('1/x', 'x^(-1)').valid, true);
    const c = E.checkStep('(x+1)^2', 'x^2+1').checks[0];
    assert.equal(c.code, 'value-changed');
    assert.equal(E.toText(c.witness), '1');
    assert.match(c.feedback.in('en'), /4 .*ne 2/);
    assert.equal(E.toText(E.checkStep('sqrt(x^2)', 'x').checks[0].witness), '-1');
    assert.equal(E.checkStep('x(x^2-1)(x^2-4)(x^2-9)(x-5)(x-10)', '0').valid, false);
});

test('syntax positions are local to a line, and checking resumes after an unreadable pair', () => {
    const r = E.checkSolution('x+1=2\r\n\r\n2x + = 3\r\nx=1\r\n2x=2');
    assert.equal(r.ok, false);
    assert.equal(r.kind, 'invalid');
    assert.equal(r.firstIssueLine, 3);
    assert.equal(r.pos, 5);
    assert.equal(r.checks[0].pos, 5);
    assert.equal(r.checks[1].code, 'previous');
    assert.equal(r.checks[2].kind, 'correct');
    assert.match(E.localize(r, 'en').reason, /missing/);
    for (const s of ['', 'x=2', 'x=2\n  ', []]) assert.equal(E.checkSolution(s).kind, 'invalid');
    assert.equal(E.checkStep('x+=3', 'x=1').firstIssueLine, 1);
    const short = E.checkSolution('x+2=3\nx=1', { steps: false });
    assert.deepEqual(short.steps, []);
    assert.equal(short.checks.length, 1);
});

test('unsupported lines, nonlinear angles and numeric answers receive no grade', () => {
    for (const [a, b] of [
        ['cos(x)=x', 'x=0.7391'],
        ['sin(x^2)=1/3', 'x=0'],
        ['tan(x^2)', 'sin(x^2)/cos(x^2)'],
        ['1/(x-x)', '1'],
        ['1/0', '0'],
        ['x+y=2', 'x=2'],
        ['x=2', 't=2'],
        ['x=1', 'x-1'],
    ]) {
        const r = E.checkStep(a, b);
        assert.equal(r.kind, 'unsupported', a);
        assert.equal(r.valid, null);
    }
});

test('generated solutions and deliberately corrupted answers across 12 families', () => {
    const families = [
        'linear-eq',
        'quadratic-eq',
        'exp-eq',
        'log-eq',
        'radical-eq',
        'rational-eq',
        'abs-eq',
        'linear-ineq',
        'quad-ineq',
        'rat-ineq',
        'log-ineq',
        'exp-ineq',
    ];
    for (const family of families) {
        for (let i = 0; i < 36; i++) {
            const { task, answer } = E.generateTask(family, { seed: 41 + i, level: 1 + (i % 3) });
            const correct = answer.roots ? '{' + answer.roots.join(';') + '}' : answer.none ? '∅' : answer.set;
            const wrong = answer.roots ? '{' + [...answer.roots, '99999'].join(';') + '}' : '{99999}';
            assert.equal(E.checkStep(task, correct).valid, true, task + ' → ' + correct);
            assert.equal(E.checkStep(task, wrong).valid, false, task + ' → ' + wrong);
        }
    }
});

test('numbered edits keep the other cases and check the edited branch on its own', () => {
    const r = E.checkSolution('(2x-4)(3x+9)=0\n2x-4=0 или 3x+9=0\n1) 2x=4\n1) x=2\n2) 3x=-9\n2) x=-3');
    assert.equal(r.complete, true);
    assert.deepEqual(
        r.checks.map((c) => c.part),
        [undefined, 1, 1, 2, 2],
    );
    assert.ok(r.steps.every((s) => s.data.set.equals('{-3;2}')));
    assert.equal(r.steps[1].data.join, 'or');
    assert.match(E.localize(r, 'ru').steps[3].tex, /или.*3.*9/);
    assert.match(E.localize(r, 'en').steps[3].tex, /or.*3.*9/);
    for (const sep of [';', ' or ', ' или ', '∨']) {
        const s = E.checkSolution('x(x-2)=0\nx-2=0' + sep + 'x=0\n2) x=0\n1) x=2');
        assert.equal(s.complete, true, sep);
        assert.equal(E.checkStep('x=1' + sep + 'x=2', '1) x=1 or x=2').checks[0].code, 'extra-solutions');
    }
    assert.equal(E.checkSolution('(x^2-4)(x-3)=0\nx^2-4=0 or x-3=0\n1) x^2=4\n1) x=-2 or x=2\n2) x=3').complete, true);
    assert.equal(E.checkSolution('x^2>=4\n2x<=-4 or x-2>=0\n1) x<=-2\n2) x>=2').complete, true);
    assert.equal(E.checkSolution('x=1 or x=2\n2) x=3\n2) x=2').firstIssueLine, 2);
    assert.equal(E.checkStep('x=1 or x=2', '3) x=2').code, 'part');
    assert.equal(E.checkStep('x=1', '1) x=1').code, 'part');
    assert.equal(E.checkStep('x=1', 'x=1 or x=2 and x=3').code, 'mixed-logic');
});

test('simultaneous conditions use intersection or exact row equivalence', () => {
    const system = 'x+y=5 и x-y=1';
    const r = E.checkSolution([system, '1) 2x=6', '1) x=3', '2) 3-y=1', '2) y=2']);
    assert.deepEqual(r.vars, ['x', 'y']);
    assert.equal(r.complete, true);
    assert.equal(r.steps[1].data.join, 'and');
    assert.ok(r.checks.every((c) => c.code === 'same-system'));
    assert.equal(E.checkStep(system, 'y=2 ∧ x=3').complete, true);
    assert.equal(E.checkStep(system, 'x/2=3/2 and y=2').valid, true);
    assert.equal(E.checkStep(system, 'x=3').checks[0].code, 'lost-condition');
    assert.equal(E.checkStep(system, '1) x=2').checks[0].code, 'system-changed');
    assert.equal(E.checkStep(system, '1) x=3.0000000000000001').valid, false);
    assert.equal(E.checkStep(system, '1) x-y=1').valid, false);
    assert.equal(E.checkStep(system, 'x=3 or y=2').kind, 'unsupported');
    assert.equal(E.checkStep(system, '1) x^2=9').checks[0].code, 'extra-pairs');
    assert.equal(E.checkStep(system, '1) x^2/x=3').valid, true);
    for (const s of ['1) x/(x-x)=3', '1) 1/0=x', '2) z=2']) assert.equal(E.checkStep(system, s).kind, 'unsupported', s);
    assert.equal(E.checkSolution('x+y+z=6 and x-y=0 and z=2\n1) 2x=4\n1) x=2\n2) y=2').complete, true);
    const dependent = E.checkStep('x+y=2 and 2x+2y=4', 'x+y=2');
    assert.equal(dependent.valid, true);
    assert.equal(dependent.complete, null);
    assert.equal(E.checkStep('x+y=1 and x+y=2', '∅').complete, true);
    assert.equal(E.checkStep(system, '∅').valid, false);
    assert.equal(E.checkSolution('2x>0 и 3x<9\n1) x>0\n2) x<3\n(0;3)').complete, true);
    assert.equal(E.checkStep('2x>0 and 3x<9', 'x>0').valid, false);
    assert.equal(E.checkStep('x>1 and x<0', '∅').complete, true);
    for (const line of ['  2) x+=2', 'x=3 и y+=2']) {
        const invalid = E.checkStep(system, line);
        assert.equal(invalid.pos, line.lastIndexOf('='));
    }
});

test('numbered cases can discard extraneous candidates without borrowing a sibling root', () => {
    const start = ['sqrt(x+6)=x', 'x+6=x^2', 'x+2=0 or x-3=0', '2) x=3'];
    assert.equal(E.checkSolution(start).kind, 'conditional');
    assert.equal(E.checkSolution([...start, '1) x=3']).checks.at(-1).code, 'extra-solutions');
    assert.equal(E.checkSolution([...start, '1) ∅']).complete, true);
    assert.equal(E.checkSolution([...start, '2) ∅']).valid, false);
    assert.equal(E.checkStep('sqrt(x+6)=x or x=5', '1) x+6=x^2').code, 'guard');
    assert.equal(E.checkSolution(['sqrt(x+6)=x or x=5', '1) x+6=x^2; x>=0', '1) x=3']).complete, true);
});

test('a valid derivation can still need work and a hint is available without a final answer', () => {
    const problem = E.checkSolution('x(x-2)=0');
    assert.equal(problem.code, 'input');
    assert.match(problem.hint.in('ru'), /множитель/);
    const progress = E.checkSolution('x(x-2)=0\nx=0 или x-2=0');
    assert.equal(progress.valid, true);
    assert.equal(progress.complete, false);
    assert.match(progress.hint.in('ru'), /2\)/);
    assert.match(progress.hint.in('en'), /part 2/);
    assert.equal(E.checkStep('x+y=5 and x-y=1', '1) 2x=6').complete, false);
    assert.equal(E.checkStep('2x+3=7', '2x=4').complete, false);
    assert.equal(E.checkStep('2x+3=7', 'x=4').complete, false);
    assert.equal(E.checkStep('2x+3=7', '2x=').complete, null);
    assert.equal(E.checkStep('x+x', '2x').complete, null);
    assert.equal(E.checkStep('sqrt(x+6)=x', 'x+6=x^2').complete, false);
    for (const s of ['x=±2', 'x=2 or x=-2', '{-2;2}', 'x=-2; x=2']) {
        const done = E.checkStep('x^2=4', s, { steps: false });
        assert.equal(done.complete, true, s);
        assert.equal(done.hint, null);
    }
});

test('checkSolution checks each substitution, split and pair in either input language', () => {
    for (const [lang, and, or, pairs] of [
        ['en', 'and', 'or', '(2, 3) or (3, 2)'],
        ['ru', 'и', 'или', '(2; 3) или (3; 2)'],
    ]) {
        const q = ['x+y=5 ' + and + ' xy=6', '1) y=5-x', '2) x(5-x)=6', '2) x^2-5x+6=0', '2) x=2 ' + or + ' x=3'];
        const next = E.checkSolution(q.slice(0, 2), { lang }).hint;
        assert.match(next.in('en'), /equation 2.*y.*5 - x.*2\)/);
        assert.match(next.in('ru'), /уравнении 2.*5 - x.*y.*2\)/);
        const middle = E.checkSolution(q, { lang });
        assert.equal(middle.valid, true);
        assert.equal(middle.complete, false);
        assert.match(middle.hint.in('en'), /second coordinate/);
        assert.match(middle.hint.in('ru'), /вторую координату/);
        assert.match(E.localize(middle, lang).steps.at(-1).tex, new RegExp(or));
        for (const end of [pairs, `(x=3 ${and} y=2) ${or} (y=3 ${and} x=2)`]) {
            const r = E.checkSolution([...q, end], { lang });
            assert.equal(r.complete, true, end);
            assert.deepEqual(r.vars, ['x', 'y']);
            assert.deepEqual(
                r.checks.map((c) => c.part),
                [1, 2, 2, 2, undefined],
            );
            assert.equal(r.steps.at(-1).data.join, 'or');
            assert.equal(r.hint, null);
            assert.ok(r.checks.every((c) => c.kind === 'correct'));
        }
    }
    const start = 'x+y=5 and xy=6';
    assert.equal(E.checkStep(start, 'y=5-x and (x=2 or x=3)').valid, true);
    assert.equal(E.checkStep(start, 'x^2-5x+6=0').checks[0].code, 'lost-condition');
    assert.equal(E.checkStep(start, 'x=2 or x=3').checks[0].code, 'lost-condition');
    const branched = '(x=2 and y=5-x) or (x=3 and y=5-x)';
    assert.equal(E.checkSolution([start, branched, '1) x=2 and y=3', '2) x=3 and y=2']).complete, true);
    assert.equal(E.checkSolution([start, branched, '1) (3,2)']).valid, false);
    assert.equal(E.checkStep('u+v=7 and uv=10', '(5,2) or (2,5)').complete, true);
    assert.equal(E.checkStep('x^2=1/4 и y=x', '(0,5;0,5) или (-0,5;-0,5)').complete, true);
});

test('pair diagnostics preserve the correspondence between coordinates and the first mistake', () => {
    const start = 'x+y=5 and xy=6';
    const missing = E.checkStep(start, 'x=3 and y=2').checks[0];
    assert.equal(missing.code, 'lost-pairs');
    assert.equal(E.toText(missing.lostPairs[0].x), '2');
    assert.equal(E.toText(missing.lostPairs[0].y), '3');
    assert.match(missing.feedback.in('ru'), /Потеряны/);
    assert.match(missing.feedback.in('en'), /Missing solutions/);
    const wrong = E.checkStep(start, '(2,2) or (3,3)').checks[0];
    assert.equal(wrong.code, 'pairs-changed');
    assert.equal(wrong.lostPairs.length, 2);
    assert.equal(wrong.addedPairs.length, 2);
    const extra = E.checkSolution([start, '2) x=2 or x=3', '1) y=2 or y=3']);
    assert.equal(extra.checks[1].code, 'extra-pairs');
    assert.equal(extra.checks[1].addedPairs.length, 2);
    assert.equal(extra.checks[1].part, 1);
    const split = E.checkStep('x^2+y^2=5 and xy=2', '1) (x+y)^2=9');
    assert.match(split.hint.in('en'), /both signs/);
    assert.match(split.hint.in('ru'), /оба знака/);
    const skipped = E.checkSolution('x^2+y^2=5 and xy=2\n1) (x+y)^2=9\n1) x+y=3\n(1, 2) or (2, 1)');
    assert.equal(skipped.firstIssueLine, 3);
    assert.equal(skipped.checks[1].lostPairs.length, 2);
    assert.equal(skipped.checks[2].kind, 'correct');
    for (const line of ['2) x=2 or x+=3', '(x=2 and y=3) or (x=3 and y+=2)']) {
        const r = E.checkStep(start, line);
        assert.equal(r.kind, 'invalid');
        assert.equal(r.pos, line.lastIndexOf('='));
    }
});

test('quadratic systems use exact real roots, including tangencies, radicals and empty sets', () => {
    for (const s of [
        'x^2+y^2=25 and x^2-y^2=7\n1) 2x^2=32\n1) x=±4\n2) 16-y^2=7\n2) y=±3',
        'x^2+y^2=5 и xy=2\n1) (x+y)^2=9\n1) x+y=3 или x+y=-3\n(2;1) или (1;2) или (-2;-1) или (-1;-2)',
        'x^2+y^2=4 and y=x\n1) 2x^2=4\n1) x=±sqrt(2)\n(sqrt(8)/2,sqrt(2)) or (-sqrt(2),-sqrt(2))',
        'x^2=2 and y^2=3\n1) x=±sqrt(2)\n2) y=±sqrt(3)',
        'y=x^2 and x^2+y^2=2\n2) x^4+x^2=2\n2) (x^2+2)(x^2-1)=0\n2) x=±1\n1) y=1',
        'y=x^2 and y=2x+1\n(1+sqrt(2),3+2sqrt(2)) or (1-sqrt(2),3-2sqrt(2))',
        'x^2+y^2=2 and xy=1\n(1,1) or (-1,-1)',
        'x^2+y^2=2 and x+y=2\nx=1 and y=1',
        'x^2+y^2=1 and x^2+y^2=2\n∅',
        'xy=1 and x^2=0\nno solutions',
    ])
        assert.equal(E.checkSolution(s, { steps: false }).complete, true, s);
    const approx = '(1.4142135623730951,1.4142135623730951) or (-1.4142135623730951,-1.4142135623730951)';
    assert.equal(E.checkStep('x^2+y^2=4 and y=x', approx).valid, false);
    assert.equal(E.checkStep('x^2+y^2=2 and x+y=2', 'x=1 and y=1.0000000000000001').valid, false);
});

test('unsupported nonlinear work never receives a positive or negative grade', () => {
    for (const q of [
        'sin(x)=y and x+y=1',
        'xy=0 and x=0',
        'x+y=1 and 1/(x+1/x)=y',
        'x^2+y^2=1 and x^2+x-y=0',
        'x^2+y^2=1 and x^2+y^2=1',
        'x+y+z=2 and x^2=y',
    ]) {
        const r = E.checkStep(q, 'x=0 and y=1');
        assert.equal(r.kind, 'unsupported', q);
        assert.equal(r.valid, null);
    }
});

test('generated nonlinear systems accept all pairs in any order and reject a missing pair', () => {
    for (let seed = 0; seed < 60; seed++) {
        const t = E.generateTask('nonlinear-system', { seed, level: 1 + (seed % 3) });
        const q = t.task.replace(';', ' and');
        const [a, b] = t.answer.solutions.map((p) => '(' + p.join(', ') + ')');
        assert.equal(E.checkStep(q, b + ' or ' + a).complete, true, q);
        assert.equal(E.checkStep(q, a).checks[0].code, 'lost-pairs', q);
    }
});

test('case headings retain a coordinate across indented steps, blank lines and either language', () => {
    for (const [and, or] of [
        ['и', 'или'],
        ['and', 'or'],
    ]) {
        const rows = [
            '',
            '  x+y=5 ' + and + ' xy=6',
            '   1) y=5-x',
            '  2) x(5-x)=6',
            '  2) x=2 ' + or + ' x=3',
            '',
            '  x=2:  ',
            '    y=5-2',
            '  \t',
            '      y=3',
            '',
            '  x=3:',
            '\ty=5-3',
            '\ty=2',
            '',
            '  (2;3) ' + or + ' (3;2)',
            '',
        ];
        for (const input of [rows, rows.join('\n'), rows.join('\r\n'), rows.join('\r')]) {
            const r = E.checkSolution(input);
            assert.equal(r.complete, true);
            assert.equal(r.valid, true);
            assert.deepEqual(
                r.steps.map((s) => s.data.line),
                [2, 3, 4, 5, 7, 8, 10, 12, 13, 14, 16],
            );
            assert.deepEqual(
                r.checks.filter((c) => c.code === 'case-start').map((c) => c.fromLine),
                [5, 5],
            );
            assert.equal(r.checks.find((c) => c.line === 10).caseLine, 7);
            assert.equal(r.checks.find((c) => c.line === 13).caseLine, 12);
            assert.equal(r.steps.find((s) => s.data.line === 12).data.header, true);
            assert.equal(r.steps.find((s) => s.data.line === 14).data.depth, 1);
            assert.match(E.localize(r, 'en').steps.find((s) => s.data.line === 8).tex, /x = 2.*y = 5 - 2/);
        }
        const withoutSummary = E.checkSolution(rows.slice(0, 15), { steps: false });
        assert.equal(withoutSummary.complete, true);
        assert.deepEqual(withoutSummary.steps, []);
    }
});

test('missing, impossible or wrong cases cannot silently finish a solution', () => {
    const q = 'x+y=5 and xy=6\n\nx=2:\n  y=5-2\n  y=3';
    const partial = E.checkSolution(q);
    assert.equal(partial.kind, 'conditional');
    assert.equal(partial.valid, null);
    assert.equal(partial.complete, false);
    assert.equal(partial.firstIssueLine, 3);
    assert.equal(partial.checks[0].code, 'missing-cases');
    assert.match(partial.answer.text.in('en'), /cases/);
    assert.match(partial.hint.in('ru'), /случай/);
    assert.equal(E.checkSolution(q + '\nx=2:\n  y=3').complete, false);
    assert.equal(E.checkSolution(q + '\nx=3:').complete, false);
    assert.equal(E.checkSolution(q + '\nx=4:\n  y=1').checks[3].code, 'empty-case');
    const wrong = E.checkSolution(q.replace('y=3', 'y=4') + '\n\nx=3:\n  y=2');
    assert.equal(wrong.firstIssueLine, 5);
    assert.equal(wrong.checks[2].code, 'pairs-changed');
    assert.equal(wrong.checks[2].lostPairs[0].y.value.toString(), '3');
    assert.equal(wrong.checks.at(-1).kind, 'correct');
    assert.equal(E.checkSolution('x+y=5 and xy=6\nx=2:\ny=3').code, 'indent');
    assert.equal(E.checkSolution('x^2=4\nx=2:\n  x=2').kind, 'conditional');
    assert.equal(E.checkSolution('x^2=4\nx=2:\n  x=-2\nx=-2:\n  x=2').firstIssueLine, 3);
    assert.equal(E.checkSolution('x^2=4\nx=2:\nx=3:').valid, false);
});

test('indented cases nest and can be followed by a whole answer', () => {
    const nested = 'x^2+y^2=5 and xy=2\nx+y=3:\n  x=1:\n    y=2\n\n  x=2:\n    y=1\n\nx+y=-3:\n  x=-2:\n    y=-1\n  x=-1:\n    y=-2';
    const r = E.checkSolution(nested);
    assert.equal(r.complete, true);
    assert.equal(r.steps.at(-1).data.depth, 2);
    assert.equal(E.checkSolution(nested.replace('y=-1', 'y=1')).firstIssueLine, 11);
    assert.equal(E.checkSolution(nested.replace('  x=-1:\n    y=-2', '')).kind, 'conditional');
    assert.equal(E.checkSolution('(2x-4)(3x+9)=0\n2x-4=0:\n  2x=4\n  x=2\n\n3x+9=0:\n  3x=-9\n  x=-3\n\n{-3;2}').complete, true);
    assert.equal(E.checkSolution('x(x-2)=0\nx=0:\n\nx-2=0:\n  x=2').complete, true);
    assert.equal(E.checkSolution('x^2>4\n2x<-4:\n  x<-2\n\n2x>4:\n  x>2').complete, true);
});

test('numbered sections apply only to deeper lines and ordinary indentation is cosmetic', () => {
    const q = 'x+y=5 и x-y=1\n\n1)\n  2x=6\n\n  x=3\n\n2):\n  3-y=1\n  y=2\n\nx=3 и y=2';
    const r = E.checkSolution(q);
    assert.equal(r.complete, true);
    assert.deepEqual(
        r.checks.map((c) => c.part),
        [1, 1, 1, 2, 2, 2, undefined],
    );
    assert.equal(E.checkSolution(q.replace('3-y=1', '3-y+=1')).pos, 6);
    assert.equal(E.checkSolution('x=1 or x-2=0\n2)\n  x=2').complete, true);
    assert.equal(E.checkSolution('2x>0 и 3x<9\n1)\n  x>0\n2)\n  x<3\n(0;3)').complete, true);
    assert.equal(E.checkSolution('x=1 or x=2\n3)\n  x=3').code, 'part');
    assert.equal(E.checkSolution('x=1 or x=2\n1)\nx=1').code, 'indent');
    assert.equal(E.checkSolution('\n   2x+1=5\n  \n\t2x=4\n x=2\n').complete, true);
    assert.equal(E.checkSolution('  (x+1)^2\n\n  x^2+2x+1\n').valid, true);
    assert.equal(E.checkSolution('   2x+1=5:\n       2x=4\n\n     x=2').complete, true);
});

test('tuple lists, decimal commas and punctuation from copied answers preserve the intended sets', () => {
    const q = 'x+y=5 and xy=6';
    for (const a of ['(2, 3), (3, 2)', '(2; 3); (3; 2)', '{(2,3), (3,2)}', '{(2;3); (3;2)}']) assert.equal(E.checkStep(q, a).complete, true, a);
    assert.equal(E.checkStep(q, '{(2,3)}').checks[0].code, 'lost-pairs');
    assert.equal(E.checkStep(q, '(2,2), (3,3)').checks[0].code, 'pairs-changed');
    assert.equal(E.checkStep('x^2=1/4 и y=x', '(0,5;0,5); (-0,5;-0,5)').complete, true);
    const bad = '  {(2,3), (3,2+)}';
    const r = E.checkStep(q, bad);
    assert.equal(r.kind, 'invalid');
    assert.equal(r.pos, bad.lastIndexOf('+'));
    assert.equal(E.checkStep('x^2<4', '(-2,2)').complete, true);
    for (const lang of ['en', 'ru'])
        for (const problem of ['x^2+4=0', '2x=2x']) {
            const text = E.localize(E.solveEquation(problem), lang).answer.text;
            assert.equal(E.checkStep(problem, text, { lang }).complete, true, text);
        }
});

test('the solver and checker agree on coordinate order and affine families of every dimension tested', () => {
    for (const s of ['x+a=5;x-a=1', 'x+y+z=6;x-y=0;z=2', 'a+b=4;2a+2b=8', 'x+y+z=6;x-y=0', 'x+y+z=1;2x+2y+2z=2', 'x+y+z+t=5;2x+2y+2z+2t=10']) {
        const r = E.solveLinearSystem(s);
        for (const lang of ['ru', 'en']) {
            const v = E.checkStep(s.replaceAll(';', ' and '), r.answer.text[lang], { lang });
            assert.equal(v.complete, true, s + ' → ' + r.answer.text[lang]);
            assert.deepEqual(v.vars, r.vars);
        }
    }
    const plane = 'x+y+z=1 and 2x+2y+2z=2';
    for (const answer of ['(1-s-t, t, s), t,s ∈ R', '(1-t-s,t,s), t, s in R', '(1-2u; u+v; u-v), u,v ∈ ℝ', '(s+1, -s-t, t), t,s ∈ R']) {
        assert.equal(E.checkStep(plane, answer).complete, true, answer);
    }
    const missing = E.checkStep(plane, '(1-2t, t, t), t ∈ R').checks[0];
    assert.equal(missing.code, 'missing-parameters');
    assert.match(missing.feedback.en, /independent/);
    assert.match(missing.feedback.ru, /независимых/);
    assert.equal(E.checkStep(plane, '(1-2t-2s, t+s, t+s), t,s ∈ R').checks[0].code, 'missing-parameters');
    assert.equal(E.checkStep(plane, '(2-t-s,t,s), t,s ∈ R').valid, false);
    assert.equal(E.checkStep(plane, '(s,t,u), s,t,u ∈ R').valid, false);
    assert.match(E.checkSolution(plane).hint.en, /parameter/);
    for (const bad of ['(1-t^2-s,t^2,s), t,s ∈ R', '(1-t-s,t,s), t ∈ R', '(1-t,t,0), t,t ∈ R', '(1-t-s,t^2/t,s), t,s ∈ R']) {
        assert.equal(E.checkStep(plane, bad).valid, null, bad);
    }
});
