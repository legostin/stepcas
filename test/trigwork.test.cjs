// Periods and offsets are rational multiples of pi. Check whole families, not sampled indices.
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
let E;
before(async () => {
    E = await import('../src/index.js');
});

test('integer indices can move, reverse direction, split into residues and alternate by parity', () => {
    const examples = [
        ['sin(x)=0', 'x=πk', 'x=pi+2pi*j or x=2pi*j, j∈ℤ', 'x=-pi*(m+3)'],
        ['sin(x)=1/2', 'sin(x)=sin(pi/6)', 'x=pi/6+2pi*k or x=5pi/6+2pi*k', 'x=(-1)^n*pi/6+pi*n, n in Z'],
        ['cos(2x)=0', '2x=pi/2+pi*n', 'x=pi/4+pi*j/2, j \\in \\mathbb{Z}'],
        ['cos(2x-pi/3)=1/2', '2x-pi/3=±pi/3+2pi*k', 'x=pi*k or x=pi/3+pi*k'],
        ['sin(5x)=sin(2x)', 'x=2pi*k/3 or x=pi/7+2pi*k/7'],
        ['sin(x)cos(x)=0', 'sin(x)=0; cos(x)=0', 'x=pi*k/2'],
        ['cos(x)=sqrt(2)/2', 'cos(x)=sin(pi/4)', 'x=±pi/4+2pi*k'],
        ['tan(x)=2-sqrt(3)', 'x=pi/12+pi*k'],
        ['sin(x)=0', 'sin(2x)=0 and sin(x)=0', 'x=pi*k'],
    ];
    for (const work of examples) {
        const result = E.checkSolution(work);
        assert.equal(result.complete, true, work.join('\n'));
        assert.ok(result.checks.every((c) => c.kind === 'correct'));
    }
    assert.equal(E.checkSolution(['cos(2x)=0', '2x=pi/2+pi*n']).complete, false);
});

test('incorrect families include exact witnesses in units of pi', () => {
    for (const [q, answer, code] of [
        ['sin(x)=0', 'x=2pi*k', 'lost-series'],
        ['sin(x)=0', 'x=pi*k/2', 'extra-series'],
        ['sin(x)=1/2', 'x=(-1)^(k+1)*pi/6+pi*k', 'changed-series'],
        ['sin(x)=0', 'x=0', 'finite-answer'],
        ['x^2=4', 'sin(x)=0', 'infinite-answer'],
        ['sin(x)=2', 'x=0', 'extra-solutions'],
        ['cos(x)=0', 't=tan(x)', 'substitution-domain'],
        ['tan(x)cos(x)=0', 'sin(x)cos(x)=0', 'extra-series'],
        ['sin(2x)/sin(x)=0', 'sin(2x)=0', 'extra-series'],
    ]) {
        const r = E.checkStep(q, answer);
        assert.equal(r.kind, 'incorrect', q + ' → ' + answer);
        assert.equal(r.checks[0].code, code);
    }
    const lost = E.checkStep('sin(x)=1/2', 'x=pi/6+2pi*k').checks[0];
    assert.equal(lost.lostSeries.length, 1);
    assert.equal(lost.addedSeries.length, 0);
    assert.equal(lost.lostSeries[0].base.toString(), '5/6');
    assert.equal(lost.lostSeries[0].period.toString(), '2');
    assert.match(lost.feedback.in('ru'), /Пропущена серия/);
    assert.match(lost.feedback.in('en'), /family is missing/);
});

test('multiple roots, forbidden angles and the missing half-angle point are handled separately', () => {
    for (const [q, a] of [
        ['(1+cos(x))/sin(x)=0', '∅'],
        ['sin(2x)/sin(x)=0', 'x=pi/2+pi*k'],
        ['(1+cos(x))^4=0', 'x=pi+2pi*k'],
        ['sin(x)^4=0', 'x=pi*k'],
        ['(sin(x)^2+1)cos(x)=0', 'x=pi/2+pi*k'],
        ['sin(x)^2+cos(x)^2=2', '∅'],
        ['sin(x)^2=1/4', 'x=±pi/6+pi*k'],
        ['sin(3x)=2sin(x)', 'x=pi*k or x=±pi/6+pi*k'],
        ['cos(3x)=-2cos(x)', 'x=pi/2+pi*k or x=±pi/3+pi*k'],
    ])
        assert.equal(E.checkSolution([q, a]).complete, true, q);
});

