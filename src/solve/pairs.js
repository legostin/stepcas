// solve/pairs — exact finite real solution sets for solving and checking systems of two polynomial equations.

import { add, div, freeVars, mul, neg, nodeKey, num, numValue, pow, substitute } from '../core/ast.js';
import { collectTerms } from '../core/expand.js';
import { Poly } from '../core/poly.js';
import { realCubic } from './cubic.js';
import { pairSign } from './coordinates.js';
import { radicalSign } from './surd.js';
import { expd, simpOr, sq } from './common.js';

function zero(expression) {
    const sign = pairSign(expression);
    return sign === null ? null : !sign;
}

// Test a case against a previously certified pair without solving the remaining equation for the student.
export function equalAtPair(equation, pair) {
    return zero(substitute(add(equation.lhs, neg(equation.rhs)), pair));
}

// A bounded exact comparison can run out of work. Do not report a missing
// solution (or an extra one) when equality was undecidable.
export function includesPair(pairs, pair) {
    let unknown = false;
    for (const other of pairs) {
        const equal = Object.keys(pair).map((v) => {
            const a = pair[v];
            const b = other[v];
            if (a.type === 'num' && b.type === 'num') return a.value.eq(b.value);
            return nodeKey(a) === nodeKey(b) || zero(add(a, neg(b)));
        });
        if (equal.includes(false)) continue;
        if (!equal.includes(null)) return true;
        unknown = true;
    }
    return unknown ? null : false;
}

export function distinctPairs(pairs) {
    const result = [];
    for (const p of pairs) {
        const present = includesPair(result, p);
        if (present === null) return null;
        if (!present) result.push(p);
    }
    return result;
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
    // A quadratic even in y is linear in y². In an even quartic we
    // can substitute y² directly, keeping both signs for reconstruction.
    if (a.length === 3 && a[1].isZero() && b.length === 5 && b[1].isZero() && b[3].isZero()) {
        const result = projection([a[0], a[2]], [b[0], b[2], b[4]], index);
        return { ...result, linear: { ...result.linear, square: true } };
    }
    if (a.length !== 3 || b.length !== 3) return null;
    // A = B = 0 implies m21*y = -m20 and m21*y² = m10. When m21 vanishes
    // identically, subtraction alone eliminates y and we need not square m20.
    const minor = (i, j) => a[i].mul(b[j]).sub(b[i].mul(a[j]));
    const [m21, m20, m10] = [minor(2, 1), minor(2, 0), minor(1, 0)];
    const polynomial = m21.isZero() ? m20 : m20.pow(2).sub(m21.mul(m10));
    return { polynomial, quadratic: { a, b, m21, m20, m10 } };
}

