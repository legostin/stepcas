// solve/rootpair — exact levels and sign constraints for a = c + k sqrt(R) + m sqrt(S).

import { add, div, mapNode, mul, neg, nodeSome, num, numValue, pow, rel, sym } from '../core/ast.js';
import { collectTerms } from '../core/expand.js';
import { numDen } from '../core/fractions.js';
import { Poly } from '../core/poly.js';
import { N0, expd, simpOr, sq } from './common.js';
import { IntervalSet } from './intervals.js';
import { polynomialSigns } from './paramroots.js';

// On the open domain multiply by the positive 2 sqrt(R S).
// A sqrt(S) + B sqrt(R) has the common sign if A and B agree.
// A² S - B² R decides which term dominates only where the signs differ.
function slopeSigns(R, S, A, B, inside) {
    const a = polynomialSigns(A),
        b = polynomialSigns(B);
    const opposite = a.positive
        .intersect(b.positive.union(b.zero).complement())
        .union(b.positive.intersect(a.positive.union(a.zero).complement()))
        .intersect(inside);
    let positive = a.positive.union(b.positive).intersect(inside).minus(opposite);
    let zero = a.zero.intersect(b.zero).intersect(inside);
    const cmp = A.mul(A).mul(S).sub(B.mul(B).mul(R));
    if (!opposite.isEmpty()) {
        const signs = polynomialSigns(cmp);
        if (!signs) return null;
        const larger = opposite.intersect(signs.positive);
        zero = zero.union(opposite.intersect(signs.zero));
        positive = positive.union(larger.intersect(a.positive)).union(opposite.minus(larger).minus(zero).intersect(b.positive));
    }
    return { positive, zero, negative: inside.minus(positive).minus(zero) };
}

function coefficient(expr, v) {
    const terms = collectTerms(expr, v);
    const k = terms?.has(1) && numValue(terms.get(1));
    if (!k || k.isZero() || [...terms.keys()].some((i) => i !== 0 && i !== 1)) return null;
    return { k, rest: terms.get(0) ?? N0 };
}

export function rootPairForm(expr, x, a, R, S, t, u) {
    const first = coefficient(expr, t);
    const second = first && coefficient(first.rest, u);
    const c = second && numValue(second.rest);
    if (!c) return null;
    const k = first.k,
        m = second.k;
    const r = polynomialSigns(R),
        s = polynomialSigns(S);
    const left = r.positive.union(r.zero),
        right = s.positive.union(s.zero);
    const domain = left.intersect(right),
        inside = r.positive.intersect(s.positive);
    const ends = domain.minus(inside);
    const A = R.derivative().scale(k),
        B = S.derivative().scale(m);
    const slopes = slopeSigns(R, S, A, B, inside);
    if (!slopes) return null;
    const [p, q] = [R.toNode(x), S.toNode(x)];
    const f = simpOr(add(num(c), mul(num(k), sq(p)), mul(num(m), sq(q))));
    const derivative = simpOr(add(div(A.toNode(x), mul(num(2), sq(p))), div(B.toNode(x), mul(num(2), sq(q)))));
    const U = R.scale(k.mul(k)),
        V = S.scale(m.mul(m));
    const sum = U.add(V).toNode(x),
        diff = U.sub(V);
    const same = k.sign() === m.sign();
    // Cancellation at an infinite end can leave a finite, unattained
    // value. Rationalize the difference of the weighted square roots.
    function limit(side) {
        if (same || U.degree !== V.degree || !U.lead.eq(V.lead)) return null;
        if (R.degree === 1) return num(c);
        return simpOr(add(num(c), div(num(diff.coeff(1).mul(side)), mul(num(2), num(k), sq(num(R.lead))))));
    }
    const z = simpOr(add(sym(a), num(c.neg())));
    const y = expd(add(pow(z, num(2)), neg(sum)));
    if (!y) return null;
    const sign1 = simpOr(mul(num(k.sign()), z, same ? num(1) : diff.toNode(x)));
    const sign2 = same ? y : simpOr(neg(y));
    const product = mul(p, q);
    const mixed = mul(num(k.mul(m).mul(2)), sq(product));
    const once = rel('=', mixed, y),
        twice = rel('=', mul(num(4), U.toNode(x), V.toNode(x)), pow(y, num(2)));
    const slope = simpOr(add(mul(A.toNode(x), sq(q)), mul(B.toNode(x), sq(p))));
    // For complementary affine radicands the two weighted nonnegative
    // terms are interchangeable. They are the roots of one quadratic.
    const vieta =
        same && R.degree === 1 && S.degree === 1 && numValue(sum)?.isPos()
            ? { S: sign1, P: expd(div(y, num(2))), D: expd(add(mul(num(2), sum), neg(pow(z, num(2))))) }
            : null;
    const terms = vieta && [simpOr(mul(num(k.abs()), sq(p))), simpOr(mul(num(m.abs()), sq(q)))];
    const dual = { slope, vieta, terms, sum, p, q, k, m, y, sign1, sign2, once, twice, left, right, same };
    // A common cusp is removable when both weighted roots cancel
    // identically on the full real line.
    if (!same && diff.isZero() && domain.isAll()) {
        const constant = num(c),
            empty = IntervalSet.empty();
        const patch = { domain, expr: constant, derivative: N0, limit: () => constant, positive: empty, negative: empty, zero: domain };
        return { expr: constant, domain, patches: [patch], fixed: empty, joins: empty, radical: { dual, inside: domain, ends: empty } };
    }
    const patch = { domain, expr: f, derivative, limit, positive: slopes.positive, negative: slopes.negative, zero: slopes.zero };
    return { expr: f, domain, patches: [patch], fixed: IntervalSet.empty(), joins: IntervalSet.empty(), radical: { dual, inside, ends } };
}

