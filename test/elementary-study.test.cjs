// Constructed studies with independent endpoint and level-count expectations.
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
let E;
before(async () => {
    E = await import('../src/index.js');
});

function profile(q, expected, levels = []) {
    const r = E.studyFunction(q);
    assert.equal(r.kind, 'study', q);
    for (const [key, value] of Object.entries(expected)) {
        const set = key.split('.').reduce((s, k) => s[k], r);
        assert.ok(set.equals(E.parseIntervalSet(value)), q + ' ' + key + ' ' + E.intervalText(set) + ' vs ' + value);
    }
    for (const [y, count] of levels)
        assert.deepEqual(
            r.rootCounts.filter((s) => s.set.contains(y)).map((s) => s.count),
            [count],
            q + ' at ' + y,
        );
    for (const lang of ['en', 'ru']) {
        const text = E.localize(r.answer.text, lang);
        const check = E.checkSolution('study(' + q + ')\n' + text, { lang });
        assert.equal(check.complete, true, q + '\n' + text);
    }
    return r;
}

function mark(q, claim, kind = 'correct') {
    const r = E.checkStep('study(' + q + ')', claim);
    assert.equal(r.kind, kind, q + ' → ' + claim);
}

test('exponential factors, stationary points and attained asymptotes', () => {
    const r = profile('x^2*exp(-x)', { range: '[0;inf)', increasing: '(0;2)', maxima: '{2}', minima: '{0}', inflections: '{2-sqrt(2);2+sqrt(2)}' }, [
        [0, 1],
        ['1/4', 3],
        ['4/e^2', 2],
        [1, 1],
    ]);
    assert.ok(r.steps.some((s) => s.rule === 'study-reduction'));
    mark('x*exp(-x)', 'lim(+inf)=0');
    mark('x*exp(-x)', 'lim(-inf)=-inf');
    mark('x*exp(-x)', 'max(1)=1/e');
    mark('x*exp(-x)', 'max(1)=1/e+1/10^24', 'incorrect');
    profile('exp(-x^2)', { range: '(0;1]', inflections: '{-sqrt(2)/2;sqrt(2)/2}' }, [
        [0, 0],
        ['1/2', 2],
        [1, 1],
    ]);
    profile('exp(x)/x', { poles: '{0}', range: '(-inf;0) U [e;inf)', minima: '{1}' }, [
        [0, 0],
        ['e', 1],
        [3, 2],
    ]);
});

test('monotone exponential substitution retains both horizontal limits and reverses a decreasing base', () => {
    const r = profile('1/(1+e^(-x))', { range: '(0;1)', increasing: 'R', inflections: '{0}' }, [
        [0, 0],
        ['1/2', 1],
        [1, 0],
    ]);
    assert.deepEqual(r.horizontal.map((x) => E.toText(x)).sort(), ['0', '1']);
    assert.equal(r.asymptote, null);
    mark('1/(1+e^(-x))', 'asymptote: y=1');
    mark('1/(1+e^(-x))', 'asymptote: y=0');
    mark('1/(1+e^(-x))', 'asymptote: y=2', 'incorrect');
    profile('e^(2x)-4e^x+3', { minima: '{ln(2)}', range: '[-1;inf)', 'signs.zero': '{0;ln(3)}' }, [
        [-1, 1],
        [0, 2],
        [3, 1],
    ]);
    profile('(1/2)^x', { decreasing: 'R', 'secondSigns.positive': 'R', range: '(0;inf)' });
    profile('2^x-2^(2x)', { maxima: '{-1}', inflections: '{-2}', range: '(-inf;1/4]' });
    profile('e^x+e^(-x)', { minima: '{0}', range: '[2;inf)' });
});

test('the image omits a cancelled height unless another preimage survives', () => {
    const f = '(e^x-2)^2/(e^x-2)';
    profile(f, { domain: 'x!=ln(2)', holes: '{ln(2)}', poles: '∅', range: '(-2;0) U (0;inf)' }, [
        [0, 0],
        [1, 1],
    ]);
    mark(f, 'lim(ln(2))=0');
    mark(f, 'f(ln(2))=0', 'incorrect');
    profile('ln(x)*(ln(x)-1)/(ln(x)-1)', { holes: '{e}', range: '(-inf;1) U (1;inf)' });
    profile('(e^x-1)^2*(e^x-2)/(e^x-2)', { holes: '{ln(2)}', range: '[0;1) U (1;inf)' }, [[1, 0]]);
    profile('(ln(x))^2*(ln(x)-1)/(ln(x)-1)', { holes: '{e}', range: '[0;inf)' }, [
        [1, 1],
        [2, 2],
    ]);
});

test('a log boundary is distinct from a pole and from a point on the curve', () => {
    profile('ln(x)/x', { maxima: '{e}', inflections: '{e^(3/2)}', range: '(-inf;1/e]', poles: '{0}' }, [
        [0, 1],
        ['1/e', 1],
        ['1/5', 2],
    ]);
    profile('(x-2)*ln(x-2)', { minima: '{2+1/e}', domain: '(2;inf)', range: '[-1/e;inf)', poles: '∅' }, [[0, 1]]);
    mark('x*ln(x)', 'lim(x->0+)=0');
    mark('x*ln(x)', 'lim(0-)=0', 'incorrect');
    mark('x*ln(x)', 'f(0)=0', 'incorrect');
    profile('ln(4-x^2)', { domain: '(-2;2)', poles: '{-2;2}', range: '(-inf;ln(4)]' });
    mark('ln(4-x^2)', 'max(0)=2ln(2)');
    mark('ln(4-x^2)', 'E(f)=(-inf;ln(4)+1/10^25]', 'incorrect');
    profile('ln((x-1)/(x+1))', { domain: '(-inf;-1) U (1;inf)', range: 'x!=0', poles: '{-1;1}' });
    profile('log(1/2,x)', { decreasing: '(0;inf)', 'secondSigns.positive': '(0;inf)' });
    mark('log(1/2,x)', 'lim(0+)=inf');
    mark('log(1/2,x)', 'lim(inf)=-inf');
    profile('1/ln(x)', { poles: '{1}', range: 'x!=0', inflections: '{1/e^2}' });
});

