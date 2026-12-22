// Independent algebraic counts for graphs with square roots, and whole student submissions.
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
let E;
before(async () => {
    E = await import('../src/index.js');
});

function exact(set, text) {
    const other = E.parseIntervalSet(text, 'en', 'a');
    assert.ok(set.minus(other).isEmpty() && other.minus(set).isEmpty(), set.toText('en') + ' vs ' + text);
}
function partition(task, counts) {
    const r = E.solveWithParameter(task);
    assert.equal(r.method, 'graphical', task);
    assert.ok(
        r.steps.some((s) => s.rule === 'parameter-radical' || s.rule === 'parameter-guard'),
        task,
    );
    assert.deepEqual(
        r.rootCounts.map((c) => String(c.count)),
        Object.keys(counts),
        task,
    );
    let seen = E.parseIntervalSet('∅');
    for (const { count, set } of r.rootCounts) {
        exact(set, counts[count]);
        assert.ok(seen.intersect(set).isEmpty());
        seen = seen.union(set);
        for (const lang of ['ru', 'en']) {
            const answer = set.toText(lang);
            assert.ok(E.checkStep(task, answer, { want: count, lang }).complete, task + ' → ' + answer);
        }
    }
    assert.ok(seen.isAll());
    return r;
}

test('a linear radicand includes the endpoint but counts a tangency just once', () => {
    const r = partition('sqrt(x+3)=x+a', { 0: '(13/4;+inf)', 1: '(-inf;3) U {13/4}', 2: '[3;13/4)' });
    const square = r.steps.find((s) => s.rule === 'parameter-square');
    assert.deepEqual(
        square.sub.map((s) => s.rule),
        ['parameter-radical-substitution', 'parameter-vieta', 'parameter-one-admissible'],
    );
    partition('sqrt(4-x)=a+x', { 0: '(-inf;-4)', 1: '[-4;+inf)' });
    partition('2sqrt(2x-3)-x=a', { 0: '(1/2;+inf)', 1: '(-inf;-3/2) U {1/2}', 2: '[-3/2;1/2)' });
    partition('sqrt(x)=a-x', { 0: '(-inf;0)', 1: '[0;+inf)' });
    partition('x-(x+3)^(1/2)=a', { 0: '(-inf;-13/4)', 1: '{-13/4} U (-3;+inf)', 2: '(-13/4;-3]' });
});

test('closed semicircle ends, a missing middle interval, and finite limits at infinity', () => {
    partition('sqrt(4-x^2)=x+a', { 0: '(-inf;-2) U (2sqrt(2);+inf)', 1: '[-2;2) U {2sqrt(2)}', 2: '[2;2sqrt(2))' });
    partition('sqrt(x^2-4)=x+a', { 0: '(-inf;-2) U [0;2)', 1: '[-2;0) U [2;+inf)' });
    partition('sqrt(x^2+2x+3)=x+a', { 0: '(-inf;1]', 1: '(1;+inf)' });
    partition('sqrt(x^2+2x+1)=x+a', { 0: '(-inf;1)', 1: '(1;+inf)', Infinity: '{1}' });
    partition('sqrt(x^2)=a', { 0: '(-inf;0)', 1: '{0}', 2: '(0;+inf)' });
    partition('sqrt(-x^2)=a', { 0: '(-inf;0) U (0;+inf)', 1: '{0}' });
    partition('sqrt(-x^2-1)=a', { 0: 'R' });
});

// For k sqrt(u x² + v x + w) + m x = a, square once, then check
// k (a - m x) >= 0 at each candidate. All integer intermediates fit in
// Number exactly. The solver instead partitions the domain by derivatives.
function bySquaring(u, v, w, k, m, a) {
    const A = k * k * u - m * m,
        B = k * k * v + 2 * m * a,
        C = k * k * w - a * a;
    if (!A) {
        if (!B) return C ? 0 : Infinity;
        return k * (a * B + m * C) * B >= 0 ? 1 : 0;
    }
    const D = B * B - 4 * A * C;
    if (D < 0) return 0;
    const b = k * Math.sign(A) * (2 * A * a + m * B);
    if (D === 0) return b >= 0 ? 1 : 0;
    const d = b * b - k * k * m * m * D;
    if (d < 0) return 1;
    if (b >= 0) return 2;
    return d === 0 ? 1 : 0;
}
test('distinct root counts agree with independent integer sign tests across changes of degree and domain', () => {
    for (const u of [-3, -1, 0, 1, 2, 4])
        for (const v of [-3, 0, 2])
            for (const w of [-2, 0, 3])
                for (const k of [-2, 1])
                    for (const m of [-2, -1, 0, 1, 3]) {
                        if (!u && !v) continue;
                        const q = k + '*sqrt(' + u + '*x^2+(' + v + ')*x+(' + w + '))+(' + m + ')*x=a';
                        const r = E.solveWithParameter(q);
                        assert.ok(
                            r.steps.some((s) => s.rule === 'parameter-radical'),
                            q,
                        );
                        for (let a = -6; a <= 6; a++) {
                            const counts = r.rootCounts.filter((c) => c.set.contains(String(a))).map((c) => c.count);
                            assert.deepEqual(counts, [bySquaring(u, v, w, k, m, a)], q + ' at ' + a);
                        }
                    }
});

