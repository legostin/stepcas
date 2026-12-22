// calculus/study/mixed — polynomial plus one inverse trigonometric,
// logarithmic or exponential term. Preserve all argument restrictions.
import { add, containsVar, div, fn, freeVars, mapNode, mul, neg, nodeEquals, nodeSome, num, numValue, substitute, sym } from '../../core/ast.js';
import { collectTerms } from '../../core/expand.js';
import { Poly } from '../../core/poly.js';
import { Q } from '../../core/rational.js';
import { IntervalSet, graphDomain, piNode, polynomialSigns, radicalSign, cmpEnd } from '../../solve/index.js';
import { compareHeights } from './order.js';
import { N0, N1, simp } from '../display.js';
import { one, reduced, asNode, derive, ratio, scale, sum, times, rational, signs, tail } from './fractions.js';

const empty = IntervalSet.empty,
    all = IntervalSet.all;
const poly = (N) => ({ N, L: one });
const square = (r) => times(r, r);
const at = (n, v, x) => simp(substitute(n, { [v]: x }));
const adjust = (p, k, value) => simp(add(p, mul(num(k), value)));
const test = (p, v, x) => radicalSign(at(p.toNode(v), v, x));

function split(node, v) {
    if (freeVars(node).some((c) => c !== v)) return null;
    const z = v === 't' ? 'u' : 't';
    let atom;
    const expr = mapNode(node, (n) => {
        if (!(n.type === 'fn' && ['asin', 'acos', 'atan', 'acot', 'ln', 'exp'].includes(n.name)) && !(n.type === 'pow' && n.base.name === 'e')) return;
        if (!atom) atom = n;
        if (nodeEquals(n, atom)) return sym(z);
    });
    if (
        !atom ||
        nodeSome(
            expr,
            (n) =>
                n.type === 'fn' ||
                (n.type === 'div' && containsVar(n.den, z)) ||
                (n.type === 'pow' && (!numValue(n.exp)?.isInt() || (numValue(n.exp).isNeg() && containsVar(n.base, z)))),
        ) ||
        !graphDomain(expr, v)?.isAll()
    )
        return null;
    const parts = collectTerms(expr, z);
    if (!parts || [...parts.keys()].some((k) => k !== 0 && k !== 1)) return null;
    const k = numValue(parts.get(1) ?? N0),
        P = Poly.fromNode(parts.get(0) ?? N0, v);
    if (!k?.sign() || !P || P.degree > 8) return null;
    return { v, k, P, name: atom.name ?? 'exp', arg: atom.exp ?? atom.args[0] };
}

// The radical is positive on the derivative domain. Compare |A| and
// |B|sqrt(D) only where A and B have opposite signs. Squaring the
// original expression everywhere would introduce false stationary points.
function rootSigns(A, B, D, domain) {
    const a = signs(A, domain);
    if (!a || B.N.isZero()) return a;
    const b = signs(B, domain);
    if (!b || A.N.isZero()) return b;
    const opp = a.positive.intersect(b.negative).union(a.negative.intersect(b.positive));
    if (opp.isEmpty()) return { positive: a.positive.union(b.positive), negative: a.negative.union(b.negative), zero: a.zero.intersect(b.zero) };
    const larger = signs(sum(square(A), scale(times(square(B), D), -1)), opp);
    if (!larger) return null;
    const zero = a.zero.intersect(b.zero).union(larger.zero);
    const positive = a.positive.union(b.positive).minus(opp).union(a.positive.intersect(larger.positive)).union(b.positive.intersect(larger.negative));
    return { positive, zero, negative: domain.minus(zero).minus(positive) };
}

// One-sided sign of a rational pole. The side points outwards from
// the interval, hence the approach direction at a finite end is -side.
function poleSign(r, v, t, side) {
    let p = r.L;
    const n = test(r.N, v, t.node);
    if (!n) throw new RangeError();
    for (let m = 1; m <= r.L.degree; m++) {
        p = p.derivative();
        const d = test(p, v, t.node);
        if (d === null) throw new RangeError();
        if (d) return n * d * (-side) ** m;
    }
    throw new RangeError();
}

