// Exact sign partitions for radical inequalities and physical lines in student work.
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
let E, run;
before(async () => {
    E = await import('../src/index.js');
    ({ run } = await import('../demo/run.js'));
});

function solve(q, text) {
    const r = E.solveInequality(q);
    assert.equal(r.type, 'radical', q);
    const expected = E.parseIntervalSet(text);
    assert.ok(r.set.equals(expected), q + ' -> ' + r.set.toText('en') + ' vs ' + text);
    assert.equal(r.approx, false);
    assert.ok(r.set.minus(r.odz.set).isEmpty());
    assert.ok(E.solveInequality(q, 'x', { steps: false }).set.equals(expected));
    for (const lang of ['ru', 'en']) {
        const copy = r.set.toText(lang);
        assert.equal(E.checkStep(q, copy, { lang }).complete, true, q + ' -> ' + copy);
    }
    return r;
}

test('240 signed products keep all zeros and reverse order when the factor is negative', () => {
    // On u>=-c the factors are u and sqrt(u+c)-m. They have the same
    // respective signs as u and u+c-m². The two zeros can coincide.
    for (const h of [-2, 0, 3])
        for (const c of [1, 2, 4, 5, 9])
            for (const m of [1, 2, 3, 4])
                for (const op of ['>', '>=', '<', '<=']) {
                    const u = '(x-(' + h + '))',
                        task = u + 'sqrt(' + u + '+' + c + ')' + op + m + u;
                    const lo = h - c,
                        left = h + Math.min(0, m * m - c),
                        right = h + Math.max(0, m * m - c);
                    const ans =
                        op[0] === '>'
                            ? '[' + lo + ';' + left + (op.length === 2 ? '] U [' : ') U (') + right + ';+inf)'
                            : left === right
                              ? op.length === 2
                                  ? '{' + left + '}'
                                  : '∅'
                              : (op.length === 2 ? '[' : '(') + left + ';' + right + (op.length === 2 ? ']' : ')');
                    solve(task, ans);
                }
});

test('nonnegative, negative and opposite signs have distinct explanations', () => {
    const r = solve('x*sqrt(x+1)>=2x', '[-1;0] U [3;+inf)');
    const compare = r.steps.find((s) => s.rule === 'radical-compare');
    const positive = compare.sub.find((s) => s.rule === 'radical-square-positive');
    const negative = compare.sub.find((s) => s.rule === 'radical-square-negative');
    assert.equal(positive.data.condition.op, '>=');
    assert.equal(negative.data.condition.op, '<=');
    assert.ok(negative.data.set.equals(E.parseIntervalSet('(-1;0)')));
    assert.ok(compare.sub.find((s) => s.rule === 'radical-sign-case').data.keep);
    const nested = solve('sqrt(x)+sqrt(4-x)>sqrt(6)', '(2-sqrt(3);2+sqrt(3))');
    const cases = nested.steps.find((s) => s.rule === 'radical-compare').sub;
    assert.ok(cases.some((s) => s.sub?.some((p) => p.rule === 'radical-compare')));
    solve('-sqrt(x+1)<x-1', '(0;+inf)');
    solve('x^(1/2)>=x', '[0;1]');
    solve('sqrt(x+1)!=sqrt(x^2-1)', '[1;2) U (2;+inf)');
    solve('sqrt(x+2)>x', '[-2;2)');
    solve('sqrt(x+2)<=x', '[2;+inf)');
});

test('poles, canceled factors and empty or singleton domains survive normalization', () => {
    solve('sqrt(x)*sqrt(-x)>=0', '{0}');
    solve('sqrt(x-1)<sqrt(-x)', '∅');
    solve('sqrt(x)*sqrt(4-x)<=-1', '∅');
    solve('sqrt(x-1)^2>=0', '[1;+inf)');
    solve('(sqrt(x)-2)/(sqrt(x)-2)>0', '[0;4) U (4;+inf)');
    solve('sqrt((x-1)/(x-1))>0', '(-inf;1) U (1;+inf)');
    solve('sqrt(1/(x-2))>=1/(x-2)', '[3;+inf)');
    solve('sqrt((x+1)/(x-2))>=1/(x-2)', '(-inf;-1] U [(1+sqrt(13))/2;+inf)');
    const r = solve('(sqrt(x)-1)/(sqrt(x)-2)<=0', '[1;4)');
    assert.ok(r.odz.set.equals(E.parseIntervalSet('[0;4) U (4;+inf)')));
    assert.ok(r.steps.find((s) => s.rule === 'radical-quotient'));
    solve('1/sqrt(x)>1/(x+1)', '(0;+inf)');
});