test('a substitution and separate cases preserve every family across blank lines and both languages', () => {
    for (const [lang, word, or] of [
        ['en', 'let', 'or'],
        ['ru', 'пусть', 'или'],
    ]) {
        const work = [
            '2sin(x)^2-sin(x)-1=0',
            word + ' t=sin(x)',
            '2t^2-t-1=0',
            't=1 ' + or + ' t=-1/2',
            '',
            't=1:',
            '  x=pi/2+2pi*k',
            '',
            't=-1/2:',
            '\tx=(-1)^k*(-pi/6)+pi*k',
        ];
        const result = E.checkSolution(work.join('\r\n'), { lang });
        assert.equal(result.complete, true);
        assert.equal(result.checks[1].code, 'substituted');
        assert.equal(result.checks.at(-1).caseLine, 9);
        assert.equal(E.checkSolution(work.slice(0, 7), { lang }).kind, 'conditional');
        work[9] = '  x=-pi/6+2pi*k';
        const wrong = E.checkSolution(work, { lang });
        assert.equal(wrong.firstIssueLine, 10);
        assert.equal(wrong.checks.at(-1).code, 'lost-series');
    }
    const q = ['sin(2x)=cos(x)', 'cos(x)=0 or sin(x)=1/2', '1) x=pi/2+pi*n', '2) x=(-1)^n*pi/6+pi*n'];
    assert.equal(E.checkSolution(q).complete, true);
    q[2] = '1) x=pi/2+pi*n or x=pi/6+2pi*n';
    assert.equal(E.checkSolution(q).firstIssueLine, 3);
});

test('the fixed interval clips general families but never masks an incorrect final list', () => {
    for (const [iv, points] of [
        ['[-pi;pi)', '-pi;0'],
        ['(-pi;pi]', '0;pi'],
        ['[0;2pi]', '0;pi;2pi'],
        ['(0;pi)', '∅'],
        ['[0;1.999999999999999999999pi]', '0;pi'],
    ]) {
        const q = 'sin(x)=0; x∈' + iv;
        const partial = E.checkSolution([q, 'x=pi*k']);
        assert.equal(partial.complete, false);
        assert.equal(E.checkSolution([q, 'x=pi*k', points]).complete, true, q);
        assert.equal(E.solveEquation('sin(x)=0', null, { interval: iv }).inInterval.length, points === '∅' ? 0 : points.split(';').length);
    }
    const wrong = E.checkSolution(['sin(x)=0; x∈[0;2pi)', 'x=pi*k', '', '0;pi;2pi']);
    assert.equal(wrong.firstIssueLine, 4);
    assert.equal(wrong.checks.at(-1).code, 'outside-domain');
    assert.equal(E.checkStep('sin(x)=0; x∈[0;pi]', '0;1.0000000000000001pi').kind, 'incorrect');
});

test('a decimal close to a table value does not round to the corresponding angle', () => {
    for (const f of ['sin', 'cos']) {
        assert.equal(E.solveEquation(f + '(x)=1.00000000000000001').kind, 'none');
        assert.equal(E.checkStep(f + '(x)=1.00000000000000001', '∅').kind, 'correct');
        for (const c of ['0.50000000000000001', '0.99999999999999999']) {
            const r = E.solveEquation(f + '(x)=' + c);
            assert.equal(r.families.length, 2);
            assert.match(r.answer.text, /arc/);
        }
    }
});

test('non-table angles, non-affine indices, poles and over-budget comparisons cannot earn a grade', () => {
    for (const [q, b] of [
        ['sin(x)=1/3', 'x=pi/6+2pi*n'],
        ['sin(x)=0.50000000000000001', 'x=(-1)^n*pi/6+pi*n'],
        ['sin(x)=0', 'x=pi*k^2'],
        ['sin(x)=0', 'x=pi*k/100000000000000000000'],
        ['sin(x)=0', 'x=pi*k+1/k'],
        ['sin(x)=0', 'x=pi*k+(-1)^(k/2)*pi'],
        ['sin(x)=0', 'sin(x)=tan(pi/2)'],
        ['sin(x)=0; x∈[0;1000pi]', '0;pi'],
    ])
        assert.equal(E.checkStep(q, b).kind, 'unsupported', q + ' → ' + b);
});

