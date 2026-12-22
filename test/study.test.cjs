// Exact studies and student claims, including holes, corners and lost endpoints.
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
let E;
before(async () => {
    E = await import('../src/index.js');
});

function same(set, expected) {
    const target = E.parseIntervalSet(expected);
    assert.ok(set.minus(target).isEmpty() && target.minus(set).isEmpty(), set.toText('ru') + ' vs ' + expected);
}

test('a cubic has an exact slope chart, images, range and localized substeps', () => {
    const r = E.studyFunction('x^3-6x');
    assert.equal(r.kind, 'study');
    same(r.stationary, '{-sqrt(2);sqrt(2)}');
    same(r.increasing, '(-inf;-sqrt(2)) U (sqrt(2);inf)');
    same(r.decreasing, '(-sqrt(2);sqrt(2))');
    same(r.minima, '{sqrt(2)}');
    same(r.maxima, '{-sqrt(2)}');
    same(r.signs.zero, '{-sqrt(6);0;sqrt(6)}');
    same(r.inflections, '{0}');
    same(r.range, 'R');
    assert.deepEqual(
        r.pieces.map((p) => p.slope),
        [1, -1, 1],
    );
    same(r.pieces[1].image, '(-4sqrt(2);4sqrt(2))');
    assert.ok(r.steps.find((s) => s.rule === 'study-slopeSigns').sub.length > 1);
    for (const lang of ['en', 'ru']) {
        const local = E.localize(r, lang);
        assert.match(local.steps[0].title, lang === 'en' ? /domain/ : /область/);
        assert.ok(local.steps.at(-1).final);
        assert.equal(local.steps.at(-1).tex, local.answer.tex);
        assert.equal(E.checkStep('study(x^3-6x)', "f'=3x^2-6", { lang }).valid, true);
    }
    assert.deepEqual(E.studyFunction('x^2', 'x', { steps: false }).steps, []);
});

test('horizontal tangents, strict extrema and inflections are independent', () => {
    const cubic = E.studyFunction('x^3');
    same(cubic.increasing, 'R');
    same(cubic.derivativeSigns.positive, 'x!=0');
    same(cubic.minima, '∅');
    same(cubic.inflections, '{0}');
    same(E.studyFunction('x^4').inflections, '∅');
    const corner = E.studyFunction('x*abs(x)');
    same(corner.slopeDomain, 'R');
    same(corner.inflections, '{0}');
    same(corner.secondSigns.negative, 'x<0');
    same(corner.secondSigns.positive, 'x>0');
    same(E.studyFunction('1/x').inflections, '∅');
    const line = E.studyFunction('3');
    same(line.stationary, 'R');
    same(line.constant, 'R');
    same(line.range, '{3}');
    same(line.increasing, '∅');
});

test('pole after reduction, a removable hole and a missing level need separate decisions', () => {
    const r = E.studyFunction('(x^2-1)/(x^2-3x+2)');
    same(r.holes, '{1}');
    same(r.poles, '{2}');
    same(r.range, '(-inf;-2) U (-2;1) U (1;inf)');
    assert.equal(E.toText(r.asymptote), '1');
    const repeated = E.studyFunction('(x^3-x^2)/(x-1)');
    same(repeated.increasing, '(0;1) U (1;inf)');
    same(repeated.range, '[0;inf)');
    same(E.studyFunction('1/(1/x)').holes, '{0}');
    same(E.studyFunction('(x-1)^3/(x-1)').range, '(0;inf)');
    const slant = E.studyFunction('x+4/x');
    same(slant.range, '(-inf;-4] U [4;inf)');
    assert.equal(E.toText(slant.asymptote), 'x');
    same(slant.secondSigns.positive, 'x>0');
});

test('radical endpoints, an isolated point, sign after squaring and an open limiting height', () => {
    const r = E.studyFunction('x+sqrt(1-x^2)');
    same(r.signs.zero, '{-sqrt(2)/2}');
    same(r.maxima, '{sqrt(2)/2}');
    same(r.range, '[-1;sqrt(2)]');
    same(r.slopeDomain, '(-1;1)');
    same(r.secondSigns.negative, '(-1;1)');
    const d = E.studyFunction('sqrt(x^2+1)-x');
    same(d.range, '(0;inf)');
    same(d.secondSigns.positive, 'R');
    same(d.signs.positive, 'R');
    same(E.studyFunction('sqrt(-x^2)').range, '{0}');
    const dual = E.studyFunction('sqrt(x)+sqrt(4-x)');
    same(dual.range, '[2;2sqrt(2)]');
    assert.equal(dual.secondSigns, null);
    assert.equal(E.checkStep('study(sqrt(x)+sqrt(4-x))', 'inflections=∅').kind, 'unsupported');
});

test('flat images include their height, with no strict minimum on the plateau', () => {
    const r = E.studyFunction('|x+1|+|x-1|');
    same(r.constant, '(-1;1)');
    same(r.minima, '∅');
    same(r.slopeDomain, '(-inf;-1) U (-1;1) U (1;inf)');
    same(r.range, '[2;inf)');
    same(r.rootCounts.find((p) => p.count === Infinity).set, '{2}');
    same(r.rootCounts.find((p) => p.count === 0).set, 'x<2');
    same(E.studyFunction('abs(x^2)').slopeDomain, 'R');
    same(E.studyFunction('abs(x^2-4)').maxima, '{0}');
});

