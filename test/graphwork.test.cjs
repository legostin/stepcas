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
    const r = E.solveWithParameter(task, { want: 3 });
    assert.equal(r.method, 'graphical', task);
    assert.ok(
        r.steps.some((s) => s.rule === 'parameter-images'),
        task,
    );
    assert.deepEqual(
        r.rootCounts.map((c) => String(c.count)),
        Object.keys(counts),
    );
    let seen = E.parseIntervalSet('∅');
    for (const { count, set } of r.rootCounts) {
        exact(set, counts[count]);
        assert.ok(seen.intersect(set).isEmpty());
        seen = seen.union(set);
        for (const lang of ['en', 'ru']) {
            const answer = set.toText(lang);
            assert.equal(E.checkStep(task, answer, { want: count, lang }).complete, true, task + ' → ' + answer);
        }
    }
    assert.ok(seen.isAll());
    return r;
}

test('horizontal levels count distinct abscissas even at repeated critical heights', () => {
    const r = partition('x^4-2x^2=a', { 0: '(-inf;-1)', 2: '{-1} U (0;+inf)', 3: '{0}', 4: '(-1;0)' });
    const points = r.steps.find((s) => s.rule === 'parameter-heights').data.points;
    assert.deepEqual(
        points.map((p) => p.extremum),
        ['min', 'max', 'min'],
    );
    partition('x^3=a', { 1: 'R' });
    partition('x^6-3x^4+3x^2=a', { 0: '(-inf;0)', 1: '{0}', 2: '(0;+inf)' });
    partition('x^3-6x=a', { 1: '(-inf;-4sqrt(2)) U (4sqrt(2);+inf)', 2: '{-4sqrt(2);4sqrt(2)}', 3: '(-4sqrt(2);4sqrt(2))' });
});

test('the two extrema remain distinct even when their heights are less than 10^-16 apart', () => {
    const k = '1/500000000000000000';
    const task = 'x^3-3x/1000000000000=a';
    partition(task, { 1: '(-inf;-' + k + ') U (' + k + ';+inf)', 2: '{-' + k + ';' + k + '}', 3: '(-' + k + ';' + k + ')' });
    assert.equal(E.checkStep(task + '; N=3', '∅').kind, 'incorrect');
    assert.equal(E.checkStep(task + '; N=2', 'a=0').kind, 'incorrect');
});

test('poles, removable holes, horizontal asymptotes and roots shared by all levels', () => {
    partition('1/(x^2-1)=a', { 0: '(-1;0]', 1: '{-1}', 2: '(-inf;-1) U (0;+inf)' });
    partition('1/(x-2)^2=a', { 0: '(-inf;0]', 2: '(0;+inf)' });
    partition('(x^2-1)/(x-1)=a', { 0: '{2}', 1: '(-inf;2) U (2;+inf)' });
    partition('(x-1)^3/(x-1)=a', { 0: '(-inf;0]', 2: '(0;+inf)' });
    partition('x^4=ax', { 1: '{0}', 2: '(-inf;0) U (0;+inf)' });
    partition('x^3-3x=a/x', { 0: '(-inf;-9/4)', 2: '{-9/4} U [0;+inf)', 4: '(-9/4;0)' });
    partition('(x-2)/(x-2)=a', { 0: '(-inf;1) U (1;+inf)', Infinity: '{1}' });
    assert.equal(E.checkStep('x^4=ax; N=2', 'x^3=a').checks[0].code, 'graph-rewrite');
    assert.equal(E.checkStep('x^4=ax; N=2', '2x^4=2ax').kind, 'correct');
    assert.equal(E.checkStep('(x^2-1)/(x-1)=a; N=0', 'x+1=a').checks[0].code, 'graph-rewrite');
});

test('a corner, a stationary inflection and a flat segment require different reasoning', () => {
    partition('x^2-4|x|=a', { 0: '(-inf;-4)', 2: '{-4} U (0;+inf)', 3: '{0}', 4: '(-4;0)' });
    partition('|x^2-4|=a', { 0: '(-inf;0)', 2: '{0} U (4;+inf)', 3: '{4}', 4: '(0;4)' });
    partition('|x-1|+|x+1|=a', { 0: '(-inf;2)', 2: '(2;+inf)', Infinity: '{2}' });
    partition('x+|x|=a', { 0: '(-inf;0)', 1: '(0;+inf)', Infinity: '{0}' });
    assert.equal(E.checkStep('x^3=a; N=1', 'max(0)=0').checks[0].code, 'wrong-extremum');
    assert.equal(E.checkStep('x^2-4|x|=a; N=4', "f'(0)=0").checks[0].code, 'graph-corner');
    assert.equal(E.checkStep('x^2-4|x|=a; N=4', 'max(0)=0').kind, 'correct');
});

