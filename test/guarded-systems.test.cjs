// Systems with isolated square roots and absolute values. Check both directions
// of every transformation, including candidates left pending inside a case.
const { before, test } = require('node:test');
const assert = require('node:assert/strict');

let E;
before(async () => {
    E = await import('../src/index.js');
});

const circle = 'x^2+y^2=8 and y=|x|';
const squared = circle + '\n2) y^2=x^2';

test('squaring can introduce candidates, with a separate check for each removed pair', () => {
    const pending = E.checkSolution(squared + '\n1) x=±2\n2) y=±2');
    assert.equal(pending.kind, 'conditional');
    assert.equal(pending.valid, null);
    assert.equal(pending.complete, false);
    assert.equal(pending.firstIssueLine, 2);
    assert.equal(pending.checks[0].addedPairs.length, 2);
    const partial = squared + '\n(-2,2) or (2,2) or (-2,-2)';
    assert.equal(E.checkSolution(partial).kind, 'conditional');
    const done = E.checkSolution(partial + '\n(2,2) or (-2,2)');
    assert.deepEqual(
        done.checks.map((c) => c.code),
        ['squared', 'filtered', 'verified'],
    );
    assert.equal(done.complete, true);
    assert.equal(done.firstIssueLine, null);
    for (const answer of ['(2,2)', '2) y=-2', '∅']) {
        const bad = E.checkSolution(squared + '\n' + answer + '\n(-2,2) or (2,2)');
        assert.equal(bad.kind, 'incorrect', answer);
        assert.equal(bad.firstIssueLine, 3);
    }
});

test('an arbitrary enlargement or a wrong final sign is an error', () => {
    for (const answer of ['x=±2 and y=±2', '(2,2) or (-2,2) or (2,-2)', 'x^2=4 and y^2=x^2']) {
        const bad = E.checkStep(circle, answer);
        assert.equal(bad.kind, 'incorrect', answer);
        assert.equal(bad.checks[0].code, 'extra-pairs', answer);
        assert.match(bad.checks[0].feedback.en, /sign condition/);
        assert.match(bad.checks[0].feedback.ru, /знак/);
    }
    assert.equal(E.checkStep(circle, '2) x^2=y^2').kind, 'conditional');
    assert.equal(E.checkStep(circle, '2) y^2-x^2=0').kind, 'conditional');
});

test('a guard survives numbered edits and distinguishes strict signs from equality at zero', () => {
    const q = 'x^2=4 and y=-sqrt(x+2)';
    const line = 'x^2=4 and y^2=x+2 and y<=0';
    const done = E.checkSolution([q, line, '1) x=±2', '(-2,0) or (2,-2)']);
    assert.equal(done.complete, true);
    assert.ok(done.checks.every((c) => c.kind === 'correct'));
    const strict = E.checkStep(q, line.replace('<=', '<')).checks[0];
    assert.equal(strict.code, 'lost-pairs');
    assert.equal(strict.lostPairs.length, 1);
    assert.doesNotMatch(strict.feedback.en, /divid/);
    assert.equal(E.checkStep(q, line.replace('<=', '>=')).checks[0].code, 'pairs-changed');
    assert.equal(E.checkStep(q, 'x^2=4 and y^2=x+2 and 0>=y').kind, 'correct');
    assert.equal(E.checkStep(q, '2) y^2=x+2').checks[0].addedPairs.length, 1);
    assert.equal(E.checkStep(q, 'x^2=4 and y^2=x+2 and 1/y<0').valid, null);
});

test('a pending sign check belongs to its own indented case', () => {
    const start = 'x^2=4 and y=|x|\n\nx=2:\n  y=|x|\n  y^2=x^2';
    const rest = '\n\nx=-2:\n  y=|x|\n  y^2=x^2\n  y=|-2|\n  y=2';
    const missing = E.checkSolution(start + rest);
    assert.equal(missing.kind, 'conditional');
    assert.equal(missing.firstIssueLine, 5);
    assert.equal(missing.checks.find((c) => c.code === 'verified').caseLine, 7);
    assert.equal(E.checkSolution(start + '\n  y=2' + rest).complete, true);
    assert.equal(E.checkSolution(start + '\n  y=-2' + rest).firstIssueLine, 6);
    assert.equal(E.checkStep('x^2=2 and y=|x|', '(sqrt(2), sqrt(2)) or (-sqrt(2), |-sqrt(2)|)').complete, true);
});

