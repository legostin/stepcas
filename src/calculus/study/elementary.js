// calculus/study/elementary — exact charts by a monotone substitution or a positive factor.
import { add, containsVar, div, freeVars, mapNode, mul, nodeEquals, nodeSome, num, numValue, pow, substitute, sym } from '../../core/ast.js';
import { collectTerms } from '../../core/expand.js';
import { Poly } from '../../core/poly.js';
import { Q, bigGcd, bigLcm } from '../../core/rational.js';
import { cmpEnd, endOf, exactPower, graphDomain, IntervalSet, logNode, polynomialSigns, radicalSign, ratParts } from '../../solve/index.js';
import { simp, N0, N1, E_ } from '../display.js';
import { compareHeights } from './order.js';

const one = new Poly([1]),
    variable = new Poly([0, 1]),
    empty = IntervalSet.empty,
    all = IntervalSet.all;
const same = (a, b) => a.minus(b).isEmpty() && b.minus(a).isEmpty();
const at = (f, v, x) => simp(substitute(f, { [v]: x }));
const reduced = (N, L = one) => {
    const g = N.gcd(L);
    return { N: N.divmod(g).q, L: L.divmod(g).q };
};
const derive = ({ N, L }) => reduced(N.derivative().mul(L).sub(N.mul(L.derivative())), L.mul(L));
const asNode = ({ N, L }, v) => simp(div(N.toNode(v), L.toNode(v)));
const scale = ({ N, L }, k) => ({ N: N.scale(k), L });
const ratio = (a, b) => reduced(a.N.mul(b.L), a.L.mul(b.N));
const weightedDerivative = ({ N, L }, P) => reduced(N.derivative().mul(L).sub(N.mul(L.derivative())).add(N.mul(L).mul(P)), L.mul(L));

// Original domain must agree with the reduced fraction. In particular,
// don't erase a hole by converting a composite expression into P/Q.
function rational(expr, v, required = all(), keepHoles = false) {
    const raw = ratParts(expr, v);
    if (!raw || raw.N.degree > 12 || raw.L.degree > 12) return null;
    const r = reduced(raw.N, raw.L),
        poles = polynomialSigns(r.L)?.zero;
    const guard = graphDomain(expr, v);
    if (!poles || !guard) return null;
    const domain = guard.intersect(required),
        holes = required.minus(poles).minus(domain);
    if (!domain.intersect(poles).isEmpty() || !holes.isFinite() || (!keepHoles && !holes.isEmpty())) return null;
    return { ...r, domain, holes };
}

function signs(r, domain, orientation = 1) {
    const a = polynomialSigns(r.N),
        b = polynomialSigns(r.L);
    if (!a || !b) return null;
    const zero = a.zero.intersect(domain);
    const negative = a.positive.minus(b.positive).union(b.positive.minus(a.positive)).intersect(domain).minus(zero);
    const positive = domain.minus(zero).minus(negative);
    return orientation > 0 ? { positive, negative, zero } : { negative: positive, positive: negative, zero };
}

function tail({ N, L }) {
    return N.degree > L.degree ? null : N.degree === L.degree ? num(N.lead.div(L.lead)) : N0;
}
function base(n) {
    if (n.name === 'e' && !n.var) return 'e';
    const q = numValue(n);
    return q?.isPos() && !q.isOne() ? q : null;
}
const direction = (b) => (b === 'e' || b.gt(1) ? 1 : -1);

function recognize(node, v, z) {
    const atoms = [];
    let bad = false;
    nodeSome(node, (n) => {
        if (n.type === 'fn' && ['ln', 'lg', 'log', 'exp'].includes(n.name)) {
            const log = n.name !== 'exp',
                b = n.name === 'lg' ? Q.of(10) : n.name === 'log' ? base(n.args[0]) : 'e';
            atoms.push({ n, log, b, arg: n.args.at(-1) });
            return false;
        }
        if (n.type === 'pow' && containsVar(n.exp, v)) atoms.push({ n, log: false, b: base(n.base), arg: n.exp });
        else if (n.type === 'fn' || (n.type === 'pow' && !numValue(n.exp)?.isInt())) bad = true;
        return false;
    });
    if (bad || !atoms.length || atoms.some((a) => !a.b)) return null;
    const first = atoms[0];
    const replace = (fn) =>
        mapNode(node, (n) => {
            const a = atoms.find((a) => nodeEquals(a.n, n));
            return a ? fn(a) : undefined;
        });
    if (atoms.every((a) => nodeEquals(a.n, first.n))) return { ...first, expr: replace(() => sym(z)) };
    // Commensurate exponential arguments give a rational function of
    // a single positive coordinate, including negative integral powers.
    if (atoms.some((a) => a.log || String(a.b) !== String(first.b))) return null;
    if (atoms.some((a) => !graphDomain(a.arg, v)?.isAll())) return null;
    const powers = atoms.map((a) => Poly.fromNode(a.arg, v));
    if (powers.some((a) => a?.degree !== 1 || !a.coeff(0).isZero())) return null;
    const unit = powers.map((p) => p.lead.abs()).reduce((x, y) => new Q(bigGcd(x.n, y.n), bigLcm(x.d, y.d)));
    for (const [i, p] of powers.entries()) {
        atoms[i].k = p.lead.div(unit);
        if (atoms[i].k.abs().gt(12)) return null;
    }
    const arg = simp(mul(num(unit), sym(v)));
    return { ...first, arg, n: pow(first.b === 'e' ? E_ : num(first.b), arg), expr: replace((a) => pow(sym(z), num(a.k))) };
}

