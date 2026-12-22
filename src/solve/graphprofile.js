// solve/graphprofile — count horizontal intersections from exact images of monotone intervals.

import { add, containsVar, div, freeVars, mapNode, neg, nodeKey, nodeSome, num, numValue, rel, substitute, sym } from '../core/ast.js';
import { collectTerms } from '../core/expand.js';
import { Poly } from '../core/poly.js';
import { N0, expd, simpOr } from './common.js';
import { IntervalSet, endOf, cmpEnd } from './intervals.js';
import { radicalForm } from './radicalgraph.js';
import { ratParts, polynomialSigns } from './signs.js';
import { radicalSign } from './surd.js';

const empty = IntervalSet.empty;
const all = IntervalSet.all;
const valueAt = (f, x, t) => {
    const value = substitute(f, { [x]: t });
    return expd(value) ?? simpOr(value);
};

// Preserve the original exclusions even when the gcd removes a factor.
function reduced(n, d, x) {
    const gcd = n.gcd(d);
    const N = n.divmod(gcd).q,
        L = d.divmod(gcd).q;
    return { N, L, expr: simpOr(div(N.toNode(x), L.toNode(x))) };
}

function rationalPatch(N, L, domain, x) {
    if (N.degree > 16 || L.degree > 16) return null;
    const f = reduced(N, L, x);
    const slope = f.N.derivative().mul(f.L).sub(f.N.mul(f.L.derivative()));
    const signs = domain.isFinite() ? { zero: empty(), positive: empty() } : polynomialSigns(slope);
    if (!signs) return null;
    const derivative = reduced(slope, f.L.mul(f.L), x).expr;
    const zero = domain.intersect(signs.zero),
        positive = domain.intersect(signs.positive);
    return { ...f, domain, derivative, zero, positive, negative: domain.minus(zero).minus(positive) };
}

// Split polynomial absolute values at all their zeros. At each join compare the two
// one-sided derivatives: an even zero or cancellation need not produce a corner.
function absolutePatches(expr, x) {
    const args = new Map();
    nodeSome(expr, (n) => {
        if (n.type === 'fn' && n.name === 'abs') args.set(nodeKey(n), n.args[0]);
        return false;
    });
    const signs = new Map();
    let joins = empty();
    for (const [key, arg] of args) {
        const poly = Poly.fromNode(arg, x);
        const sign = poly && polynomialSigns(poly);
        if (!sign || sign.zero.isAll()) return null;
        signs.set(key, sign);
        joins = joins.union(sign.zero);
    }
    if (!args.size || joins.parts.length > 16) return null;
    const patches = [];
    for (const part of joins.complement().parts) {
        const domain = new IntervalSet([part]);
        const branch = mapNode(expr, (n) => {
            if (n.type !== 'fn' || n.name !== 'abs') return;
            return signs.get(nodeKey(n)).positive.intersect(domain).isEmpty() ? neg(n.args[0]) : n.args[0];
        });
        const poly = Poly.fromNode(branch, x);
        const patch = poly && rationalPatch(poly, new Poly([1]), domain, x);
        if (!patch) return null;
        patches.push(patch);
    }
    return { expr, patches, joins, domain: all(), fixed: empty() };
}

// Check original denominators before expansion. A numerical zero finder could
// miss two nearby holes or mark a removable hole as admissible.
export function graphDomain(node, x) {
    let domain = all();
    const failed = nodeSome(node, (n) => {
        const den = n.type === 'div' ? n.den : n.type === 'pow' && numValue(n.exp)?.isNeg() ? n.base : null;
        if (!den) return false;
        const fraction = ratParts(den, x);
        const zeros = fraction && polynomialSigns(fraction.N)?.zero;
        if (!zeros || !zeros.isFinite()) return true;
        domain = domain.minus(zeros);
        return false;
    });
    return failed ? null : domain;
}

