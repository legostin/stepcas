const { test, before } = require('node:test');
const assert = require('node:assert/strict');
let E;
before(async () => {
    E = await import('../src/index.js');
});

function solve(task, expected) {
    const result = E.solveSystem2(task);
    assert.ok(result.ok, task);
    assert.deepEqual(
        result.solutions.map((p) => result.vars.map((v) => E.toText(p[v], { lang: 'en' })).join(',')),
        expected,
        task,
    );
    assert.equal(result.check.length, expected.length);
    for (const c of result.check) assert.ok(c.ok && c.items.length === 2 && c.items.every((i) => i.ok), task);
    for (const lang of ['en', 'ru']) {
        const problem = task.replace(';', lang === 'en' ? ' and ' : ' и ');
        const answer = E.localize(result, lang).answer.text;
        assert.equal(E.checkSolution([problem, answer], { lang }).complete, true, problem + ' → ' + answer);
    }
    return result;
}

test('use both roots in both orders and verify the real discriminant of every reduced pair', () => {
    const result = solve('x^3+y^3=35;x^2+y^2=13', ['1 - sqrt(22)/2,1 + sqrt(22)/2', '2,3', '3,2', '1 + sqrt(22)/2,1 - sqrt(22)/2']);
    const cases = result.steps.filter((s) => s.rule?.startsWith('system-vieta'));
    assert.deepEqual(cases.map((s) => s.data.direction).sort(), [-1, 1, 1]);
    const rejected = cases.find((s) => s.rule === 'system-vieta-excluded');
    assert.equal(E.toText(rejected.data.discriminant), '-23');
    assert.deepEqual(rejected.data.kept, []);
    const common = solve('x^3+y^3=2;xy=1', ['1,1']);
    assert.equal(common.steps.find((s) => s.rule === 'system-vieta').data.direction, 0);
    assert.equal(E.solveSystem2('(x+y)^3=8;xy=2').kind, 'none');
    solve('x^3+y^3=0;xy=-4', ['-2,2', '2,-2']);
});

test('signed power sums have an exact proof for the remaining higher-degree factors', () => {
    solve('x^3-y^3=-19;xy=6', ['-3,-2', '2,3']);
    solve('x^5+y^5=275;xy=6', ['2,3', '3,2']);
    const r = solve('x^7-y^7=2059;xy=6', ['-2,-3', '3,2']);
    const proof = r.steps.find((s) => s.rule === 'system-symmetric-reduction').sub.flatMap((s) => s.sub ?? []);
    const { left, right, count } = proof.find((s) => s.rule === 'system-sturm').data;
    for (const row of [left, right]) {
        assert.equal(row.length, 7);
        assert.equal(row.slice(1).filter((s, i) => s !== row[i]).length, count);
    }
    const restored = E.localize(r, 'en').steps.find((s) => s.rule === 'system-vieta').tex;
    assert.ok(restored.includes('t_{1} = \\frac{1 - \\sqrt{25}}{2} = -2'), restored);
    assert.ok(restored.includes('t_{2} = \\frac{1 + \\sqrt{25}}{2} = 3'), restored);
    assert.ok(proof.some((s) => s.rule === 'system-factor-projection'));
    solve('u^3+v^3=35;uv=6', ['2,3', '3,2']);
    solve('(x+y)^4=625;x^3*y+x*y^3=78', ['-3,-2', '-2,-3', '2,3', '3,2']);
});

test('a reflected equation can only generate candidates, both original equations and poles select the answers', () => {
    const r = solve('(x+y)^3=125;x^2+y=7', ['-1,6', '2,3']);
    assert.ok(r.steps.some((s) => s.rule === 'system-orientation'));
    for (const s of r.steps.filter((s) => s.rule === 'system-vieta')) assert.equal(s.data.kept.length, 1);
    solve('x^3+y^3=35;(xy-6)/(x-2)=0', ['3,2']);
    solve('x^3-y^3=-19;(xy-6)/(x+y-5)=0', ['-3,-2']);
});

