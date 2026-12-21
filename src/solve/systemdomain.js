// solve/systemdomain — keep nonzero conditions before simplifying fractions in a two-variable system.

import { freeVars, isConst, mul, nodeKey, nodeSome, num, numValue, rel } from '../core/ast.js';
import { numDen } from '../core/fractions.js';
import { expd, simpOr } from './common.js';
import { analyzePairs, equalAtPair } from './pairs.js';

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
        if (x.type === 'fn') return x.name !== 'sqrt' || !numValue(x.args[0])?.ge(0);
        if (x.type === 'pow') {
            const e = numValue(x.exp);
            if (e?.eq('1/2') && numValue(x.base)?.ge(0)) return false;
            if (!e?.isInt()) return true;
        }
        const d = denominator(x);
        if (!d) return false;
        if (!freeVars(d).length) return !numValue(d)?.sign();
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

// A restriction is an inequality. equalAtPair tests equality of the two sides,
// so a match is precisely a forbidden pair.
export function excludedBy(guards, pair) {
    return guards?.find((g) => equalAtPair(g, pair) === true);
}

export function systemPairs(nodes, variables) {
    if (variables.length !== 2 || variables[0] === variables[1]) return null;
    const restrictions = new Map();
    const equations = [];
    for (const n of nodes) {
        if (n.type !== 'rel') return null;
        if (n.op === '!=' && allowed(n, variables)) {
            restrictions.set(nodeKey(n), n);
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
        else if (guards.some((g) => equalAtPair(g, pair) === null)) return null;
        else pairs.push(pair);
    }
    return { ...result, pairs, guards, excluded, equations };
}
