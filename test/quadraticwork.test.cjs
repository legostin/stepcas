const { test, before } = require('node:test');
const assert = require('node:assert/strict');
let E, radicalSign, add, neg;
before(async () => {
    E = await import('../src/index.js');
    ({ radicalSign } = await import('../src/solve/surd.js'));
    ({ add, neg } = await import('../src/core/ast.js'));
});

function grade(s, lang = 'en') {
    const input = lang === 'en' ? s : s.replaceAll(' and ', ' и ').replaceAll(' or ', ' или ').replaceAll('\n', '\r\n');
    return E.localize(E.checkSolution(input, { lang }), lang);
}
function issue(work, line, code) {
    for (const lang of ['ru', 'en']) {
        const r = grade(work, lang);
        assert.equal(r.kind, 'incorrect', work);
        assert.equal(r.firstIssueLine, line, work);
        assert.equal(r.checks.find((s) => s.line === line).code, code, work);
    }
}
const full = 'x^2-5x+6=0\na=1, b=-5, c=6\nD=b^2-4ac=25-24=1>0\nx_1=(-b-sqrt(D))/(2a)=2\nx_2=(-b+sqrt(D))/(2a)=3';
const reciprocal =
    'x^4-5x^3+7x^2-10x+4=0\n\nx^2+4/x^2-5(x+2/x)+7=0\nt=x+2/x\nt^2-5t+3=0\nD=25-12=13\nt_1=(5-sqrt(D))/2\nt_2=(5+sqrt(D))/2\n\nt=t_1:\n  x^2-t_1*x+2=0\n  D=t_1^2-8<0\n  ∅\n\nt=t_2:\n  x^2-t_2*x+2=0\n  D=t_2^2-8>0\n  x_1=(t_2-sqrt(D))/2\n  x_2=(t_2+sqrt(D))/2';
test('read the current signed coefficients, check every calculation, and keep the first wrong line', () => {
    for (const lang of ['ru', 'en']) {
        const r = grade(full, lang);
        assert.equal(r.complete, true);
        assert.deepEqual(
            r.checks.map((c) => c.code),
            ['quadratic-coefficient', 'quadratic-discriminant', 'indexed-root', 'indexed-root'],
        );
        assert.equal(grade(full.split('\nx_2')[0], lang).complete, false);
        assert.equal(grade('x^2/2-3x/2+1=0\na=1/2; b=-3/2; c=1\nΔ=b^2-4ac=1/4\nx₁=1 and x₂=2', lang).complete, true);
        assert.equal(grade('2x^2-10x+12=0\nD=4\nx^2-5x+6=0\nD=1\nx₁=2\nx₂=3', lang).complete, true);
    }
    issue(full.replace('b=-5', 'b=5'), 2, 'wrong-coefficient');
    issue(full.replace('25-24', '25-22'), 3, 'wrong-discriminant');
    issue(full.replace('>0', '<0'), 3, 'wrong-discriminant');
    issue(full.replace('(-b-sqrt(D))/(2a)', '-b-sqrt(D)/(2a)'), 4, 'wrong-indexed-root');
    issue(full.replace('(-b+sqrt(D))/(2a)=3', '2'), 5, 'wrong-indexed-root');
    issue('2x^2-10x+12=0\nD=1\nx=2 or x=3', 2, 'wrong-discriminant');
    issue('x^2-5x+6=0\nD=1+1/1000000000000000', 2, 'wrong-discriminant');
    assert.notEqual(grade('x^2-5x+6=0\nD=1/0').valid, true);
});
test('feedback identifies the failed comparison inside the line without assuming an order for unnamed roots', () => {
    for (const lang of ['ru', 'en']) {
        const err = (s) => grade('x^2-5x+6=0\n' + s, lang).checks.find((c) => c.kind === 'incorrect').feedback;
        const inner = err('D=b^2-4ac=25-22=1>0\nx_1=2\nx_2=3');
        assert.ok(inner.includes('b^{2} - 4ac = 25 - 22') && inner.includes('$1 < 3$'), inner);
        assert.equal(inner.includes('22 = 1'), false);
        assert.ok(inner.includes(lang === 'ru' ? 'обеих частей' : 'both sides'));
        assert.ok(err('D=25-24=1<0').includes('$1 > 0$'));
        assert.ok(err('b=5').includes('$-5 < 5$'));
        assert.ok(err('x_1+x_2=5=6').includes('$5 < 6$'));
        assert.ok(err('x_1=(5-1)/2=3').includes('$2 < 3$'));
        assert.ok(err('x_2=(5+1)/2=2').includes('$3 > 2$'));
        assert.ok(err('x_1=4').includes('$2 \\ne 0$'));
        assert.ok(err('x_1=2\nx_2=2').includes('$3 > 2$'));
        const system = grade('x+y=5 and xy=6\nt^2-5t+6=0\nD=25-22=1', lang);
        assert.ok(system.checks.at(-1).feedback.includes('$1 < 3$'));
    }
});