test('odd powers invert once with sign, even powers keep both signs', () => {
    solve('x^3+y^3=19;x^3-y^3=-35', ['-2,3']);
    solve('x^5+y^4=-16;x^5-y^4=-48', ['-2,-2', '-2,2']);
    solve('x^7+y^5=115;x^7-y^5=-371', ['-2,3']);
    solve('x^3+y^3=8;x^3-y^3=-8', ['0,2']);
    solve('x^3+y^3=9/8;x^3-y^3=-7/8', ['1/2,1']);
    const cubes = E.solveSystem2('x^3+y^3=3;x^3-y^3=1');
    assert.equal(cubes.solutions.length, 1);
    assert.equal(E.checkSolution('x^3+y^3=3 and x^3-y^3=1\n(cbrt(2);1)').complete, true);
    const powers = 'x^3+y^3=35;x^2*y^2=36';
    const result = E.solveSystem2(powers);
    assert.equal(result.solutions.length, 4);
    for (const lang of ['en', 'ru']) {
        const q = powers.replace(';', lang === 'ru' ? ' и ' : ' and ');
        assert.equal(E.checkSolution(q + '\n' + E.localize(result, lang).answer.text, { lang }).complete, true);
        assert.equal(E.checkSolution(q + '\n(2;3), (3;2)', { lang }).checks[0].lostPairs.length, 2);
    }
    for (const q of ['x^7-y^7=115;xy=2', 'x^3+y^3=8;2x^3+2y^3=16']) assert.equal(E.solveSystem2(q).kind, 'unsupported', q);
});

const indexed = 'x+y=5 and xy=6\nt^2-5t+6=0\nD=25-24=1>0\nt_1=(5-sqrt(D))/2=2\nt_2=(5+sqrt(D))/2=3\n(t_1;t_2) or (t_2;t_1)';
const work =
    'x^3+y^3=35 and x^2+y^2=13\nu=x+y and v=xy\nu^3-3uv=35 and u^2-2v=13\n2) v=(u^2-13)/2\n1) u^3-39u+70=0\n1) (u-5)(u-2)(u+7)=0\n1) u=5 or u=2 or u=-7\n\nu=-7:\n  v=18\n  t^2+7t+18=0\n  D=49-72=-23<0\n  ∅\n\nu=5:\n  v=6\n  t^2-5t+6=0\n  t=2 or t=3\n  (2;3) or (3;2)\n\nu=2:\n  v=-9/2\n  t^2-2t-9/2=0\n  D=22\n  t=1±sqrt(22)/2\n  (1-sqrt(22)/2;1+sqrt(22)/2) or (1+sqrt(22)/2;1-sqrt(22)/2)';
const grade = (input) => E.checkSolution(input, { lang: 'en' });

