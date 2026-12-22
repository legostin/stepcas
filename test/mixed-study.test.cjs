// Exact expectations for mixed function studies and student substitutions.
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
        const wanted = E.parseIntervalSet(value);
        assert.ok(set.minus(wanted).isEmpty() && wanted.minus(set).isEmpty(), q + ' ' + key + ' ' + E.intervalText(set) + ' vs ' + value);
    }
    for (const [y, count] of levels)
        assert.deepEqual(
            r.rootCounts.filter((s) => s.set.contains(y)).map((s) => s.count),
            [count],
            q + ' at ' + y,
        );
    for (const lang of ['en', 'ru']) {
        const text = E.localize(r.answer.text, lang);
        assert.equal(E.checkSolution('study(' + q + ')\n' + text, { lang }).complete, true, q + '\n' + text);
    }
    return r;
}

function mark(q, claim, kind = 'correct') {
    const r = E.checkStep('study(' + q + ')', claim);
    assert.equal(r.kind, kind, q + ' → ' + claim);
    return r.checks[0];
}

test('inverse sine includes both endpoints but has no finite two-sided derivatives there', () => {
    profile(
        'asin(x)',
        { domain: '[-1;1]', slopeDomain: '(-1;1)', critical: '{-1;1}', stationary: '∅', maxima: '∅', minima: '∅', inflections: '{0}', range: '[-pi/2;pi/2]' },
        [
            ['pi/2', 1],
            ['-pi/2', 1],
            [2, 0],
        ],
    );
    mark('asin(x)', "f''=x/(1-x^2)^(3/2)");
    mark('asin(x)', "f'(1)=0", 'incorrect');
    mark('asin(x)', 'lim(1-)=pi/2');
    mark('asin(x)', 'lim(1-)=pi/2+1/10^24', 'incorrect');
});

test('the order of contact distinguishes a corner from a twice differentiable minimum', () => {
    const sharp = 'acos(1-2x^2)',
        smooth = 'acos(1-2x^4)';
    profile(sharp, { slopeDomain: '(-1;0) U (0;1)', stationary: '∅', minima: '{0}', range: '[0;pi]' }, [
        [0, 1],
        ['pi', 2],
    ]);
    assert.equal(mark(sharp, "f'(0)=0", 'incorrect').code, 'study-undefinedSlope');
    profile(smooth, { slopeDomain: '(-1;1)', stationary: '{0}', minima: '{0}', range: '[0;pi]' }, [
        [0, 1],
        ['pi', 2],
    ]);
    mark(smooth, "f'=4x/sqrt(1-x^4)");
    mark(smooth, "f'(0)=0");
    mark(smooth, "f''(0)=4");
    mark('asin(1-x^4)', "f'(0)=0");
    mark('asin(1-x^4)', "f''(0)=-2sqrt(2)");
});

test('odd and even poles inside atan give different types of finite breaks', () => {
    const odd = 'atan(1/x)',
        even = 'atan(1/x^2)';
    profile(odd, { domain: 'x!=0', jumps: '{0}', holes: '∅', poles: '∅', range: '(-pi/2;0) U (0;pi/2)' }, [
        ['-pi/4', 1],
        [0, 0],
        ['pi/4', 1],
        ['pi/2', 0],
    ]);
    for (const claim of ['lim(0-)=-pi/2', 'lim(0+)=pi/2', 'lim(0)=DNE', 'lim(0)=не существует', 'скачки=0']) mark(odd, claim);
    mark(odd, 'holes=0', 'incorrect');
    profile(even, { jumps: '∅', holes: '{0}', poles: '∅', range: '(0;pi/2)' }, [
        [0, 0],
        ['pi/4', 2],
        ['pi/2', 0],
    ]);
    mark(even, 'lim(0)=pi/2');
    mark(even, 'lim(0)=DNE', 'incorrect');
    mark(even, 'f(0)=pi/2', 'incorrect');
});

test('mixed inverse terms preserve the sign before squaring and distinguish opposite tails', () => {
    const r = profile('x-atan(x)', { increasing: 'R', stationary: '{0}', maxima: '∅', minima: '∅', inflections: '{0}', 'signs.zero': '{0}' });
    assert.equal(r.oblique.length, 2);
    assert.equal(r.asymptote, null);
    for (const line of ['y=x-pi/2', 'y=x+pi/2']) mark('x-atan(x)', 'asymptote: ' + line);
    mark('x-atan(x)', 'asymptote: y=x', 'incorrect');
    profile('2x+acos(x)', { increasing: '(-sqrt(3)/2;sqrt(3)/2)', maxima: '{sqrt(3)/2}', minima: '{-sqrt(3)/2}', range: '[5pi/6-sqrt(3);pi/6+sqrt(3)]' }, [
        ['pi/2', 1],
        [2, 2],
        ['pi-2', 2],
        ['pi/6+sqrt(3)', 1],
    ]);
    profile('2x-acos(x)', { increasing: '(-1;1)', stationary: '∅', range: '[-2-pi;2]' });
});

test('logarithms, exponentials and monotone compositions preserve open endpoints', () => {
    profile('ln(abs(x))', { domain: 'x!=0', poles: '{0}', increasing: 'x>0', decreasing: 'x<0', range: 'R' }, [
        [0, 2],
        [-1, 2],
    ]);
    mark('ln(abs(x))', "f'=1/x");
    profile('x-ln(x)', { minima: '{1}', range: '[1;inf)' }, [
        [0, 0],
        [1, 1],
        [2, 2],
    ]);
    profile('e^x-2x', { minima: '{ln(2)}', range: '[2-2ln(2);inf)' }, [
        [0, 0],
        [1, 2],
    ]);
    mark('e^x-2x', 'asymptote: y=-2x');
    profile('atan(ln(x))', { domain: 'x>0', increasing: 'x>0', range: '(-pi/2;pi/2)', inflections: '∅' });
    profile('atan(exp(x))', { range: '(0;pi/2)', inflections: '{0}' });
});