const question = 'sqrt(x+3)=x+a; N=2';
const answer = '3<=a<13/4';
test('squaring is pending until the guard is checked, including when a later line gives the right answer', () => {
    for (const lang of ['ru', 'en']) {
        const eq = 'x+3=(x+a)^2';
        const pending = E.checkSolution([question, '', eq, 'x^2+(2a-1)x+a^2-3=0', answer], { lang });
        assert.equal(pending.kind, 'conditional');
        assert.equal(pending.firstIssueLine, 3);
        assert.equal(pending.complete, false);
        assert.match(pending.hint.in(lang), /x \+ a/);
        const join = lang === 'ru' ? ' и ' : ' and ';
        for (const lines of [['x>=-a', eq], [eq, 'x+a>=0'], [eq + join + 'x+a>=0'], ['x>=-3' + join + 'x+a>=0', eq], ['2a+2x>=0', '2x+6=2*(x+a)^2']]) {
            assert.ok(E.checkSolution([question, ...lines, answer], { lang }).complete, lines.join(','));
        }
        for (const [wrong, code] of [
            ['x+a<=0', 'wrong-radical-guard'],
            ['x+a>0', 'wrong-radical-guard'],
            ['x+3=x^2+a^2', 'wrong-square'],
            ['x+3=(x-a)^2', 'wrong-square'],
        ]) {
            const r = E.checkSolution([question, '', wrong, answer], { lang });
            assert.equal(r.kind, 'incorrect');
            assert.equal(r.firstIssueLine, 3);
            assert.equal(r.checks[0].code, code);
        }
    }
    assert.ok(E.checkSolution(['sqrt(x)=a; N=1', 'x=a^2', 'a>=0']).complete);
    assert.ok(E.checkSolution(['sqrt(4-x^2)=a; N=2', 'a>=0', '4-x^2=a^2', '0<=a<2']).complete);
});

test('an extraneous root can be rejected by substitution or by sign, with separate obligations per case', () => {
    const prefix = [question, '', 'a=1:', '  x+3=(x+1)^2', '  x=-2 or x=1'];
    const end = ['', '3<=a<13/4:', '  N=2', '', answer];
    for (const filter of ['  x>=-1', '  x=1']) {
        const result = E.checkSolution([...prefix, filter, '  N=1', ...end].join('\r\n'));
        assert.ok(result.complete);
        assert.equal(result.checks[1].code, 'squared');
        exact(result.checks[1].added, '{-2}');
        assert.equal(result.checks[3].code, 'verified');
        assert.equal(result.checks[3].caseLine, 3);
    }
    const unresolved = E.checkSolution([...prefix, 'a=3:', '  x+a>=0', '  N=2', ...end]);
    assert.equal(unresolved.kind, 'conditional');
    assert.equal(unresolved.firstIssueLine, 4);
    const bad = E.checkSolution([...prefix, '  x=-2', '  x=1', ...end]);
    assert.equal(bad.firstIssueLine, 6);
    exact(bad.checks[3].lost, '{1}');
    exact(bad.checks[3].added, '{-2}');
    assert.equal(E.checkSolution([...prefix, '  N=2', ...end]).checks[3].code, 'wrong-root-count');
});

