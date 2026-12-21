// Nested real radicals, exact sign decisions and independently counted intersections.
const { before, test } = require('node:test');
const assert = require('node:assert/strict');

let E;
let sign;
before(async () => {
    E = await import('../src/index.js');
    const { radicalSign } = await import('../src/solve/surd.js');
    sign = (text) => radicalSign(E.parse(text));
});

test('dependent square roots, conjugates and exact signs below floating-point resolution', () => {
    for (const [q, expected] of [
        ['sqrt(3+2sqrt(2))-1-sqrt(2)', 0],
        ['sqrt(3-2sqrt(2))-1+sqrt(2)', 1],
        ['sqrt(3-2sqrt(2))+1-sqrt(2)', 0],
        ['sqrt(2)*sqrt(3)-sqrt(6)', 0],
        ['1/(sqrt(2)*sqrt(3)+sqrt(6))-sqrt(6)/12', 0],
        ['sqrt((sqrt(5)-1)/2) - sqrt(2)*sqrt(sqrt(5)-1)/2', 0],
        ['sqrt(sqrt(2))-2^(1/4)', 0],
        ['sqrt(10^30+1)-10^15', 1],
        ['sqrt(10^30-1)-10^15', -1],
        ['1/(sqrt(2)*sqrt(3)-sqrt(6))', null],
        ['sqrt(1-sqrt(2))', null],
        ['sqrt(x)', null],
        ['sqrt(2)+sqrt(3)+sqrt(5)+sqrt(7)+sqrt(11)+sqrt(13)+sqrt(17)+sqrt(19)+sqrt(23)', null],
    ])
        assert.equal(sign(q), expected, q);
});

test('a small nonzero root is not rounded away in the quadratic subproblem', () => {
    const eq = 'x^4 + 10^16*x^2 = 1';
    const r = E.solveEquation(eq);
    assert.equal(r.kind, 'roots');
    assert.deepEqual(
        r.roots.map((v) => v.approx),
        [-1e-8, 1e-8],
    );
    assert.equal(r.extraneous.length, 0);
    for (const root of r.roots) {
        const c = E.checkRoot(eq, 'x', root.node);
        assert.ok(c.isRoot && c.exact);
    }
    assert.equal(E.solveEquation('x^4 + 10^16*x^2 + 1 = 0').kind, 'none');
    const all = E.solveEquation('x^4-x^2/10^16+1/10^34=0');
    assert.equal(all.roots.length, 4);
    assert.ok(all.roots.every((v) => v.approx !== 0 && !v.approxOnly));
});

test('nearby irrational numbers remain distinct in a root check, interval and solution step', () => {
    const justAbove = 'sqrt(2)+1/10^18';
    for (const [q, expected] of [
        ['x^2=2', false],
        ['x^2>2', true],
        ['x^2<=2', false],
        ['x^2!=2', true],
    ]) {
        const c = E.checkRoot(q, 'x', justAbove);
        assert.equal(c.isRoot, expected, q);
        assert.equal(c.exact, true, q);
    }
    assert.equal(E.checkStep('x=sqrt(2)', 'x=' + justAbove).valid, false);
    assert.equal(E.checkStep('x^2=3+2sqrt(2)', 'x=±(1+sqrt(2))').complete, true);
    assert.equal(E.checkStep('sqrt(3+2sqrt(2))', '1+sqrt(2)').valid, true);
    assert.equal(E.checkStep('sqrt(3-2sqrt(2))', '1-sqrt(2)').valid, false);
    const points = E.IntervalSet.points([E.parse('sqrt(2)'), E.parse(justAbove)]);
    assert.equal(points.pointList.length, 2);
    assert.ok(E.IntervalSet.interval(E.parse('sqrt(2)'), E.parse(justAbove), false, false).contains(E.parse('sqrt(2)+1/10^19')));
});

test('two substitution routes through a circle and a parabola keep exactly the same solutions', () => {
    const q = 'x^2+y^2=1 and y=x^2';
    const result = E.solveSystem2(q.replace(' and ', ';'));
    assert.equal(result.solutions.length, 2);
    const discard = result.steps.find((s) => s.text?.key === 'solve.systems.negativeSquare');
    const keep = result.steps.find((s) => s.text?.key === 'solve.systems.positiveSquare');
    assert.match(discard.text.ru, /отрицательным/);
    assert.match(discard.text.en, /negative/);
    assert.match(keep.text.ru, /оба знака/);
    assert.match(keep.text.en, /both signs/);
    assert.ok(result.check.every((c) => c.ok && c.items.every((i) => i.ok)));
    for (const steps of [
        '1) y^2+y=1\n1) y=(-1±sqrt(5))/2\n1) y=(sqrt(5)-1)/2\n\n2) x^2=(sqrt(5)-1)/2\n2) x=±sqrt((sqrt(5)-1)/2)',
        '1) x^4+x^2=1\n1) x^2=(sqrt(5)-1)/2\n1) x=±sqrt((sqrt(5)-1)/2)\n2) y=(sqrt(5)-1)/2',
        '1) y=(sqrt(5)-1)/2\n2) x=±sqrt(2)*sqrt(sqrt(5)-1)/2',
    ]) {
        const work = E.checkSolution(q + '\n' + steps);
        assert.equal(work.complete, true, steps);
        assert.ok(work.checks.every((c) => c.kind === 'correct'));
    }
    const one = E.checkSolution(q + '\n1) y=(sqrt(5)-1)/2\n\n2) x=sqrt((sqrt(5)-1)/2)');
    assert.equal(one.firstIssueLine, 4);
    const loss = one.checks.at(-1);
    assert.equal(loss.code, 'lost-pairs');
    assert.equal(loss.lostPairs.length, 1);
    assert.match(loss.feedback.ru, /знак \$x\$/);
    assert.match(loss.feedback.en, /sign of \$x\$/);
    assert.equal(E.checkStep(q, 'x=0 and y=1').valid, false);
});