function inverse({ name, P, k, v }, r) {
    const circular = name === 'asin' || name === 'acos';
    const complement = name === 'acos' || name === 'acot';
    const factor = complement ? k.neg() : k;
    const D = sum(poly(one), scale(square(r), circular ? -1 : 1)),
        d = derive(r);
    const p = P.toNode(v),
        b = poly(P.derivative());
    let domain = r.domain,
        singular = empty(),
        first,
        second,
        proof,
        extended;
    if (circular) {
        const guard = signs(D, domain);
        if (!guard) return null;
        domain = guard.positive.union(guard.zero);
        if (!guard.zero.isFinite() || domain.isEmpty()) return null;
        // For fourth-order contact, sqrt(D) = W sqrt(V), W ≥ 0.
        // The cancelled derivative has a common finite limit from
        // both sides where V>0. The mean value theorem extends f'
        // to that point. A second-order contact instead leaves |x-c|.
        let W = one;
        if (D.N.degree >= 4 && !guard.zero.isEmpty()) for (const f of D.N.factor().factors) if (f.mult % 4 === 0) W = W.mul(f.poly.pow(f.mult / 2));
        const V = W.degree ? ratio(D, poly(W.pow(2))) : D;
        const inside = W.degree ? signs(V, domain)?.positive : guard.positive;
        if (!inside) return null;
        singular = domain.minus(inside);
        // Interior contact of order two gives a corner. A flatter contact
        // can be differentiable and requires a separate local calculation.
        for (const t of singular.pointList) {
            if (
                inside.parts.some((i) => i.lo && cmpEnd(i.lo, t) === 0) &&
                inside.parts.some((i) => i.hi && cmpEnd(i.hi, t) === 0) &&
                !test(D.N.derivative().derivative(), v, t.node)
            )
                return null;
        }
        const A = ratio(scale(d, factor), poly(W));
        const C = ratio(scale(sum(times(derive(d), D), times(r, square(d))), factor), poly(W.pow(3)));
        if (W.degree) {
            const safe = [A, C].every((q) => {
                const zeros = polynomialSigns(q.L)?.zero;
                return zeros && zeros.intersect(inside).isEmpty();
            });
            if (!safe) return null;
        }
        first = rootSigns(A, b, V, inside);
        second = rootSigns(C, times(derive(b), V), V, inside);
        const root = fn('sqrt', asNode(V, v));
        proof = simp(add(asNode(A, v), mul(asNode(b, v), root)));
        if (W.degree)
            extended = {
                factor: W.toNode(v),
                radicand: asNode(D, v),
                root,
                slope: simp(add(asNode(b, v), div(asNode(A, v), root))),
                curvature: simp(add(asNode(derive(b), v), div(asNode(C, v), mul(asNode(V, v), root)))),
            };
    } else {
        // L²+N² is strictly positive on the original domain, even
        // when the polynomial factorizer cannot handle its degree.
        const { N, L } = r;
        const denominator = N.mul(N).add(L.mul(L));
        const numerator = N.derivative().mul(L).sub(N.mul(L.derivative())).scale(factor).add(b.N.mul(denominator));
        first = signs(poly(numerator), domain);
        second = signs(poly(numerator.derivative().mul(denominator).sub(numerator.mul(denominator.derivative()))), domain);
        proof = numerator.toNode(v);
    }
    if (!first) return null;
    let values = null;
    if (P.isZero()) {
        if (complement) {
            const zero = circular ? signs(reduced(r.N.sub(r.L), r.L), domain)?.zero : empty();
            if (zero) values = { zero, positive: k.isPos() ? domain.minus(zero) : empty(), negative: k.isPos() ? empty() : domain.minus(zero) };
        } else values = signs(r, domain, k.sign());
    }
    function value(x) {
        let u = at(asNode(r, v), v, x);
        if (circular) {
            if (radicalSign(add(u, neg(N1))) === 0) u = N1;
            else if (radicalSign(add(u, N1)) === 0) u = num(-1);
        }
        return adjust(at(p, v, x), k, fn(name, u));
    }
    function angleEnd(t, side) {
        if (!t && tail(r)) return simp(fn(name, tail(r)));
        if (circular) throw new RangeError();
        const direction = t ? poleSign(r, v, t, side) : r.N.lead.sign() * r.L.lead.sign() * side ** (r.N.degree - r.L.degree);
        return piNode(complement ? Q.of(direction > 0 ? 0 : 1) : Q.HALF.mul(direction));
    }
    function limit(t, side) {
        // Cancellation only supplies the continuous extension of the argument.
        // The point stays excluded even if the resulting angle is finite.
        if (t && r.holes.contains(t)) return value(t.node);
        return !t && P.degree > 0 ? null : adjust(t ? at(p, v, t.node) : p, k, angleEnd(t, side));
    }
    const oblique = P.degree === 1 ? [-1, 1].filter((s) => domain.parts.some((i) => (s < 0 ? !i.lo : !i.hi))).map((s) => adjust(p, k, angleEnd(null, s))) : [];
    return {
        inverse: true,
        extended,
        domain,
        singular,
        first,
        second,
        values,
        value,
        limit,
        oblique,
        proof,
        orientation: 1,
        reason: circular ? 'inverseRoot' : 'inverseTan',
    };
}

