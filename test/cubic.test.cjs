const { before, test } = require('node:test');
const assert = require('node:assert/strict');
let E, sign, realCubic;
before(async () => {
    E = await import('../src/index.js');
    ({ radicalSign: sign } = await import('../src/solve/surd.js'));
    ({ realCubic } = await import('../src/solve/cubic.js'));
});

test('real cube roots and the three cosine branches form ordered extensions even when dependent', () => {
    for (const [text, expected] of [
        ['cbrt(-8)+2', 0],
        ['cbrt(-2)+cbrt(2)', 0],
        ['cbrt(2)*cbrt(4)-2', 0],
        ['cbrt(4)+cbrt(2)^2-2*cbrt(4)', 0],
        ['sqrt(cbrt(2))^6-2', 0],
        ['(1+cbrt(2))*(1-cbrt(2)+cbrt(4))-3', 0],
        ['1/(2cos(pi/9))-(2cos(pi/9))^2+3', 0],
        ['cos(7pi/9)+cos(2pi/9)', 0],
        ['cos(pi/9)-cos(2pi/9)-cos(4pi/9)', 0],
        ['2cos(acos(-1/3)/3)-2cos(pi/3-acos(1/3)/3)', 0],
        ['cos(acos(1/3)/3)-cos(acos(1/3+1/10^30)/3)', -1],
        ['cos(pi/9)-cos(acos(1/2)/3)+1/10^30', 1],
        ['cbrt(1+1/10^30)-1', 1],
        ['cbrt(-1-1/10^30)+1', -1],
        ['1/(cbrt(2)*cbrt(4)-2)', null],
        ['sqrt(cbrt(-2))', null],
        ['cos(acos(2)/3)', null],
        ['cos(acos(1/2)/4)', null],
        ['cos(pi/7)', null],
        ['cbrt(x)', null],
    ])
        assert.equal(sign(E.parse(text)), expected, text);
});

test('scaled Cardano terms share a real root only when both parts scale together', () => {
    for (const [a, b] of [
        ['cbrt(216sqrt(17)-864)', '-6cbrt(4-sqrt(17))'],
        ['cbrt(40+8sqrt(24))', '2cbrt(5+2sqrt(6))'],
        ['cbrt(10^150*(5+sqrt(2)))', '10^50*cbrt(5+sqrt(2))'],
    ]) {
        for (const [x, y] of [
            [a, b],
            [b, a],
        ]) {
            assert.equal(sign(E.parse(`(${x})-(${y})`)), 0);
            assert.equal(sign(E.parse(`(${x})-(${y})-1/10^25`)), -1);
        }
    }
    assert.equal(sign(E.parse('cbrt(40+8sqrt(24))-2cbrt(5-2sqrt(6))')), 1);
});

test('irreducible cubics on a coefficient grid have every distinct real root and no approximate substitution', () => {
    let cases = 0;
    for (let a = 1; a <= 3; a++)
        for (let b = -4; b <= 4; b++)
            for (let c = -6; c <= 6; c++)
                for (let d = -5; d <= 5; d++) {
                    const poly = new E.Poly([d, c, b, a]);
                    if (!d || poly.rationalRoots().length) continue;
                    cases++;
                    const roots = realCubic(poly)?.roots;
                    const label = [a, b, c, d].join(' ');
                    assert.equal(roots?.length, poly.discriminant().isPos() ? 3 : 1, label);
                    const f = poly.toNode('x');
                    for (const [i, { node, approx: x }] of roots.entries()) {
                        assert.equal(sign(E.substitute(f, { x: node })), 0, label);
                        assert.ok(Math.abs(((a * x + b) * x + c) * x + d) < 1e-8, label);
                        if (i) assert.ok(x > roots[i - 1].approx, label);
                        // Independent ordering checks at rational test polynomials,
                        // far from a rounding tie on this small grid.
                        for (const [j, k, l] of [
                            [-7, 3, 2],
                            [5, -3, -4],
                            [0, 1, 0],
                        ]) {
                            const value = (l * x + k) * x + j;
                            if (Math.abs(value) < 1e-8) continue;
                            const expr = E.substitute(new E.Poly([j, k, l]).toNode('x'), { x: node });
                            assert.equal(sign(expr), Math.sign(value), label);
                        }
                    }
                }
    assert.equal(cases, 2922);
});