// Points where Q vanishes belong either to every level or to none.
// Endpoints from the sign condition are counted separately, exactly once.
function guardedGraph({ N, Q, radical }, x) {
    const skip = polynomialSigns(Q)?.zero;
    if (!skip) return null;
    const fixed = skip.isEmpty() ? empty() : polynomialSigns(N.gcd(Q))?.zero.intersect(radical.guard);
    if (!fixed) return null;
    const domain = radical.guard.minus(skip);
    const ends = IntervalSet.points(domain.parts.flatMap((p) => [p.loC && p.lo, p.hiC && p.hi]).filter(Boolean));
    const inside = domain.minus(ends);
    const patch = rationalPatch(N, Q, domain, x);
    if (!patch) return null;
    for (const key of ['zero', 'positive', 'negative']) patch[key] = patch[key].intersect(inside);
    return { expr: patch.expr, domain, fixed, patches: [patch], joins: empty(), radical: { ...radical, ends, inside, skip } };
}

function form(node, x, a) {
    if (node.type !== 'rel' || node.op !== '=' || x === a) return null;
    const vars = freeVars(node);
    if (vars.length !== 2 || !vars.includes(x) || !vars.includes(a)) return null;
    const rootForm = radicalForm(node, x, a);
    if (rootForm) return rootForm.radical.guard ? guardedGraph(rootForm, x) : rootForm;
    if (
        nodeSome(
            node,
            (n) =>
                (n.type === 'fn' && (n.name !== 'abs' || containsVar(n, a))) ||
                (n.type === 'div' && containsVar(n.den, a)) ||
                (n.type === 'pow' && (!numValue(n.exp)?.isInt() || (numValue(n.exp).isNeg() && containsVar(n.base, a)))),
        )
    )
        return null;
    const terms = collectTerms(node, a);
    if (!terms?.has(1) || [...terms.keys()].some((i) => i !== 0 && i !== 1)) return null;
    const domain = graphDomain(node, x);
    if (!domain || domain.complement().pointList.some((t) => !Number.isFinite(t.x) || radicalSign(t.node) === null)) return null;
    const c = terms.get(0) ?? N0,
        b = terms.get(1);
    if (nodeSome(c, (n) => n.type === 'fn')) {
        if (!domain.isAll() || !numValue(b)) return null;
        return absolutePatches(simpOr(div(neg(c), b)), x);
    }
    const P = ratParts(c, x),
        Q = ratParts(b, x);
    if (!P || !Q || Q.N.isZero()) return null;
    const skip = polynomialSigns(Q.N)?.zero;
    if (!skip) return null;
    // At Q=0 the original equation holds for every parameter iff P=0 too.
    const fixed = skip.isEmpty() ? empty() : polynomialSigns(P.N.gcd(Q.N))?.zero.intersect(domain);
    if (!fixed) return null;
    const patch = rationalPatch(P.N.neg().mul(Q.L), P.L.mul(Q.N), domain.minus(skip), x);
    if (!patch) return null;
    return { expr: patch.expr, domain: patch.domain, fixed, patches: [patch], joins: empty() };
}

// On a strictly monotone interval the unbounded end is determined by the
// direction. At a finite pole coprimality rules out a finite limit.
function limitAt(patch, x, t, side) {
    if (patch.limit) return t ? valueAt(patch.expr, x, t.node) : patch.limit(side);
    if (!t) {
        const { N, L } = patch;
        if (N.degree > L.degree) return null;
        return N.degree === L.degree ? num(N.lead.div(L.lead)) : N0;
    }
    const d = radicalSign(valueAt(patch.L.toNode(x), x, t.node));
    if (d === null) return undefined;
    return d === 0 ? null : valueAt(patch.expr, x, t.node);
}

export function countImages(fixed, images) {
    let count = new Map([[String(fixed), { n: fixed, set: all() }]]);
    for (const { image, flat } of images) {
        const next = new Map();
        function include(n, set) {
            if (set.isEmpty()) return;
            const key = String(n);
            next.set(key, { n, set: (next.get(key)?.set ?? empty()).union(set) });
        }
        for (const { n, set } of count.values()) {
            include(n, set.minus(image));
            include(flat ? Infinity : n + 1, set.intersect(image));
        }
        count = next;
    }
    return count;
}

export function graphProfile(node, x, a) {
    return partition(form(node, x, a), node, x);
}

