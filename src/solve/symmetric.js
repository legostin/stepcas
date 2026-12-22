// solve/symmetric — reduce polynomial systems to the sum and product of two roots.
// For a difference use x and -y as the roots while keeping v = xy.
import { add, div, freeVars, mul, neg, nodeSize, num, numValue, pow, rel, substitute, summands, sym } from '../core/ast.js';
import { collectTerms } from '../core/expand.js';
import { Poly } from '../core/poly.js';
import { bigBitLength } from '../core/rational.js';
import { expd, N0, N1, simpOr, sq } from './common.js';
import { analyzePairs, distinctPairs, equalAtPair, projectionRoots } from './pairs.js';
import { monomials, powerPairs } from './powerpairs.js';
import { radicalSign } from './surd.js';

const power = (v, k) => (k === 0 ? N1 : k === 1 ? v : pow(v, num(k)));
const signed = (n, s) => (s === 1 ? n : neg(n));
const difference = (a, b) => add(a, neg(b));

// P[d] = x^d + (s*y)^d. Both roots satisfy z² = u*z - s*v.
// Each off-diagonal pair contributes c*(xy)^j*P[i-j].
function reduce(terms, u, v, sign) {
    const sums = [num(2), u];
    const parts = [];
    const identities = new Map();
    for (const {
        powers: [i, j],
        c,
    } of terms) {
        if (i === j) {
            parts.push(mul(c, power(v, i)));
            continue;
        }
        const d = Math.abs(i - j);
        const sibling = terms.find((t) => t.powers[0] === j && t.powers[1] === i);
        if (!sibling || radicalSign(difference(c, signed(sibling.c, sign ** d))) !== 0) return null;
        if (i < j) continue;
        while (sums.length <= d) {
            const next = expd(difference(mul(u, sums.at(-1)), mul(num(sign), v, sums.at(-2))));
            if (!next) return null;
            sums.push(next);
        }
        if (d > 1) identities.set(d, sums[d]);
        parts.push(mul(c, power(v, j), sums[d]));
    }
    const result = expd(add(parts));
    if (!result) return null;
    const left = [],
        right = [];
    for (const term of summands(result)) {
        if (freeVars(term).length) left.push(term);
        else right.push(neg(term));
    }
    return { equation: rel('=', simpOr(add(left)), simpOr(add(right))), identities };
}

// If one equation F distinguishes the two orders, F(x,y)*F(s*y,s*x)
// vanishes in either order. It is only a necessary condition. The original
// equation must select the correct orientation after reconstruction.
function plan(nodes, rows, variables, sign, names) {
    const [x, y] = variables.map((v) => sym(v));
    const [u, v, t] = names.map((v) => sym(v));
    const changes = rows.map((row) => reduce(row, u, v, sign));
    if (!changes.some(Boolean)) return null;
    const index = changes.findIndex((c) => !c);
    let oriented;
    if (index >= 0) {
        if (rows[index].some(({ powers: [i, j] }) => i + j > 4)) return null;
        const original = nodes[index];
        const F = difference(original.lhs, original.rhs);
        const other = substitute(F, { [x.name]: signed(y, sign), [y.name]: signed(x, sign) });
        const product = mul(F, other);
        const terms = monomials(product, variables);
        if (!terms) return null;
        changes[index] = reduce(terms, u, v, sign);
        if (!changes[index]) return null;
        oriented = { index, original, product: rel('=', product, N0) };
    }
    const equations = changes.map((c) => c.equation);
    const definitions = [rel('=', u, add(x, signed(y, sign))), rel('=', v, mul(x, y))];
    const identities = [...new Map(changes.flatMap((c) => [...c.identities]))]
        .sort(([a], [b]) => a - b)
        .map(([d, value]) => rel('=', add(power(x, d), signed(power(y, d), sign ** d)), value));
    return { u, v, t, sign, variables, definitions, identities, equations, oriented };
}

// A higher degree may remain after substitution. Rational factors alone
// are not a completeness proof. A Sturm chain certifies that each unused
// factor has zero real roots. Only scale remainders by positive constants.
function noRealRoots(f) {
    if (f.degree % 2) return null;
    const sequence = [f, f.derivative()];
    while (true) {
        const r = sequence.at(-2).divmod(sequence.at(-1)).r;
        if (r.isZero()) break;
        if (r.c.some((q) => bigBitLength(q.n) + bigBitLength(q.d) > 4096)) return null;
        sequence.push(r.neg().scale(r.content().abs().inv()));
    }
    const signs = (dir) => sequence.map((p) => p.lead.sign() * dir ** p.degree);
    const variations = (row) => row.filter((s, i) => i > 0 && row[i - 1] !== s).length;
    const left = signs(-1),
        right = signs(1);
    const count = variations(left);
    return count === variations(right) ? { factor: f, count, left, right } : null;
}