const cubic = 'x^3-3x=a; N=3';
test('physical lines, intermediate equalities and the roots at a tangent level', () => {
    for (const lang of ['ru', 'en']) {
        const or = lang === 'ru' ? ' или ' : ' or ';
        const lines = [
            '',
            cubic,
            '',
            '  f(x)=x(x^2-3)',
            '  f′(x)=3x^2-3=3(x-1)(x+1)=0',
            '  x=-1' + or + 'x=1',
            '',
            '  f(-1)=(-1)^3-3(-1)=2',
            '  f(1)=-2',
            '',
            'a=2:',
            '\t(x+1)^2(x-2)=0',
            '\tx=-1' + or + 'x=2',
            '\tN=2',
            '-2<a<2:',
            '  N=3',
            '',
            '-2<a<2',
        ];
        const result = E.checkSolution(lines.join('\r\n'), { lang });
        assert.equal(result.complete, true);
        assert.equal(result.checks.find((c) => c.line === 13).caseLine, 11);
        assert.equal(result.checks.find((c) => c.line === 13).code, 'parameter-equation');
        for (const [index, text, code] of [
            [3, 'f(x)=x(x^2+3)', 'wrong-function'],
            [4, "f'(x)=3x^2+3=3(x-1)(x+1)=0", 'wrong-derivative'],
            [5, 'x=1', 'wrong-derivative-set'],
            [7, 'f(-1)=1=2', 'wrong-graph-value'],
            [12, '  x=2', 'parameter-roots'],
            [13, '  N=3', 'wrong-root-count'],
        ]) {
            const bad = E.checkSolution(lines.with(index, text), { lang });
            assert.equal(bad.firstIssueLine, index + 1, text);
            assert.equal(bad.kind, 'incorrect', text);
            assert.equal(bad.checks.find((c) => c.line === index + 1).code, code);
            assert.equal(bad.complete, false);
            const message = E.localize(bad, lang).steps.find((s) => s.rule === 'student-incorrect').text;
            assert.equal(/[а-яё]/i.test(message), lang === 'ru');
        }
    }
});

test('strict and weak signs keep stationarity and exclusions separate', () => {
    const q = 'x+1/x=a; N=0';
    const lines = [q, 'x!=0', "f'(x)=(x^2-1)/x^2", "f'(x)<0", '-1<x<0 or 0<x<1', "f'(x)>=0", 'x<=-1 or x>=1', '-2<a<2'];
    assert.ok(E.checkSolution(lines).complete);
    const bad = E.checkSolution(lines.with(4, '-1<x<1'));
    assert.equal(bad.firstIssueLine, 5);
    exact(bad.checks.find((c) => c.line === 5).added, '{0}');
    assert.equal(E.checkStep(q, 'x∈R').checks[0].code, 'wrong-graph-domain');
    assert.equal(E.checkStep(q, 'f(0)=0').checks[0].code, 'graph-excluded');
    assert.equal(E.checkStep(cubic, "f'(x)=(3x^3-3x)/x").checks[0].code, 'graph-domain');
    assert.equal(E.checkStep(cubic, 'f(1)=-2.000000000000000001').checks[0].code, 'wrong-graph-value');
    assert.equal(E.checkStep(cubic, 'f(-1)=2').complete, false);
});

test('x cases have local derivatives and never cover a parameter case', () => {
    const task = 'x^2-4|x|=a; N=4';
    const work = [task, 'x<0:', "  f'(x)=2x+4", "  f'(x)=0", '  x=-2', 'x>0:', "  f'(x)=2x-4", "  f'(x)=0", '  x=2', 'max(0)=0', '-4<a<0'];
    assert.ok(E.checkSolution(work).complete);
    assert.equal(E.checkSolution(work.with(6, "  f'(x)=2x+4")).firstIssueLine, 7);
    assert.equal(E.checkSolution(work.with(4, '  x=2')).firstIssueLine, 5);
    assert.equal(E.checkSolution([task, 'x=0:', '  f(x)=1', '-4<a<0']).kind, 'incorrect');
    const half = E.checkSolution([task, 'x<0:', "  f'(x)=2x+4", '-2<a<0:', '  N=4']);
    assert.equal(half.kind, 'conditional');
    exact(half.checks.at(-2).lost, '(-4;-2]');
});

test('alternate letters, a quadratic graph and safe refusals outside the exact graph method', () => {
    assert.ok(E.checkSolution(['y^3-3y=t; N(y)=3', "g'(y)=3y^2-3", 'g(-1)=2', 'g(1)=-2', '-2<t<2']).complete);
    assert.ok(E.checkSolution(['x^2=a; N=2', "f'(x)=2x", 'min(0)=0', 'a>0']).complete);
    assert.equal(E.solveWithParameter('x^3=a+a/a', { want: 1 }).kind, 'unsupported');
    for (const task of ['x^3=a+a/a', 'x^3+a*x=a^2', 'x*e^(-x)=a', 'sqrt(x)+sqrt(4-x)+sqrt(x+1)=a'])
        assert.equal(E.checkStep(task + '; N=1', 'a∈R').kind, 'unsupported', task);
});

test('all three levels of the graph generators give exact keys in both languages', () => {
    for (const family of ['param-cubic', 'param-quartic', 'param-pole']) {
        for (const level of [1, 2, 3])
            for (let seed = 1; seed <= 12; seed++) {
                const t = E.generateTask(family, { seed, level });
                const result = E.solveWithParameter(t);
                exact(result.set, t.answer.set);
                for (const lang of ['ru', 'en']) {
                    assert.equal(E.checkStep(t.task, result.set.toText(lang), { want: t.want, lang }).complete, true, t.task);
                    assert.equal(E.checkStep(t.task, result.set.complement().toText(lang), { want: t.want, lang }).kind, 'incorrect', t.task);
                }
            }
    }
});
