// Independent solution counts, signs, domains and step grading after repeated squaring.
const { before, test } = require('node:test');
const assert = require('node:assert/strict');

let E;
before(async () => {
    E = await import('../src/index.js');
});

function solved(task, count) {
    const r = E.solveSystem2(task);
    assert.equal(r.kind, count ? 'solutions' : 'none', task);
    assert.equal(r.solutions.length, count, task);
    assert.ok(
        r.check.every((s) => s.ok),
        task,
    );
    for (const lang of ['ru', 'en']) {
        const q = task.replace(';', lang === 'ru' ? ' и' : ' and');
        const checked = E.checkStep(q, r.answer.text[lang], { lang });
        assert.equal(checked.complete, true, task + ' → ' + r.answer.text[lang]);
    }
    return r;
}

test('the original root domain survives linearisation, cancellation and powers', () => {
    for (const expr of ['sqrt(x)^2', 'sqrt(x)*sqrt(x)', 'sqrt(x)-sqrt(x)+1', '0*sqrt(x)', '(x^(1/2))^2', 'root(x, 2)-sqrt(x)']) {
        const q = 'x=-1; y=' + expr;
        assert.equal(E.solveLinearSystem(q).kind, 'unsupported', q);
        solved(q, 0);
        solved('x^2=1; y=' + expr, 1);
    }
    assert.equal(E.checkStep('x^2=1 and y=sqrt(x)^2', '2) y=x').kind, 'incorrect');
    solved('sqrt(x)*sqrt(y)=2; x+y=-5', 0);
    solved('sqrt(x*y)=2; x+y=-5', 2);
    for (const q of ['x^2=4; y=sqrt(1/x)+1', 'x^2=1; y=1/(sqrt(x)-1)', 'x^2=4; y=2abs(x/x)', 'x^2=1; y=sqrt(x)+sqrt(x+1)+sqrt(x+2)']) {
        assert.equal(E.solveSystem2(q).kind, 'unsupported', q);
        assert.equal(E.checkStep(q.replace(';', ' and'), '(1,1)').valid, null, q);
    }
});

test('two successive squarings keep the original solution set until the last candidate is removed', () => {
    const q = 'sqrt(x)+sqrt(y)=1 and x+y=5\n1) sqrt(x)=1-sqrt(y)\n1) x=(1-sqrt(y))^2\n1) 2sqrt(y)=1+y-x\n1) 4y=(1+y-x)^2';
    const pending = E.checkSolution(q);
    assert.equal(pending.kind, 'conditional');
    assert.equal(pending.firstIssueLine, 3);
    assert.deepEqual(
        pending.checks.filter((c) => c.code === 'squared').map((c) => [c.line, c.addedPairs.length]),
        [
            [3, 1],
            [5, 1],
        ],
    );
    const partial = q + '\n(1,4)';
    assert.equal(E.checkSolution(partial).checks.at(-1).code, 'filtered');
    const done = E.checkSolution(partial + '\n∅');
    assert.equal(done.checks.at(-1).code, 'verified');
    assert.equal(done.complete, true);
    const guarded = E.checkStep('sqrt(x)+sqrt(y)=1 and x+y=5', 'x=(1-sqrt(y))^2 and x+y=5 and 1-sqrt(y)>=0');
    assert.equal(guarded.kind, 'correct');
    const signs = 'sqrt(x)-sqrt(y)=1 and x+y=13\n1) sqrt(x)=1+sqrt(y)\n1) x=1+2sqrt(y)+y\n1) 2sqrt(y)=x-y-1\n1) 4y=(x-y-1)^2';
    assert.equal(E.checkSolution(signs + '\n(9,4)').complete, true);
    const wrong = E.checkSolution(signs + '\n(4,9)\n(9,4)');
    assert.equal(wrong.firstIssueLine, 6);
    assert.equal(wrong.kind, 'incorrect');
});

test('a negative coefficient, a scaled square and equality at the boundary', () => {
    const q = 'x^2=4 and y=5-2sqrt(x+2)';
    const first = q + '\n2) 2sqrt(x+2)=5-y';
    for (const next of ['2) x+2=(5-y)^2/4', '2) (5-y)^2=4x+8']) {
        const pending = E.checkSolution(first + '\n' + next);
        assert.equal(pending.kind, 'conditional', next);
        assert.equal(pending.checks[1].addedPairs.length, 1);
        assert.equal(E.checkSolution(first + '\n' + next + '\n(-2,5) or (2,1)').complete, true);
    }
    const full = 'x^2=4 and (5-y)^2=4(x+2) and y<=5';
    assert.equal(E.checkStep(q, full).valid, true);
    assert.equal(E.checkStep(q, full.replace('<=', '<')).checks[0].code, 'lost-pairs');
    assert.equal(E.checkStep(q, full.replace('<=', '>=')).checks[0].code, 'pairs-changed');
    assert.equal(E.checkStep(q, '(-2,5) or (2,1) or (2,9)').kind, 'incorrect');
});