// On the shared domain sqrt(R S) = sqrt(R) sqrt(S). Keep the factors
// independent until the powers in the numerator can be reduced exactly.
export function liftPair(node, x, dual, t, u) {
    const R = Poly.fromNode(dual.p, x),
        S = Poly.fromNode(dual.q, x);
    const bases = [
        [R, sym(t)],
        [S, sym(u)],
        [R.mul(S), mul(sym(t), sym(u))],
    ];
    const lifted = mapNode(node, (n) => {
        const e = n.type === 'pow' ? numValue(n.exp) : null;
        const arg =
            e?.d === 2n ? n.base : n.type === 'fn' && n.name === 'sqrt' ? n.args[0] : n.type === 'fn' && n.name === 'abs' ? pow(n.args[0], num(2)) : null;
        if (!arg) return;
        const p = Poly.fromNode(arg, x);
        if (!p || p.isZero()) return;
        for (const [b, root] of bases) {
            const ratio = p.lead.div(b.lead);
            if (!ratio.isPos() || !p.equals(b.scale(ratio))) continue;
            const scale = ratio.exactRoot(2);
            if (!scale) continue;
            const r = scale.isOne() ? root : mul(num(scale), root);
            return e ? pow(r, num(e.n)) : r;
        }
    });
    if (nodeSome(lifted, (n) => n.type === 'fn' || (n.type === 'pow' && !numValue(n.exp)?.isInt()))) return null;
    return lifted;
}

// In the basis 1, sqrt(R), sqrt(S), sqrt(R S), vanishing coefficients
// prove equality. A nonzero norm disproves it even for dependent radicals.
export function rootPairIdentity(difference, x, dual) {
    const [t, u] = ['t', 'u', 'v'].filter((n) => n !== x);
    const expr = liftPair(difference, x, dual, t, u);
    if (!expr) return null;
    const R = Poly.fromNode(dual.p, x),
        S = Poly.fromNode(dual.q, x);
    const values = Array.from({ length: 4 }, () => new Poly([]));
    const outer = collectTerms(numDen(expr).num, t);
    if (!outer) return null;
    for (const [i, part] of outer) {
        const inner = collectTerms(part, u);
        if (!inner) return null;
        for (const [j, c] of inner) {
            if (![i, j].every((n) => Number.isInteger(n) && n >= 0 && n <= 16)) return null;
            const poly = Poly.fromNode(c, x);
            if (!poly || poly.degree > 16) return null;
            const index = (i % 2) + 2 * (j % 2);
            values[index] = values[index].add(poly.mul(R.pow(Math.floor(i / 2))).mul(S.pow(Math.floor(j / 2))));
        }
    }
    if (values.every((p) => p.isZero())) return true;
    const [P, Q, C, D] = values;
    const real = P.mul(P)
        .add(Q.mul(Q).mul(R))
        .sub(S.mul(C.mul(C).add(D.mul(D).mul(R))));
    const cross = P.mul(Q).sub(S.mul(C).mul(D)).scale(2);
    return real.mul(real).equals(cross.mul(cross).mul(R)) ? null : false;
}
