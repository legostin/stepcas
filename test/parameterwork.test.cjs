const { test, before } = require('node:test');
const assert = require('node:assert/strict');
let E;
before(async () => {
    E = await import('../src/index.js');
});
const task = 'ax^2+2x+1=0';
const full = `ax^2+2x+1=0; N=1

a=0:
  2x+1=0
  x=-1/2
  N=1

a!=0:
  D=2^2-4a=4-4a
  D=0
  4-4a=0
  a=1

a=0 or a=1`;
function exact(set, text) {
    const expected = E.parseIntervalSet(text, 'en', 'a');
    assert.ok(set.minus(expected).isEmpty() && expected.minus(set).isEmpty(), set.toText('en') + ' vs ' + text);
}
function check(task, want, expected) {
    const r = E.solveWithParameter(task, { want });
    assert.ok(r.ok, task);
    exact(r.set, expected);
    for (const lang of ['en', 'ru']) {
        const answer = E.localize(r, lang).answer.text;
        const review = E.checkStep(task, answer, { want, param: 'a', lang });
        assert.equal(review.complete, true, task + ' → ' + answer);
    }
    return r;
}

test('a very small nonzero linear coefficient is not an identity or contradiction', () => {
    const q = 'a*x^2+0.0000000000001*x+1=0';
    const r = check(q, 1, '{0} U {1/400000000000000000000000000}');
    assert.ok(r.steps.find((s) => s.rule === 'parameter-special').sub.length);
    assert.deepEqual(
        r.rootCounts.filter((c) => c.set.contains(0)).map((c) => c.count),
        [1],
    );
    check('a*x^2+0.0000000000001=0', 0, '[0;+inf)');
});

test('an identically zero discriminant and exceptional linear rows have exact answers', () => {
    check('(x-a)^2=0', 'one-root', '(-inf;+inf)');
    check('a*x^2+2a*x+a=0', 'one-root', '(-inf;0) U (0;+inf)');
    const r = check('(a^2-1)x^2+(a-1)x=0', 'infinite-roots', '{1}');
    assert.equal(r.steps.find((s) => s.rule === 'parameter-special').sub.length, 2);
    exact(r.rootCounts.find((c) => c.count === 1).set, '{-1}');
    exact(r.rootCounts.find((c) => c.count === 2).set, '(-inf;-1) U (-1;1) U (1;+inf)');
    check('(a-1)x=0', 'infinite-roots', '{1}');
    check('(a-1)x=2', 0, '{1}');
    check('(a-1)x^2=0', 'has-roots', '(-inf;+inf)');
    check('(a^2+1)x^2+a*x+1=0', 'no-roots', '(-inf;+inf)');
});

test('undefined parameter values never count as having no roots, even after cancellation', () => {
    check('x^2/(a-1)=1', 'no-roots', '(-inf;1)');
    check('x^2+a/a=0', 'no-roots', '(-inf;0) U (0;+inf)');
    check('x^2+sqrt(a)x+1=0', 'no-roots', '[0;4)');
    check('x^2-2ax+2=0', 'no-roots', '(-sqrt(2);sqrt(2))');
    const r = E.checkStep('x^2/(a-1)=1; N=0', 'a<=1');
    assert.equal(r.checks[0].code, 'parameter-domain');
    exact(r.checks[0].added, '{1}');
});

test('the root-count partition agrees with exact integer substitutions across changes of degree', () => {
    for (let h = 1; h <= 4; h++)
        for (let j = -4; j <= 4; j++)
            for (let k = 1; k <= 3; k++) {
                const q = '(a-' + h + ')(a-(' + j + '))x^2+' + 2 * k + '(a-(' + j + '))x+(a-(' + j + '))=0';
                const r = E.solveWithParameter(q);
                assert.ok(r.ok, q);
                for (let a = -6; a <= 15; a++) {
                    // Factor out a-j. At j the entire row vanishes. Otherwise complete the square.
                    const expected = a === j ? Infinity : a === h || a === h + k * k ? 1 : a < h + k * k ? 2 : 0;
                    const where = r.rootCounts.filter((c) => c.set.contains(a));
                    assert.deepEqual(
                        where.map((c) => c.count),
                        [expected],
                        q + ' at ' + a,
                    );
                }
            }
});