test('logarithmic differentiation keeps the original factor and the positive base', () => {
    profile('x^x', { domain: 'x>0', minima: '{1/e}', range: '[e^(-1/e);inf)' }, [
        ['e^(-1/e)', 1],
        [1, 1],
        ['4/5', 2],
    ]);
    mark('x^x', 'lim(0+)=1');
    mark('x^x', 'f(0)=1', 'incorrect');
    mark('x^x', 'ln(f)=x*ln(x)');
    mark('x^x', "f'/f=1+ln(x)+1/10^24", 'incorrect');
    assert.equal(mark('x^x', "f'=1+ln(x)", 'incorrect').code, 'study-missingPower');
    for (const y of ['f', 'f(x)', 'x^x']) mark('x^x', "f'=" + y + '*(1+ln(x))');
    profile('x^(1/x)', { domain: 'x>0', maxima: '{e}', range: '(0;e^(1/e)]' }, [
        [0, 0],
        [1, 1],
        ['6/5', 2],
    ]);
    mark('x^(1/x)', "f'/f=(1-ln(x))/x^2");
    mark('x^(1/x)', 'lim(0+)=0');
});

test('student-chosen substitutions check all inverse images and require the original variable', () => {
    const task =
        "study(2x+acos(x))\nf'(x)=0\n    t=x^2:\n        4(1-t)=1\n        t=3/4\n    x=-sqrt(3)/2 or x=sqrt(3)/2\nD(f)=[-1;1]\nincreasing: (-sqrt(3)/2;sqrt(3)/2)\ndecreasing: (-1;-sqrt(3)/2) U (sqrt(3)/2;1)\nmax=sqrt(3)/2\nmin=-sqrt(3)/2\nE(f)=[5pi/6-sqrt(3);pi/6+sqrt(3)]";
    const roots = '    x=-sqrt(3)/2 or x=sqrt(3)/2';
    for (const s of [
        task,
        "study(x^x)\nf'(x)=0\n    u=1+ln(x):\n        u=0\n    x=1/e\nD(f)=x>0\nincreasing: x>1/e\ndecreasing: (0;1/e)\nmin=1/e\nmax=∅\nE(f)=[e^(-1/e);inf)",
        "study(e^(2x)-4e^x+3)\nf'(x)=0\n    u=3e^x-1:\n        u=5\n    x=ln(2)\nD(f)=R\nincreasing: x>ln(2)\ndecreasing: x<ln(2)\nmin=ln(2)\nmax=∅\nE(f)=[-1;inf)",
    ])
        assert.equal(E.checkSolution(s).complete, true, s);
    const unfinished = E.checkSolution(task.replace(roots, ''));
    assert.equal(unfinished.kind, 'correct');
    assert.equal(unfinished.complete, false);
    const wrong = E.checkSolution(task.replace('t=3/4', 't=1/4'));
    assert.equal(wrong.firstIssueLine, 5);
    assert.equal(wrong.checks[3].code, 'study-wrongReduced');
    assert.ok(wrong.checks[3].lost.equals(E.parseIntervalSet('{-sqrt(3)/2;sqrt(3)/2}')));
    assert.ok(wrong.checks[3].added.equals(E.parseIntervalSet('{-1/2;1/2}')));
    const split = "study(x^3-3x)\nf'(x)=0\n    t=x^2:\n        3t-3=0\n        t=1\n\n\n    x=1\n    x=1 or x=-1";
    const r = E.checkSolution(split);
    assert.equal(r.firstIssueLine, 8);
    assert.ok(r.checks.at(-2).lost.equals(E.parseIntervalSet('{-1}')));
    for (const lang of ['en', 'ru']) {
        const feedback = E.localize(r, lang).checks.at(-2).feedback;
        assert.ok(feedback.includes('x=-1'), feedback);
        const extra = E.localize(E.checkSolution(split.replace('    x=1\n', '    x=1 or x=-1 or x=2\n')), lang).checks.at(-2);
        assert.equal(extra.code, 'study-extraAfter');
        assert.ok(extra.feedback.includes('x=2'), extra.feedback);
    }
    assert.equal(r.checks.at(-1).kind, 'correct');
    assert.equal(E.checkSolution(split.replace('t=x^2:', 't=1/x:')).firstIssueLine, 3);
});

test('a cancelled factor in an argument can remove a height, preserve another preimage or leave an infinite limit', () => {
    profile('asin(x^2/x)', { domain: '[-1;0) U (0;1]', range: '[-pi/2;0) U (0;pi/2]', holes: '{0}' }, [[0, 0]]);
    profile('atan((x^3-x)/(x^2-1))', { holes: '{-1;1}', jumps: '∅', poles: '∅' }, [
        ['pi/4', 0],
        ['-pi/4', 0],
        [0, 1],
    ]);
    const q = 'ln(abs((x^2-1)/(x-1)))';
    profile(q, { holes: '{1}', poles: '{-1}', range: 'R' }, [
        ['ln(2)', 1],
        [0, 2],
    ]);
    mark(q, 'lim(1)=ln(2)');
    mark(q, 'f(1)=ln(2)', 'incorrect');
    profile('ln(x^2/x)', { domain: 'x>0', holes: '∅', poles: '{0}' });
    profile('asin((x^2+x)/x)', { domain: '[-2;0)', range: '[-pi/2;pi/2)' }, [['pi/2', 0]]);
});