// A function has no parameter-only factors. Read its domain on the
// original tree and keep it even if reduction gives a constant.
export function functionProfile(node, x) {
    if (freeVars(node).some((v) => v !== x)) return null;
    const a = x === 'a' ? 'b' : 'a';
    const root = radicalForm(rel('=', node, sym(a)), x, a);
    if (root) return root.domain?.isEmpty() === false ? partition(root, node, x) : null;
    if (nodeSome(node, (n) => (n.type === 'fn' && n.name !== 'abs') || (n.type === 'pow' && !numValue(n.exp)?.isInt()))) return null;
    const domain = graphDomain(node, x);
    if (!domain || domain.isEmpty()) return null;
    if (nodeSome(node, (n) => n.type === 'fn')) return domain.isAll() ? partition(absolutePatches(node, x), node, x) : null;
    const parts = ratParts(node, x);
    const p = parts && rationalPatch(parts.N, parts.L, domain, x);
    return p && partition({ expr: p.expr, patches: [p], domain, fixed: empty(), joins: empty() }, node, x);
}

function partition(graph, node, x) {
    if (!graph) return null;
    const { domain, patches, joins, fixed } = graph;
    const signs = { zero: empty(), positive: empty(), negative: empty() };
    const pieces = [],
        points = [],
        levels = [];
    function exact(t) {
        if (t === undefined) return false;
        if (t === null) return true;
        const e = endOf(t);
        if (!Number.isFinite(e.x) || radicalSign(e.node) === null) return false;
        if (levels.some((other) => !(other.q && e.q) && radicalSign(add(e.node, neg(other.node))) === null)) return false;
        levels.push(e);
        return true;
    }
    let cuts = graph.radical?.ends ?? joins,
        corners = empty();
    for (const p of patches) {
        for (const key of Object.keys(signs)) signs[key] = signs[key].union(p[key]);
        cuts = cuts.union(IntervalSet.points(p.zero.pointList));
        for (const [key, slope] of [
            ['positive', 1],
            ['negative', -1],
            ['zero', 0],
        ]) {
            for (const part of p[key].parts) {
                const region = new IntervalSet([part]);
                if (region.isFinite()) continue;
                const left = limitAt(p, x, part.lo, -1),
                    right = limitAt(p, x, part.hi, 1);
                if (!exact(left) || !exact(right)) return null;
                const image = slope === 0 ? IntervalSet.point(left) : slope > 0 ? IntervalSet.interval(left, right) : IntervalSet.interval(right, left);
                if (image.isEmpty()) return null;
                pieces.push({ region, image, slope, flat: slope === 0 });
            }
        }
    }
    pieces.sort((a, b) => {
        const left = a.region.parts[0].lo,
            right = b.region.parts[0].lo;
        return left && right ? cmpEnd(left, right) : left ? 1 : right ? -1 : 0;
    });
    for (const [i, t] of joins.pointList.entries()) {
        const left = valueAt(patches[i].derivative, x, t.node),
            right = valueAt(patches[i + 1].derivative, x, t.node);
        const change = radicalSign(add(left, neg(right))),
            s = radicalSign(left);
        if (change === null || s === null) return null;
        if (change) corners = corners.union(IntervalSet.point(t));
        else {
            const key = s > 0 ? 'positive' : s < 0 ? 'negative' : 'zero';
            signs[key] = signs[key].union(IntervalSet.point(t));
        }
    }
    for (const t of cuts.pointList) {
        const at = t.node;
        const patch = patches.find((p) => p.domain.contains(t)) ?? patches[joins.pointList.findIndex((e) => cmpEnd(e, t) === 0)];
        const value = valueAt(patch.expr, x, at);
        if (!exact(value)) return null;
        const before = pieces.find((p) => p.region.parts[0].hi && cmpEnd(p.region.parts[0].hi, t) === 0)?.slope;
        const after = pieces.find((p) => p.region.parts[0].lo && cmpEnd(p.region.parts[0].lo, t) === 0)?.slope;
        const extremum = before === 1 && after === -1 ? 'max' : before === -1 && after === 1 ? 'min' : null;
        points.push({ at, value, image: IntervalSet.point(value), extremum });
    }
    const count = countImages(fixed.parts.length, [...pieces, ...points]);
    return { node, domain: all(), special: empty(), count, method: 'graphical', graph: { ...graph, domain, signs, pieces, points, corners } };
}