test('dependent radicals, nested domains and a symmetric quartic with four algebraic boundaries', () => {
    solve('sqrt(x-4sqrt(x))<=sqrt(5)', '{0} U [16;25]');
    solve('sqrt(x-6sqrt(x)+9)>1', '[0;4) U (16;+inf)');
    solve('sqrt(x^2-4)<=sqrt(x^2-1)', '(-inf;-2] U [2;+inf)');
    solve('sqrt(x)+sqrt(1-x)<sqrt(2)', '[0;1/2) U (1/2;1]');
    solve('sqrt(4x)-2sqrt(x)>0', '∅');
    solve('sqrt(x)+sqrt(x+3)<=3', '[0;1]');
    for (const h of [-2, 0, 3]) {
        const u = '(x-(' + h + '))^2';
        const lo = 'sqrt((5-2sqrt(2))/2)',
            hi = 'sqrt((5+2sqrt(2))/2)';
        solve('sqrt(4-' + u + ')+sqrt(' + u + '-1)>2', '(' + h + '-' + hi + ';' + h + '-' + lo + ') U (' + h + '+' + lo + ';' + h + '+' + hi + ')');
    }
});

test('exact comparisons distinguish the two sides of a tangency and very close roots', () => {
    solve('sqrt(x)+sqrt(2-x)>=2', '{1}');
    solve('sqrt(x)+sqrt(2-x)>2', '∅');
    solve('sqrt(x)+sqrt(2-x)<2', '[0;1) U (1;2]');
    solve('sqrt(x+1/1000000000000)>sqrt(1/1000000000000-x)', '(0;1/1000000000000]');
});

function review(q, kind, line, code) {
    for (const lang of ['en', 'ru']) {
        const r = E.checkSolution(q, { lang });
        assert.equal(r.kind, kind, q + ' ' + r.checks.map((c) => c.code));
        assert.equal(r.firstIssueLine, line, q);
        if (code) assert.equal(r.checks.find((c) => c.line === line)?.code, code);
        if (kind === 'correct') assert.equal(r.complete, true, q);
    }
}

test('domain declaration and nested sign assumptions use their own restrictions', () => {
    const q = 'sqrt(x+2)>x\nDomain: x>=-2\n\nx<0:\n  -2<=x<0\nx>=0:\n  x+2>x^2\n  x<1:\n    0<=x<1\n  x>=1:\n    1<=x<2\n\n-2<=x<2';
    review(q, 'correct', null);
    review(q.replace('Domain:', 'ОДЗ：').replaceAll('  ', '\t').replaceAll('\n', '\r\n'), 'correct', null);
    review(q.replace('x>=-2', 'x>-2'), 'incorrect', 2, 'wrong-domain');
    review(q.replace('x+2>x^2', 'x+2<x^2'), 'incorrect', 7, 'inequality-direction');
    review(q.replace('  x<1:\n    0<=x<1\n', ''), 'conditional', 8, 'missing-cases');
    const d = 'sqrt(x+2)<sqrt(4-x)\nОДЗ: -2<=x<=4\nx+2<4-x\nx<1';
    const p = E.checkSolution(d);
    assert.equal(p.complete, false);
    assert.ok(p.hint);
    review(d + '\n[-2;1)', 'correct', null);
    review(d + '\n[-3;1)', 'incorrect', 5, 'outside-domain');
});

test('a lost solution is an error, additional candidates require a check', () => {
    review('sqrt(x+2)>x\nx+2>x^2\n-2<=x<2', 'incorrect', 2, 'unsafe-square');
    const q = 'sqrt(x+2)<=x\n\nx+2<=x^2\nx<=-1 or x>=2';
    review(q, 'conditional', 3, 'squared');
    review(q + '\nx>=2', 'correct', null);
    assert.equal(E.checkSolution(q + '\nx>=2').checks.at(-1).code, 'verified');
    review(q + '\nx>2', 'incorrect', 5, 'lost-solutions');
    review('sqrt(x)<sqrt(4-x)\nx<4-x\nx<2', 'conditional', 2, 'squared');
    review('sqrt(x)<sqrt(4-x)\nx<4-x\n0<=x<2', 'correct', null);
});

test('all five practice families generate exact solutions that can be pasted in both languages', () => {
    const families = E.TASK_KINDS.filter((f) => f.startsWith('root-ineq-'));
    assert.equal(families.length, 5);
    for (const family of families)
        for (const level of [1, 2, 3])
            for (let seed = 1; seed <= 12; seed++) {
                const t = E.generateTask(family, { level, seed });
                const key = E.parseIntervalSet(t.answer.set);
                for (const lang of ['ru', 'en']) {
                    const view = run('inequality', { q: t.task }, lang);
                    assert.ok(
                        view.steps.some((s) => s.rule === 'radical-domain'),
                        t.task,
                    );
                    assert.ok(E.parseIntervalSet(view.answerText, lang).equals(key), t.task);
                    assert.equal(run('check', { q: view.practice + '\n' + view.answerText }, lang).complete, true, t.task);
                    assert.equal(run('check', { q: view.practice + '\n' + key.complement().toText(lang) }, lang).kind, 'incorrect', t.task);
                }
            }
});
