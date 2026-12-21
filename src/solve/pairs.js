// solve/pairs — exact finite real solution sets for solving and checking systems of two polynomial equations.

import { add, div, freeVars, isConst, neg, nodeSome, num, numValue, substitute } from '../core/ast.js';
import { collectTerms } from '../core/expand.js';
import { Poly } from '../core/poly.js';
import { Q } from '../core/rational.js';
import { expd, simpOr, sq } from './common.js';

// Check the original syntax before any expansion can hide a domain restriction.
export function polynomialEquation(n, variables) {
    if (n.type !== 'rel' || n.op !== '=' || freeVars(n).some((v) => !variables.includes(v))) return false;
    return !nodeSome(n, (x) => {
        if (isConst(x)) return true;
        if (x.type === 'fn') return x.name !== 'sqrt' || !numValue(x.args[0])?.ge(0);
        if (x.type === 'div') return !numValue(x.den)?.sign();
        if (x.type !== 'pow') return false;
        const e = numValue(x.exp);
        if (e?.eq('1/2') && numValue(x.base)?.ge(0)) return false;
        return !e?.isInt() || e.isNeg();
    });
}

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
function projection(a, b, index = 0) {
    if (!a || !b) return null;
    if (a.length > b.length) return projection(b, a, 1);
    if (a.length === 1) return { polynomial: a[0], index };
    if (a.length === 2) {
        // Replace d*y by -c in d^n B(y). No division, even if d vanishes.
        const [c, d] = a;
        const degree = b.length - 1;
        const polynomial = b.reduce((p, q, i) => p.add(q.mul(c.neg().pow(i)).mul(d.pow(degree - i))), new Poly());
        return { polynomial, linear: { c, d, degree, index, other: b } };
    }
    if (a.length !== 3 || b.length !== 3) return null;
    // A = B = 0 implies m21*y = -m20 and m21*y² = m10. When m21 vanishes
    // identically, subtraction alone eliminates y and we need not square m20.
    const minor = (i, j) => a[i].mul(b[j]).sub(b[i].mul(a[j]));
    const [m21, m20, m10] = [minor(2, 1), minor(2, 0), minor(1, 0)];
    const polynomial = m21.isZero() ? m20 : m20.pow(2).sub(m21.mul(m10));
    return { polynomial, quadratic: { a, b, m21, m20, m10 } };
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
        if (value) return { x, y, values: [value], index: nodes.indexOf(n) };
    }
    for (const [index, n] of nodes.entries()) {
        if (freeVars(n).includes(y)) continue;
        const polynomial = Poly.fromNode(n, x);
        const values = roots(polynomial);
        if (values) return { x, y, values, polynomial, index };
    }
    const info = projection(...nodes.map((n) => coefficients(n, x, y)));
    const values = roots(info?.polynomial);
    return values && { ...info, x, y, values };
}

// If d(x)*y = -c(x) fixes y for every candidate x, pair the coordinates directly.
// Never cancel a variable factor at a zero. In that case we need both projections.
function backSubstitute(nodes, { x, y, values }) {
    for (const [index, n] of nodes.entries()) {
        const terms = collectTerms(n, y);
        if (!terms?.has(1) || [...terms.keys()].some((i) => i !== 0 && i !== 1)) continue;
        const d = terms.get(1);
        const c = terms.get(0) ?? num(0);
        const denominators = values.map((a) => numValue(simpOr(substitute(d, { [x]: a }))));
        if (denominators.some((v) => !v?.sign())) continue;
        const expression = div(neg(c), d);
        const ys = values.map((a) => expd(substitute(expression, { [x]: a })));
        if (ys.every((v) => v && zero(v) !== null)) {
            const candidates = values.map((a, i) => ({ [x]: a, [y]: ys[i] }));
            return { expression: simpOr(expression), index, candidates };
        }
    }
    return null;
}

// A unique rational coordinate often turns two quadratics into a single
// elementary equation. In particular this avoids a second resultant for circles.
function atFixedCoordinate(nodes, { x, y, values }) {
    if (values.length !== 1 || values[0].type !== 'num') return null;
    for (const [index, n] of nodes.entries()) {
        const equation = substitute(n, { [x]: values[0] });
        const polynomial = Poly.fromNode(equation, y);
        const rootsHere = roots(polynomial);
        if (rootsHere) return { x: y, y: x, polynomial, values: rootsHere, at: { index, equation, value: values[0] } };
    }
    return null;
}

// Keep a certificate of the elimination for the solver. The checker needs only the pairs.
export function analyzePairs(nodes, [x, y]) {
    if (nodes.length !== 2) return null;
    let axes = [coordinate(nodes, x, y), coordinate(nodes, y, x)].filter(Boolean);
    const empty = axes.find((axis) => !axis.values.length);
    if (empty) return { pairs: [], axes: [empty], rejected: [] };
    let back;
    for (const axis of axes) {
        back = backSubstitute(nodes, axis);
        if (back) {
            axes = [axis];
            break;
        }
    }
    if (!back) {
        for (const axis of axes) {
            const other = atFixedCoordinate(nodes, axis);
            if (other) {
                axes = [axis, other];
                break;
            }
        }
        if (axes.length !== 2) return null;
    }
    const candidates = back ? back.candidates : axes[0].values.flatMap((a) => axes[1].values.map((b) => ({ [axes[0].x]: a, [axes[1].x]: b })));
    const pairs = [];
    const rejected = [];
    for (const candidate of candidates) {
        const pair = { [x]: candidate[x], [y]: candidate[y] };
        const tests = nodes.map((n) => satisfiesPair(n, pair));
        if (tests.includes(false)) rejected.push({ pair, index: tests.indexOf(false) });
        else if (tests.includes(null)) return null;
        else pairs.push(pair);
    }
    return { pairs: distinctPairs(pairs), axes, back, rejected };
}

export function polynomialPairs(nodes, vars) {
    return analyzePairs(nodes, vars)?.pairs ?? null;
}
