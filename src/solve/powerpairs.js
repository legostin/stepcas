// solve/powerpairs — reduce repeated powers and recover each real preimage.
import { add, fn, freeVars, mul, neg, nodeSize, num, numValue, pow, rel, substitute, sym } from '../core/ast.js';
import { collectTerms } from '../core/expand.js';
import { N0, N1, simpOr, sq } from './common.js';
import { analyzePairs, distinctPairs, equalAtPair } from './pairs.js';
import { radicalSign } from './surd.js';

// Inputs are already polynomial. Keep the coefficient of each monomial
// exact. The small degree bound applies before any substitution.
export function monomials(node, [x, y]) {
    const result = [];
    const outer = collectTerms(node, x);
    if (!outer) return null;
    for (const [i, coefficient] of outer) {
        if (!Number.isInteger(i) || i < 0 || i > 16) return null;
        const inner = collectTerms(coefficient, y);
        if (!inner) return null;
        for (const [j, c] of inner) {
            if (!Number.isInteger(j) || j < 0 || i + j > 16 || freeVars(c).length || radicalSign(c) === null) return null;
            result.push({ powers: [i, j], c });
        }
    }
    return result.length && result.length <= 64 ? result : null;
}

// If p is even about h, its two highest coefficients in x obey
// c[d-1] = -d*h*c[d]. This is only a proposal, checked by re-expansion.
function center(terms, i) {
    const degree = Math.max(...terms.map((t) => t.powers[i]));
    if (degree < 2 || degree % 2) return null;
    const lead = terms.find((t) => t.powers[i] === degree);
    const next = terms.find((t) => t.powers[i] === degree - 1 && t.powers[1 - i] === lead.powers[1 - i]);
    const a = numValue(lead.c),
        b = next && numValue(next.c);
    return a && !a.isZero() && b && !b.isZero() ? b.neg().div(a.mul(degree)) : null;
}

const power = (base, n) => (n === 0 ? N1 : n === 1 ? base : pow(base, num(n)));
const equation = (parts) => {
    const left = [],
        right = [];
    for (const p of parts) {
        if (freeVars(p).length) left.push(p);
        else right.push(neg(p));
    }
    return rel('=', simpOr(add(left)), simpOr(add(right)));
};

// Separate A(u,v) + X^r Y^s B(u,v) = 0. With only the zero residue
// the substitution is reversible. Otherwise an even power gives necessary
// conditions only. The original equation selects the signs at the end.
function reduce(terms, axes) {
    const plain = [],
        signed = [];
    let residue;
    for (const { powers, c } of terms) {
        const r = powers.map((d, i) => d % axes[i].degree);
        const term = simpOr(mul(c, ...axes.map(({ name, degree }, i) => power(sym(name), (powers[i] - r[i]) / degree))));
        if (r.every((k) => !k)) plain.push(term);
        else {
            if (residue && residue.some((k, i) => k !== r[i])) return null;
            residue = r;
            signed.push(term);
        }
    }
    if (!residue) return { equation: equation(plain), exponent: 1 };
    let exponent = 2;
    while (residue.some((r, i) => (r * exponent) % axes[i].degree)) exponent *= 2;
    // Bound the powered equation before expanding it for projection.
    if (terms.some(({ powers }) => powers.reduce((sum, d, i) => sum + (d * exponent) / axes[i].degree, 0) > 4)) return null;
    const factor = axes.map(({ name, degree }, i) => power(sym(name), (residue[i] * exponent) / degree));
    const lhs = simpOr(mul(...factor, power(add(signed), exponent)));
    const bases = axes.map(({ base }, i) => power(base, residue[i]));
    const isolated = rel('=', simpOr(mul(...bases, add(signed))), simpOr(neg(add(plain))));
    return { equation: rel('=', lhs, simpOr(power(isolated.rhs, exponent))), exponent, isolated };
}

function choices(terms, i, shifted) {
    const degree = Math.max(...terms.map((t) => t.powers[i]));
    const options = [8, 4, 2].filter((d) => d <= degree && degree % d === 0);
    // Odd powers are reversible, but the even-power residue trick
    // cannot clear an unmatched odd exponent by repeated squaring.
    if (!shifted) {
        for (const d of [7, 5, 3]) if (degree >= d && terms.every((t) => t.powers[i] % d === 0)) options.push(d);
        options.push(1);
    }
    return options;
}