test('substitution, inverse, Vieta conditions and graph in the new variable', () => {
    const work = [question, 'пусть u=sqrt(x+3); u>=0', 'x=u^2-3', 'u=x+a', 'u^2-u+a-3=0', 'D=1-4(a-3)=13-4a', 'S=1', 'P=a-3', 'D>0 and P>=0', answer];
    assert.ok(E.checkSolution(work).complete);
    for (const [line, wrong] of [
        [1, 'u=sqrt(x-3)'],
        [1, 'u=sqrt(x+3); u>0'],
        [2, 'x=u^2+3'],
        [3, 'u=x-a'],
        [4, 'u^2+u+a-3=0'],
        [5, 'D=13+4a'],
        [6, 'S=-1'],
        [7, 'P=a+3'],
    ]) {
        const result = E.checkSolution(work.with(line, wrong));
        assert.equal(result.firstIssueLine, line + 1, wrong);
        assert.equal(result.kind, 'incorrect', wrong);
    }
    const graph = [question, 't=sqrt(x+3)', 'f(t)=-t^2+t+3', "f'(t)=1-2t", "f'(t)>0", '0<=t<1/2', 'f(0)=3', 'max(1/2)=13/4', answer];
    assert.ok(E.checkSolution(graph).complete);
    assert.equal(E.checkSolution(graph.with(5, 't<1/2')).firstIssueLine, 6);
    assert.equal(E.checkSolution(graph.with(6, 'f(-1)=1')).firstIssueLine, 7);
    assert.ok(E.checkSolution(['sqrt(y+1)=y+b; N(y)=2', 'let u=sqrt(y+1)', 'y=u^2-1', 'u^2-u+b-1=0', '1<=b<5/4']).complete);
});

test('a case can repeat the domain and solve in t without accepting negative values of t', () => {
    const work = [question, 't=sqrt(x+3)>=0', 'a=1:', '  x>=-3', '  t^2-t-2=0', '  t=2', '  x=1', '  N=1', '', answer + ':', '  N=2', answer];
    for (const line of ['t=√(x+3)≥0', 'пусть t=sqrt(x+3) и t>=0', 'let t=sqrt(x+3) and t>=0', 't=sqrt(x+3), t>=0']) {
        assert.ok(E.checkSolution(work.with(1, line)).complete, line);
    }
    for (const line of ['t=sqrt(x+3)>0', 't=sqrt(x+3)+sqrt(x-1)-sqrt(x-1)']) {
        assert.equal(E.checkSolution(work.with(1, line)).firstIssueLine, 2);
    }
    const wrong = E.checkSolution(work.with(5, '  t=-1 or t=2'));
    assert.equal(wrong.firstIssueLine, 6);
    exact(wrong.checks[4].added, '{-1}');
});

test('distinguish wrong domain, derivative, height and missing case at a radical endpoint', () => {
    const work = [question, 'x>=-3', 'f(x)=sqrt(x+3)-x', "f'(x)=sqrt(x+3)/(2(x+3))-1", "f'(x)=0", 'x=-11/4', 'f(-3)=3', 'max(-11/4)=13/4', answer];
    assert.ok(E.checkSolution(work).complete);
    for (const [i, value, code] of [
        [1, 'x>-3', 'wrong-graph-domain'],
        [3, "f'(x)=1/sqrt(x+3)-1", 'wrong-derivative'],
        [5, 'x=11/4', 'wrong-derivative-set'],
        [6, "f'(-3)=0", 'graph-boundary'],
        [6, 'f(-3)=-3', 'wrong-graph-value'],
        [7, 'min(-11/4)=13/4', 'wrong-extremum'],
        [8, '3<a<13/4', 'lost-parameters'],
    ]) {
        const r = E.checkSolution(work.with(i, value));
        assert.equal(r.firstIssueLine, i + 1, value);
        assert.equal(r.checks[i - 1].code, code);
    }
    const missing = E.checkSolution([question, '3<a<13/4:', '  N=2', answer]);
    assert.equal(missing.kind, 'conditional');
    exact(missing.checks[0].lost, '{3}');
});

test('do not treat several radicals or domain-changing operations as a single affine substitution', () => {
    for (const task of [
        'sqrt(x)+sqrt(4-x)+sqrt(x+1)=a',
        'sqrt(a^2+x)=x',
        'sqrt(a+x)=x+a',
        'sqrt(a/x)=x',
        'sqrt((x+a)*(x/x))=x',
        'sqrt(x^3+1)=x+a',
        'sqrt(x+1)*(x/x)=a',
        'sqrt(x+1)=x+a/a+a',
    ]) {
        const r = E.checkStep(task, 'a>=0', { want: 1 });
        assert.equal(r.kind, 'unsupported', task);
    }
});