test('a repeated root counts once, arbitrary ordering is legal, and algebraic values are exact', () => {
    const task = 'x^2-5x+6=0\n';
    for (const s of ['x₂=2, x₁=3', 'x_1+x_2=-b/a=5\nx_1x_2=6\nx_1=2\nx_2=3', 'D=1\nx=(5±sqrt(D))/2\nx=2, 3']) assert.ok(grade(task + s).complete, s);
    assert.ok(grade('x^2-6x+9=0\nD/4=9-9=0\nx_1=x_2=3').complete);
    assert.ok(grade('x^2+2x+5=0\nD=-16<0\n∅').complete);
    assert.equal(grade('x^2+2x+5=0\nD=-16<0').complete, false);
    issue('x^2+2x+5=0\nD=-16<0\nx_1=-1', 3, 'no-real-root');
    issue(task + 'x_1+x_2=-5', 2, 'wrong-vieta');
    issue(task + 'P=-6', 2, 'wrong-vieta');
    issue(task + 'x_1=2\nx_1=3', 3, 'wrong-indexed-root');
    assert.ok(grade('x^2-(sqrt(2)+sqrt(3))x+sqrt(6)=0\nD=5-2sqrt(6)=(sqrt(3)-sqrt(2))^2\nx_1=sqrt(2)\nx_2=sqrt(3)').complete);
    assert.equal(grade('x^2-5x+6=0; x!=2\nD=1\nx₁=2\nx₂=3').complete, false);
});
test('grouped indices require both roots and local shorthand must respect variables in the task', () => {
    const question = 'x^2-5x+6=0\nD=1\n';
    for (const lang of ['ru', 'en']) {
        for (const pair of ['x_{1,2}', 'x₁,₂', 'x_1,2']) {
            assert.ok(grade(question + pair + '=(5±sqrt(D))/2', lang).complete);
        }
        assert.equal(grade('x^2-5x+6=0\nx_1-x_2=1', lang).kind, 'unsupported');
    }
    issue(question + 'x_{1,2}=(5±sqrt(D))/3', 3, 'wrong-indexed-root');
    issue('x^2-5x+6=0 and D=8\nD=1', 2, 'lost-condition');
});

