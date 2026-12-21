// solve/trigvalues — exact sign charts in a single trigonometric function value.
import { add, div, fn, freeVars, mapNode, neg, nodeEquals, nodeSize, num, rel, sym } from '../core/ast.js';
import { bigBitLength } from '../core/rational.js';
import { step } from '../core/steps.js';
import { eachLanguage, msg } from '../i18n/index.js';
import { tex } from './common.js';
import { IntervalSet, intervalTex } from './intervals.js';
import { shiftedAngle } from './periods.js';
import { quadSolve } from './polynomial.js';
import { factoredNode } from './rational.js';
import { setFromChart, signsTex } from './signs.js';
import { radicalSign } from './surd.js';
import { realCount, trigAtom, trigFraction, trigLimit } from './trigexact.js';

const compare = (a, b) => {
    const sign = radicalSign(add(a, neg(b)));
    if (sign === null) throw trigLimit;
    return sign;
};

// Only use exact roots. An unsplit higher factor can be ignored only
// when Sturm's count proves it has no real zeros.
function rootsOf(p, name) {
    if (p.degree < 1) return [];
    if (p.degree > 12 || p.primitive().c.some((q) => bigBitLength(q.n) > (p.degree > 2 ? 32 : 512))) throw trigLimit;
    const factors = p.degree <= 2 ? p.squareFree() : p.factor().factors;
    return factors.flatMap(({ poly, mult }) => {
        if (poly.degree === 1) return [{ node: num(poly.coeff(0).neg().div(poly.lead)), mult }];
        const count = realCount(poly);
        if (!count) return [];
        if (poly.degree !== 2) throw trigLimit;
        const { roots } = quadSolve(poly, { v: name, domain: 'real' });
        if (roots.length !== count || roots.some((r) => r.approxOnly)) throw trigLimit;
        return roots.map(({ node }) => ({ node, mult }));
    });
}

function valueChart({ r: { n, d }, restrictions }, name) {
    if (d.isZero() || restrictions.some((p) => p.isZero())) return null;
    const points = [];
    function record(poly, excluded, affectsSign) {
        for (const { node, mult } of rootsOf(poly, name)) {
            let point = points.find((p) => compare(p.node, node) === 0);
            if (!point) {
                point = { node, mult: 0, numerator: !excluded, kind: 'zero' };
                points.push(point);
            }
            if (excluded) point.kind = 'pole';
            if (affectsSign) point.mult += mult;
        }
    }
    record(n, false, true);
    record(d, true, true);
    // Even a divisor that moved to the numerator, or disappeared entirely,
    // still excludes its zeros. Its sign is already accounted for by n/d.
    for (const p of restrictions) if (!p.equals(d)) record(p, true, false);
    points.sort((a, b) => compare(a.node, b.node));
    let sign = n.isZero() ? 0 : n.lead.sign() * d.lead.sign();
    const signs = [sign];
    for (let i = points.length - 1; i >= 0; i--) {
        if (points[i].mult % 2) sign = -sign;
        signs.unshift(sign);
    }
    return { points, signs };
}

export const membership = (x, set, l) => tex(x, l) + ' \\in ' + intervalTex(set, l);

function chartSteps(reduced, t, { n, d }, chart, holes, solution) {
    const fraction = d.degree === 0 && d.lead.isOne() ? n.toNode(t.name) : div(n.toNode(t.name), d.toNode(t.name));
    const steps = [step({ title: msg('solve.trigIneq.rewrite'), rule: 'trig-rewrite', tex: reduced })];
    if (!holes.isEmpty())
        steps.push(
            step({
                title: msg('solve.trigIneq.forbidden'),
                rule: 'trig-exclusions',
                tex: eachLanguage((l) => tex(t, l) + ' \\notin ' + intervalTex(holes, l)),
                text: msg('solve.trigIneq.keepHoles'),
            }),
        );
    if (n.degree > 0) {
        const roots = IntervalSet.points(chart.points.filter((p) => p.numerator).map((p) => p.node));
        const equation = rel('=', n.degree > 2 ? factoredNode(n, t.name) : n.toNode(t.name), num(0));
        steps.push(
            step({
                title: msg('solve.trigIneq.valueZeros'),
                rule: 'trig-value-zeros',
                tex: eachLanguage((l) => tex(equation, l) + '\\quad\\Rightarrow\\quad ' + membership(t, roots, l)),
                text: holes.isEmpty() ? undefined : msg('solve.trigIneq.zerosAndHoles'),
            }),
        );
    }
    steps.push(
        step({
            title: msg('solve.trigIneq.valueSigns'),
            rule: 'trig-value-signs',
            tex: rel(reduced.op, fraction, num(0)),
            text: msg(n.isZero() ? 'solve.trigIneq.vanishes' : 'solve.trigIneq.changeSign'),
            sub: [step({ title: msg('solve.trigIneq.signs'), tex: eachLanguage((l) => signsTex(chart, l)) })],
        }),
        step({ title: msg('solve.trigIneq.selectValues'), rule: 'trig-select-values', tex: eachLanguage((l) => membership(t, solution, l)) }),
    );
    return steps;
}