export function projectionRoots(p, nested = false) {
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
    if (parts.every((f) => f.poly.degree <= 2)) return parts.flatMap((f) => projectionRoots(f.poly));
    if (p.degree === 3) return realCubic(p)?.roots.map((r) => r.node) ?? null;
    if (!nested || p.degree !== 4 || !p.coeff(3).isZero() || !p.coeff(1).isZero()) return null;
    // t = x². Determine the sign before extracting either square root.
    const values = [];
    for (const t of projectionRoots(new Poly([p.coeff(0), p.coeff(2), p.coeff(4)]))) {
        const sign = radicalSign(t);
        if (sign === null) return null;
        if (!sign) values.push(num(0));
        if (sign > 0) values.push(neg(sq(t)), sq(t));
    }
    return values;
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
function coordinate(nodes, x, y, nested) {
    for (const n of nodes) {
        const value = fixed(n, x);
        if (value) return { x, y, values: [value], index: nodes.indexOf(n) };
    }
    for (const [index, n] of nodes.entries()) {
        if (freeVars(n).includes(y)) continue;
        const polynomial = Poly.fromNode(n, x);
        const values = projectionRoots(polynomial, nested);
        if (values) return { x, y, values, polynomial, index };
        if (!polynomial) {
            const local = solveAt(n, x);
            if (local) return { x, y, values: local.values, local: { ...local, equation: n }, index };
        }
    }
    const info = projection(...nodes.map((n) => coefficients(n, x, y)));
    const values = projectionRoots(info?.polynomial, nested);
    return values && { ...info, x, y, values };
}

function linearParts(n, y) {
    const terms = collectTerms(n, y);
    if (!terms?.has(1) || [...terms.keys()].some((i) => i !== 0 && i !== 1)) return null;
    const d = terms.get(1);
    const c = terms.get(0) ?? num(0);
    return { d, expression: div(neg(c), d) };
}

// Rational polynomial projection does not cover x + y = √10. A constant,
// provably nonzero coefficient still lets us substitute in the other equation.
function substituteConstant(nodes, x, y) {
    for (const [index, n] of nodes.entries()) {
        const form = linearParts(n, y);
        if (!form || !radicalSign(form.d)) continue;
        const expression = simpOr(form.expression);
        const equation = substitute(nodes[1 - index], { [y]: expression });
        const local = solveAt(equation, x);
        if (local) return { x, y, values: local.values, local: { ...local, equation }, isolation: { expression, index } };
    }
    return null;
}

// If d(x)*y = -c(x) fixes y for every candidate x, pair the coordinates directly.
// Never cancel a variable factor at a zero. In that case we need both projections.
function backSubstitute(nodes, { x, y, values, isolation }) {
    for (const [index, n] of nodes.entries()) {
        if (isolation && index !== isolation.index) continue;
        const form = linearParts(n, y);
        if (!form) continue;
        const { d, expression } = form;
        if (!radicalSign(d) && values.some((a) => !numValue(simpOr(substitute(d, { [x]: a })))?.sign())) continue;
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
        const rootsHere = projectionRoots(polynomial);
        if (rootsHere) return { x: y, y: x, polynomial, values: rootsHere, at: { index, equation, value: values[0] } };
    }
    return null;
}

// One projection can suffice even if the polynomial on the other axis is
// irreducible. For each coordinate solve a fresh equation of degree at most
// two, including branches where the leading coefficient disappears.
function solveAt(equation, y) {
    const terms = collectTerms(equation, y);
    if (!terms || [...terms.keys()].some((k) => ![0, 1, 2].includes(k))) return null;
    const [c, b, a] = [0, 1, 2].map((i) => terms.get(i) ?? num(0));
    const [sa, sb, sc] = [a, b, c].map(radicalSign);
    if ([sa, sb, sc].includes(null)) return null;
    if (!sa) {
        if (!sb) return sc ? { values: [], contradiction: c } : null;
        return { values: [simpOr(div(neg(c), b))] };
    }
    // Complete the square. (y - center)² = radicand.
    const center = sb ? simpOr(div(neg(b), mul(2, a))) : num(0);
    const radicand = expd(add(pow(center, 2), neg(div(c, a))));
    if (!radicand) return null;
    const sign = radicalSign(radicand);
    if (sign === null) return null;
    if (sign <= 0) return { center, radicand, sign, values: sign ? [] : [center] };
    const delta = numValue(radicand) ? simpOr(sq(radicand)) : sq(radicand);
    const value = (d) => (sb ? add(center, d) : d);
    const values = [value(neg(delta)), value(delta)];
    return { center, radicand, sign, values };
}

function lift(nodes, { x, y, values }) {
    const cases = [];
    const candidates = [];
    for (const value of values) {
        const choices = [];
        for (const [index, n] of nodes.entries()) {
            if (!freeVars(n).includes(y)) continue;
            const equation = substitute(n, { [x]: value });
            let result = solveAt(equation, y);
            if (!result) {
                const polynomial = Poly.fromNode(equation, y);
                const higher = projectionRoots(polynomial, true);
                if (higher) result = { polynomial, values: higher };
            }
            if (result) choices.push({ ...result, index, equation, value });
        }
        if (!choices.length) return null;
        // Prefer the simplest substitution (for instance x² = y).
        const best = choices.sort((a, b) => nodeKey(a.equation).length - nodeKey(b.equation).length)[0];
        cases.push(best);
        for (const b of best.values) candidates.push({ [x]: value, [y]: b });
    }
    return { cases, candidates };
}

// Keep a certificate of the elimination for the solver. The checker needs only the pairs.
export function analyzePairs(nodes, [x, y]) {
    if (nodes.length !== 2) return null;
    let axes = [coordinate(nodes, x, y), coordinate(nodes, y, x)].filter(Boolean);
    if (!axes.length) axes = [coordinate(nodes, x, y, true), coordinate(nodes, y, x, true)].filter(Boolean);
    if (!axes.length) {
        const axis = substituteConstant(nodes, x, y) ?? substituteConstant(nodes, y, x);
        if (axis) axes = [axis];
    }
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
    let lifted;
    if (!back) {
        for (const axis of axes) {
            const other = atFixedCoordinate(nodes, axis);
            if (other) {
                axes = [axis, other];
                break;
            }
        }
        if (axes.length === 1) {
            const first = axes[0];
            lifted = lift(nodes, first);
            if (!lifted) {
                const other = coordinate(nodes, first.y, first.x, true);
                if (other) axes.push(other);
            }
        }
        if (!lifted && axes.length !== 2) return null;
    }
    const candidates = back?.candidates ?? lifted?.candidates ?? axes[0].values.flatMap((a) => axes[1].values.map((b) => ({ [axes[0].x]: a, [axes[1].x]: b })));
    const pairs = [];
    const rejected = [];
    for (const candidate of candidates) {
        const pair = { [x]: candidate[x], [y]: candidate[y] };
        const tests = nodes.map((n) => equalAtPair(n, pair));
        if (tests.includes(false)) rejected.push({ pair, index: tests.indexOf(false) });
        else if (tests.includes(null)) return null;
        else pairs.push(pair);
    }
    const unique = distinctPairs(pairs);
    return unique && { pairs: unique, axes, back, lifted, rejected };
}
