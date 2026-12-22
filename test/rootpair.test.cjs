// Independent level counts and student work for two real square roots.
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
let E, run;
before(async () => {
    E = await import('../src/index.js');
    ({ run } = await import('../demo/run.js'));
});

function partition(q, counts) {
    const r = E.solveWithParameter(q);
    assert.equal(r.method, 'graphical', q);
    assert.ok(r.steps.some((s) => s.rule === 'parameter-two-domain'));
    assert.equal(r.rootCounts.length, Object.keys(counts).length, q);
    let union = E.parseIntervalSet('∅');
    for (const { count, set } of r.rootCounts) {
        assert.ok(set.equals(E.parseIntervalSet(counts[count])), q + ' N=' + count + ' ' + set.toText('en'));
        assert.ok(union.intersect(set).isEmpty());
        union = union.union(set);
        for (const lang of ['ru', 'en']) assert.ok(E.checkStep(q, set.toText(lang), { want: count, lang }).complete, q);
    }
    assert.ok(union.isAll());
    return r;
}

test('162 quarter circles agree with projection onto a fixed vector, including both endpoints', () => {
    for (const k of [1, 2, 3])
        for (const m of [1, 2, 4])
            for (const w of [1, 3, 5])
                for (const h of [-1, 0, 3])
                    for (const sign of [1, -1]) {
                        const q = k + 'sqrt(x-(' + h + '))' + (sign === 1 ? '+' : '-') + m + 'sqrt(' + (w + h) + '-x)=a';
                        const want = sign === 1 ? 'two-roots' : 'one-root';
                        const key =
                            sign === 1
                                ? '[' + Math.max(k, m) + 'sqrt(' + w + ');sqrt(' + (k * k + m * m) * w + '))'
                                : '[-' + m + 'sqrt(' + w + ');' + k + 'sqrt(' + w + ')]';
                        assert.ok(E.solveWithParameter(q, { want }).set.equals(E.parseIntervalSet(key)), q);
                        assert.ok(E.checkStep(q, key, { want }).complete, q);
                        assert.ok(run('parameter', { q, want }, 'en').plot, q);
                    }
});

test('unbounded rays have exact one-sided limits even when the leading radicals cancel', () => {
    const r = partition('sqrt(x+3)-sqrt(x-1)=a', { 0: '(-inf;0] U (2;+inf)', 1: '(0;2]' });
    assert.ok(r.steps.some((s) => s.rule === 'parameter-two-limit'));
    partition('2sqrt(x)-sqrt(4x+1)=a', { 0: '(-inf;-1) U [0;+inf)', 1: '[-1;0)' });
    partition('sqrt(2x+2)-sqrt(x)=a', { 0: '(-inf;1)', 1: '{1} U (sqrt(2);+inf)', 2: '(1;sqrt(2)]' });
    partition('sqrt(x^2+1)-sqrt((x-1)^2+1)=a', { 0: '(-inf;-1] U [1;+inf)', 1: '(-1;1)' });
    partition('sqrt(x^2+1)-sqrt(x^2+4)=a', { 0: '(-inf;-1) U [0;+inf)', 1: '{-1}', 2: '(-1;0)' });
});

test('degenerate domains, separate arcs, isolated tangencies and horizontal intervals', () => {
    partition('sqrt(x-1)+sqrt(-x)=a', { 0: '(-inf;+inf)' });
    partition('sqrt(x)+sqrt(-x)=a', { 0: '(-inf;0) U (0;+inf)', 1: '{0}' });
    partition('sqrt(4x)-2sqrt(x)=a', { 0: '(-inf;0) U (0;+inf)', Infinity: '{0}' });
    partition('sqrt(x^2)+sqrt((x-2)^2)=a', { 0: '(-inf;2)', 2: '(2;+inf)', Infinity: '{2}' });
    partition('sqrt(4-x^2)+sqrt(x^2-1)=a', { 0: '(-inf;sqrt(3)) U (sqrt(6);+inf)', 2: '{sqrt(6)}', 4: '[sqrt(3);sqrt(6))' });
    partition('sqrt(9-x^2)-sqrt(x^2-1)=a', { 0: '(-inf;-2sqrt(2)) U (2sqrt(2);+inf)', 2: '[-2sqrt(2);2sqrt(2)]' });
});

function review(text, kind, issue = null, code) {
    for (const lang of ['ru', 'en']) {
        const r = E.checkSolution(text, { lang });
        assert.equal(r.kind, kind, text + ' ' + r.checks.map((c) => c.code));
        assert.equal(r.firstIssueLine, issue, text);
        if (code) assert.equal(r.checks.find((c) => c.line === issue)?.code, code, text);
        if (kind === 'correct') assert.equal(r.complete, true, text);
    }
}
const task = 'sqrt(x)+sqrt(4-x)=a; N=2',
    domain = '0<=x<=4',
    once = '2sqrt(x(4-x))=a^2-4',
    twice = '4x(4-x)=(a^2-4)^2',
    answer = '2<=a<2sqrt(2)';
const work = (...lines) => [task, ...lines, answer].join('\n');

