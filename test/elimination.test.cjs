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
    for (const q of ['x^2+y^2=1; 2x^2+2y^2=2', 'x^2+y^2=1; x^2+x-y=0', 'sin(x)=y; x^2+y^2=1', 'x^2+y^2=1; y^2<1', 'x^2/(1/y)=y; y^2=1', 'x^2+y^2=1; x^2+z=1']) {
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

test('variable denominators survive cancellation, zero numerators and negative powers', () => {
    for (const [q, expected] of [
        ['x^2/x=y; x+y=0', []],
        ['x/x=y; x=0', []],
        ['y=0/x; x+y=1', ['1,0']],
        ['y=x; (x^2-1)/(x-1)=2', []],
        ['y=1/(x-1); x^2=1', ['-1,-1/2']],
        ['x^2/y=y; y^2=1', ['-1,-1', '-1,1', '1,-1', '1,1']],
        ['1/x+1/y=1; x+y=4', ['2,2']],
        ['x^2=2; y=x^2/x', ['-sqrt(2),-sqrt(2)', 'sqrt(2),sqrt(2)']],
        ['y=x^(-1); x=2y', ['-sqrt(2),-sqrt(2)/2', 'sqrt(2),sqrt(2)/2']],
        ['(x-2)^(-2)=y; x^2=4', ['-2,1/16']],
        ['x+y=1; x^2/x=y', ['1/2,1/2']],
        ['x=y; (x-y)/(x-y)=1', null],
    ]) {
        const r = E.solveSystem2(q);
        assert.equal(E.solveLinearSystem(q).kind, 'unsupported', q);
        if (expected === null) {
            assert.equal(r.kind, 'unsupported', q);
            continue;
        }
        assert.equal(r.kind, expected.length ? 'solutions' : 'none', q);
        assert.deepEqual(coords(r), expected, q);
        assert.ok(r.steps[0].title.en.includes('fractions'));
        assert.ok(r.steps[0].title.ru.includes('область'));
        assert.ok(
            r.check.every((c) => c.ok),
            q,
        );
        const answer = expected.length ? expected.map((p) => '(' + p + ')').join(' or ') : '∅';
        assert.equal(E.checkStep(q.replace(';', ' and'), answer).complete, true, q);
    }
    assert.equal(E.solveSystem2('x+y=2; xy!=0').kind, 'unsupported');
    assert.equal(E.solveSystem2('x+y=2; x^2>y').kind, 'unsupported');
    assert.equal(E.solveSystem2('x/(x-x)=1;y=0').kind, 'unsupported');
});

test('nonzero guards follow numbered edits and cases and explain missing and extraneous pairs', () => {
    const divided = E.checkSolution('x+y=1 and xy=0\n\n  2) y=0/x\n(1,0)');
    assert.equal(divided.firstIssueLine, 3);
    const loss = divided.checks[0];
    assert.equal(loss.code, 'lost-pairs');
    assert.equal(E.toText(loss.lostPairs[0].x), '0');
    assert.match(loss.feedback.en, /dividing/);
    assert.match(loss.feedback.ru, /делением/);
    const extra = E.checkStep('x+y=1 и y=0/x', '2) xy=0').checks[0];
    assert.equal(extra.code, 'extra-pairs');
    assert.equal(E.toText(extra.addedPairs[0].y), '1');
    assert.match(extra.feedback.ru, /ограничение/);
    assert.match(extra.feedback.en, /restriction/);
    for (const s of [
        'x+y=5 and xy=6\n2) y=6/x\n1) x+6/x=5\n1) x^2-5x+6=0\n1) x=2 or x=3\n\nx=2:\n  y=6/2\n  y=3\n\nx=3:\n  y=6/3\n  y=2',
        'x+y=1 и y=0/x\nx+y=1 и xy=0 и x!=0\n2) y=0\n1) x=1',
        'x+y=0 and x^2/x=y\nx+y=0 and x=y and x!=0\n∅',
        'x^2=1 and y=x/x\nx^2=1 and y=1 and x!=0\n1) x=±1',
        'x^2=1 and y=x/x\nx^2=1 and y=1 and x!=0\n(-1,1) or (1,1)',
    ])
        assert.equal(E.checkSolution(s).complete, true, s);
    assert.equal(E.checkStep('x+y=0 and x^2/x=y', 'x+y=0 and x=y').valid, false);
    assert.equal(E.checkStep('x+y=1 and y=0/x', 'x+y=1 and xy=0 and y!=0').valid, false);
});

test('every cancelled linear factor excludes just the pole among two constructed roots', () => {
    for (let a = -4; a <= 4; a++)
        for (let b = -4; b <= 4; b++) {
            if (a === b) continue;
            const eq = '(x-(' + a + '))(x-(' + b + '))=0';
            const q = eq + '; y=(x-(' + a + '))/(x-(' + a + '))';
            assert.deepEqual(coords(E.solveSystem2(q)), [b + ',1'], q);
            const step = E.checkStep(q.replace(';', ' and'), '2) y=1').checks[0];
            assert.equal(step.code, 'extra-pairs', q);
            assert.equal(E.toText(step.addedPairs[0].x), String(a));
        }
});

test('1,200 circle intersections agree with the independent distance criterion and both answer formats', () => {
    // Squaring |r1-r2| ≤ d ≤ r1+r2 yields (d²-A-B)² ≤ 4AB, with A=r1², B=r2².
    const squares = [1, 2, 4, 5, 9];
    let total = 0;
    for (let h = -3; h <= 3; h++)
        for (let k = -3; k <= 3; k++) {
            if (!h && !k) continue;
            for (const a of squares)
                for (const b of squares) {
                    const delta = 4 * a * b - (h * h + k * k - a - b) ** 2;
                    const n = delta < 0 ? 0 : delta === 0 ? 1 : 2;
                    const q = 'x^2+y^2=' + a + ';(x-(' + h + '))^2+(y-(' + k + '))^2=' + b;
                    const result = E.solveSystem2(q, null, { steps: false });
                    assert.equal(result.kind, n ? 'solutions' : 'none', q);
                    assert.equal(result.solutions.length, n, q);
                    assert.ok(
                        result.check.every((item) => item.ok),
                        q,
                    );
                    const lang = total++ % 2 === 0 ? 'en' : 'ru';
                    const answer = result.answer.text[lang];
                    assert.equal(E.checkStep(q.replace(';', ' and '), answer, { lang, steps: false }).complete, true, q + ' → ' + answer);
                }
        }
    assert.equal(total, 1200);
});
