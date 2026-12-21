// solve/systemcheck — preserve simultaneous constraints, including finite sets of ordered pairs.

import { freeVars, isConst, nodeSome, num, numValue, sym } from '../core/ast.js';
import { linearForm } from '../core/poly.js';
import { msg, notation } from '../i18n/index.js';
import { matRref } from '../linalg/index.js';
import { tex } from './common.js';
import { solutions } from './student.js';
import { distinctPairs, polynomialPairs, samePair } from './pairs.js';

// Check the original syntax before any expansion can hide a domain restriction.
function allowed(n, variables) {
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

// RREF also handles redundant rows and underdetermined linear systems of arbitrary size.
function simultaneous(nodes, variables) {
    const forms = nodes.map((n) => linearForm(n, variables));
    if (forms.some((f) => !f)) {
        if (variables.length !== 2) return null;
        const pairs = polynomialPairs(nodes, variables);
        return pairs && { pairs, empty: !pairs.length, nonlinear: true };
    }
    const matrix = forms.map((form) => [...variables.map((v) => form.coeffs[v]), form.constant.neg()]);
    const reduced = matRref(matrix);
    const empty = reduced.pivots.includes(variables.length);
    const rows = reduced.matrix.a.slice(0, reduced.rank);
    const result = { rows, empty };
    if (empty) result.pairs = [];
    else if (variables.length === 2 && rows.length === 2) result.pairs = [Object.fromEntries(variables.map((v, i) => [v, num(rows[i][2])]))];
    return result;
}

export function unionSystems(systems) {
    if (systems.some((s) => !s?.pairs)) return null;
    const pairs = distinctPairs(systems.flatMap((s) => s.pairs));
    return { pairs, empty: !pairs.length, nonlinear: true };
}

// Each numbered equation can split into several cases. Keep the other equation in every case.
export function systemOf(nodes, variables) {
    const choices = nodes.map((n) => (n.type === 'list' ? n.items : [n]));
    if (!choices.flat().every((n) => allowed(n, variables))) return null;
    // A polynomial in just one coordinate leaves the other free. This usually means
    // the student meant to edit a numbered equation and dropped its companion.
    if (nodes.length === 1 && variables.length === 2 && freeVars(nodes[0]).length === 1 && !linearForm(nodes[0], variables)) {
        const [v] = freeVars(nodes[0]);
        const sets = choices[0].map((n) => solutions(n, v));
        if (sets.some((s) => !s)) return null;
        return sets.every((s) => s.isEmpty()) ? { empty: true, pairs: [], nonlinear: true } : { free: true };
    }
    if (choices.every((items) => items.length === 1))
        return simultaneous(
            choices.map(([n]) => n),
            variables,
        );
    if (variables.length !== 2 || nodes.length !== 2 || choices[0].length * choices[1].length > 32) return null;
    return unionSystems(choices[0].flatMap((a) => choices[1].map((b) => simultaneous([a, b], variables))));
}

function showPairs(pairs) {
    return (l) => {
        const join = notation(l).listTex;
        const names = Object.keys(pairs[0]);
        const tuple = (values) => `\\left(${values.join(join)}\\right)`;
        const left = tuple(names.map((v) => tex(sym(v), l)));
        const right = pairs.map((p) => tuple(names.map((v) => tex(p[v], l)))).join(notation(l).listTex);
        return pairs.length === 1 ? `${left} = ${right}` : `${left} \\in \\left\\{${right}\\right\\}`;
    };
}

export function compareSystems(a, b) {
    const same = { kind: 'correct', code: 'same-system', feedback: msg('solve.student.systemSame') };
    const lostCondition = { kind: 'incorrect', code: 'lost-condition', feedback: msg('solve.student.lostCondition') };
    if (a.empty && b.empty) return same;
    if (b.free && a.pairs) return lostCondition;
    if ((a.free || b.free) && !a.pairs && !b.pairs) return { kind: 'unsupported', code: 'system', feedback: msg('solve.student.system') };
    if ((a.nonlinear || b.nonlinear) && a.pairs && b.pairs) {
        const lostPairs = a.pairs.filter((p) => !b.pairs.some((q) => samePair(p, q)));
        const addedPairs = b.pairs.filter((p) => !a.pairs.some((q) => samePair(p, q)));
        if (!lostPairs.length && !addedPairs.length) return same;
        const lost = showPairs(lostPairs);
        const added = showPairs(addedPairs);
        const result = { kind: 'incorrect', lostPairs, addedPairs };
        if (!addedPairs.length) return { ...result, code: 'lost-pairs', feedback: msg('solve.student.lostPairs', { lost }) };
        if (!lostPairs.length) return { ...result, code: 'extra-pairs', feedback: msg('solve.student.extraPairs', { added }) };
        return { ...result, code: 'pairs-changed', feedback: msg('solve.student.pairsChanged', { lost, added }) };
    }
    if (!a.empty && !b.empty) {
        if (a.pairs && !b.pairs) return lostCondition;
        if (a.rows && b.rows) {
            if (b.rows.length < a.rows.length) return lostCondition;
            if (a.rows.length === b.rows.length && a.rows.every((row, i) => row.every((q, j) => q.eq(b.rows[i][j])))) return same;
        }
    }
    return { kind: 'incorrect', code: 'system-changed', feedback: msg('solve.student.systemChanged') };
}