export function valueReduction(node, v, withSteps, quadraticOnly) {
    if (node.type !== 'rel' || nodeSize(node) > 200 || freeVars(node).some((s) => s !== v)) return null;
    const name = v === 't' ? 'u' : 't';
    const t = sym(name);
    let atom;
    const reduced = mapNode(node, (n) => {
        if (!trigAtom(n) || !freeVars(n).includes(v)) return;
        atom ??= n;
        if (nodeEquals(n, atom)) return t;
    });
    if (!atom || !shiftedAngle(atom.args[0], v) || freeVars(reduced).some((x) => x !== name)) return null;
    const bounded = atom.name === 'sin' || atom.name === 'cos';
    const range = bounded ? IntervalSet.interval(-1, 1, true, true) : IntervalSet.all();
    try {
        const data = trigFraction(add(reduced.lhs, neg(reduced.rhs)), { variable: name });
        const { n, d } = data.r;
        const quadratic = bounded && n.degree === 2 && !d.degree && data.restrictions.every((p) => p.degree === 0);
        if (quadraticOnly && !quadratic) return null;
        const chart = valueChart(data, name);
        if (!chart) return null;
        const holes = IntervalSet.points(chart.points.filter((p) => p.kind === 'pole').map((p) => p.node));
        const solution = n.isZero()
            ? ['=', '>=', '<='].includes(node.op)
                ? IntervalSet.all().minus(holes)
                : IntervalSet.empty()
            : setFromChart(chart, node.op);
        const values = solution.intersect(range);
        const steps = [];
        if (withSteps) {
            const restriction = bounded ? null : rel('!=', fn(atom.name === 'tan' ? 'cos' : 'sin', atom.args[0]), num(0));
            steps.push(
                step({
                    title: msg('solve.trigIneq.replace'),
                    rule: 'trig-values',
                    tex: eachLanguage(
                        (l) => tex(rel('=', t, atom), l) + ',\\quad ' + membership(t, range, l) + (restriction ? ',\\quad ' + tex(restriction, l) : ''),
                    ),
                    text: msg(bounded ? 'solve.trigIneq.range' : 'solve.trigIneq.unbounded'),
                }),
            );
            if (quadratic && chart.points.length === 2) {
                const polynomial = n.scale(d.lead.inv());
                const equation = rel('=', reduced.lhs, reduced.rhs);
                const roots = quadSolve(polynomial, { v: name, domain: 'real' });
                steps.push(
                    step({
                        title: msg('solve.trigIneq.quadratic'),
                        rule: 'trig-quadratic',
                        tex: eachLanguage((l) => tex(reduced, l) + '\\quad\\Rightarrow\\quad ' + membership(t, solution, l)),
                        text: msg(polynomial.lead.sign() > 0 ? 'solve.trigIneq.up' : 'solve.trigIneq.down'),
                        sub: [step({ title: msg('solve.trigIneq.boundaryValues'), tex: equation, sub: roots.steps })],
                    }),
                );
            } else {
                if (quadraticOnly) return null;
                steps.push(...chartSteps(reduced, t, data.r, chart, holes, solution));
            }
        }
        return { atom, bounded, name, values, steps };
    } catch (error) {
        if (error === trigLimit) return null;
        throw error;
    }
}