test('finding zeros of an inequality cannot replace interval selection', () => {
    const s = 'x^2-5x+6<=0\nx^2-5x+6=0\nD=1\nx_1=2\nx_2=3';
    assert.equal(grade(s).complete, false);
    assert.ok(grade(s + '\n[x_1;x_2]').complete);
    issue(s + '\n(x_1;x_2)', 6, 'lost-solutions');
    assert.equal(grade(s.split('x_1')[0] + 'x=2 or x=3').complete, false);
    issue(s.split('x_1')[0] + 'x=3', 4, 'wrong-boundaries');
    assert.ok(grade('x^2-5x+6>0\nD=1\nx₁=2\nx₂=3\n(-inf;x₁) U (x₂;+inf)').complete);
    assert.ok(grade('-x^2+4x-4>=0\nD=0\nx_1=2\n{2}').complete);
});
test('a pending check from squaring survives a full set of indexed candidates', () => {
    const input = 'sqrt(x+6)=x\nx^2-x-6=0\nD=25\nx_1=-2\nx_2=3';
    const r = grade(input);
    assert.equal(r.kind, 'conditional');
    assert.equal(r.firstIssueLine, 2);
    assert.equal(r.complete, false);
    assert.ok(grade(input + '\nx=3').complete);
    assert.equal(grade(input + '\nx=-2').valid, false);
});
test('indexed roots in systems, substitutions and nested branches have local meaning and physical line numbers', () => {
    const system = 'x+y=5 and xy=6\n1) y=5-x\n2) x^2-5x+6=0\nD=25-24=1\nx_1=2\nx_2=3\n\nx=x_1:\n  y=3\nx=x_2:\n  y=2';
    for (const lang of ['ru', 'en']) {
        for (const text of [
            system,
            system.replace('D=25', '2) D=25'),
            reciprocal,
            reciprocal.replaceAll('  ', '\t'),
            'x^4-8x^3+19x^2-16x+4=0\nt=x+2/x\nt^2-8t+15=0\nD=64-60=4\nt_1=3\nt_2=5\n\nt=t_1:\n  x^2-3x+2=0\n  D=9-8=1\n  x_1=1\n  x_2=2\nt=t_2:\n  x^2-5x+2=0\n  D=25-8=17\n  x_1=(5-sqrt(D))/2\n  x_2=(5+sqrt(D))/2',
        ]) {
            const r = grade(text, lang);
            assert.equal(r.complete, true, text);
            assert.equal(r.checks.length, text.split('\n').filter((s) => s.trim()).length - 1);
        }
        assert.equal(grade(system.split('\nx=x_1:')[0], lang).complete, false);
        assert.equal(grade(reciprocal.split('\nt=t_1:')[0], lang).complete, false);
    }
    issue(reciprocal.replace('t_1^2-8', 't_1^2-9'), 12, 'wrong-discriminant');
    issue(reciprocal.replace('t_2^2-8', '13'), 17, 'wrong-discriminant');
    issue(reciprocal.replace('t_2+sqrt(D)', 't_2-sqrt(D)'), 19, 'wrong-indexed-root');
});

test('reciprocal quartics, including negative and fractional k, have complete real roots and exact residuals', () => {
    for (const [input, num] of [
        ['x^4-5x^3+7x^2-10x+4=0', 2],
        ['x^4-2x^3-8x^2+4x+4=0', 4],
        ['x^4-3sqrt(2)x^3+6x^2-3sqrt(2)x+1=0', 2],
        ['4x^4-20x^3+16x^2-10x+1=0', 2],
        ['4x^4-20x^3+28x^2-10x+1=0', 4],
        ['x^4-3x^3+10x^2-12x+16=0', 0],
        ['t^4-5t^3+7t^2-10t+4=0', 2],
    ]) {
        const r = E.solveEquation(input);
        assert.equal(r.numeric, false, input);
        assert.equal(r.roots.length, num, input);
        assert.ok(
            r.steps.some((s) => s.rule === 'reciprocal-coordinate'),
            input,
        );
        assert.equal(r.steps.filter((s) => s.rule === 'reciprocal-back').length, 2);
        for (const root of r.roots) {
            const rel = E.parse(input);
            const residual = E.substitute(add(rel.lhs, neg(rel.rhs)), { [r.v]: root.node });
            assert.equal(radicalSign(residual), 0, input);
        }
        for (const lang of ['en', 'ru']) {
            const answer = E.localize(r, lang).answer.text;
            assert.ok(grade(input + '\n' + answer, lang).complete, input + ' ' + answer);
        }
    }
    assert.deepEqual(
        E.solveEquation('x^4-8x^3+24x^2-32x+16=0').roots.map((r) => r.mult),
        [4],
    );
    for (const task of ['x^4-5x^3+7x^2-10x+5=0', 'x^4-5x^3+7x^2-11x+4=0'])
        assert.ok(!E.solveEquation(task).steps.some((s) => s.rule === 'reciprocal-coordinate'));
});