// Solve a squared quadratic independently at a fixed parameter. Test the
// sign of m*x+c at both roots using integers, without evaluating sqrt(D).
function affineGuard(A, B, C, m, c) {
    if (!A) {
        if (!B) return C ? 0 : Infinity;
        return (c * B - m * C) * B >= 0 ? 1 : 0;
    }
    const D = B * B - 4 * A * C;
    if (D < 0) return 0;
    const offset = Math.sign(A) * (2 * A * c - m * B);
    if (!D) return offset >= 0 ? 1 : 0;
    const cmp = offset * offset - m * m * D;
    return cmp < 0 ? 1 : offset >= 0 ? 2 : cmp === 0 ? 1 : 0;
}

test('a parameter under the root agrees with direct candidate filtering even when a factor vanishes', () => {
    for (const u of [-2, 1, 4])
        for (const v of [-1, 0, 3])
            for (const w of [0, 1, 4])
                for (const [s, t] of [
                    [0, 1],
                    [1, 0],
                    [-1, 2],
                    [2, 1],
                ])
                    for (const m of [-1, 2])
                        for (const c of [-2, 0, 1]) {
                            const q = 'sqrt((' + u + ')x^2+(' + v + ')x+' + w + '+a((' + s + ')x+' + t + '))=(' + m + ')x+(' + c + ')';
                            const result = E.solveWithParameter(q);
                            assert.ok(
                                result.steps.some((s) => s.rule === 'parameter-guard'),
                                q,
                            );
                            for (let a = -5; a <= 5; a++) {
                                const actual = result.rootCounts.filter((r) => r.set.contains(a)).map((r) => r.count);
                                assert.deepEqual(actual, [affineGuard(m * m - u, 2 * m * c - v - a * s, c * c - w - a * t, m, c)], q + ' when a=' + a);
                            }
                        }
});

test('the sign half-line, fixed roots, points lost by cancellation and flat levels all contribute exact counts', () => {
    partition('sqrt(x+a)=x', { 0: '(-inf;-1/4)', 1: '{-1/4} U (0;+inf)', 2: '(-1/4;0]' });
    partition('sqrt(a-x^2)=x+1', { 0: '(-inf;1/2)', 1: '{1/2} U (1;+inf)', 2: '(1/2;1]' });
    partition('1-2x=sqrt(2a+3x-1)', { 0: '(-inf;-1/4)', 1: '[-1/4;+inf)' });
    partition('2sqrt(x+a)=2x', { 0: '(-inf;-1/4)', 1: '{-1/4} U (0;+inf)', 2: '(-1/4;0]' });
    partition('(x+a)^(1/2)=x', { 0: '(-inf;-1/4)', 1: '{-1/4} U (0;+inf)', 2: '(-1/4;0]' });
    partition('sqrt(ax)=x', { 1: '(-inf;0]', 2: '(0;+inf)' });
    const r = partition('sqrt(ax+1)=x+1', { 1: '(-inf;1) U {2}', 2: '[1;2) U (2;+inf)' });
    exact(r.steps.find((s) => s.rule === 'parameter-before-division').data.fixed, '{0}');
    partition('sqrt(ax+1)=x-1', { 0: '(-inf;-1)', 1: '[-1;+inf)' });
    partition('sqrt(ax)=x+1', { 0: '(0;4)', 1: '(-inf;0] U {4}', 2: '(4;+inf)' });
    partition('sqrt(ax^2)=x', { 1: '(-inf;1) U (1;+inf)', Infinity: '{1}' });
    partition('sqrt(x^2+a)=x', { 0: '(-inf;0) U (0;+inf)', Infinity: '{0}' });
    partition('sqrt(a+x)=-x^2', { 0: '(-inf;0) U (0;+inf)', 1: '{0}' });
    partition('sqrt(a+x)=-2', { 0: 'R' });
    partition('sqrt(a+x^2)=x^2-1', { 0: '(-inf;-5/4)', 2: '{-5/4} U (-1;+inf)', 4: '(-5/4;-1]' });
    partition('sqrt(a+x^2)=1-x^2', { 0: '(-inf;-1) U (1;+inf)', 1: '{1}', 2: '[-1;1)' });
});

