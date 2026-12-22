// solve/paramroots — count distinct real roots of equations of degree at most two in x, including exceptional parameters.

import { add, containsVar, freeVars, mul, neg, nodeSome, num, numValue, rel } from '../core/ast.js';
import { collectTerms } from '../core/expand.js';
import { Poly } from '../core/poly.js';
import { polynomialSigns } from './signs.js';
import { N0, expd } from './common.js';
import { IntervalSet } from './intervals.js';
import { domainSet } from './inequality.js';
import { solutions } from './student.js';
import { radicalSign } from './surd.js';

const all = IntervalSet.all;
const empty = IntervalSet.empty;

function signs(node, a, needPositive = false) {
    const poly = Poly.fromNode(node, a);
    const sets = poly && polynomialSigns(poly);
    if (sets) return sets;
    if (!freeVars(node).length) {
        const s = radicalSign(node);
        return s === null ? null : { zero: s === 0 ? all() : empty(), positive: s > 0 ? all() : empty() };
    }
    // For other supported coefficients the one-variable solvers must return explicit sets.
    const zero = solutions(rel('=', node, N0), a);
    const positive = needPositive && solutions(rel('>', node, N0), a);
    return zero && (!needPositive || positive) ? { zero, positive } : null;
}

export function parameterProfile(node, x, a, allowReduction = false) {
    if (node.type !== 'rel' || node.op !== '=' || x === a) return null;
    const vars = freeVars(node);
    if (vars.some((v) => v !== a && v !== x) || (!allowReduction && vars.length !== 2)) return null;
    // Screen the original tree. Clearing a denominator containing x could change
    // the number of roots even when simplification removes that denominator.
    if (
        nodeSome(
            node,
            (n) =>
                (n.type === 'fn' && containsVar(n, x)) ||
                (n.type === 'div' && containsVar(n.den, x)) ||
                (n.type === 'pow' && (containsVar(n.exp, x) || (containsVar(n.base, x) && (!numValue(n.exp)?.isInt() || numValue(n.exp).isNeg())))),
        )
    )
        return null;
    const terms = collectTerms(node, x);
    if (!terms || [...terms.keys()].some((i) => ![0, 1, 2].includes(i))) return null;
    const domain = domainSet(node, a);
    if (!domain || domain.parts.some((p) => [p.lo, p.hi].some((e) => e && (e.approx || !Number.isFinite(e.x))))) return null;
    const [A, B, C] = [2, 1, 0].map((i) => terms.get(i) ?? N0);
    const D = expd(add(mul(B, B), neg(mul(num(4), A, C))));
    if (!D) return null;
    const leading = signs(A, a);
    if (!leading) return null;
    const special = domain.intersect(leading.zero);
    const regular = domain.minus(special);
    const count = new Map();
    function include(set, n) {
        if (set.isEmpty()) return;
        const key = String(n);
        count.set(key, { n, set: (count.get(key)?.set ?? empty()).union(set) });
    }
    if (!special.isEmpty()) {
        const b = signs(B, a);
        if (!b) return null;
        const constant = special.intersect(b.zero);
        include(special.minus(constant), 1);
        if (!constant.isEmpty()) {
            const c = signs(C, a);
            if (!c) return null;
            include(constant.intersect(c.zero), Infinity);
            include(constant.minus(c.zero), 0);
        }
    }
    const discriminant = regular.isEmpty() ? null : signs(D, a, true);
    if (!regular.isEmpty()) {
        if (!discriminant) return null;
        const { zero, positive } = discriminant;
        include(regular.intersect(positive), 2);
        include(regular.intersect(zero), 1);
        include(regular.minus(positive).minus(zero), 0);
    }
    return { A, B, C, D, domain, regular, special, discriminant, count, method: terms.has(2) ? 'quadratic' : 'linear' };
}
