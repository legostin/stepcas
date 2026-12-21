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
        r.steps.some((s) => s.rule === 'parameter-radical'),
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
    for (const task of ['sqrt(x)+sqrt(4-x)=a', 'sqrt(a+x)=x', 'sqrt(x^3+1)=x+a', 'sqrt(x+1)*(x/x)=a', 'sqrt(x+1)=x+a/a+a']) {
        const r = E.checkStep(task, 'a>=0', { want: 1 });
        assert.equal(r.kind, 'unsupported', task);
    }
});
