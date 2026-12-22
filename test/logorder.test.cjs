// Exact order, original domains and student branches for variable bases.
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
let E, run;
before(async () => {
    E = await import('../src/index.js');
    ({ run } = await import('../demo/run.js'));
});

function compare(q, expected, domain) {
    const r = E.solveInequality(q);
    assert.ok(
        r.steps.some((s) => s.rule === 'base-domain'),
        q,
    );
    assert.equal(r.approx, false, q);
    const key = E.parseIntervalSet(expected);
    assert.ok(r.set.equals(key), q + ' -> ' + r.set.toText('en') + ' vs ' + expected);
    if (domain) assert.ok(r.odz.set.equals(E.parseIntervalSet(domain)), q);
    assert.ok(r.set.minus(r.odz.set).isEmpty());
    const fast = E.solveInequality(q, 'x', { steps: false });
    assert.ok(fast.set.equals(key));
    assert.deepEqual(fast.steps, []);
    for (const lang of ['ru', 'en']) {
        const answer = r.set.toText(lang);
        assert.equal(E.checkStep(q, answer, { lang }).complete, true, q + ' -> ' + answer);
    }
    return r;
}

test('320 shifted comparisons with coincident boundaries, sign changes and excluded endpoints', () => {
    // In the first problem the sign is that of (u-1)(x-k).
    // In the second it is that of u-1 except for equality at u=2.
    for (const h of [-4, 0, 1, 5])
        for (const k of [-2, -1, 0, 1, 2, 3, 4, 5, 7, 9])
            for (const op of ['<', '<=', '>', '>=']) {
                const u = '(x-(' + h + '))',
                    target = '(x-(' + k + '))';
                // Vary the logarithm's constant too, independently of the power.
                const b = 2 + Math.abs(k);
                for (const [q, second, log] of [
                    [u + '^' + target + op + '1', k, false],
                    ['log_' + u + '(' + b + ')+log_' + b + u + op + '2', h + b, true],
                ]) {
                    const first = h + 1,
                        cuts = [...new Set([h, first, second].filter((v) => v >= h))].sort((a, b) => a - b);
                    const parts = [];
                    function holds(x) {
                        if (x <= h || (log && x === first)) return false;
                        if (x === first || x === second) return op.length === 2;
                        const sign = log ? x - first : (x - first) * (x - second);
                        return op.startsWith('<') ? sign < 0 : sign > 0;
                    }
                    for (let i = 0; i < cuts.length; i++) {
                        const c = cuts[i],
                            d = cuts[i + 1];
                        if (holds(c)) parts.push('{' + c + '}');
                        if (holds(d == null ? c + 1 : (c + d) / 2)) parts.push('(' + c + ';' + (d ?? '+inf') + ')');
                    }
                    const r = compare(q, parts.join(' U ') || '∅');
                    assert.equal(E.checkStep(q, r.set.complement().toText('en')).kind, 'incorrect');
                }
            }
});

test('a decreasing logarithm reverses the order, but one is a separate case for powers', () => {
    const d = '(0;1) U (1;+inf)';
    const r = compare('log_x(4)<=2', '(0;1) U [2;+inf)', d);
    const cases = r.steps.find((s) => s.rule === 'base-cases').sub;
    assert.deepEqual(
        cases.map((c) => c.data.condition.op),
        ['>=', '<='],
    );
    assert.ok(cases[0].data.set.equals(E.parseIntervalSet('(0;1)')));
    compare('2>=log_x(4)', '(0;1) U [2;+inf)', d);
    compare('log_x(3)>=-1', '(0;1/3] U (1;+inf)', d);
    compare('log_x(4)>=1/2', '(1;16]', d);
    compare('log_(x^2)(4)>=1', '[-2;-1) U (1;2]');
    compare('log_(x/(x-2))(2)>0', '(2;+inf)', '(-inf;0) U (2;+inf)');
    compare('log_x(x-2)>log_x(2-x)', '∅', '∅');
    const p = compare('x^(x-2)>=1', '(0;1] U [2;+inf)', '(0;+inf)');
    assert.deepEqual(
        p.steps.find((s) => s.rule === 'base-cases').sub.map((c) => c.rule),
        ['base-decreasing', 'base-one', 'base-increasing'],
    );
    compare('(x-1)^(1/(x-3))>=1', '(1;2] U (3;+inf)', '(1;3) U (3;+inf)');
    compare('x^x>-x', '(0;+inf)');
    compare('0>=x^x', '∅');
    compare('(x^2+1)^x>2^x', '(-1;0) U (1;+inf)');
    compare('(x-4)^x>(x-5)^x', '(5;+inf)');
    compare('x^log_2(x)<=x^3/4', '[2;4]');
});