function* reductions(nodes, variables, rows) {
    const names = ['u', 'v', 's', 't'].filter((s) => !variables.includes(s));
    const centers = variables.map((_, i) => {
        const h = rows.map((row) => center(row, i)).find(Boolean);
        return h ? [null, h] : [null];
    });
    for (const a of centers[0])
        for (const b of centers[1]) {
            const shift = [a, b];
            const translated = Object.fromEntries(variables.map((v, i) => [v, shift[i] ? add(sym(v), num(shift[i])) : sym(v)]));
            const polynomials = a || b ? nodes.map((n) => monomials(substitute(n, translated), variables)) : rows;
            if (!polynomials.every(Boolean)) continue;
            const terms = polynomials.flat();
            for (const dx of choices(terms, 0, a))
                for (const dy of choices(terms, 1, b)) {
                    if (dx === 1 && dy === 1) continue;
                    const axes = variables.map((v, i) => {
                        const degree = [dx, dy][i],
                            name = degree === 1 ? v : names[i];
                        const base = shift[i] ? simpOr(add(sym(v), num(shift[i].neg()))) : sym(v);
                        return { v, degree, name, center: shift[i], base, expression: power(base, degree) };
                    });
                    const changes = polynomials.map((row) => reduce(row, axes));
                    if (!changes.every(Boolean) || changes.every((p) => p.exponent > 1)) continue;
                    yield { axes, changes };
                }
        }
}

export function restore(axis, value) {
    if (axis.degree === 1) return [value];
    if (axis.degree % 2) {
        const q = numValue(value)?.exactRoot(axis.degree);
        if (q) return [num(q)];
        return axis.degree === 3 && radicalSign(value) !== null ? [fn('root', value, num(3))] : null;
    }
    const sign = radicalSign(value);
    if (sign === null) return null;
    if (sign < 0) return [];
    if (!sign) return [axis.center ? num(axis.center) : N0];
    let root = value;
    for (let d = axis.degree; d > 1; d /= 2) root = simpOr(sq(root));
    return [neg(root), root].map((term) => simpOr(axis.center ? add(num(axis.center), term) : term));
}

function reconstruct(nodes, axes, reduced) {
    if (reduced.pairs.length > 16) return null;
    const cases = [],
        pairs = [],
        rejected = [];
    for (const values of reduced.pairs) {
        const options = axes.map((axis) => restore(axis, values[axis.name]));
        if (!options.every(Boolean)) return null;
        const kept = [];
        for (const x of options[0])
            for (const y of options[1]) {
                const pair = { [axes[0].v]: x, [axes[1].v]: y };
                const tests = nodes.map((n) => equalAtPair(n, pair));
                if (tests.includes(false)) rejected.push({ pair, index: tests.indexOf(false) });
                else if (tests.includes(null)) return null;
                else {
                    kept.push(pair);
                    pairs.push(pair);
                }
            }
        cases.push({ values, options, kept });
    }
    const unique = distinctPairs(pairs);
    return unique && { pairs: unique, rejected, cases };
}

export function powerPairs(nodes, variables) {
    if (nodes.length !== 2 || variables.length !== 2 || nodes.some((n) => nodeSize(n) > 256)) return null;
    const rows = nodes.map((n) => monomials(n, variables));
    if (!rows.every(Boolean)) return null;
    const plans = [...reductions(nodes, variables, rows)];
    // Prefer exact substitutions before introducing any extra candidates.
    const cost = (p) => (p.changes.some((c) => c.exponent > 1) ? 1 : 0);
    for (const plan of plans.sort((p, q) => cost(p) - cost(q))) {
        const equations = plan.changes.map((c) => c.equation);
        const reduced = analyzePairs(
            equations,
            plan.axes.map((a) => a.name),
        );
        if (!reduced) continue;
        const result = reconstruct(nodes, plan.axes, reduced);
        if (!result) continue;
        const { pairs, rejected, cases } = result;
        return { pairs, rejected, axes: [], powers: { ...plan, equations, reduced, cases } };
    }
    return null;
}
