// solve/radicalgraph — exact graphs when the parameter is inside or outside a square root.

import { add, containsVar, div, mapNode, mul, neg, nodeKey, nodeSome, num, numValue, pow, rel, substitute, sym } from '../core/ast.js';
import { collectTerms } from '../core/expand.js';
import { numDen } from '../core/fractions.js';
import { Poly } from '../core/poly.js';
import { N0, expd, simpOr, sq } from './common.js';
import { IntervalSet } from './intervals.js';
import { polynomialSigns } from './signs.js';
import { rootPairForm, rootPairIdentity } from './rootpair.js';
import { radicalSign } from './surd.js';

const rootArg = (n) => (n.type === 'fn' && n.name === 'sqrt' ? n.args[0] : n.type === 'pow' && numValue(n.exp)?.eq('1/2') ? n.base : null);

// Zeroes of the radicand are endpoints or corners. On the open domain
// the derivative has the sign of d + m sqrt(R). Compare squares only
// where the terms have opposite signs.
function slopeSigns(R, d, m, inside) {
    const { positive, zero } = polynomialSigns(d);
    const negative = positive.union(zero).complement();
    if (m.isZero()) return { positive: positive.intersect(inside), negative: negative.intersect(inside), zero: zero.intersect(inside) };
    const opposite = m.isPos() ? negative : positive;
    const cmp = polynomialSigns(d.mul(d).sub(R.scale(m.mul(m))));
    const reversed = inside.intersect(opposite).intersect(cmp.positive);
    const equal = inside.intersect(opposite).intersect(cmp.zero);
    const regular = inside.minus(reversed).minus(equal);
    return { zero: equal, positive: m.isPos() ? regular : reversed, negative: m.isPos() ? reversed : regular };
}

// At infinity a quadratic under the square root can cancel the linear
// term. Rationalising the difference leaves the constant shown below.
function infinityLimit(R, h, k, side) {
    if (R.degree === 1) return null;
    const root = sq(num(R.lead));
    const leading = radicalSign(add(num(h.coeff(1).mul(side)), mul(num(k), root)));
    if (leading === null) return undefined;
    if (leading) return null;
    return simpOr(add(num(h.coeff(0)), div(num(k.mul(side).mul(R.coeff(1))), mul(num(2), root))));
}

// sqrt(P + a Q) = H is equivalent to a Q = H² - P on H >= 0.
// Keep Q intact until its zeros have been checked in the original equation.
function insideForm(lifted, name, arg, x, a) {
    if (containsVar(lifted, a)) return null;
    const line = collectTerms(lifted, name),
        terms = collectTerms(arg, a);
    const k = line?.has(1) && numValue(line.get(1));
    if (!k || k.isZero() || [...line.keys()].some((i) => i !== 0 && i !== 1)) return null;
    if (!terms?.has(1) || [...terms.keys()].some((i) => i !== 0 && i !== 1)) return null;
    const P = Poly.fromNode(terms.get(0) ?? N0, x),
        Q = Poly.fromNode(terms.get(1), x);
    const H = Poly.fromNode(div(neg(line.get(0) ?? N0), num(k)), x);
    if (!P || !Q || Q.isZero() || !H || P.degree > 16 || Q.degree > 16 || H.degree > 8) return null;
    const signs = polynomialSigns(H);
    if (!signs) return null;
    const guard = signs.positive.union(signs.zero);
    const rhs = H.toNode(x),
        squared = rel('=', arg, pow(rhs, num(2)));
    const N = H.mul(H).sub(P);
    const radical = { radicand: arg, root: sq(arg), rhs, squared, guard, coefficient: Q.toNode(x), numerator: N.toNode(x) };
    if (H.degree === 1 && Q.degree === 0) {
        const inverse = expd(div(add(sym(name), num(H.coeff(0).neg())), num(H.lead)));
        const formula = inverse && expd(div(substitute(radical.numerator, { [x]: inverse }), num(Q.lead)));
        if (formula && N.degree >= 1 && N.degree <= 2) radical.change = { name, inverse, formula };
    }
    // When P is affine in the quadratic H, t=H(x) gives a second
    // quadratic. A horizontal line through the vertex has one preimage,
    // every other allowed t has two.
    if (H.degree === 2 && Q.degree === 0 && P.degree <= 2 && !guard.isEmpty()) {
        const scale = P.coeff(2).div(H.lead);
        const rest = P.sub(H.scale(scale));
        if (rest.degree <= 0) {
            const center = H.coeff(1).neg().div(H.lead.mul(2));
            const vertex = H.coeff(0).sub(H.lead.mul(center.mul(center)));
            const range = IntervalSet.above(0, true).intersect(H.lead.isPos() ? IntervalSet.above(vertex, true) : IntervalSet.below(vertex, true));
            const formula = new Poly([rest.coeff(0).neg(), scale.neg(), 1]).scale(Q.lead.inv()).toNode(name);
            const back = rel('=', pow(simpOr(add(sym(x), num(center.neg()))), num(2)), simpOr(div(add(sym(name), num(vertex.neg())), num(H.lead))));
            radical.change = { name, formula, pair: { center: num(center), vertex: num(vertex), range, back } };
        }
    }
    return { N, Q, radical };
}