test('change of base preserves original poles, zeros and multiplicities', () => {
    compare('log_x(2)+log_x(8)<=4', '(0;1) U [2;+inf)');
    compare('log_x(2)+log_x(3)>=log_x(6)', '(0;1) U (1;+inf)');
    compare('log_x((x-2)/(x-2))>=0', '(0;1) U (1;2) U (2;+inf)');
    compare('log_x(4)/log_x(2)>1', '(0;1) U (1;+inf)');
    compare('log_x(2)*log_(x-1)(3)<0', '(1;2)');
    compare('log_x(2)>log_(x-1)(2)', '(1;2)', '(1;2) U (2;+inf)');
    compare('log_x(4)^2>1', '(1/4;1) U (1;4)');
    compare('log_x(2)+log_2(x)!=2', '(0;1) U (1;2) U (2;+inf)');
    compare('(log_x(2)-1)/(log_x(2)+1)>0', '(1/2;1) U (1;2)', '(0;1/2) U (1/2;1) U (1;+inf)');
    const r = compare('log_x(2)+log_2(x)>=5/2', '(1;sqrt(2)] U [4;+inf)');
    assert.ok(r.steps.some((s) => s.rule === 'base-factorization'));
    assert.ok(r.steps.find((s) => s.rule === 'base-signs').sub.every((s) => s.rule === 'base-factor'));
});

test('irrational exponents stay symbolic through the inverse substitution', () => {
    const r = compare('log_x(2)+log_2(x)>=3', '(1;2^((3-sqrt(5))/2)] U [2^((3+sqrt(5))/2);+inf)');
    assert.ok(r.steps.find((s) => s.rule === 'base-coordinate').sub.length);
    assert.match(r.set.toText('en'), /sqrt\(5\)/);
    compare('log_(2x-1)(3)+log_3(2x-1)>4', '(1;1/2+3^(2-sqrt(3))/2) U (1/2+3^(2+sqrt(3))/2;+inf)');
    compare('log_x(2)^2>=2', '[2^(-sqrt(2)/2);1) U (1;2^(sqrt(2)/2)]');
    compare('log_x(2)+log_2(x)<=1', '(0;1)');
    compare('x^log_2(x)>=2x', '(0;2^((1-sqrt(5))/2)] U [2^((1+sqrt(5))/2);+inf)');
});

test('exact equation solutions include base one and exclude invalid logarithm bases', () => {
    for (const [q, answer] of [
        ['x^x=x^2', '{1;2}'],
        ['x^x=x^400', '{1;400}'],
        ['(x^2+1)^x=2^x', '{-1;0;1}'],
        ['log_x(2)+log_2(x)=3', '{2^((3-sqrt(5))/2);2^((3+sqrt(5))/2)}'],
        ['log_x(2)+log_2(x)=5/2', '{sqrt(2);4}'],
        ['log_x(4)^2=1', '{1/4;4}'],
        ['x^log_2(x)=4x', '{1/2;4}'],
    ]) {
        const r = E.solveEquation(q);
        assert.equal(r.kind, 'roots', q);
        assert.ok(!r.numeric);
        assert.ok(E.IntervalSet.points(r.roots.map((c) => c.node)).equals(E.parseIntervalSet(answer)));
        assert.ok(r.check.every((c) => c.ok));
        assert.equal(E.checkStep(q, answer).complete, true, q);
    }
    const identity = E.solveEquation('log_x(2)+log_x(3)=log_x(6)');
    assert.equal(identity.kind, 'all');
    assert.ok(identity.set.equals(E.parseIntervalSet('(0;1) U (1;+inf)')));
    assert.equal(E.solveEquation('log_x(2)=log_(x-1)(2)').kind, 'none');
});