test('separate cases preserve source lines, indentation and feedback in either language', () => {
    for (const lang of ['en', 'ru']) {
        for (const request of ['N=1', 'один корень', '1 корень', 'one root', '1 real root']) {
            const input = full.replace('N=1', request).replaceAll('\n', '\r\n').replaceAll('  ', '\t');
            const r = E.localize(E.checkSolution(input, { lang }), lang);
            assert.equal(r.complete, true, request);
            assert.equal(r.v, 'a');
            assert.equal(r.steps[0].data.parameter.task, task);
            assert.equal(r.checks.find((c) => c.line === 10).caseLine, 8);
            assert.match(r.steps[0].text, lang === 'ru' ? /различных/ : /distinct/);
        }
        const start = E.localize(E.checkSolution(task + '; N=1', { lang }), lang);
        assert.equal(start.code, 'input');
        assert.match(start.hint, lang === 'ru' ? /коэффициент/ : /coefficient/);
        assert.equal(E.checkSolution(full.slice(0, full.lastIndexOf('a=0 or'))).complete, false);
        assert.ok(
            E.checkSolution(
                `ax^2+2x+1=0; N=1

A=0:
  2x+1=0
  N=1

A!=0:
  D=4-4a
  D>0:
    N=2
  D=0:
    N=1
  D<0:
    N=0

a∈{0;1}`,
                { lang },
            ).complete,
        );
    }
});

test('the case that disappears on division is reported by value and physical line', () => {
    const gap = E.checkSolution(`ax^2+2x+1=0; N=1

a!=0:
  D=4-4a
  D=0
  a=1`);
    assert.equal(gap.kind, 'conditional');
    assert.equal(gap.firstIssueLine, 3);
    assert.equal(gap.complete, false);
    exact(gap.checks[0].lost, '{0}');
    const wrong = E.checkSolution(full.replace('x=-1/2', 'x=1/2'));
    assert.equal(wrong.firstIssueLine, 5);
    assert.equal(wrong.checks.find((c) => c.line === 5).code, 'parameter-roots');
    assert.equal(wrong.complete, false);
    const missing = E.checkSolution(full.replace('a=0 or a=1', 'a=1'));
    assert.equal(missing.firstIssueLine, 14);
    assert.equal(missing.checks.at(-1).code, 'parameter-exception');
    exact(missing.checks.at(-1).lost, '{0}');
    const noGuard = E.checkSolution([task + '; N=1', 'D=4-4a', 'D=0', 'a=0 or a=1']);
    assert.equal(noGuard.firstIssueLine, 3);
    assert.equal(noGuard.complete, false);
});

test('check each coefficient and intermediate discriminant, even if followed by the right intervals', () => {
    const q = 'x^2-2ax+4=0; N=2';
    const work = [q, 'A=1, B=-2a, C=4', 'D=B^2-4AC=4a^2-16', 'D>0', 'a<-2 or a>2'];
    assert.ok(E.checkSolution(work).complete);
    assert.ok(E.checkSolution(work.join('\n').replaceAll(', ', '; ')).complete);
    for (const [i, bad, code] of [
        [1, 'A=1; B=2a; C=4', 'wrong-coefficient'],
        [2, 'D=4a^2+16=4a^2-16', 'wrong-discriminant'],
        [3, 'D>=0', 'extra-parameters'],
    ]) {
        const r = E.checkSolution(work.map((s, j) => (i === j ? bad : s)));
        assert.equal(r.firstIssueLine, i + 1);
        assert.equal(r.checks[i - 1].code, code);
        assert.equal(r.valid, false);
    }
    assert.equal(E.checkSolution(work.slice(0, 4)).complete, false);
});

