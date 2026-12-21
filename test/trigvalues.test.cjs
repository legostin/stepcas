// Compare exact endpoints and the original domains independently of the worked steps.
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
let E;
before(async () => {
    E = await import('../src/index.js');
});

function check(q, period, base) {
    const result = E.solveInequality(q, null);
    const fast = E.solveInequality(q, null, { steps: false });
    for (const r of [result, fast]) {
        assert.equal(r.kind, 'periodic', q);
        assert.equal(E.toText(r.periodic.period), period, q);
        assert.ok(E.intervalEquals(r.periodic.base, base), q);
    }
    for (const lang of ['ru', 'en']) {
        const answer = E.localize(result, lang).answer.text;
        assert.equal(answer, E.localize(fast, lang).answer.text);
        assert.equal(E.checkSolution([q, answer], { lang }).complete, true, q + ' → ' + answer);
    }
    return result;
}

test('a fractional sign chart keeps opposite branches and the open denominator end', () => {
    const result = check('(3sin(x)-1)/(2sin(x)+1)>=0', '2pi', '[asin(1/3);pi-asin(1/3)] U (7pi/6;11pi/6)');
    for (const lang of ['ru', 'en']) {
        const steps = E.localize(result, lang).steps;
        const rule = (key) => steps.find((s) => s.rule === key);
        assert.match(rule('trig-exclusions').tex, /\\notin/);
        assert.match(rule('trig-value-zeros').tex, /\\frac\{1\}\{3\}/);
        assert.match(rule('trig-exclusions').text, lang === 'ru' ? /сокращении/ : /canceling/);
        assert.equal(rule('trig-back').sub.length, 2);
        assert.match(rule('trig-value-signs').sub[0].tex, /\+.*-.*\+/);
    }
    check('(3sin(x)-1)/(2sin(x)+1)>=1/2', '2pi', '[asin(3/4);pi-asin(3/4)] U (7pi/6;11pi/6)');
    const renamed = check('(3cos(t)-1)/(4cos(t)-1)<=0', '2pi', '[acos(1/3);acos(1/4)) U (2pi-acos(1/4);2pi-acos(1/3)]');
    assert.match(E.localize(renamed, 'en').steps[0].tex, /^u =/);
});

test('common factors, nested reciprocals and a zero difference keep every exclusion', () => {
    const positive = '(asin(1/3);pi-asin(1/3))';
    const domain = '[0;asin(1/3)) U (asin(1/3);pi-asin(1/3)) U (pi-asin(1/3);2pi)';
    for (const q of ['(3sin(x)-1)^2/(3sin(x)-1)>=0', '1/(1/(3sin(x)-1))>=0']) check(q, '2pi', positive);
    const identity = '(3sin(x)-1)/(3sin(x)-1)';
    for (const q of [identity + '>=1', identity + '>0', '(3sin(x)-1)^(-2)>=0', '0<=' + identity + '<=1']) check(q, '2pi', domain);
    assert.ok(E.solveInequality(identity + '>1').set.isEmpty());
    assert.equal(E.checkStep(identity + '>0', '1>0; 3sin(x)!=1').kind, 'correct');
    assert.equal(E.checkStep(identity + '>0', '1<0; 3sin(x)!=1').kind, 'incorrect');
    assert.equal(E.checkStep(identity, '1;sin(x)!=1/3').kind, 'correct');
    assert.equal(E.checkStep(identity, '1').checks[0].code, 'domain-changed');
});

test('odd and even multiplicities give different signs, including isolated points', () => {
    check('27sin(x)^3>=1', '2pi', '[asin(1/3);pi-asin(1/3)]');
    check('81sin(x)^4-45sin(x)^2+4<=0', 'pi', '[asin(1/3);asin(2/3)] U [pi-asin(2/3);pi-asin(1/3)]');
    check('cos(x)^2/(3cos(x)-1)>=0', '2pi', '[0;acos(1/3)) U {pi/2;3pi/2} U (2pi-acos(1/3);2pi)');
    check('(9sin(x)^2-2)/(3sin(x)-1)<=0', '2pi', '(asin(1/3);asin(sqrt(2)/3)] U [pi-asin(sqrt(2)/3);pi-asin(1/3)) U [pi+asin(sqrt(2)/3);2pi-asin(sqrt(2)/3)]');
});