test('extrema no longer need a fixed sampling distance on supported graphs', () => {
    const pair = E.extremePoints('x^3-3x/10^20');
    assert.equal(E.toText(pair.max[0].x), '-1/10000000000');
    assert.equal(E.toText(pair.min[0].x), '1/10000000000');
    assert.equal(E.toText(E.extremePoints('abs(x-2)').min[0].x), '2');
    assert.equal(E.extremePoints('(x-1)^3/(x-1)').min.length, 0);
    assert.equal(E.extremeOnSegment('1/(3x-1)', 'x', 0, 1).kind, 'unsupported');
    assert.equal(E.extremeOnSegment('(x^3-x^2)/(x-1)', 'x', 0, 3).kind, 'unsupported');
    const small = E.extremeOnSegment('x/10^20', 'x', 0, 1, { kind: 'max' });
    assert.equal(E.toText(small.at), '1');
    assert.equal(E.toText(E.extremeOnSegment('abs(3x-1)', 'x', 0, 1, { kind: 'min' }).at), '1/3');
});

test('a case cannot certify a global claim, and later work keeps its original physical line', () => {
    const source = [
        '',
        '  исследовать(abs(x);x)',
        '  D(f)=R',
        '',
        '  x<0:',
        '      f(x)=x',
        '      f′=-1',
        '',
        '  x>0:',
        '      f(x)=x',
        '      f′=1',
        '  возрастает: x>0',
        '  убывает: x<0',
        '  минимум=0',
        '  максимум=∅',
        '  E(f)=[0;inf)',
    ].join('\r\n');
    const bad = E.checkSolution(source, { lang: 'ru' });
    assert.equal(bad.firstIssueLine, 6);
    assert.equal(bad.checks[2].caseLine, 5);
    assert.equal(bad.checks.at(-1).line, 16);
    assert.equal(bad.checks.at(-1).kind, 'correct');
    const good = source.replace('f(x)=x', 'f(x)=-x');
    assert.equal(E.checkSolution(good).complete, true);
    assert.equal(E.checkSolution(good.replace('  D(f)=R', '').replace('  x<0:', '  x<0:\n      D(f)=x<0')).complete, false);
    assert.equal(E.checkSolution('study(x^2)\nx<0:\n  f(1)=1').firstIssueLine, 3);
});

test('claims keep exclusions and report exact missing and extra sets, even for tiny offsets', () => {
    const claim = E.checkStep('study(x^3-3x)', 'max=1');
    same(claim.checks[0].lost, '{-1}');
    same(claim.checks[0].added, '{1}');
    assert.equal(E.checkStep('study(x^2)', 'min=1/10^25').kind, 'incorrect');
    assert.equal(E.checkStep('study(x^2)', "f'=0").kind, 'incorrect');
    assert.equal(E.checkStep('study(x^2)', "f'=2x+1/10^25").kind, 'incorrect');
    assert.equal(E.checkStep('study(x^2)', "f'=2x(x-1)/(x-1)").kind, 'incorrect');
    assert.equal(E.checkStep('study((x^2-1)/(x-1))', "f'(1)=1").kind, 'incorrect');
    assert.equal(E.checkStep('study(1/x)', 'asymptote: y=1/10^25').kind, 'incorrect');
    const query = E.checkSolution("study(x^2)\nf'(x)=0");
    assert.equal(query.complete, false);
    assert.match(query.hint.en, /next line/);
    const branch = E.checkSolution("study(x^3-3x)\nf'(x)=0\nx^2=1\nx=1\nx=1 or x=-1");
    assert.equal(branch.firstIssueLine, 4);
    assert.equal(branch.checks.at(-1).kind, 'correct');
});

test('unsupported or invalid studies never silently become sample-based verdicts', () => {
    for (const s of ['sin(x^2)', 'x+y', '1/(x-x)', 'x^(2/3)', 'sqrt(-x^2-1)']) {
        assert.equal(E.studyFunction(s).kind, 'unsupported', s);
        assert.equal(E.checkStep('study(' + s + ')', 'D(f)=R').kind, 'unsupported', s);
    }
    assert.equal(E.studyFunction('x+').kind, 'invalid');
    assert.equal(E.studyFunction('x=0').kind, 'invalid');
    assert.equal(E.checkStep('study(x^2)', 'D(f) = [').kind, 'invalid');
    assert.equal(E.checkStep('study(x^2)', 'f(t)=t^2').complete, null);
});

test('every study generator matches independent keys and both localized summaries round trip', () => {
    for (const family of E.TASK_KINDS.filter((k) => k.startsWith('study-')))
        for (const level of [1, 2, 3]) {
            const tasks = E.generateSet(family, { seed: 801, level, count: 12 });
            assert.equal(tasks.length, 12);
            for (const t of tasks) {
                const r = E.studyFunction(t.task, 'x', { steps: false });
                assert.ok(r.ok, t.task);
                for (const [name, raw] of Object.entries(t.answer)) same(r[name], raw);
                for (const lang of ['en', 'ru']) {
                    const text = E.localize(r.answer.text, lang);
                    const input = 'study(' + t.task + ', x)\n' + text;
                    const check = E.checkSolution(input, { lang, steps: false });
                    assert.equal(check.complete, true, input);
                    assert.equal(check.steps.length, 0);
                    const changed = E.checkSolution(input + '\nE(f) = ∅', { lang });
                    assert.equal(changed.firstIssueLine, input.split('\n').length + 1);
                    assert.equal(changed.kind, 'incorrect');
                }
            }
        }
});