test('counts apply throughout the branch, including repeated roots and identities', () => {
    const r = E.checkSolution(`x^2-2ax+4=0; N=2

D=B^2-4AC
D=4a^2-16
D=0:
  N=2
D>0:
  N=2
D<0:
  N=0

a<-2 or a>2`);
    assert.equal(r.firstIssueLine, 6);
    assert.equal(r.checks.find((c) => c.line === 6).code, 'wrong-root-count');
    const identity = `(a-1)x^2=0; N=∞

a=1:
  0=0
  x∈R
  N=∞

a!=1:
  x^2=0
  N=1

a=1`;
    assert.ok(E.checkSolution(identity).complete);
    assert.equal(E.checkSolution(identity.replace('  N=∞', '  N=1')).kind, 'incorrect');
    assert.equal(E.checkSolution(identity.replace('  0=0', '  0=1')).kind, 'incorrect');
});

test('preserve the actual roots under rewrites, including a change of degree or scale', () => {
    const q = '(x-a)^2=0; N=1';
    for (const valid of ['x=a', 'x^2-2ax+a^2=0', '(a^2+1)(x-a)^2=0']) assert.ok(E.checkSolution([q, valid, 'a∈R']).complete, valid);
    for (const wrong of ['x=-a', '(x+a)^2=0', 'a(x-a)=0']) assert.equal(E.checkSolution([q, wrong, 'a∈R']).kind, 'incorrect', wrong);
    assert.equal(E.checkStep('(a-1)x^2=0; N=∞', 'x^2=0').kind, 'incorrect');
    assert.equal(E.checkStep(task + '; N=1', 'x^2+2x/a+1/a=0').kind, 'incorrect');
    assert.ok(E.checkSolution(['x^2-2ax+4=0; N=2', '2x^2-4ax+8=0', 'D=16a^2-64', 'a<-2 or a>2']).complete);
});

test('input markers, custom letters, unsupported forms and malformed work', () => {
    assert.ok(
        E.checkSolution(`ty^2+4y+1=0; N(y)=1

t=0:
  4y+1=0
  y=-1/4
  N=1

t!=0:
  D=16-4t
  D=0
  t=4

t=0 or t=4`).complete,
    );
    assert.ok(E.checkSolution(['ty^2+4y+1=0', 't=0 or t=4'], { param: 't', v: 'y', want: 1, steps: false }).complete);
    assert.ok(E.checkSolution(['x^3+x=a; N=1', 'a∈R']).complete);
    assert.equal(E.checkSolution(['x^3+a*x=a^2; N=1', 'a∈R']).kind, 'unsupported');
    assert.equal(E.checkSolution(['x^2+a+b=0; N=2', 'a<0']).kind, 'unsupported');
    assert.equal(E.checkSolution([task + '; N=1', 'a=0:', 'a=1']).kind, 'invalid');
    assert.equal(E.checkStep(task + '; N=1', 'a=1', { want: 2 }).kind, 'invalid');
    assert.equal(E.checkStep(task + '; N=1', 'D=1/0').complete, null);
    assert.equal(E.checkStep(task + '; N=1', 'D=4-4a').complete, false);
    assert.equal(E.checkStep('x=2', '2x=4').kind, 'correct');
});

test('two languages accept exact generated answers and reject their complements', () => {
    for (const family of ['param-two-roots', 'param-leading', 'param-threshold']) {
        for (const level of [1, 2, 3])
            for (let seed = 1; seed <= 10; seed++) {
                const t = E.generateTask(family, { seed, level });
                const r = check(t.task, t.want, t.answer.set);
                const wrong = E.checkStep(t.task, r.set.complement().toText('en'), { want: t.want });
                assert.equal(wrong.kind, 'incorrect', t.task);
            }
    }
});
