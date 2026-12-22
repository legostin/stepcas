// calculus/study/profile — extend exact branch images with sign charts, curvature and asymptotes.
import { add, div, mul, neg, num, substitute } from '../../core/ast.js';
import { Poly } from '../../core/poly.js';
import { trySimplify } from '../../core/safe.js';
import { IntervalSet, functionProfile, polynomialSigns, radicalSign, ratParts } from '../../solve/index.js';

import { analyticProfile } from './branches.js';

const empty = IntervalSet.empty;
const union = (sets) => sets.reduce((a, b) => a.union(b), empty());
const at = (expr, v, x) => trySimplify(substitute(expr, { [v]: x }));
const signSets = (domain, zero, positive) => ({ zero, positive, negative: domain.minus(positive).minus(zero) });
const keys = ['positive', 'negative', 'zero'];
const touches = (a, b) => a && b && IntervalSet.point(a).contains(b);

// Merge through a horizontal tangent or corner only if both branches
// have the same direction and the intervening point actually exists.
function variation(g, slope) {
    const intervals = g.pieces.filter((p) => p.slope === slope).map((p) => p.region);
    const result = [];
    for (const interval of intervals) {
        const prev = result.at(-1);
        const start = interval.parts[0].lo;
        if (prev && touches(start, prev.parts[0].hi) && g.domain.contains(start))
            result[result.length - 1] = IntervalSet.interval(prev.parts[0].lo, interval.parts[0].hi);
        else result.push(interval);
    }
    const set = union(result);
    const period = g.analytic?.period;
    if (period && g.domain.contains(num(0)) && touches(result.at(-1)?.parts[0].hi, period) && touches(result[0]?.parts[0].lo, num(0)))
        return set.union(IntervalSet.point(0));
    return set;
}

function rationalSigns({ N, L }, domain) {
    const a = polynomialSigns(N),
        b = polynomialSigns(L);
    if (!a || !b) return null;
    const zero = domain.intersect(a.zero);
    const same = a.positive.intersect(b.positive).union(domain.minus(a.positive).minus(b.positive));
    return signSets(domain, zero, same.intersect(domain).minus(zero));
}

// On polynomial joins use the common value, and for f'' require both
// f' and its left and right derivatives to agree.
function pieceSigns(g, v, second) {
    const slices = [];
    for (const p of g.patches) {
        let expr = p.expr,
            parts = p;
        if (second) {
            const slope = ratParts(p.derivative, v);
            if (!slope) return null;
            const { N, L } = slope;
            const n = N.derivative().mul(L).sub(N.mul(L.derivative())),
                d = L.mul(L);
            const gcd = n.gcd(d);
            parts = { N: n.divmod(gcd).q, L: d.divmod(gcd).q };
            expr = trySimplify(div(parts.N.toNode(v), parts.L.toNode(v)));
        }
        const signs = rationalSigns(parts, p.domain);
        if (!signs) return null;
        slices.push({ expr, signs });
    }
    const signs = Object.fromEntries(keys.map((k) => [k, union(slices.map((s) => s.signs[k]))]));
    for (const [i, t] of g.joins.pointList.entries()) {
        if (second && g.corners.contains(t)) continue;
        const left = at(slices[i].expr, v, t.node),
            right = at(slices[i + 1].expr, v, t.node);
        const diff = radicalSign(add(left, neg(right))),
            s = radicalSign(left);
        if (diff === null || s === null) return null;
        if (diff) continue;
        const key = s > 0 ? 'positive' : s < 0 ? 'negative' : 'zero';
        signs[key] = signs[key].union(IntervalSet.point(t));
    }
    return { signs, expressions: slices.map((s) => s.expr) };
}