test('each irrational case is checked independently, including blank lines and a missing branch', () => {
    const q = 'x^2=2 и y^2=2+x\n\nx=sqrt(2):\n  y^2=2+sqrt(2)\n  y=±sqrt(2+sqrt(2))';
    const missing = E.checkSolution(q);
    assert.equal(missing.kind, 'conditional');
    assert.equal(missing.firstIssueLine, 3);
    const both = q + '\n\nx=-sqrt(2):\n  y^2=2-sqrt(2)\n  y=±sqrt(2-sqrt(2))';
    assert.equal(E.checkSolution(both).complete, true);
    const wrong = E.checkSolution(both.replace('y=±sqrt(2-sqrt(2))', 'y=±sqrt(2+sqrt(2))'));
    assert.equal(wrong.firstIssueLine, 9);
    assert.equal(wrong.checks.at(-1).caseLine, 7);
    assert.equal(wrong.checks.at(-1).code, 'pairs-changed');
});

test('zero, negative and forbidden values do not create a spurious second coordinate', () => {
    for (const [q, n] of [
        ['x^2=2; y^2=x-2', 0],
        ['x^2=2; y^2=x-sqrt(2)', 1],
        ['x^2=2; y^2=x-sqrt(2)+1/10^32', 2],
        ['x^2=2; (x^2-2)y^2+y=1', 2],
        ['x^2=2; (x^2-2)y^2=1', 0],
        ['x^2=2; y^2=1/(x-sqrt(2))', 0],
        ['x^2=2; y^2=(x-sqrt(2))/(x-sqrt(2))', 2],
        ['x^2=2; y^2-4y=x-1', 4],
        ['x^2+y^2=6; xy=2', 4],
    ]) {
        const r = E.solveSystem2(q);
        assert.equal(r.kind, n ? 'solutions' : 'none', q);
        assert.equal(r.solutions.length, n, q);
        assert.equal(E.checkStep(q.replace(';', ' and'), r.answer.text.en).complete, true, q);
    }
    for (const q of ['x^2=2; (x-sqrt(2))*y^2=0', 'x^2=2; y=sqrt(1-sqrt(2))', 'x^2=2; y=1/(sqrt(6)-sqrt(2)*sqrt(3))']) {
        assert.equal(E.solveSystem2(q).kind, 'unsupported', q);
        assert.equal(E.checkStep(q.replace(';', ' and'), '(1,0)').valid, null, q);
    }
});

test('all three generator levels round-trip exact answers and detect a missing solution', () => {
    for (const level of [1, 2, 3])
        for (let seed = 0; seed < 40; seed++) {
            const task = E.generateTask('nested-system', { seed, level });
            const q = task.task.replace(';', ' and');
            const answers = task.answer.solutions.map((p) => '(' + p.join(', ') + ')');
            assert.equal(answers.length, level === 3 ? 4 : 2);
            assert.equal(E.checkStep(q, answers.join(', ')).complete, true, q);
            const missing = E.checkStep(q, answers.slice(1).join(', ')).checks[0];
            assert.equal(missing.code, 'lost-pairs', q);
            assert.equal(missing.lostPairs.length, 1, q);
        }
});

test('867 circle and parabola intersections match the minimum and endpoint of the distance function', () => {
    // For y=x² ≥ 0, squared distance to (0,h) is y+(y-h)². Its endpoint is h².
    // When h>0 the minimum is h-1/4, between the consecutive integers h-1 and h.
    // Each positive y gives two x values, and y=0 gives one.
    const counts = [0, 0, 0, 0, 0];
    for (let h = -8; h <= 8; h++)
        for (let r = 0; r <= 50; r++) {
            const n = h <= 0 ? (r < h * h ? 0 : r === h * h ? 1 : 2) : r < h ? 0 : r < h * h ? 4 : r === h * h ? 3 : 2;
            const q = 'x^2+(y-(' + h + '))^2=' + r + '; y=x^2';
            const res = E.solveSystem2(q, null, { steps: false });
            assert.equal(res.kind, n ? 'solutions' : 'none', q);
            assert.equal(res.solutions.length, n, q);
            const lang = r % 2 ? 'ru' : 'en';
            assert.equal(E.checkStep(q.replace(';', ' and'), res.answer.text[lang], { steps: false, lang }).complete, true, q);
            counts[n]++;
        }
    assert.deepEqual(counts, [227, 8, 470, 7, 155]);
});

test('equivalent fourth-root notation inside a coordinate does not split the tuple', () => {
    for (const y of ['sqrt(sqrt(2))', '2^(1/4)', 'root(2;4)', 'root(2, 4)', '∜2', '\\sqrt[4]{2}']) {
        const q = 'x^2=2 and y^2=x';
        for (const sep of [', ', '; ']) {
            const pair = '(sqrt(2)' + sep;
            const answer = pair + y + ')' + sep + pair + '-' + y + ')';
            assert.equal(E.checkStep(q, answer).complete, true, answer);
        }
    }
});