test('a zero coefficient cannot be divided away and does not remove the root domain', () => {
    const q = 'x*sqrt(y)=x and x+y=3';
    const bad = E.checkStep(q, '1) sqrt(y)=1').checks[0];
    assert.equal(bad.code, 'lost-pairs');
    assert.equal(bad.lostPairs.length, 1);
    assert.match(bad.feedback.en, /before dividing/);
    assert.match(bad.feedback.ru, /перед делением/i);
    assert.equal(E.checkSolution(q + '\n1) x=0 or sqrt(y)=1\n1) x=0 or y=1\n(0,3) or (2,1)').complete, true);
    solved('x*sqrt(y)=x; x+y=-3', 1);
    solved('x*sqrt(y)=0; y=-1', 0);
    solved('x*sqrt(y)=2; x^2=4', 1);
    solved('x^2=4; y=2sqrt(x+2)+3sqrt(x+7)', 2);
});

test('eliminating repeated roots works in both variable orders, including impossible magnitudes', () => {
    for (const [q, n] of [
        ['sqrt(x)+sqrt(y)=5; sqrt(y)-sqrt(x)=-1', 1],
        ['2sqrt(x)+sqrt(y)=8; sqrt(x)-3sqrt(y)=-3', 1],
        ['sqrt(x)+sqrt(y)=2; sqrt(x)-sqrt(y)=6', 0],
        ['|x|+|y|=5; |y|-|x|=-1', 4],
        ['|x|+|y|=2; |y|-|x|=-2', 2],
        ['|x|+|y|=2; |y|-|x|=4', 0],
        ['|x|+sqrt(y)=5; sqrt(y)-|x|=1', 2],
        ['x=sqrt(y)+1; y=sqrt(x)+1', 1],
        ['sqrt(x)=sqrt(y); x+y=-2', 0],
    ])
        solved(q, n);
    assert.equal(E.checkStep('sqrt(x)=sqrt(y) and x+y=-2', '1) x=y').kind, 'conditional');
    assert.equal(E.checkStep('sqrt(x)=sqrt(y) and x+y=-2', 'x=y and x+y=-2 and y>=0').valid, true);
});

test('eight intersections require all four signs for both orders of the coordinates', () => {
    const q = 'x^2+y^2=25 and |x|+|y|=7';
    const tuples = ['(3,4)', '(3,-4)', '(-3,4)', '(-3,-4)', '(4,3)', '(4,-3)', '(-4,3)', '(-4,-3)'];
    assert.equal(E.checkStep(q, tuples.join(' or ')).complete, true);
    for (const missed of tuples) {
        const r = E.checkStep(q, tuples.filter((t) => t !== missed).join(', ')).checks[0];
        assert.equal(r.code, 'lost-pairs', missed);
        assert.equal(r.lostPairs.length, 1);
        assert.equal('(' + E.toText(r.lostPairs[0].x) + ',' + E.toText(r.lostPairs[0].y) + ')', missed);
    }
    assert.equal(E.checkStep(q, '2) x^2+y^2+2|xy|=49').valid, true);
    assert.equal(E.checkStep(q, '2) xy=12').valid, false);
});

test('1950 cases agree with independent counts from the sum and difference identities', () => {
    // For u,v >= 0 and u+v=a, u²+v²=b, (u-v)²=2b-a².
    // If the difference is specified, u+v has only its nonnegative sign.
    // For u=|x| and v=|y|, each nonzero magnitude has two sign choices.
    for (let a = -3; a <= 9; a++)
        for (let b = -1; b <= 48; b++) {
            const d = 2 * b - a * a;
            const sum = a < 0 || b > a * a || d < 0 ? 0 : !d ? 1 : 2;
            const absolute = !sum ? 0 : !a ? 1 : !d || b === a * a ? 4 : 8;
            for (const [q, n] of [
                ['sqrt(x)+sqrt(y)=' + a + '; x+y=' + b, sum],
                ['sqrt(x)-sqrt(y)=' + a + '; x+y=' + b, b < a * a ? 0 : 1],
                ['|x|+|y|=' + a + '; x^2+y^2=' + b, absolute],
            ]) {
                const r = E.solveSystem2(q, null, { steps: false });
                assert.equal(r.kind, n ? 'solutions' : 'none', q);
                assert.equal(r.solutions.length, n, q);
                assert.equal(E.checkStep(q.replace(';', ' and'), r.answer.text.en, { steps: false }).complete, true, q);
            }
        }
});

test('all six practice topics grade the constructed and solver answers', () => {
    for (const kind of ['combined-root-system', 'absolute-system'])
        for (const level of [1, 2, 3])
            for (let seed = 0; seed < 60; seed++) {
                const t = E.generateTask(kind, { level, seed });
                const r = E.solveSystem2(t.task, null, { steps: false });
                const q = t.task.replace(';', ' and');
                const expected = t.answer.solutions.map((p) => '(' + p.join(', ') + ')').join(' or ');
                assert.equal(r.kind, 'solutions', q);
                assert.equal(r.solutions.length, t.answer.solutions.length, q);
                assert.equal(E.checkStep(q, expected, { steps: false }).complete, true, q);
                const lang = seed % 2 ? 'en' : 'ru';
                assert.equal(E.checkStep(q, r.answer.text[lang], { steps: false, lang }).complete, true, q);
            }
});