test('the solver explains paired angles and the exact half-angle fallback in both languages', () => {
    for (const [q, rule] of [
        ['sin(3x)+sin(2x)+sin(x)=0', 'pair-outer-angles'],
        ['cos(5x)-cos(3x)+cos(x)=0', 'pair-outer-angles'],
        ['sin(3x)=2sin(x)', 'tangent-half-angle'],
    ]) {
        const r = E.solveEquation(q);
        assert.ok(r.steps.some((s) => s.rule === rule));
        assert.ok(!r.numeric);
        for (const lang of ['ru', 'en']) {
            const local = E.localize(r, lang);
            assert.equal(E.checkSolution([q, local.answer.text], { lang }).complete, true);
            assert.equal(/[А-Яа-я]/.test(local.steps.find((s) => s.rule === rule).title), lang === 'ru');
        }
    }
});

test('all three generated levels agree with independently constructed families and the printed solution', () => {
    for (let level = 1; level <= 3; level++) {
        const set = E.generateSet('trig-series-eq', { level, count: 12, seed: 36000 + level * 100 });
        assert.equal(set.length, 12);
        for (const { task, answer } of set) {
            const expected = answer.families.map(([b, p]) => 'x=' + b + '+(' + p + ')*n').join(' or ');
            assert.equal(E.checkSolution([task, expected]).complete, true, task);
            const r = E.solveEquation(task);
            assert.equal(E.checkSolution([task, r.answer.text]).complete, true, task);
            assert.equal(E.checkStep(task, 'x=0').kind, 'incorrect');
        }
    }
});

test('checkStep accepts an indexed first line and verifies ranges on trig substitutions', () => {
    assert.equal(E.checkStep('x=pi*k', 'x=pi*n').kind, 'correct');
    assert.equal(E.checkStep('x=pi*k', 'x=2pi*n').kind, 'incorrect');
    assert.equal(E.checkStep('u=pi*m, m∈ℤ', 'u=-pi*k').kind, 'correct');
    assert.equal(E.checkStep('x=pi/6+2pi*k or x=5pi/6+2pi*k', 'x=(-1)^k*pi/6+pi*k').kind, 'correct');
    assert.equal(E.checkStep('sin(x)^2=1', 't=sin(x); -1<=t<=1').kind, 'correct');
    assert.equal(E.checkStep('sin(x)^2=1', 't=sin(x); -1<t<=1').checks[0].code, 'substitution-domain');
    assert.equal(E.checkStep('sin(x)=0', 't=cos(x); t>0').checks[0].code, 'substitution-domain');
    assert.equal(E.checkStep('sin(x)^2=1; x∈[0;pi]', 't=sin(x); t>0').kind, 'correct');
    assert.equal(E.checkStep('sin(x)=0; x∈[0;pi]', 't=cos(x); t>0').checks[0].code, 'substitution-domain');
});

test('the solver keeps finer exact table angles and rejects a near match at the same floating-point value', () => {
    for (const [q, angle] of [
        ['sin(x)=sqrt(2-sqrt(2))/2', 'pi/8'],
        ['tan(x)=sqrt(2)-1', 'pi/8'],
        ['sin(x)=(sqrt(5)-1)/4', 'pi/10'],
        ['cos(x)=(sqrt(5)+1)/4', 'pi/5'],
        ['cos(x)=cos(pi/7)', 'pi/7'],
        ['cos(x)=sqrt(2+sqrt(2+sqrt(2)))/2', 'pi/16'],
    ]) {
        const r = E.localize(E.solveEquation(q), 'en');
        assert.ok(r.answer.text.includes(angle), q + ' → ' + r.answer.text);
        assert.equal(E.checkSolution([q, r.answer.text]).complete, true, q);
    }
    const near = 'tan(x)=sqrt(2)-1+1/10^20';
    assert.match(E.localize(E.solveEquation(near), 'en').answer.text, /arctan/);
    assert.equal(E.checkStep(near, 'x=pi/8+pi*k').kind, 'unsupported');
});