// u=sx+h, t=ln u, f=u^m R(t). Detect the common power of u
// without sampling a logarithm. In particular m=-1 gives ln(u)/u.
function weighted(expr, v, z, u) {
    const w = [...'wrs'].find((c) => c !== v && c !== z);
    const inverse = div(add(sym(w), num(u.coeff(0).neg())), num(u.lead));
    const expanded = collectTerms(substitute(expr, { [v]: inverse }), w);
    if (expanded?.size !== 1) return null;
    const [[m, body]] = expanded;
    if (!Number.isInteger(m) || Math.abs(m) > 10 || containsVar(body, w)) return null;
    const guard = graphDomain(expr, v);
    const positive = polynomialSigns(u).positive;
    if (!guard || !positive.minus(guard).isEmpty()) return null;
    const r = rational(body, z);
    return r ? { r, m } : null;
}

function coordinate(a, v, z, u) {
    const { b, log, expr } = a;
    const positive = IntervalSet.above(0);
    const transform = containsVar(expr, v) ? log && b === 'e' && weighted(expr, v, z, u) : { r: rational(expr, z, log ? all() : positive, true), m: 0 };
    if (!transform?.r) return null;
    const { r, m } = transform;
    const s = u.lead,
        h = u.coeff(0),
        orientation = s.sign() * direction(b);
    const power = (t) => simp(pow(b === 'e' ? E_ : num(b), t));
    const inverse = (t) => {
        const exponent = log ? null : exactPower(b, t);
        const value = log ? power(t) : exponent ? num(exponent) : logNode(b, t);
        return simp(div(add(value, num(h.neg())), num(s)));
    };
    const boundary = log ? num(h.neg().div(s)) : null;
    const pairs = [];
    function end(t, side) {
        if (!t) return log && side * direction(b) < 0 ? boundary : null;
        if (!log && radicalSign(t.node) === 0) return null;
        const x = inverse(t.node);
        if (!pairs.some((p) => nodeEquals(x, p.x))) pairs.push({ x, t: t.node });
        return x;
    }
    function pull(set) {
        let result = empty();
        for (const p of set.parts) {
            const lo = end(p.lo, -1),
                hi = end(p.hi, 1);
            const part = orientation > 0 ? IntervalSet.interval(lo, hi, p.loC, p.hiC) : IntervalSet.interval(hi, lo, p.hiC, p.loC);
            if (part.isEmpty()) return null;
            result = result.union(part);
        }
        return result;
    }
    function chart(f, k = 1) {
        const c = signs(f, r.domain, k);
        if (!c) return null;
        const entries = Object.entries(c).map(([key, set]) => [key, pull(set)]);
        return entries.some(([, s]) => !s) ? null : Object.fromEntries(entries);
    }
    const domain = pull(r.domain),
        holes = pull(r.holes);
    if (!domain || domain.isEmpty() || !holes) return null;
    let slope, curvature;
    if (log) {
        slope = weightedDerivative(r, new Poly([m]));
        curvature = weightedDerivative(slope, new Poly([m - 1]));
        if (b !== 'e') curvature = slope.N.degree <= 0 && slope.L.degree === 0 ? scale(slope, -direction(b)) : null;
    } else {
        slope = derive(r);
        const second = derive(slope);
        curvature = reduced(slope.N.mul(second.L).add(second.N.mul(slope.L).mul(variable)), slope.L.mul(second.L));
    }
    const values = chart(r),
        first = chart(slope, orientation),
        second = curvature && chart(curvature);
    if (!first) return null;
    // The inverse is strictly monotone. Do not merge a transformed
    // endpoint with a different one that rounds to the same double.
    for (const [i, p] of pairs.entries()) {
        if (!Number.isFinite(endOf(p.x).x)) return null;
        if (boundary && cmpEnd(endOf(p.x), endOf(boundary)) !== s.sign()) return null;
        for (const q of pairs.slice(0, i)) if (cmpEnd(endOf(p.x), endOf(q.x)) !== orientation * cmpEnd(endOf(p.t), endOf(q.t))) return null;
    }
    const atValue = (t) => simp(mul(m ? pow(power(t), num(m)) : N1, at(asNode(r, z), z, t)));
    function value(x) {
        const p = pairs.find((pair) => nodeEquals(pair.x, x));
        return p ? atValue(p.t) : undefined;
    }
    function limit(t, side) {
        if (t && holes.contains(t)) return value(t.node);
        if (t && (!boundary || compareHeights(t.node, boundary) !== 0)) return null;
        if (log) {
            const towardsZero = !!t;
            if (m) return towardsZero === m > 0 ? N0 : null;
            return tail(r);
        }
        if (side * orientation > 0) return tail(r);
        return r.L.coeff(0).isZero() ? null : num(r.N.coeff(0).div(r.L.coeff(0)));
    }
    return {
        domain,
        holes,
        values,
        first,
        second,
        value,
        limit,
        reason: log ? 'logSub' : 'expSub',
        coordinate: a.n,
        coordinateName: z,
        proof: asNode(slope, z),
        orientation,
    };
}