test('a correct auxiliary equation or root list still needs the original ordered pairs', () => {
    for (const input of [
        indexed.split('\nD')[0],
        indexed.split('\n(')[0],
        'x^3+y^3=35 and xy=6\n\nu=x+y and v=xy\nu^3-3uv=35 and v=6\n\n1) u^3-18u-35=0\n1) (u-5)(u^2+5u+7)=0\n1) u=5\n\nt^2-5t+6=0\nD=25-24=1\n(t-2)(t-3)=0\nt=2 or t=3\n',
    ]) {
        const r = grade(input);
        assert.equal(r.kind, 'correct');
        assert.equal(r.complete, false);
    }
    assert.equal(grade(indexed).complete, true);
    assert.equal(grade(indexed.replace('1>0', '1\nD>0')).complete, true);
    assert.equal(grade(indexed.replace('1>0', '1\nD<0')).firstIssueLine, 4);
    assert.equal(grade(indexed.replace(/t_1=.*\nt_2=.*/, 't_1=2 or t_2=3')).kind, 'unsupported');
    assert.equal(grade(indexed.replaceAll('_1', '₁').replaceAll('_2', '₂')).complete, true);
    assert.equal(grade(indexed.replace(/t_1=.*\nt_2=.*/, 't_1=2 and t_2=3')).complete, true);
    assert.equal(grade('x+y=5 and xy=6\n2t^2-10t+12=0\nD=100-96=4\nt₁=(10-2)/4=2\nt₂=(10+2)/4=3\nx=t₁:\n  y=t₂\nx=t₂:\n  y=t₁').complete, true);
    for (const [a, b, line, code] of [
        ['+6=0', '-6=0', 2, 'vieta-coefficients'],
        ['25-24', '25-22', 3, 'vieta-discriminant'],
        ['1>0', '1<0', 3, 'vieta-discriminant'],
        ['5-sqrt', '5+sqrt', 4, 'vieta-index'],
        ['(5+sqrt(D))/2=3', '2', 5, 'vieta-index'],
        [' or (t_2;t_1)', '', 6, 'lost-pairs'],
    ]) {
        const r = grade(indexed.replace(a, b));
        assert.equal(r.kind, 'incorrect');
        assert.equal(r.firstIssueLine, line);
        assert.equal(r.checks[line - 2].code, code);
    }
});
test('an empty case still requires true arithmetic and a certified heading', () => {
    assert.equal(grade(work).complete, true);
    for (const [src, dst, line] of [
        ['u=-7:', 'u=-9:', 9],
        ['v=18', 'v=17', 10],
        ['7t+18', '7t-18', 11],
        ['49-72', '49-70', 12],
        ['-23<0', '-23>0', 12],
    ]) {
        const r = grade(work.replace(src, dst));
        assert.equal(r.kind, 'incorrect');
        assert.equal(r.firstIssueLine, line);
    }
    const short = grade(work.split('u=2:\n')[0]);
    assert.equal(short.kind, 'conditional');
    assert.equal(short.checks.find((c) => c.code === 'missing-cases').lostPairs.length, 2);
});
test('blank lines, tabbed cases and disjunctions of signed roots preserve original error positions', () => {
    for (const [input, drop, line, count] of [
        [
            'x^3+y^3-4(x+y)=15 and (x-3)(y-3)=0\n\nx=3:\n  27+y^3-4(3+y)=15\n  y^3-4y=0\n  y(y-2)(y+2)=0\n  y=-2 or y=0 or y=2\n\nx=-2:\n  y=3\nx=0:\n  y=3\nx=2:\n  y=3',
            ' or y=0',
            7,
            1,
        ],
        [
            'x^4+y^4-5(x^2+y^2)=32 and (x-3)(y-3)=0\n\nx=3:\n  y^4-5y^2+4=0\n  (y^2-1)(y^2-4)=0\n  y=±1 or y=±2\n\nx=1:\n  y=3\nx=-1:\n  y=3\nx=2:\n  y=3\nx=-2:\n  y=3',
            ' or y=±2',
            6,
            2,
        ],
    ]) {
        for (const lang of ['ru', 'en']) {
            const run = (s) =>
                E.checkSolution(
                    lang === 'ru' ? s.replaceAll(' and ', ' и ').replaceAll(' or ', ' или ').replaceAll('\n  ', '\n\t').replaceAll('\n', '\r\n') : s,
                    { lang },
                );
            assert.equal(run(input).complete, true);
            const wrong = run(input.replace(drop, ''));
            assert.equal(wrong.firstIssueLine, line);
            assert.equal(wrong.checks.find((c) => c.code === 'lost-pairs').lostPairs.length, count);
        }
    }
});
test('declared denominator restrictions cover all inputs and cannot hide a forbidden point in the answer', () => {
    const single = 'x^3+y^3=35 and (xy-6)/(x-2)=0\nDomain: x!=2\n2) xy=6\n(3;2)',
        sum = 'x^3-y^3=-19 and (xy-6)/(x+y-5)=0\nDomain: x+y!=5\n2) xy=6\n(-3;-2)';
    for (const s of [single, sum, sum.replace('x+y!=5', '2x+2y!=10'), single.replace('x!=2', 'x-2!=0')]) assert.equal(grade(s).complete, true, s);
    for (const s of [single.replace('x!=2', 'x!=3'), single.replace('x!=2', 'x!=2 and x!=4'), sum.replace('x+y!=5', 'x-y!=5')])
        assert.equal(grade(s).checks[0].code, 'wrong-domain');
    assert.equal(grade(single + ' or (2;3)').firstIssueLine, 4);
    assert.equal(grade(single.replace('Domain: x!=2\n', '')).firstIssueLine, 2);
});
test('all six Viète generators round-trip their independently constructed keys at three levels in English and Russian', () => {
    const families = E.TASK_KINDS.filter((s) => s.startsWith('vieta-'));
    assert.equal(families.length, 6);
    for (const family of families)
        for (const level of [1, 2, 3])
            for (let seed = 1; seed <= 120; seed++) {
                const { task, answer } = E.generateTask(family, { seed, level });
                const r = E.solveSystem2(task, null, { steps: false });
                assert.equal(r.kind, 'solutions', task);
                assert.equal(r.solutions.length, answer.solutions.length, task);
                for (const lang of ['en', 'ru']) {
                    const input = task.replace(';', lang === 'en' ? ' and' : ' и');
                    const pairs = answer.solutions.map((p) => '(' + p.join(';') + ')').join(lang === 'en' ? ' or ' : ' или ');
                    const grade = E.checkSolution([input, pairs], { lang, steps: false });
                    assert.equal(grade.complete, true, task + ' → ' + pairs);
                }
            }
});