test('physical error lines and feedback follow the scope of the base case', () => {
    const good = 'log_x(4)<=2\nDomain: x>0 and x!=1\n\n0<x<1:\n  4>=x^2\n  0<x<1\nx>1:\n  4<=x^2\n  x>=2\n\n(0;1) U [2;+inf)';
    const power = 'x^(x-2)>=1\nDomain: x>0\n\n0<x<1:\n  x-2<=0\n  0<x<1\nx=1:\n  x=1\nx>1:\n  x-2>=0\n  x>=2\n\n(0;1] U [2;+inf)';
    const q =
        'log_x(2)+log_2(x)>=3\nDomain: x>0 and x!=1\nt=log_2(x)\nt+1/t>=3\n(t^2-3t+1)/t>=0\n0<t<=(3-sqrt(5))/2 or t>=(3+sqrt(5))/2\n(1;2^((3-sqrt(5))/2)] U [2^((3+sqrt(5))/2);+inf)';
    for (const lang of ['en', 'ru']) {
        for (const s of [
            good,
            power,
            q,
            '(log_x(2)-1)/(log_x(2)+1)>0\nDomain: x>0 and x!=1 and x!=1/2\nt=log_2(x)\n(1/t-1)/(1/t+1)>0\n(1-t)/(1+t)>0\n-1<t<1\n(1/2;1) U (1;2)',
        ]) {
            const r = E.checkSolution(
                s
                    .replace('Domain:', lang === 'ru' ? 'ОДЗ:' : 'Domain:')
                    .replaceAll('  ', '\t')
                    .replaceAll('\n', '\r\n'),
                { lang },
            );
            assert.equal(r.complete, true, s);
        }
        for (const [work, line, code] of [
            [good.replace('4>=', '4<='), 5, 'base-direction'],
            [good.replace('4<=', '4>='), 8, 'base-direction'],
            [good.replace(' and x!=1', ''), 2, 'wrong-domain'],
            [power.replace('x=1:\n  x=1\n', ''), 7, 'missing-cases'],
            ['x^x=x^2\nx=2\nx=1 or x=2', 2, 'lost-base-one'],
            [q.replace('/2)] U', '/2)) U'), 7, 'lost-solutions'],
        ]) {
            const r = E.localize(E.checkSolution(work, { lang }), lang);
            assert.equal(r.firstIssueLine, line, work);
            const first = r.checks.find((c) => c.line === line);
            assert.equal(first.code, code, work);
            assert.equal(/[А-Яа-яЁё]/.test(first.feedback), lang === 'ru');
        }
    }
});

test('all seven practice families solve and accept pasted answers in both languages', () => {
    const families = E.TASK_KINDS.filter((f) => f.startsWith('base-'));
    assert.equal(families.length, 7);
    for (const family of families)
        for (const level of [1, 2, 3])
            for (let seed = 1; seed <= 12; seed++) {
                const task = E.generateTask(family, { level, seed });
                const key = E.parseIntervalSet(task.answer.set ?? '{' + task.answer.roots.join(';') + '}');
                for (const lang of ['ru', 'en']) {
                    const view = run(task.op === 'solve' ? 'equation' : 'inequality', { q: task.task }, lang);
                    assert.ok(
                        view.steps.some((s) => s.rule === 'base-domain'),
                        task.task,
                    );
                    assert.equal(run('check', { q: view.practice + '\n' + view.answerText }, lang).complete, true, task.task);
                    assert.equal(run('check', { q: view.practice + '\n' + key.complement().toText(lang) }, lang).kind, 'incorrect', task.task);
                }
            }
});

// An independent oracle in t=log_p(x-h). Quadratic formulas supply the
// critical values, including double roots. Poles and the forbidden base
// are removed even if they coincide with a zero. Only the last comparison
// of endpoint coordinates uses floating point.
function expectedParts([a, b, c], [m, d], shift, p, cut) {
    const disc = b * b - 4 * a * c;
    const zeros = a === 0 ? (b === 0 ? [] : [-c / b]) : disc < 0 ? [] : [(-b - Math.sqrt(disc)) / (2 * a), (-b + Math.sqrt(disc)) / (2 * a)];
    const excluded = cut === undefined ? [0] : cut === null ? [] : [1];
    if (m !== 0) excluded.push(-d / m);
    const start = cut ?? -Infinity;
    const points = [start, ...[...new Set([...zeros, ...excluded])].filter((t) => t > start).sort((x, y) => x - y), Infinity];
    const map = (t) => shift + (cut == null ? p ** t : t);
    const parts = [];
    function include(lo, hi, point) {
        const last = parts.at(-1);
        if (last && last.hi === lo && (point || last.right)) {
            last.hi = hi;
            last.right = point;
        } else parts.push({ lo, hi, left: point, right: point });
    }
    for (let i = 0; i + 1 < points.length; i++) {
        const l = points[i],
            r = points[i + 1];
        if (i > 0 && !excluded.includes(l)) include(l, l, true);
        const t = l === -Infinity ? (r === Infinity ? 0 : r - 1) : r === Infinity ? l + 1 : (l + r) / 2;
        if (((a * t + b) * t + c) / (m * t + d) > 0) include(l, r, false);
    }
    return parts.map(({ lo, hi, left, right }) => [map(lo), map(hi), left, right]);
}