const innerWork = 'sqrt(x+a)=x; N=2\nx+a>=0\nx>=0\n\nx+a=x^2\nx^2-x-a=0\nD=1+4a\nD>0\na>-1/4\nS=1\nP=-a\nP>=0\na<=0\n\n-1/4<a<=0';
const fixedWork =
    'sqrt(ax+1)=x+1; N=2\nx>=-1\nax+1=(x+1)^2\nax=x^2+2x\nx(x+2-a)=0\nx=0\na=x+2\n\na=1:\n  x=-1 or x=0\n  N=2\n1<a<2:\n  N=2\na=2:\n  x=0\n  N=1\na>2:\n  N=2\n\n1<=a<2 or a>2';
const changeWork = 'sqrt(a-x^2)=x+1; N=2\nt=x+1\nt>=0\nx=t-1\n2t^2-2t+1-a=0\nD=8a-4\nD>0\nS=1\nP=(1-a)/2\nP>=0\n1/2<a<=1';
const multiWork =
    'sqrt(a+x^2)=x^2-1; N=4\nt=x^2-1\nt>=0\nx^2=t+1\nt^2-t-a-1=0\n\n-5/4<a<-1:\n  N(t)=2\n  N(x)=4\n\na=-1:\n  t^2-t=0\n  t=0 or t=1\n\n  t=0:\n    x^2=1\n    x=±1\n    N(x)=2\n\n  t=1:\n    x^2=2\n    x=±sqrt(2)\n    N(x)=2\n\n  N(t)=2\n  N(x)=4\n\n-5/4<a<=-1';
const vertexWork =
    'sqrt(a+x^2)=1-x^2; N=2\n-1<=x<=1\nlet t=1-x^2\n0<=t<=1\nx^2=1-t\na=t^2+t-1\n\na=-1:\n  t=0\n  x=-1 or x=1\n  N(t)=1\n  N(x)=2\n\n-1<a<1:\n  N(t)=1\n  N(x)=2\n\na=1:\n  t=1\n  N(t)=1\n  x=0\n  N(x)=1\n\n-1<=a<1';

test('the radicand restriction alone cannot verify squaring. A saved root survives division', () => {
    for (const lang of ['en', 'ru']) {
        for (const text of [
            innerWork,
            fixedWork,
            changeWork,
            changeWork.replace('t=x+1', 't=sqrt(a-x^2)'),
            "sqrt(a-x^2)=x+1; N=2\nx>=-1\na-x^2=(x+1)^2\na=2x^2+2x+1\n\nf(x)=2x^2+2x+1\nf'(x)=4x+2\nf'(x)=0\nx=-1/2\nmin(-1/2)=1/2\nf(-1)=1\n\na=1/2:\n  x=-1/2\n  N=1\n1/2<a<1:\n  N=2\na=1:\n  x=-1 or x=0\n  N=2\n\n1/2<a<=1",
            'sqrt(ax)=x; N=2\nx>=0\nax=x^2\nx(x-a)=0\nx=0 or x=a\n\na=0:\n  x=0\n  N=1\n\na>0:\n  N=2\n\na>0',
        ])
            assert.ok(E.checkSolution(text, { lang }).complete, text);
        const omitted = E.checkSolution(innerWork.replace('x>=0', ''), { lang });
        assert.equal(omitted.kind, 'conditional');
        assert.equal(omitted.firstIssueLine, 5);
        const restored = E.checkSolution(innerWork.replace('x>=0', '').replace('D=', '0<=x\nD='), { lang });
        assert.equal(restored.checks[3].code, 'verified');
        assert.ok(restored.complete);
        for (const [s, old, wrong, code] of [
            [innerWork, 'x+a>=0', 'x+a>0', 'wrong-radicand'],
            [innerWork, 'x>=0', 'x>0', 'wrong-radical-guard'],
            [innerWork, 'D=1+4a', 'D=1-4a', 'wrong-discriminant'],
            [innerWork, '-1/4<a<=0', '-1/4<=a<=0', 'extra-parameters'],
            [fixedWork, 'x=0\na=x+2', 'a=x+2', 'lost-fixed-root'],
            [fixedWork, 'x=0\n  N=1', 'x=0\n  N=2', 'wrong-root-count'],
            [changeWork, 'x=t-1', 'x=t+1', 'wrong-radical-change'],
        ]) {
            const r = E.checkSolution(s.replace(old, wrong), { lang });
            assert.equal(r.kind, 'incorrect', wrong);
            const bad = r.checks.find((c) => c.line === r.firstIssueLine);
            assert.equal(bad.code, code, wrong);
            if (code === 'lost-fixed-root') exact(bad.lost, '{0}');
        }
    }
});