test('a half-open window counts each periodic point once, including turns and inflections at the seam', () => {
    const sine = profile('sin(x)', { window: '[0;2pi)', inflections: '{0;pi}', maxima: '{pi/2}', minima: '{3pi/2}' }, [
        [0, 2],
        [1, 1],
        [-1, 1],
        [2, 0],
    ]);
    assert.equal(E.toText(sine.period), '2pi');
    profile('cos(x)', { maxima: '{0}', minima: '{pi}' }, [
        [1, 1],
        [0, 2],
    ]);
    profile('sin(x)^2', { window: '[0;pi)', minima: '{0}', maxima: '{pi/2}', inflections: '{pi/4;3pi/4}' }, [
        [0, 1],
        ['1/2', 2],
        [1, 1],
    ]);
    profile('cos(2x+pi/3)', { window: '[0;pi)', minima: '{pi/3}', maxima: '{5pi/6}' });
    profile('sin(x)+cos(x)', { range: '[-sqrt(2);sqrt(2)]' }, [
        ['sqrt(2)', 1],
        [1, 2],
    ]);
    profile('tan(x)', { domain: '[0;pi/2) U (pi/2;pi)', poles: '{pi/2}', inflections: '{0}', range: 'R' }, [
        [0, 1],
        [-3, 1],
        [3, 1],
    ]);
    profile('cot(x)', { domain: '(0;pi)', poles: '{0}', inflections: '{pi/2}' }, [[0, 1]]);
});

test('periodic answers require the entire family, correct endpoint inclusion and a valid shift', () => {
    for (const line of [
        'T=2pi',
        'period=4pi',
        'период=2pi',
        'max=pi/2+2pi*k, k ∈ Z',
        'min=-pi/2+2pi*k',
        'max(5pi/2)=1',
        'inflections=pi*k',
        'возрастает: (-pi/2;pi/2)+2pi*k',
    ])
        mark('sin(x)', line);
    for (const line of ['T=pi', 'T=0', 'T=-2pi', 'max={pi/2}', 'max=pi/2+pi*k', 'min(pi/2)=1', 'increasing: (-pi/2;pi/2)', 'increasing: [-pi/2;pi/2)+2pi*k'])
        mark('sin(x)', line, 'incorrect');
    mark('sin(x)*cos(x)', 'T=pi');
    mark('sin(x)*cos(x)', 'T=pi/2', 'incorrect');
    mark('tan(x)', 'D(f)=x!=pi/2+pi*k');
    mark('tan(x)', "f'=1+tan(x)^2");
    mark('tan(x)', 'f(pi/2)=0', 'incorrect');
    mark('sin(x)^3', 'increasing: (-pi/2;pi/2)+2pi*k');
});

test('every intermediate equality, branch, point and physical error line matters', () => {
    const c = E.checkSolution("исследовать(ln(x)/x)\r\n\r\n   f'(x)=0\r\n    1-ln(x)=0\r\n    ln(x)=1\r\n    x=e\r\n\r\n   max=2.718281828459045\r\n   max=e", {
        lang: 'ru',
    });
    assert.equal(c.firstIssueLine, 8);
    assert.deepEqual(
        c.checks.map((x) => x.kind),
        ['correct', 'correct', 'correct', 'correct', 'incorrect', 'correct'],
    );
    mark('ln(x)/x', "f'=(ln(x)-1)/x^2=(1-ln(x))/x^2", 'incorrect');
    mark('e^x', "f'=e^x*(x-1)/(x-1)", 'incorrect');
    mark('ln(x)/x', "f'(e)=0");
    mark('ln(x)/x', "f''(e)=-1/e^3");
    const w = E.checkSolution("study(cos(x))\n[0;pi]:\n    f'=-sin(x)\n    f'<0: (0;pi)\n    max(0)=1");
    assert.equal(w.kind, 'correct');
    assert.equal(w.complete, false);
});

test('cancelling a factor inside a logarithm keeps the missing input and its unattained height', () => {
    const q = 'ln((x-1)/(x-1)*x)';
    profile(q, { domain: '(0;1) U (1;inf)', holes: '{1}', poles: '{0}', range: '(-inf;0) U (0;inf)', 'signs.zero': '∅' }, [
        [0, 0],
        [1, 1],
    ]);
    mark(q, 'D(f)=x>0', 'incorrect');
    mark(q, 'f(1)=0', 'incorrect');
    mark(q, 'lim(1)=0');
});

test('out-of-scope forms and hidden exclusions do not get guessed from a plot', () => {
    for (const q of ['sin(x^2)', 'ln(x)+sin(x)', 'cos(x)*tan(x)', 'x*exp(x)*(exp(x)-2)/(exp(x)-2)', 'exp(x/x*x)', 'ln((x-1)/(x-1)*sin(x))', 'exp(1/x)']) {
        assert.equal(E.studyFunction(q).kind, 'unsupported', q);
        mark(q, 'D(f)=R', 'unsupported');
    }
    const r = E.studyFunction('sin(x)^3');
    assert.equal(r.secondSigns, null);
    assert.equal(r.inflections, null);
    mark('sin(x)^3', 'inflections=∅', 'unsupported');
});