function logarithm({ P, v, k }, r, absolute) {
    const c = signs(r, r.domain);
    if (!c) return null;
    const domain = absolute ? r.domain.minus(c.zero) : c.positive;
    if (domain.isEmpty()) return null;
    const slope = sum(poly(P.derivative()), scale(ratio(derive(r), r), k));
    const first = signs(slope, domain),
        second = signs(derive(slope), domain);
    let values = null;
    if (P.isZero()) {
        const u = absolute ? square(r) : r;
        values = signs(reduced(u.N.sub(u.L), u.L), domain, k.sign());
    }
    const t = tail(r);
    const h = t && numValue(t);
    const end = h?.sign() && (absolute || h.isPos()) ? adjust(P.toNode(v), k, fn('ln', num(h.abs()))) : null;
    return {
        domain,
        values,
        first,
        second,
        proof: asNode(slope, v),
        orientation: 1,
        reason: absolute ? 'absoluteLog' : 'mixedLog',
        oblique: P.degree === 1 && end ? [end] : [],
        limit(x) {
            if (!x) return P.degree > 0 ? null : end;
            if (!r.holes.contains(x)) return null;
            const u = at(asNode(r, v), v, x.node);
            const s = radicalSign(u);
            if (s === null || (s < 0 && !absolute)) throw new RangeError();
            // A cancelled zero of the logarithm's argument is still a pole.
            return s === 0 ? null : adjust(at(P.toNode(v), v, x.node), k, fn('ln', s < 0 ? neg(u) : u));
        },
    };
}

function exponential({ k, v, P, arg }) {
    const u = Poly.fromNode(arg, v);
    if (P.degree !== 1 || u?.degree !== 1 || !graphDomain(arg, v)?.isAll()) return null;
    const m = u.lead,
        c = P.lead,
        a = k.mul(m);
    const level = c.neg().div(a);
    let positive = empty(),
        negative = empty(),
        zero = empty();
    const f = (t) => adjust(at(P.toNode(v), v, t), k, num(level));
    if (!level.isPos()) {
        if (a.isPos()) positive = all();
        else negative = all();
    } else {
        const x = simp(div(add(fn('ln', num(level)), num(u.coeff(0).neg())), num(m)));
        zero = IntervalSet.point(x);
        positive = k.isPos() ? IntervalSet.above(x) : IntervalSet.below(x);
        negative = all().minus(zero).minus(positive);
    }
    const first = { positive, negative, zero };
    const second = { positive: k.isPos() ? all() : empty(), negative: k.isPos() ? empty() : all(), zero: empty() };
    const proof = simp(add(mul(num(a), fn('exp', arg)), num(c)));
    return {
        domain: all(),
        first,
        second,
        values: null,
        proof,
        orientation: 1,
        reason: 'expLine',
        level: level.isPos() ? { arg, target: num(level) } : null,
        value: (t) => (zero.pointList.some((p) => compareHeights(t, p.node) === 0) ? f(t) : undefined),
        limit: () => null,
        oblique: [P.toNode(v)],
    };
}

export function mixed(node, v) {
    const a = split(node, v);
    if (!a) return null;
    if (a.name === 'exp') return exponential(a);
    const absolute = a.name === 'ln' && a.arg.name === 'abs';
    const r = rational(absolute ? a.arg.args[0] : a.arg, v, all(), true);
    if (!r || r.N.isZero()) return null;
    return a.name === 'ln' ? logarithm(a, r, absolute) : inverse(a, r);
}
