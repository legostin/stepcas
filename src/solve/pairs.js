// solve/pairs — exact finite real solution sets for checking systems of two polynomial equations.

import { add, div, freeVars, neg, num, numValue, substitute } from '../core/ast.js';
import { collectTerms } from '../core/expand.js';
import { Poly } from '../core/poly.js';
import { Q } from '../core/rational.js';
import { expd, simpOr, sq } from './common.js';

// After expansion, each term is a rational multiple of the square root of a positive rational.
// Two radicals are proportional over Q exactly when their ratio is rational. Group them without
// assuming that simplification factored every large radicand. Distinct square classes are independent.
function zero(expression) {
    const n = expd(expression);
    if (n?.type === 'num') return n.value.isZero();
    if (!n) return null;
    const groups = [];
    for (const term of n.type === 'add' ? n.args : [n]) {
        let coefficient = Q.ONE;
        let radicand = Q.ONE;
        for (const f of term.type === 'mul' ? term.args : [term]) {
            if (f.type === 'num') coefficient = coefficient.mul(f.value);
            else if (f.type === 'pow' && numValue(f.exp)?.eq('1/2') && numValue(f.base)?.isPos()) radicand = radicand.mul(numValue(f.base));
            else return null;
        }
        for (const group of groups) {
            const ratio = radicand.div(group.radicand).exactRoot(2);
            if (!ratio) continue;
            group.coefficient = group.coefficient.add(coefficient.mul(ratio));
            coefficient = Q.ZERO;
            break;
        }
        if (!coefficient.isZero()) groups.push({ coefficient, radicand });
    }
    return groups.every((g) => g.coefficient.isZero());
}

// Test a case against a previously certified pair without solving the remaining equation for the student.
export function satisfiesPair(equation, pair) {
    return zero(substitute(add(equation.lhs, neg(equation.rhs)), pair));
}

export function samePair(a, b) {
    return Object.keys(a).every((v) => {
        if (a[v].type === 'num' && b[v].type === 'num') return a[v].value.eq(b[v].value);
        return zero(add(a[v], neg(b[v]))) === true;
    });
}

export function distinctPairs(pairs) {
    return pairs.filter((p, i) => pairs.findIndex((q) => samePair(p, q)) === i);
}

// Regard the equation as a polynomial in y, with polynomials in x as coefficients.
// Never simplify a variable denominator here. The caller has already screened the input.
function coefficients(n, x, y) {
    const terms = collectTerms(n, y);
    if (!terms || !terms.size) return null;
    const row = [];
    for (const [i, coefficient] of terms) {
        const p = Poly.fromNode(coefficient, x);
        if (!p || i < 0 || !Number.isInteger(i) || i + p.degree > 4) return null;
        while (row.length <= i) row.push(new Poly());
        row[i] = p;
    }
    return row;
}

// Project common zeros onto the x axis. A vanishing resultant gives no finite candidate list.
// Leading coefficients can vanish at a candidate, so both original equations are checked below.
function projection(a, b) {
    if (!a || !b) return null;
    if (a.length > b.length) return projection(b, a);
    if (a.length === 1) return a[0];
    if (a.length === 2) {
        // Substitute y = -a0/a1 in b and clear denominators.
        const [c, d] = a;
        return b.reduce((p, q, i) => p.add(q.mul(c.neg().pow(i)).mul(d.pow(b.length - 1 - i))), new Poly());
    }
    if (a.length !== 3 || b.length !== 3) return null;
    // The resultant of two quadratics in y, as a polynomial in x.
    const minor = (i, j) => a[i].mul(b[j]).sub(b[i].mul(a[j]));
    return minor(2, 0)
        .pow(2)
        .sub(minor(2, 1).mul(minor(1, 0)));
}

function roots(p) {
    if (!p || p.isZero() || p.degree > 4) return null;
    if (p.degree === 0) return [];
    if (p.degree === 1) return [num(p.coeff(0).neg().div(p.lead))];
    if (p.degree === 2) {
        const d = p.discriminant();
        if (d.isNeg()) return [];
        const center = p.coeff(1).neg().div(p.lead.mul(2));
        if (d.isZero()) return [num(center)];
        const delta = div(sq(num(d)), num(p.lead.mul(2)));
        return [simpOr(add(num(center), neg(delta))), simpOr(add(num(center), delta))];
    }
    const parts = p.factor().factors;
    if (parts.some((f) => f.poly.degree > 2)) return null;
    return parts.flatMap((f) => roots(f.poly));
}

function fixed(n, v) {
    for (const [lhs, rhs] of [
        [n.lhs, n.rhs],
        [n.rhs, n.lhs],
    ]) {
        if (lhs.type === 'sym' && lhs.name === v && freeVars(rhs).length === 0 && zero(rhs) !== null) return simpOr(rhs);
    }
    return null;
}

// Also accept explicit answers containing radicals, including a substitution such as
// x = sqrt(2) and y = 3 - x. A variable on both sides is handled by projection instead.
function coordinate(nodes, x, y) {
    for (const n of nodes) {
        const value = fixed(n, x);
        if (value) return [value];
    }
    for (const n of nodes) {
        if (!freeVars(n).includes(y)) {
            const r = roots(Poly.fromNode(n, x));
            if (r) return r;
        }
    }
    return roots(projection(...nodes.map((n) => coefficients(n, x, y))));
}

// If the student has already eliminated one variable, recover the other directly.
// For instance y = x² and x⁴+x² = 2 does not need another elimination of degree four.
function backSubstitute(nodes, x, y, xs) {
    for (const n of nodes) {
        const terms = collectTerms(n, y);
        if (!terms || [...terms.keys()].some((i) => i !== 0 && i !== 1)) continue;
        const coefficient = terms.has(1) && numValue(terms.get(1));
        if (!coefficient || coefficient.isZero()) continue;
        const expression = div(neg(terms.get(0) ?? num(0)), num(coefficient));
        const values = xs.map((a) => expd(substitute(expression, { [x]: a })));
        if (values.every((v) => v && zero(v) !== null)) return values;
    }
    return null;
}

export function polynomialPairs(nodes, [x, y]) {
    if (nodes.length !== 2) return null;
    let xs = coordinate(nodes, x, y);
    let ys = coordinate(nodes, y, x);
    if (xs?.length === 0 || ys?.length === 0) return [];
    if (!xs && ys) xs = backSubstitute(nodes, y, x, ys);
    if (!ys && xs) ys = backSubstitute(nodes, x, y, xs);
    if (!xs || !ys) return null;
    const pairs = [];
    for (const a of xs)
        for (const b of ys) {
            const pair = { [x]: a, [y]: b };
            const tests = nodes.map((n) => satisfiesPair(n, pair));
            if (tests.includes(false)) continue;
            if (tests.includes(null)) return null;
            pairs.push(pair);
        }
    return distinctPairs(pairs);
}