test('sign changes follow multiplicities and poles, including an isolated zero and a negative leading coefficient', () => {
    for (const [input, signs, mults] of [
        ['x^4-10x^3+32x^2-40x+16>=0', '+--+', [1, 2, 1]],
        ['x^4-10x^3+29x^2-20x+4>0', '+++', [2, 2]],
        ['x+2/x>=(5+sqrt(13))/2', '-+-+', [1, 1, 1]],
        ['-x^4+2x^3+8x^2-4x-4<0', '-+-+-', [1, 1, 1, 1]],
    ]) {
        const r = E.solveInequality(input);
        assert.equal(r.approx, false);
        assert.equal(r.signChart.signs.join(''), signs);
        assert.deepEqual(
            r.signChart.points.map((p) => p.mult),
            mults,
        );
        if (input.includes('/x')) {
            assert.ok(!r.set.contains(0));
            assert.equal(r.signChart.points[0].kind, 'pole');
        }
        if (input.endsWith('16>=0')) assert.ok(r.set.contains(2) && !r.set.contains(1));
    }
});
test('reciprocal inequalities agree with evaluation on a grid of exactly representable inputs', () => {
    // Dyadic coefficients and quarter-integer samples keep every intermediate
    // value exact in binary. This includes negative k, empty sets and repeated roots.
    for (const k of [-6, -4, -2, -1, 0.5, 1.5, 2, 3, 4, 6])
        for (const a of [-2, 1, 4])
            for (const b of [-7, -4, -1, 2, 5])
                for (const c of [-12, -4, 0, 1, 3, 7, 12, 26]) {
                    const coefficients = [a, b, c, k * b, a * k * k];
                    const polynomial = coefficients
                        .map((v, i) => v + '*x^' + (4 - i))
                        .join('+')
                        .replaceAll('+-', '-');
                    for (const op of ['>', '<=']) {
                        const task = polynomial + op + '0';
                        const result = E.solveInequality(task, 'x', { steps: false });
                        assert.ok(result.ok && !result.approx, task);
                        for (let i = -32; i <= 32; i++) {
                            const x = i / 4;
                            const y = coefficients.reduce((v, c) => v * x + c, 0);
                            assert.equal(result.set.contains(x), op === '>' ? y > 0 : y <= 0, task + ' at ' + x);
                        }
                    }
                }
});

test('an English list of radical roots enclosed in individual brackets is distinct from an interval', () => {
    const input = '(sqrt(3)-sqrt(2))x^2+2x-1=0';
    const result = E.localize(E.solveEquation(input), 'en');
    assert.ok(grade(input + '\n' + result.answer.text).complete);
    assert.ok(grade('x^2-2<0\n(-sqrt(2),sqrt(2))').complete);
});

test('six families across 2160 seed and level combinations have exact keys and copyable answers in both languages', async () => {
    const { evaluateWith, familyPattern } = await import('../bench/quadratic.mjs');
    const gradeTask = await evaluateWith(require('node:path').resolve(__dirname, '..'));
    const families = E.TASK_KINDS.filter((s) => familyPattern.test(s));
    assert.equal(families.length, 6);
    for (const family of families)
        for (const level of [1, 2, 3])
            for (let seed = 1; seed <= 120; seed++) {
                const task = E.generateTask(family, { level, seed });
                assert.equal(gradeTask(task), 'exact', task.task);
            }
});