// A log of a rational function is real only when its argument is
// strictly positive. Taking the derivative removes the logarithm.
function logRational(a, v, z) {
    const terms = collectTerms(a.expr, z);
    const k = terms && numValue(terms.get(1) ?? N0),
        c = terms && numValue(terms.get(0) ?? N0);
    if (!k || k.isZero() || !c || [...terms.keys()].some((n) => n !== 0 && n !== 1) || containsVar(a.expr, v) || !graphDomain(a.expr, z)?.isAll()) return null;
    const r = rational(a.arg, v);
    if (!r || r.N.isZero()) return null;
    const domain = signs(r, r.domain)?.positive;
    if (!domain || domain.isEmpty()) return null;
    const orientation = k.sign() * direction(a.b);
    const slope = ratio(derive(r), r);
    const target = simp(pow(a.b === 'e' ? E_ : num(a.b), num(c.neg().div(k))));
    const level = numValue(target);
    const values = level ? signs({ N: r.N.sub(r.L.scale(level)), L: r.L }, domain, orientation) : null;
    const first = signs(slope, domain, orientation),
        second = signs(derive(slope), domain, orientation);
    const end = tail(r);
    return {
        domain,
        values,
        first,
        second,
        reason: 'logRatio',
        orientation,
        proof: asNode(slope, v),
        limit: (t) => (t || !end || !numValue(end)?.isPos() ? null : at(a.expr, z, logNode(a.b, end))),
    };
}

// f=R(x) exp(P(x)) + c. The exponential factor is strictly positive.
// Apply R ↦ R' + RP' twice, keeping the original rational exclusions.
function product(a, v, z, u) {
    const terms = collectTerms(a.expr, z);
    if (!terms || !u || u.degree < 1 || u.degree > 8) return null;
    const powers = [...terms.keys()].filter((k) => k !== 0);
    const k = powers[0],
        c = numValue(terms.get(0) ?? N0);
    if (!c || powers.length !== 1 || !Number.isInteger(k) || Math.abs(k) > 12) return null;
    const r = rational(terms.get(k), v);
    if (!r || r.N.isZero()) return null;
    // Replacing a positive exponential by 1 preserves denominator
    // zeros only for monomials in that exponential. Check before expansion.
    if (
        nodeSome(a.expr, (n) => {
            const den = n.type === 'div' ? n.den : n.type === 'pow' && numValue(n.exp)?.isNeg() ? n.base : null;
            return den && containsVar(den, z) && collectTerms(den, z)?.size !== 1;
        })
    )
        return null;
    const guard = graphDomain(substitute(a.expr, { [z]: N1 }), v);
    if (!guard || !same(guard, r.domain)) return null;
    const p = u.scale(k),
        domain = r.domain;
    const increasing = direction(a.b);
    const natural = a.b === 'e';
    if (!natural && (r.N.degree > 0 || r.L.degree > 0)) return null;
    const d = p.derivative();
    const slope = natural ? weightedDerivative(r, d) : { N: d.scale(r.N.lead.div(r.L.lead).mul(increasing)), L: one };
    const curvature = natural ? weightedDerivative(slope, d) : null;
    const values = c.isZero() ? signs(r, domain) : null;
    return {
        domain,
        values,
        first: signs(slope, domain),
        second: curvature && signs(curvature, domain),
        reason: 'positiveExp',
        proof: asNode(slope, v),
        orientation: 1,
        limit: (t, side) => (!t && increasing * p.lead.sign() * side ** p.degree < 0 ? num(c) : null),
    };
}

export function elementary(node, v) {
    if (freeVars(node).some((x) => x !== v)) return null;
    const z = v === 't' ? 'u' : 't';
    const a = recognize(node, v, z);
    if (!a) return null;
    const u = Poly.fromNode(a.arg, v);
    if (u && !graphDomain(a.arg, v)?.isAll()) return null;
    if (u?.degree === 1) {
        const r = coordinate(a, v, z, u);
        if (r || !containsVar(a.expr, v)) return r;
    }
    return a.log ? logRational(a, v, z) : product(a, v, z, u);
}