test('nested substitution cases preserve the signs and count values of t and x separately', () => {
    for (const lang of ['en', 'ru']) {
        const work = multiWork.replaceAll(' or ', lang === 'ru' ? ' или ' : ' or ').replaceAll('\n', '\r\n');
        const r = E.checkSolution(work, { lang });
        assert.ok(r.complete);
        const local = r.checks.find((c) => c.line === 17);
        assert.equal(local.caseLine, 15);
        assert.equal(local.code, 'radical-preimage');
        assert.ok(E.checkSolution(vertexWork, { lang }).complete);
        for (const [source, line, replacement, code] of [
            [multiWork, 4, 'x^2=t-1', 'wrong-radical-change'],
            [multiWork, 8, '  N(t)=4', 'wrong-root-count'],
            [multiWork, 17, '    x=1', 'wrong-preimage'],
            [multiWork, 18, '    N(x)=1', 'wrong-root-count'],
            [multiWork, 20, '  t=2:', 'wrong-substitution-case'],
            [multiWork, 22, '    x=±1', 'wrong-preimage'],
            [multiWork, 25, '  N(t)=4', 'wrong-root-count'],
            [vertexWork, 4, 't>=0', 'wrong-radical-range'],
            [vertexWork, 22, '  N(x)=2', 'wrong-root-count'],
        ]) {
            const bad = E.checkSolution(source.split('\n').with(line - 1, replacement), { lang });
            assert.equal(bad.kind, 'incorrect', replacement);
            assert.equal(bad.firstIssueLine, line, replacement);
            assert.equal(bad.checks.find((c) => c.line === line).code, code);
        }
        const missed = E.checkSolution(
            multiWork.split('\n').filter((_, i) => i < 19 || i >= 23),
            { lang },
        );
        assert.equal(missed.kind, 'conditional');
        assert.equal(missed.firstIssueLine, 15);
        exact(missed.checks.find((c) => c.code === 'missing-cases').lost, '{1}');
    }
});

test('the sign of a named polynomial and a separate case at the common zero can close pending checks', () => {
    const fixed = 'sqrt(ax)=x; N=2\nx>=0\nax=x^2\n\nx=0:\n  0*a=0\n  0=0\n  N=1\n\nx>0:\n  a=x\n\na=0:\n  x=0\n  N=1\na>0:\n  N=2\n\na>0';
    assert.ok(E.checkSolution(fixed).complete);
    assert.ok(E.checkSolution(fixed.replace('x>=0', '')).complete);
    assert.ok(E.checkSolution(fixed.replace('x>0:', 'x!=0:')).complete);
    assert.ok(E.checkSolution(fixedWork.replace('x=0\na=x+2', 'x=0\nx!=0\na=x+2')).complete);
    const partial = fixed.replace('  a=x', '  a=x\n  a=1:\n    x=1\n    N=1');
    assert.equal(E.checkSolution(partial).kind, 'conditional');
    const split = partial.replace('    N=1', '    N=1\n  0<a<1 or a>1:\n    N=1');
    assert.ok(E.checkSolution(split).complete);
    assert.equal(E.checkSolution(split.replace('    N=1', '    N=2')).kind, 'incorrect');
    const wrong = E.checkSolution(fixed.replace('0*a=0', '0*a=1'));
    assert.equal(wrong.firstIssueLine, 6);
    assert.equal(wrong.checks.find((c) => c.line === 6).code, 'wrong-fixed-root');
    const guarded = E.checkSolution(multiWork.replace('t=x^2-1', 'a+x^2=(x^2-1)^2\nt=x^2-1'));
    assert.ok(guarded.complete);
    assert.equal(guarded.checks[2].code, 'verified');
    const renamed = ['sqrt(x+a)=x; N=2', 't=x', 't^2-t-a=0', '-1/4<a<=0'];
    assert.equal(E.checkSolution(renamed).kind, 'conditional');
    assert.ok(E.checkSolution(renamed.toSpliced(3, 0, 't>=0')).complete);
    assert.ok(E.checkSolution(renamed.with(1, 't=sqrt(x+a)')).complete);
});