test('late sign checks keep the first unresolved physical line, independent of order', () => {
    review(work(domain, '', once, '', twice, 'a>=0'), 'conditional', 6, 'squared');
    review(work(domain, '', once, '', twice, 'a^2>=4'), 'conditional', 4, 'squared');
    review(work('x>=0', once, twice, 'a>=2'), 'conditional', 3);
    review(work('x>=0', once, twice, 'a>=2', 'x<=4'), 'correct');
    review(work(domain, once, twice, 'a>=0', 'a^2>=4'), 'correct');
    review(work(domain, once, twice, 'a^2>=4', 'a>=0').replaceAll('\n', '\r\n'), 'correct');
    review(work(domain, 'a>=2', '(sqrt(x)+sqrt(4-x))^2=a^2', 'sqrt(x)sqrt(4-x)=(a^2-4)/2', twice), 'correct');
    review(work(domain, 'a>=2', twice, 'x^2-4x+(a^2-4)^2/4=0', 'D=16-(a^2-4)^2', 'D>0'), 'correct');
    review(work(domain, 'S=a', 'P=(a^2-4)/2', 'D=8-a^2', 'S>=0', 'P>=0', 'D>0'), 'correct');
    review(work(domain, 'D=8+a^2'), 'incorrect', 3, 'wrong-discriminant');
});

test('detect the first algebra error even with a correct final line', () => {
    review(work('0<x<=4'), 'incorrect', 2, 'wrong-graph-domain');
    review(work(domain, 'a>=0', '-2sqrt(x(4-x))=a^2-4'), 'incorrect', 4, 'wrong-first-square');
    review(work(domain, 'a>=2', once, '4x(4-x)=(a^2+4)^2'), 'incorrect', 5, 'wrong-second-square');
    review(work(domain, 'a>=2', '4ax(4-x)=a(a^2-4)^2'), 'incorrect', 4, 'wrong-second-square');
    review(work(domain, 'a=-2:', '  x=0 or x=4', answer + ':', '  N=2'), 'incorrect', 4, 'parameter-roots');
    review(work(domain, 'a=1:', '  N=2', answer + ':', '  N=2'), 'incorrect', 4, 'wrong-root-count');
    review(task + '\na>=0', 'incorrect', 2);
    review(task + '\na>=2', 'incorrect', 2);
});

test('a difference uses the sign of the difference of squares before the first square', () => {
    const q = ['sqrt(x)-sqrt(4-x)=a; N=1', domain, 'a(2x-4)>=0', '-2sqrt(x(4-x))=a^2-4', '4-a^2>=0', twice, '-2<=a<=2'].join('\n');
    review(q, 'correct');
    review(q.replace('2x-4', '4-2x'), 'incorrect', 3, 'wrong-dual-sign');
    review(q.replace('a(2x-4)>=0', ''), 'conditional', 4);
    review(q.replace('4-a^2>=0', ''), 'correct');
    review(q.replaceAll('x', 't').replaceAll('a', 'b').replace('; N=', '; N(t)='), 'correct');
});

test('equivalent derivatives, domain holes, removable cusps and a flat segment', () => {
    review(work('f(x)=sqrt(4-x)+sqrt(x)', "f'(x)=(sqrt(4-x)-sqrt(x))/(2sqrt(x(4-x)))", "f'(x)=0", '4-x=x', 'x=2', 'max(2)=2sqrt(2)'), 'correct');
    review(work("f'(x)=(sqrt(4-x)+sqrt(x))/(2sqrt(x(4-x)))"), 'incorrect', 2, 'wrong-derivative');
    review(work("f'(4)=0"), 'incorrect', 2, 'graph-boundary');
    review(work("f'(x)=1/(2sqrt(x))-1/(2sqrt(4-x))+0/(x-1)"), 'incorrect', 2, 'graph-domain');
    review("sqrt(x^2)+sqrt((x-2)^2)=a; N=∞\nf(x)=|x|+|x-2|\nf'(x)=0\n0<x<2\na=2", 'correct');
    review("sqrt(x^2)-sqrt(4x^2)/2=a; N=∞\nf'(0)=0\na=0", 'correct');
});

test('two names for the complementary radicals preserve signs, the circle equation and the cross term', () => {
    const q =
        'sqrt(x)+sqrt(4-x)=a; N=2\n0<=x<=4\nu=sqrt(x)\nv=sqrt(4-x)\nu>=0\nv>=0\n\nu+v=a\nu^2+v^2=4\nu^2+2uv+v^2=a^2\n2uv=a^2-4\n\nS=a\nP=(a^2-4)/2\nD=8-a^2\nS>=0\nP>=0\nD>0\n2<=a<2sqrt(2)';
    review(q, 'correct');
    review(q.replace('u=sqrt(x)', 'let u=sqrt(x)>=0').replace('v=sqrt(4-x)', 'пусть v=sqrt(4-x)>=0'), 'correct');
    review(q.replace('v=sqrt(4-x)', 'v=sqrt(x)'), 'incorrect', 4, 'wrong-dual-name');
    review(q.replace('u>=0', 'u>0'), 'incorrect', 5, 'wrong-dual-range');
    review(q.replace('u+v=a', 'u-v=a'), 'incorrect', 8, 'wrong-dual-relation');
    review(q.replace('v^2=4', 'v^2=5'), 'incorrect', 9, 'wrong-dual-relation');
    review(q.replace('2uv=a', '2uv=-a'), 'incorrect', 11, 'wrong-first-square');
    review(q.replaceAll('u', 'r').replaceAll('v', 'z'), 'correct');
});