// For h+k sqrt(R) compare squared magnitudes only in the region where
// the two terms can cancel. Its second derivative has constant sign.
function radicalCharts(g, v) {
    const { scale: k, offset, radicand, inside, root } = g.radical;
    if (!k) return {};
    const h = Poly.fromNode(offset, v),
        r = Poly.fromNode(radicand, v);
    const a = polynomialSigns(h),
        cmp = polynomialSigns(h.mul(h).sub(r.scale(k.mul(k))));
    const domain = g.domain;
    const opposite = k.isPos() ? domain.minus(a.positive).minus(a.zero) : domain.intersect(a.positive);
    const zero = opposite.intersect(cmp.zero).union(a.zero.intersect(g.radical.ends));
    const wins = opposite.intersect(cmp.positive);
    const values = signSets(domain, zero, k.isPos() ? domain.minus(wins).minus(zero) : wins);
    const c = r
        .coeff(2)
        .mul(r.coeff(0))
        .mul(4)
        .sub(r.coeff(1).mul(r.coeff(1)))
        .mul(k)
        .div(4);
    const signs = signSets(inside, c.isZero() ? inside : empty(), c.isPos() ? inside : empty());
    const expr = c.isZero() ? num(0) : trySimplify(div(num(c), mul(radicand, root)));
    return { values, second: { signs, expressions: [expr] } };
}

function turns(signs, domain, period) {
    const changes = [];
    for (const [left, right] of [
        [signs.positive, signs.negative],
        [signs.negative, signs.positive],
    ]) {
        if (period && domain.contains(0) && left.parts.some((p) => touches(period, p.hi)) && right.parts.some((p) => touches(num(0), p.lo)))
            changes.push(num(0));
        for (const { hi } of left.parts) if (hi && domain.contains(hi) && right.parts.some((p) => touches(hi, p.lo))) changes.push(hi);
    }
    return IntervalSet.points(changes);
}

function breaks(g, v) {
    if (g.radical || !g.joins.isEmpty()) return { holes: empty(), poles: empty(), asymptote: null };
    const { N, L } = g.patches[0];
    const poles = polynomialSigns(L)?.zero;
    if (!poles) return null;
    const holes = g.domain.complement().minus(poles);
    const { q, r } = N.divmod(L);
    const asymptote = q.degree <= 1 && !r.isZero() ? q.toNode(v) : null;
    return { holes, poles, asymptote };
}

export function studyProfile(node, v) {
    const profile = functionProfile(node, v) ?? analyticProfile(node, v);
    if (!profile) return null;
    const { graph: g, count } = profile;
    const gaps = profile.gaps ?? breaks(g, v);
    if (!gaps) return null;
    const { values, second } = g.analytic
        ? profile
        : g.radical
          ? radicalCharts(g, v)
          : { values: pieceSigns(g, v, false)?.signs, second: pieceSigns(g, v, true) };
    const slopeDomain = union(Object.values(g.signs));
    const extrema = (type) => IntervalSet.points(g.points.filter((p) => p.extremum === type).map((p) => p.at));
    const inflections = second ? turns(second.signs, slopeDomain, gaps.period) : null;
    const range = union([...g.pieces, ...g.points].map((p) => p.image));
    const features = {
        domain: g.domain,
        range,
        ...gaps,
        signs: values ?? null,
        derivativeSigns: g.signs,
        secondSigns: second?.signs ?? null,
        increasing: variation(g, 1),
        decreasing: variation(g, -1),
        constant: variation(g, 0),
        maxima: extrema('max'),
        minima: extrema('min'),
        inflections,
        slopeDomain,
        stationary: g.signs.zero,
        critical: g.domain.minus(slopeDomain).union(g.signs.zero),
        derivative: g.patches.length === 1 ? g.patches[0].derivative : null,
        secondDerivative: second?.expressions.length === 1 ? second.expressions[0] : null,
        points: g.points,
        pieces: g.pieces,
        expr: g.expr,
        v,
        rootCounts: [...count.values()].map(({ n, set }) => ({ count: n, set })),
    };
    return { features, graph: g, second };
}