export function radicalForm(node, x, a) {
    if (!nodeSome(node, (n) => rootArg(n))) return null;
    // Replace the radical in the original tree. Squaring or simplifying it
    // before recording its domain could admit a point with a negative radicand.
    const [name, other] = ['t', 'u', 'v', 'w'].filter((s) => s !== x && s !== a);
    let R,
        S,
        inner,
        bad = false;
    const lifted = mapNode(node, (n) => {
        const arg = rootArg(n);
        if (arg) {
            if (containsVar(arg, a)) {
                if (R || containsVar(arg, name) || containsVar(arg, other) || (inner && nodeKey(inner) !== nodeKey(arg))) bad = true;
                inner = arg;
                return sym(name);
            }
            const poly = Poly.fromNode(arg, x);
            if (inner || !poly || poly.degree < 1 || poly.degree > 2) bad = true;
            else if (R && !R.equals(poly)) {
                if (S && !S.equals(poly)) bad = true;
                S = poly;
                return sym(other);
            } else R = poly;
            return sym(name);
        }
        if (n.type === 'fn' || (n.type === 'div' && !numValue(n.den)?.sign()) || (n.type === 'pow' && (!numValue(n.exp)?.isInt() || numValue(n.exp).isNeg())))
            bad = true;
    });
    if (bad) return null;
    if (inner) return insideForm(lifted, name, inner, x, a);
    if (!R) return null;
    const terms = collectTerms(lifted, a);
    const b = terms?.has(1) && numValue(terms.get(1));
    if (!b || b.isZero() || [...terms.keys()].some((i) => i !== 0 && i !== 1)) return null;
    const exprInNames = div(neg(terms.get(0) ?? N0), num(b));
    if (S) return rootPairForm(exprInNames, x, a, R, S, name, other);
    const line = collectTerms(exprInNames, name);
    const k = line?.has(1) && numValue(line.get(1));
    if (!k || k.isZero() || [...line.keys()].some((i) => i !== 0 && i !== 1)) return null;
    const h = Poly.fromNode(line.get(0) ?? N0, x);
    if (!h || h.degree > 1) return null;
    const { zero: ends, positive: inside } = polynomialSigns(R);
    const domain = inside.union(ends);
    const radicand = R.toNode(x),
        root = sq(radicand),
        offset = h.toNode(x);
    const expr = simpOr(add(offset, mul(num(k), root)));
    const d = R.derivative().scale(k);
    const derivative = simpOr(add(num(h.coeff(1)), div(d.toNode(x), mul(num(2), root))));
    const patch = { domain, expr, derivative, ...slopeSigns(R, d, h.coeff(1).mul(2), inside), limit: (side) => infinityLimit(R, h, k, side) };
    const rhs = expd(div(add(sym(a), neg(offset)), num(k)));
    if (!rhs) return null;
    const squared = rel('=', radicand, pow(rhs, num(2)));
    const radical = { radicand, root, rhs, ends, inside, squared, scale: k, offset };
    // t is a bijective coordinate only for a nonconstant affine radicand.
    if (R.degree === 1) {
        const inverse = expd(div(add(pow(sym(name), num(2)), num(R.coeff(0).neg())), num(R.lead)));
        if (!inverse) return null;
        const formula = expd(add(substitute(offset, { [x]: inverse }), mul(num(k), sym(name))));
        if (!formula) return null;
        radical.change = { name, inverse, formula };
    }
    return { domain, expr, patches: [patch], fixed: IntervalSet.empty(), joins: IntervalSet.empty(), radical };
}

// Test a proposed formula on an interval in the field generated by sqrt(R).
// Reduce the numerator to P + Q sqrt(R). A nonzero norm rules out an
// identity on every open interval. A zero norm alone cannot certify the sign.
export function radicalIdentity(difference, x, radical) {
    if (radical.dual) return rootPairIdentity(difference, x, radical.dual);
    if (radical.guard) return null;
    const R = Poly.fromNode(radical.radicand, x);
    const t = x === 't' ? 'u' : 't';
    const expression = mapNode(difference, (n) => {
        if (n.type === 'pow') {
            const e = numValue(n.exp);
            if (e?.d === 2n && Poly.fromNode(n.base, x)?.equals(R)) return pow(sym(t), num(e.n));
        }
        const arg = rootArg(n);
        if (arg && Poly.fromNode(arg, x)?.equals(R)) return sym(t);
    });
    if (nodeSome(expression, (n) => n.type === 'fn' || (n.type === 'pow' && !numValue(n.exp)?.isInt()))) return null;
    const numerator = numDen(expression).num;
    const terms = collectTerms(numerator, t);
    if (!terms) return null;
    const pair = [new Poly([]), new Poly([])];
    for (const [degree, c] of terms) {
        const p = Poly.fromNode(c, x);
        if (!p || !Number.isInteger(degree) || degree < 0 || degree > 16 || p.degree > 16) return null;
        const parity = degree % 2;
        pair[parity] = pair[parity].add(p.mul(R.pow(Math.floor(degree / 2))));
    }
    const [P, Q] = pair;
    if (P.isZero() && Q.isZero()) return true;
    if (!P.mul(P).equals(Q.mul(Q).mul(R))) return false;
    return null;
}
