// solve/systemdomain — record nonzero and sign conditions before clearing fractions or squaring in a system.

import { add, freeVars, isConst, mul, neg, nodeKey, nodeSome, num, numValue, rel, substitute } from '../core/ast.js';
import { numDen } from '../core/fractions.js';
import { expd, simpOr } from './common.js';
import { coupledRadicals, maskRadicals, radicalPlan } from './radicalsystem.js';
import { analyzePairs, equalAtPair } from './pairs.js';
import { powerPairs } from './powerpairs.js';
import { constantTuple, coordinatePairs, hasCoordinates, inverseRows, pairSign } from './coordinates.js';
import { symmetricPairs } from './symmetric.js';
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

// Record every original polynomial denominator before any simplification.
export function rationalSystemRows(nodes, variables) {
    const restrictions = new Map();
    const equations = [];
    for (const n of nodes) {
        if (n?.op !== '=' || !allowed(n, variables, restrictions)) return null;
        const row = hasVariableDenominator(n) ? clearEquation(n, variables) : n;
        if (!row) return null;
        equations.push(row);
    }
    return { equations, restrictions: [...restrictions.values()] };
}

export function squareCondition(n, variables) {
    return radicalPlan(n, variables, allowed);
}

export const isGuard = (n) => n.type === 'rel' && n.op !== '=';

export function allowedAt(g, pair) {
    const sign = pairSign(substitute(add(g.lhs, neg(g.rhs)), pair));
    if (sign === null) return null;
    return { '!=': sign !== 0, '>': sign > 0, '>=': sign >= 0, '<': sign < 0, '<=': sign <= 0 }[g.op];
}

export function excludedBy(guards, pair) {
    return guards?.find((g) => allowedAt(g, pair) === false);
}

export function systemPairs(nodes, variables) {
    if (variables.length !== 2 || variables[0] === variables[1]) return null;
    const original = nodes.filter((n) => !isGuard(n));
    if (original.length === 2 && original.every((n) => n.type === 'rel' && n.op === '=') && original.some(hasCoordinates)) {
        const result =
            constantTuple(original, variables) ?? coordinatePairs(original, variables, algebraicPairs) ?? inverseRows(original, variables, algebraicPairs);
        if (!result) return null;
        const guards = nodes.filter(isGuard);
        for (const g of guards) {
            if (freeVars(g).some((v) => !variables.includes(v)) || result.pairs.some((p) => allowedAt(g, p) == null)) return null;
            result.pairs = result.pairs.filter((p) => allowedAt(g, p));
        }
        result.guards.push(...guards);
        return result;
    }
    return algebraicPairs(nodes, variables);
}

function algebraicPairs(nodes, variables) {
    const restrictions = new Map();
    const equations = [];
    const squared = [];
    const originals = nodes.filter((n) => !isGuard(n));
    if (originals.length !== 2) return null;
    const plans = originals.map((n) => squareCondition(n, variables));
    const coupled = coupledRadicals(plans);
    const keep = (g) => restrictions.set(nodeKey(g), g);
    for (const n of nodes) {
        if (n.type !== 'rel') return null;
        if (isGuard(n)) {
            if (!allowed(n, variables)) {
                const info = maskRadicals(n, variables, allowed);
                if (!info) return null;
                info.domains.forEach(keep);
            }
            keep(n);
            continue;
        }
        const index = equations.length;
        const change = coupled ? squareCondition(coupled.isolated[index], variables) : plans[index];
        if (change) {
            squared.push({ ...change, index });
            change.domains.forEach(keep);
            for (const { guard } of change.stages) keep(guard);
            equations.push(change.equation);
            continue;
        }
        if (n.op !== '=' || !allowed(n, variables, restrictions)) return null;
        const equation = hasVariableDenominator(n) ? clearEquation(n, variables) : n;
        if (!equation) return null;
        equations.push(equation);
    }
    if (equations.length !== 2) return null;
    const result = analyzePairs(equations, variables) ?? powerPairs(equations, variables) ?? symmetricPairs(equations, variables);
    if (!result) return null;
    const guards = [...restrictions.values()];
    const pairs = [];
    const excluded = [];
    for (const pair of result.pairs) {
        const guard = excludedBy(guards, pair);
        if (guard) excluded.push({ pair, guard });
        else if (guards.some((g) => allowedAt(g, pair) === null)) return null;
        else if (squared.some(({ index }) => equalAtPair(originals[index], pair) !== true)) return null;
        else pairs.push(pair);
    }
    return { ...result, pairs, guards, excluded, equations, squared, coupled };
}