test('Cardano and triple-angle real formulas survive the plain-text answer round trip and reject tiny errors', () => {
    for (const text of ['x^3-3x=4', 'x^3+x+1=0', 'x^3-x=1', 'x^3-3x=1', 'x^3-3x=-1', '3x^3-9x=2', 'x^3-9x=9', 'x^3+11x^2+26x-16=0', '2x^3-6x^2+8x+2=0']) {
        const r = E.solveEquation(text);
        assert.ok(!r.numeric && r.roots.length && !r.extraneous.length, text);
        for (const { node } of r.roots) {
            const good = E.checkRoot(text, 'x', node),
                bad = E.checkRoot(text, 'x', E.add(node, E.parse('1/10^25')));
            assert.ok(good.exact && good.isRoot && bad.exact && !bad.isRoot, text);
        }
        for (const lang of ['ru', 'en']) {
            const result = E.localize(r, lang);
            const answer = result.answer.text;
            assert.ok(E.checkSolution(text + '\nx=' + answer, { lang }).complete, text + ' → ' + answer);
            assert.ok(result.steps.some((s) => s.rule === 'cubic-reduce'));
            assert.ok(result.steps.some((s) => s.rule === (r.roots.length === 1 ? 'cubic-cardano' : 'cubic-phases')));
            assert.ok(!answer.includes('≈'));
        }
    }
});

test('a small real root survives cancellation and even two roots closer than one ulp delimit an interval', () => {
    const tiny = E.solveEquation('x^3+x=1/10^30');
    assert.ok(Math.abs(tiny.roots[0].approx - 1e-30) < 1e-43);
    const three = E.solveEquation('x^3-3x=1/10^40');
    assert.ok(Math.abs(three.roots[1].approx + 1e-40 / 3) < 1e-53);
    for (const [text, want] of [
        ['x^3-3x>2-1/10^40', 2],
        ['x^3-3x>2+1/10^40', 1],
    ]) {
        const r = E.solveInequality(text);
        assert.equal(r.set.parts.length, want);
        assert.equal(r.set.contains(E.parse('-1')), want === 2);
        assert.equal(r.set.contains(E.parse('-1+1/10^25')), want === 2);
        assert.equal(r.set.contains(E.parse('-1+1/10^15')), false);
        assert.equal(r.approx, false);
    }
    const poles = E.solveInequality('(x^3-3x-1)/(x^3-3x-1)>0');
    assert.equal(poles.set.parts.length, 4);
    for (const { node } of E.solveEquation('x^3-3x=1').roots) assert.equal(poles.set.contains(node), false);
});

const angle =
    'x^3-3x^2+1=0\ns=1\nx=t+s\nt^3-3t-1=0\np=-3, q=-1\nD=81\nh=1\nt=2h*cos(phi)\n2h^3(4cos(phi)^3-3cos(phi))=-q\nk=cos(3phi)=-q/(2h^3)=1/2\ntheta=pi/9\nx_1=s+2cos(theta)\nx_2=s+2cos(theta+2pi/3)\nx_3=s+2cos(theta-2pi/3)';
const cardano =
    'x^3-3x=4\np=-3, q=-4\nt^3+p*t+q=0\nD=-324<0\nR=(q/2)^2+(p/3)^3=3\nt=u+v\nu*v=-p/3\nu^3+v^3=-q\nu^3*v^3=(-p/3)^3\nu^3=-q/2+sqrt(R)\nv^3=-q/2-sqrt(R)\nu=cbrt(-q/2+sqrt(R))=cbrt(2+sqrt(3))\nv=cbrt(-q/2-sqrt(R))\nx=u+v';
const interval = 'x^3-3x>1\np=-3, q=-1\nD=81\ntheta=pi/9\nx_1=-2cos(2pi/9), x_2=-2cos(4pi/9), x_3=2cos(pi/9)\n(x_1;x_2) U (x_3;+inf)';
const nested =
    'x+y+z=0 and xy+xz+yz=-3 and xyz=1\nt^3-3t-1=0\np=-3, q=-1\nD=-4p^3-27q^2=81\nh=1\nk=1/2\ntheta=acos(k)/3=pi/9\nt_1=2cos(theta)\nt_2=2cos(theta+2pi/3)\nt_3=2cos(theta-2pi/3)\n\nx=t_1:\n  (t_2;t_3) or (t_3;t_2)\n\nx=t_2:\n  (t_1;t_3) or (t_3;t_1)\n\nx=t_3:\n  (t_1;t_2) or (t_2;t_1)';

