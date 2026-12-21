// Cross-check the explanations, the exact pair solver and the student's work against known intersections.
const { test, before } = require('node:test');
const assert = require('node:assert/strict');

let E;
before(async () => {
    E = await import('../src/index.js');
});

const coords = (r) => r.solutions.map((s) => r.vars.map((v) => E.toText(s[v])).join(','));

test('two quadratics show elimination from the originals, exact roots and checks in both languages', () => {
    const q = 'x^2+y^2=25; x^2-y^2=7';
    const r = E.solveSystem2(q);
    assert.equal(r.kind, 'solutions');
    assert.deepEqual(coords(r), ['-4,-3', '-4,3', '4,-3', '4,3']);
    assert.equal(r.check.length, 4);
    assert.ok(r.check.every((c) => c.ok && c.items.length === 2 && c.items.every((item) => item.ok)));
    assert.match(r.steps[0].title.en, /Eliminate/);
    assert.match(r.steps[0].title.ru, /Исключаем/);
    assert.match(E.inLanguage(r.steps[0].tex, 'en'), /\(1\)\+\(2\).*32/);
    assert.match(E.inLanguage(r.steps[2].tex, 'ru'), /\(1\)-\(2\).*18/);
    assert.ok(r.steps[1].sub.length && r.steps[3].sub.length);
    const quiet = E.solveSystem2(q, ['y', 'x'], { steps: false });
    assert.deepEqual(quiet.steps, []);
    assert.deepEqual(coords(quiet), ['-3,-4', '-3,4', '3,-4', '3,4']);
});

test('a zero leading coefficient keeps its whole branch, and invalid cross-pairs have witnesses', () => {
    const r = E.solveSystem2('xy=0; x^2+y^2=9');
    assert.deepEqual(coords(r), ['-3,0', '0,-3', '0,3', '3,0']);
    const match = r.steps.find((s) => s.title.key === 'solve.systems.match');
    assert.equal(match.sub.length, 5);
    assert.ok(match.sub.every((s) => E.inLanguage(s.tex, 'en').includes('\\ne ')));
    assert.deepEqual(coords(E.solveSystem2('x^2=xy; y^2=1')), ['-1,-1', '0,-1', '0,1', '1,1']);
    assert.equal(E.solveSystem2('xy=1; x^2=0').kind, 'none');
});

test('conics, tangency, a repeated factor, exact radicals and no intersection', () => {
    for (const [q, expected] of [
        ['y=x^2; x^2+y^2=2', ['-1,1', '1,1']],
        ['x^2+y^2=5; xy=2', ['-2,-1', '-1,-2', '1,2', '2,1']],
        ['x^2+y^2=2; xy=1', ['-1,-1', '1,1']],
        ['x^2+y^2=9; (x-6)^2+y^2=9', ['3,0']],
        ['x^2+y^2=25; (x-6)^2+y^2=25', ['3,-4', '3,4']],
        ['u^2+v^2=2; u^2+v^2+u-v=2', ['-1,-1', '1,1']],
        ['x^2=1/4; y^2=2', ['-1/2,-sqrt(2)', '-1/2,sqrt(2)', '1/2,-sqrt(2)', '1/2,sqrt(2)']],
        ['x^2+y^2=4; (x-6)^2+y^2=4', []],
        ['x^2+y^2=1; x^2+y^2=2', []],
    ]) {
        const r = E.solveSystem2(q);
        assert.equal(r.kind, expected.length ? 'solutions' : 'none', q);
        assert.deepEqual(coords(r), expected, q);
        assert.ok(r.steps.at(-1).final);
        const answer = expected.length ? expected.map((p) => '(' + p + ')').join(' or ') : '∅';
        assert.equal(E.checkStep(q.replace(';', ' and'), answer).complete, true, q);
    }
});

test('unsupported elimination does not certify a partial answer or erase an original domain restriction', () => {
    for (const q of ['x^2+y^2=1; 2x^2+2y^2=2', 'x^2+y^2=1; x^2-y=0', 'sin(x)=y; x^2+y^2=1', 'x^2+y^2=1; y^2<1', 'x^2/y=y; y^2=1', 'x^2+y^2=1; x^2+z=1']) {
        const r = E.solveSystem2(q, ['x', 'y']);
        assert.equal(r.kind, 'unsupported', q);
        assert.ok(r.reason.en && r.reason.ru);
    }
});

test('generated systems at all three levels match their construction and diagnose an omitted point', () => {
    for (let level = 1; level <= 3; level++) {
        for (let seed = 1; seed <= 40; seed++) {
            const t = E.generateTask('quadratic-system', { seed, level });
            const q = t.task.replace(';', ' and');
            const expected = t.answer.solutions.map((p) => p.join(',')).sort();
            const actual = E.solveSystem2(t.task, null, { steps: false });
            assert.equal(actual.kind, 'solutions', q);
            assert.deepEqual(coords(actual).sort(), expected, q);
            const pairs = expected.map((p) => '(' + p + ')');
            assert.equal(E.checkStep(q, pairs.join(' or ')).complete, true, q);
            const missing = E.checkStep(q, pairs.slice(1).join(' or ')).checks[0];
            assert.equal(missing.code, 'lost-pairs', q);
            assert.equal(missing.lostPairs.length, 1);
        }
    }
});