test('irrational sums and differences split into cases over the certified pairs', () => {
    const q = 'x^2+y^2=6 and xy=2\n1) (x+y)^2=10\n1) x+y=±sqrt(10)\n2) (x-y)^2=2\n2) x-y=±sqrt(2)';
    const half = q + '\n\nx+y=sqrt(10):\n  x-y=±sqrt(2)';
    assert.equal(E.checkSolution(half).checks.at(-2).code, 'missing-cases');
    const full = half + '\n\nx+y=-sqrt(10):\n  x-y=±sqrt(2)';
    assert.equal(E.checkSolution(full).kind, 'correct');
    assert.equal(E.checkSolution(full.replace('-sqrt(10):', 'sqrt(11):')).checks.at(-2).code, 'empty-case');
    const lost = E.checkSolution(half + '\n\nx+y=-sqrt(10):\n  x-y=sqrt(2)');
    assert.equal(lost.firstIssueLine, 11);
    assert.equal(lost.checks.at(-1).lostPairs.length, 1);
    assert.equal(E.checkStep(q.split('\n')[0], 'x+y=sqrt(10)').complete, null);
});

test('root notation on either side, multiple guards and unsupported forms', () => {
    for (const relation of ['sqrt(x+2)=y', 'y=(x+2)^(1/2)', 'root(x+2, 2)=y']) {
        const q = 'x^2=4 and ' + relation;
        assert.equal(E.checkStep(q, '(-2,0) or (2,2)').complete, true, q);
        assert.equal(E.checkStep(q, '(2,-2) or (-2,0)').valid, false, q);
    }
    for (const [q, answer] of [
        ['x^2=2 and y=1+sqrt(x)', '(sqrt(2),1+sqrt(sqrt(2)))'],
        ['x=|y| and y=|x-2|', '(1,1)'],
        ['x=sqrt(y+2) and y=sqrt(x+2)', '(2,2)'],
        ['x^2=4 and y=-|x-2|', '(-2,-4) or (2,0)'],
        ['x^2+y^2=1 and sqrt(x)=y', '((sqrt(5)-1)/2,sqrt((sqrt(5)-1)/2))'],
        ['x^2=4 and y=sqrt(x-3)', '∅'],
    ])
        assert.equal(E.checkStep(q, answer).complete, true, q);
    for (const q of ['x^2=2; y=sqrt(1/(x+1))', 'x^2=2; y=abs(x/x)']) {
        assert.equal(E.solveSystem2(q).kind, 'unsupported', q);
        assert.equal(E.checkStep(q.replace(';', ' and'), '(1,1)').valid, null, q);
    }
});

test('square-root branches agree with an independent count including zero and empty domains', () => {
    for (let a = 0; a <= 8; a++)
        for (let c = -8; c <= 8; c++)
            for (const sign of ['', '-']) {
                const xs = [...new Set([-a, a])].filter((x) => x + c >= 0);
                const q = 'x^2=' + a * a + '; y=' + sign + 'sqrt(x+(' + c + '))';
                const r = E.solveSystem2(q, null, { steps: false });
                assert.equal(r.kind, xs.length ? 'solutions' : 'none', q);
                assert.equal(r.solutions.length, xs.length, q);
                const pairs = xs.map((x) => '(' + x + ',' + sign + 'sqrt(' + (x + c) + '))');
                assert.equal(E.checkStep(q.replace(';', ' and'), pairs.join(' or ') || '∅', { steps: false }).complete, true, q);
            }
});

test('all three practice levels agree with the constructed answers and accept the solver output', () => {
    for (const level of [1, 2, 3])
        for (let seed = 0; seed < 80; seed++) {
            const task = E.generateTask('radical-system', { level, seed });
            const expected = task.answer.solutions.map((p) => '(' + p.join(', ') + ')').join(' or ');
            const q = task.task.replace(';', ' and');
            const r = E.solveSystem2(task.task, null, { steps: false });
            assert.equal(r.kind, 'solutions', q);
            assert.equal(r.solutions.length, task.answer.solutions.length, q);
            assert.equal(E.checkStep(q, expected, { steps: false }).complete, true, q);
            const lang = seed % 2 ? 'ru' : 'en';
            assert.equal(E.checkStep(q, r.answer.text[lang], { steps: false, lang }).complete, true, q);
        }
});