function higherProjection(nodes, [x, y]) {
    for (const [index, n] of nodes.entries()) {
        const terms = collectTerms(n, y);
        const d = terms?.has(1) && numValue(terms.get(1));
        if (!d || d.isZero() || [...terms.keys()].some((i) => i !== 0 && i !== 1)) continue;
        const expression = expd(div(neg(terms.get(0) ?? N0), num(d)));
        if (!expression) continue;
        const polynomial = Poly.fromNode(substitute(nodes[1 - index], { [y]: expression }), x);
        if (!polynomial || polynomial.degree < 5 || polynomial.degree > 8 || polynomial.c.some((q) => bigBitLength(q.n) + bigBitLength(q.d) > 256)) continue;
        const factors = polynomial.factor().factors;
        const values = [],
            empty = [];
        let complete = true;
        for (const { poly } of factors) {
            const roots = projectionRoots(poly, true);
            if (roots) values.push(...roots);
            else {
                const proof = noRealRoots(poly);
                if (!proof) {
                    complete = false;
                    break;
                }
                empty.push(proof);
            }
        }
        if (!complete) continue;
        const candidates = values.map((a) => ({ [x]: a, [y]: simpOr(substitute(expression, { [x]: a })) }));
        if (candidates.some((p) => nodes.some((n) => equalAtPair(n, p) !== true))) continue;
        const pairs = distinctPairs(candidates);
        if (!pairs) continue;
        const axis = { x, y, index, polynomial, values, high: { factors, empty }, isolation: { index, expression } };
        const back = pairs.length ? { index, expression, candidates: pairs } : null;
        return { pairs, axes: [axis], back, rejected: [] };
    }
    return null;
}

function restore(nodes, change, reduced) {
    const {
        u,
        v,
        sign,
        t,
        variables: [x, y],
    } = change;
    if (reduced.pairs.length > 16) return null;
    const cases = [],
        candidates = [],
        rejected = [];
    for (const values of reduced.pairs) {
        const sum = values[u.name],
            product = simpOr(signed(values[v.name], sign));
        const discriminant = expd(difference(pow(sum, 2), mul(4, product)));
        if (!discriminant) return null;
        const direction = radicalSign(discriminant);
        if (direction === null) return null;
        const polynomial = rel('=', simpOr(add(pow(t, 2), neg(mul(sum, t)), product)), N0);
        const roots = [];
        if (!direction) roots.push(simpOr(div(sum, 2)));
        if (direction > 0) {
            const delta = simpOr(sq(discriminant));
            for (const d of [neg(delta), delta]) roots.push(simpOr(div(add(sum, d), 2)));
        }
        const kept = [];
        for (const [i, a] of roots.entries()) {
            const b = roots[roots.length - 1 - i];
            const pair = { [x]: a, [y]: simpOr(signed(b, sign)) };
            const tests = nodes.map((n) => equalAtPair(n, pair));
            if (tests.includes(false)) {
                if (!change.oriented) return null;
                rejected.push({ pair, index: tests.indexOf(false) });
            } else if (tests.includes(null)) return null;
            else {
                kept.push(pair);
                candidates.push(pair);
            }
        }
        cases.push({ values, sum, product, discriminant, direction, polynomial, roots, kept });
    }
    const pairs = distinctPairs(candidates);
    if (!pairs) return null;
    return { pairs, axes: [], rejected, symmetric: { ...change, reduced, cases } };
}

export function symmetricPairs(nodes, variables) {
    if (nodes.length !== 2 || variables.length !== 2 || nodes.some((n) => nodeSize(n) > 256)) return null;
    const rows = nodes.map((n) => monomials(n, variables));
    if (rows.some((row) => !row || row.some(({ powers: [i, j] }) => i + j > 12 || Math.abs(i - j) > 8))) return null;
    const names = ['u', 'v', 't', 's', 'w'].filter((v) => !variables.includes(v)).slice(0, 3);
    const options = [1, -1].map((sign) => plan(nodes, rows, variables, sign, names)).filter(Boolean);
    // Prefer two exact identities over a product that discards orientation.
    for (const option of options.sort((a, b) => Number(!!a.oriented) - Number(!!b.oriented))) {
        const { equations } = option;
        const vars = names.slice(0, 2);
        const reduced =
            analyzePairs(equations, vars) ??
            powerPairs(equations, vars) ??
            higherProjection(equations, vars) ??
            higherProjection(equations, [...vars].reverse());
        if (!reduced) continue;
        const result = restore(nodes, option, { ...reduced, equations });
        if (result) return result;
    }
    return null;
}