function grade(q, lang) {
    const text = lang === 'ru' ? q.replaceAll(' and ', ' и ').replaceAll(' or ', ' или ').replaceAll('\n', '\r\n') : q;
    return E.localize(E.checkSolution(text, { lang }), lang);
}
test('a tiny error in a rescaled Cardano answer gets a verdict on its actual line', () => {
    for (const input of [
        'x^3-3x^2+111x+1619=0\n\n  x=1-6*(cbrt(4+sqrt(17))+cbrt(4-sqrt(17)))',
        'y=-x+5 and y=x^3-109x-2155\n\n  (6*(cbrt(5+sqrt(24))+cbrt(5-sqrt(24))),5-6*(cbrt(5+sqrt(24))+cbrt(5-sqrt(24))))',
    ]) {
        for (const lang of ['ru', 'en']) {
            assert.ok(grade(input, lang).complete);
            for (const change of ['+1/10^25', '-1/10^25']) {
                const r = grade(input.replace(/,|$/, change + '$&'), lang);
                assert.equal(r.kind, 'incorrect');
                assert.equal(r.firstIssueLine, 3);
            }
        }
    }
});
test('a shift, auxiliary angle, product and cube arithmetic are separate graded facts', () => {
    for (const lang of ['en', 'ru']) {
        for (const input of [angle, cardano, interval, nested]) {
            const result = grade(input, lang);
            assert.ok(result.complete && result.checks.every((c) => c.kind === 'correct'), input);
            assert.notEqual(grade(input.slice(0, input.lastIndexOf('\n')), lang).complete, true);
        }
        for (const [input, from, to, code] of [
            [angle, 'x=t+s', 'x=t-s', 'wrong-cubic-shift'],
            [angle, 't^3-3t', 't^3+3t', 'wrong-cubic-reduced'],
            [angle, '4cos', '3cos', 'wrong-cubic-cosine'],
            [angle, 'cos(3phi)', 'cos(2phi)', 'wrong-cubic-cosine'],
            [angle, 'pi/9', 'pi/9+2pi', 'wrong-cubic-angle'],
            [angle, 's+2cos(theta)', 's+2cos(theta)+1/10^25', 'wrong-cubic-root'],
            [angle, 'theta-2pi/3', 'theta+2pi/3', 'cubic-multiplicity'],
            [cardano, 't=u+v', 't=u+u', 'wrong-cardano-pair'],
            [cardano, 'u*v=-p/3', 'u*v=p/3', 'wrong-cardano-pair'],
            [cardano, 'u^3+v^3=-q', 'u^3+v^3=q', 'wrong-cardano-pair'],
            [cardano, 'v^3=-q/2-sqrt', 'v^3=-q/2+sqrt', 'wrong-cardano-term'],
            [nested, 't_2=2cos(theta+2pi/3)', 't_2=2cos(theta)', 'cubic-multiplicity'],
        ]) {
            const line = input.slice(0, input.indexOf(from)).split('\n').length;
            const result = grade(input.replace(from, to), lang);
            assert.equal(result.kind, 'incorrect', from);
            assert.equal(result.firstIssueLine, line, from);
            const c = result.checks.find((r) => r.line === line);
            assert.equal(c.code, code, from);
            assert.equal(/[А-Яа-яЁё]/.test(c.feedback), lang === 'ru', from);
        }
    }
});

test('all new equation and inequality keys and the solver output are accepted as complete exact work', () => {
    const tasks = require('../bench/gen/generated.json').filter((t) => t.topic.startsWith('cubic-') && t.op !== 'system');
    assert.equal(tasks.length, 108);
    for (const t of tasks) {
        const solved = t.op === 'solve' ? E.solveEquation(t.task) : E.solveInequality(t.task);
        assert.ok(!solved.numeric && !solved.approx, t.id);
        for (const lang of ['en', 'ru']) {
            const key = t.answer.set ?? 'x=' + t.answer.roots.join('; ');
            for (const a of [key, E.localize(solved, lang).answer.text]) assert.equal(grade(t.task + '\n' + a, lang).complete, true, t.id + ' ' + lang);
        }
    }
});

test('reduced root indices are local names and only the restored roots can finish an equation or a set of triples', () => {
    const equation = 'x^3-3x^2+1=0\ns=1\nx=t+s\nt^3-3t-1=0\nt_1=2cos(pi/9), t_2=-2cos(2pi/9), t_3=-2cos(4pi/9)\nx_1=s+t_1\nx_2=s+t_2\nx_3=s+t_3';
    const triple =
        'x+y+z=3 and xy+xz+yz=0 and xyz=-1\nt^3-3t^2+1=0\ns=1\nt=r+s\nr^3-3r-1=0\nr_1=2cos(pi/9)\nr_2=-2cos(2pi/9)\nr_3=-2cos(4pi/9)\nt_1=s+r_1, t_2=s+r_2, t_3=s+r_3\nx=t_1:\n  (t_2;t_3) or (t_3;t_2)\n\nx=t_2:\n  (t_1;t_3) or (t_3;t_1)\n\nx=t_3:\n  (t_1;t_2) or (t_2;t_1)';
    for (const lang of ['en', 'ru']) {
        for (const [source, marker] of [
            [equation, 'x_1='],
            [triple, 't_1='],
        ]) {
            const start = grade(source.split(marker)[0], lang);
            assert.equal(start.kind, 'correct');
            assert.equal(start.complete, false);
            assert.equal(grade(source, lang).complete, true);
            const missed = grade(source.replace(marker + 's+', marker), lang);
            assert.equal(missed.kind, 'incorrect');
            assert.equal(missed.checks.find((c) => c.kind === 'incorrect').code, 'wrong-cubic-root');
        }
        const repeated = grade(triple.replace('r_2=-2cos(2pi/9)', 'r_2=2cos(pi/9)'), lang);
        assert.equal(repeated.firstIssueLine, 7);
        assert.equal(repeated.checks[5].code, 'cubic-multiplicity');
    }
});
