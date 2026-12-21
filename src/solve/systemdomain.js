// solve/systemdomain — record nonzero and sign conditions before clearing fractions or squaring in a system.

import { add, freeVars, isConst, mul, neg, nodeKey, nodeSome, num, numValue, pow, rel, substitute } from '../core/ast.js';
import { numDen } from '../core/fractions.js';
import { expd, simpOr } from './common.js';
import { analyzePairs } from './pairs.js';
import { radicalSign } from './surd.js';

function denominator(n) {
    if (n.type === 'div') return n.den;
    if (n.type === 'pow' && numValue(n.exp)?.isNeg()) return n.base;
    return null;
}

export function hasVariableDenominator(n) {
    return nodeSome(n, (x) => {
        const d = denominator(x);
        return d && freeVars(d).length > 0;
    });
}

// Validate the original syntax before any cancellation (even x/x and 0/x).
// When collecting restrictions allow a polynomial denominator, never a nested fraction.
function allowed(n, variables, restrictions) {
    if (freeVars(n).some((v) => !variables.includes(v))) return false;
    return !nodeSome(n, (x) => {
        if (isConst(x)) return true;
        if (x.type === 'fn') return radicalSign(x) === null;
        if (x.type === 'pow') {
            const e = numValue(x.exp);
            if (!e?.isInt()) return radicalSign(x) === null;
        }
        const d = denominator(x);
        if (!d) return false;
        if (!freeVars(d).length) return !radicalSign(d);
        if (!restrictions || hasVariableDenominator(d)) return true;
        const expanded = expd(d);
        if (!expanded || numValue(expanded)?.isZero()) return true;
        restrictions.set(nodeKey(d), rel('!=', d, num(0)));
        return false;
    });
}

export function polynomialEquation(n, variables) {
    return n.type === 'rel' && n.op === '=' && allowed(n, variables);
}

function clearEquation(n, variables) {
    const a = numDen(n.lhs);
    const b = numDen(n.rhs);
    const result = rel('=', simpOr(mul(a.num, b.den)), simpOr(mul(b.num, a.den)));
    return polynomialEquation(result, variables) ? result : null;
}

// For an isolated square root or absolute value, the sign on the other side
// is part of the equivalence. In sqrt(F) = G the equation F = G² already
// enforces F >= 0. Do not simplify either side before screening its domain.
export function squareCondition(n, variables) {
    if (n.type !== 'rel' || n.op !== '=') return null;
    for (const [side, other] of [
        [n.lhs, n.rhs],
        [n.rhs, n.lhs],
    ]) {
        const negative = side.type === 'neg';
        const f = negative ? side.arg : side;
        const absolute = f.type === 'fn' && f.name === 'abs';
        const root = f.type === 'fn' && (f.name === 'sqrt' || (f.name === 'root' && numValue(f.args[1])?.eq(2)));
        const half = f.type === 'pow' && numValue(f.exp)?.eq('1/2');
        if (!absolute && !root && !half) continue;
        const argument = half ? f.base : f.args[0];
        if (!freeVars(argument).length || !allowed(argument, variables) || !allowed(other, variables)) continue;
        const guard = rel(negative ? '<=' : '>=', other, num(0));
        const equation = rel('=', pow(other, 2), absolute ? pow(argument, 2) : argument);
        return { original: n, equation, guard, absolute };
    }
    return null;
}

export const isGuard = (n) => n.type === 'rel' && n.op !== '=';

function allowedAt(g, pair) {
    const sign = radicalSign(substitute(add(g.lhs, neg(g.rhs)), pair));
    if (sign === null) return null;
    return { '!=': sign !== 0, '>': sign > 0, '>=': sign >= 0, '<': sign < 0, '<=': sign <= 0 }[g.op];
}

export function excludedBy(guards, pair) {
    return guards?.find((g) => allowedAt(g, pair) === false);
}

export function systemPairs(nodes, variables) {
    if (variables.length !== 2 || variables[0] === variables[1]) return null;
    const restrictions = new Map();
    const equations = [];
    const squared = [];
    for (const n of nodes) {
        if (n.type !== 'rel') return null;
        if (isGuard(n) && allowed(n, variables)) {
            restrictions.set(nodeKey(n), n);
            continue;
        }
        const change = squareCondition(n, variables);
        if (change) {
            squared.push({ ...change, index: equations.length });
            restrictions.set(nodeKey(change.guard), change.guard);
            equations.push(change.equation);
            continue;
        }
        if (n.op !== '=' || !allowed(n, variables, restrictions)) return null;
        const equation = hasVariableDenominator(n) ? clearEquation(n, variables) : n;
        if (!equation) return null;
        equations.push(equation);
    }
    if (equations.length !== 2) return null;
    const result = analyzePairs(equations, variables);
    if (!result) return null;
    const guards = [...restrictions.values()];
    const pairs = [];
    const excluded = [];
    for (const pair of result.pairs) {
        const guard = excludedBy(guards, pair);
        if (guard) excluded.push({ pair, guard });
        else if (guards.some((g) => allowedAt(g, pair) === null)) return null;
        else pairs.push(pair);
    }
    return { ...result, pairs, guards, excluded, equations, squared };
}