test('a full range of shifted tangent still has poles and cotangent reverses each branch', () => {
    check('tan(x-1)^2>=0', 'pi', '[0;1+pi/2) U (1+pi/2;pi)');
    check('(tan(x-1)-2)/(tan(x-1)+3)>=0', 'pi', '[1+atan(2);1+pi/2) U (1+pi/2;1+pi-atan(3))');
    check('(cot(-x)+2)/(cot(-x)-2)<=0', 'pi', '[acot(2);pi-acot(2))');
    check('tan(x)^2>4', 'pi', '(atan(2);pi/2) U (pi/2;pi-atan(2))');
});

test('two different functions have independent sign cases, with a strict denominator even for >=', () => {
    const q = '(3sin(x)-1)/(3cos(x)-1)>=0';
    const result = check(q, '2pi', '[asin(1/3);acos(1/3)) U [pi-asin(1/3);2pi-acos(1/3))');
    assert.equal(result.steps.find((s) => s.rule === 'trig-sign-cases').sub.length, 2);
    const product = '(3sin(x)-1)(3cos(x)-1)>=0';
    assert.equal(E.checkStep(q, product).checks[0].code, 'extra-boundary');
    assert.equal(E.checkStep(q, product + ';3cos(x)!=1').kind, 'correct');
    check('0<(3sin(x)-1)(3cos(x)-1)', '2pi', '(asin(1/3);acos(1/3)) U (pi-asin(1/3);2pi-acos(1/3))');
    check('(tan(x)-2)cos(x)>=0', '2pi', '[atan(2);pi/2) U (pi/2;pi+atan(2)]');
    assert.equal(E.checkStep('(tan(x)-2)cos(x)=0', 'x=atan(2)+pi*k').complete, true);
    for (const [and, or] of [
        ['и', 'или'],
        ['and', 'or'],
        ['∧', '∨'],
    ]) {
        const split = '(3sin(x)>=1 ' + and + ' 3cos(x)>1) ' + or + ' (3sin(x)<=1 ' + and + ' 3cos(x)<1)';
        const lines = [q + '; x∈[0;2pi]', '', split, 'α=asin(1/3)', 'β=acos(1/3)', '', '  [α;β) ∪ [pi-α;2pi-β)'];
        assert.equal(E.checkSolution(lines).complete, true, split);
        assert.equal(E.checkSolution(lines.join('\r\n').replace('3cos(x)<1', '3cos(x)<=1')).firstIssueLine, 3);
    }
});

test('a missing sign interval and a restored pole give different bilingual explanations', () => {
    for (const lang of ['ru', 'en']) {
        const lost = E.localize(E.checkStep('(3sin(x)-1)/(2sin(x)+1)>=0', '3sin(x)-1>=0; 2sin(x)+1!=0', { lang }), lang);
        assert.equal(lost.checks[0].code, 'lost-arcs');
        assert.match(lost.checks[0].feedback, lang === 'ru' ? /отрицательное/ : /negative/);
        const pole = E.localize(E.checkSolution('(3sin(x)-1)^2/(3sin(x)-1)>=0\n\tt=sin(x)\n\n   3t-1>=0', { lang }), lang);
        assert.equal(pole.firstIssueLine, 4);
        assert.match(pole.checks[1].feedback, lang === 'ru' ? /не определена/ : /undefined/);
    }
    assert.equal(E.checkSolution(['sin(x)^2=1/9', 'sin(x)=1/3; sin(x)=-1/3; sin(x)!=0', 'x=±asin(1/3)+pi*n']).complete, true);
});

test('unsupported roots, non-affine arguments and a second variable cannot be silently dropped', () => {
    for (const q of ['(sin(x)^3-1/3)/(3sin(x)-1)<=0', '(sin(x*x)-1/3)/(sin(x*x)-1/4)>0', '(3sin(x)-1)/(sin(x)-t)>0', '(sin(x)^17-1/3)/(3sin(x)-1)<=0'])
        assert.equal(E.solveInequality(q, 'x').kind, 'unsupported', q);
});

test('the three fraction topics agree with their exact keys and both copies of the printed answer', () => {
    for (const level of [1, 2, 3])
        for (const t of E.generateSet('fraction-trig-ineq', { seed: 17, count: 12, level })) {
            if (level < 3) check(t.task, t.answer.period, t.answer.base);
            else {
                const result = E.solveInequality(t.task, 'x', { interval: t.interval });
                assert.ok(E.intervalEquals(result.set, t.answer.set), t.task);
                for (const lang of ['ru', 'en']) {
                    const answer = E.localize(result, lang).answer.text;
                    assert.equal(E.checkSolution([t.task + '; x∈[0;2pi]', answer], { lang }).complete, true, t.task);
                }
            }
        }
});