test('1680 variable-base comparisons agree with independently computed endpoints and inclusion flags', () => {
    let count = 0;
    for (const h of [-6, -2, 0, 1, 7])
        for (const p of [2, 3, 4, 5, 7, 8, 9])
            for (const k of [-4, -2, -1, 1, 2, 3, 4, 6]) {
                const u = '(x-(' + h + '))',
                    L = 'log_' + u + '(' + p + ')',
                    t = 'log_' + p + u;
                // Each row gives numerator and denominator coefficients for
                // N(t)/D(t)>=0. Only the last row uses u directly with a lower cut.
                const tasks = [
                    [L + '+' + t + '>=' + k, [1, -k, 1], [1, 0]],
                    ['(' + L + '-(' + k + '))/(' + L + '+' + p + ')>=0', [0, -k, 1], [p, 1]],
                    [u + '^(' + t + ')>=' + p + '*' + u + '^(' + k + ')', [1, -k, -1], [0, 1], null],
                    ['log_' + u + '(' + p + '*' + u + ')>=' + k, [0, 1 - k, 1], [1, 0]],
                    [L + '^2-' + p + '*' + L + '>=' + k, [-k, -p, 1], [0, 1]],
                    ['log_' + u + '(' + u + '+(' + k + '))>=log_' + u + '(' + p + '*' + u + ')', [1 - p, p - 1 + k, -k], [0, 1], Math.max(0, -k)],
                ];
                for (const [q, n, d, lower] of tasks) {
                    const r = E.solveInequality(q, 'x', { steps: false });
                    const expected = expectedParts(n, d, h, p, lower);
                    assert.ok(r.ok && r.odz?.set && r.approx === false, q);
                    const observed = r.set.parts.map((v) => [v.lo?.x ?? -Infinity, v.hi?.x ?? Infinity, v.loC, v.hiC]);
                    assert.equal(observed.length, expected.length, q + ' -> ' + r.set.toText('en') + ' expected ' + JSON.stringify(expected));
                    for (const [i, part] of observed.entries())
                        for (const [j, x] of part.entries()) {
                            const y = expected[i][j];
                            if (j > 1 || !Number.isFinite(y)) assert.equal(x, y, q);
                            else assert.ok(Math.abs(x - y) <= 1e-11 * Math.max(1, Math.abs(y)), q + ' expected ' + y + ' got ' + x);
                        }
                    count++;
                }
            }
    assert.equal(count, 1680);
});

test('base factors and logarithmic denominators keep excluded points in student substitutions', () => {
    const product = compare('log_x(2x)>=6', '(1;2^(1/5)]');
    assert.ok(product.steps.some((s) => s.rule === 'base-product'));
    compare('6<=log_x(2x)', '(1;2^(1/5)]');
    compare('log_x(2)>=5', '(1;2^(1/5)]');
    const draft = '(log_x(3)-1)/(log_x(3)+3)>=0\nDomain: x>0 and x!=1 and x!=3^(-1/3)\nt=log_3(x)\n(1-t)/(1+3t)>=0\n-1/3<t<=1\n(3^(-1/3);1) U (1;3]';
    const r = E.checkSolution(draft);
    assert.equal(r.complete, true);
    assert.equal(E.checkSolution(draft.replace(' and x!=3^(-1/3)', '')).firstIssueLine, 2);
    assert.equal(E.checkSolution(draft.replace('(3^(-1/3);', '[3^(-1/3);')).firstIssueLine, 6);
});
