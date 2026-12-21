// solve/systemcheck — preserve simultaneous constraints, including finite sets of ordered pairs.

import { add, freeVars, neg, nodeEquals, num, rel, sym } from '../core/ast.js';
import { linearForm } from '../core/poly.js';
import { msg, notation } from '../i18n/index.js';
import { matRref } from '../linalg/index.js';
import { exactZero, tex } from './common.js';
import { solutions } from './student.js';
import { distinctPairs, includesPair } from './pairs.js';
import { excludedBy, isGuard, polynomialEquation, squareCondition, systemPairs } from './systemdomain.js';

// The real image of v = D*t + c has one constraint for each row left after
// eliminating all parameter columns of [-D | I | c]. The remaining rows are
// already in RREF, in exactly the same variable order as the original system.
export function affineSystem(values, parameters, variables) {
    if (new Set(parameters).size !== parameters.length || values.length !== variables.length) return null;
    const forms = values.map((n) => polynomialEquation(rel('=', n, num(0)), parameters) && linearForm(n, parameters));
    if (forms.some((f) => !f)) return null;
    const matrix = forms.map((f, i) => [...parameters.map((t) => f.coeffs[t].neg()), ...variables.map((_, j) => Number(i === j)), f.constant]);
    const reduced = matRref(matrix);
    const dimension = reduced.pivots.filter((i) => i < parameters.length).length;
    if (!dimension) return null;
    const rows = reduced.matrix.a.slice(dimension).map((row) => row.slice(parameters.length));
    return { rows, empty: false, parametric: true };
}

// RREF also handles redundant rows and underdetermined linear systems of arbitrary size.
function simultaneous(nodes, variables) {
    const forms = nodes.map((n) => polynomialEquation(n, variables) && linearForm(n, variables));
    if (forms.some((f) => !f)) {
        const result = systemPairs(nodes, variables);
        return result && { pairs: result.pairs, guards: result.guards, empty: !result.pairs.length, nonlinear: true };
    }
    const matrix = forms.map((form) => [...variables.map((v) => form.coeffs[v]), form.constant.neg()]);
    const reduced = matRref(matrix);
    const empty = reduced.pivots.includes(variables.length);
    const rows = reduced.matrix.a.slice(0, reduced.rank);
    const result = { rows, empty, variableCount: variables.length };
    if (empty) result.pairs = [];
    else if (variables.length === 2 && rows.length === 2) result.pairs = [Object.fromEntries(variables.map((v, i) => [v, num(rows[i][2])]))];
    return result;
}

export function unionSystems(systems) {
    if (systems.some((s) => !s?.pairs)) return null;
    const pairs = distinctPairs(systems.flatMap((s) => s.pairs));
    return pairs && { pairs, empty: !pairs.length, nonlinear: true };
}

// Each numbered equation can split into several cases. Keep the other equation in every case.
export function systemOf(nodes, variables) {
    const choices = nodes.map((n) => (n.type === 'list' ? n.items : [n]));
    if (nodes.length === 1 && !choices[0].every((n) => polynomialEquation(n, variables))) return null;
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
    const guards = nodes.filter(isGuard);
    const equations = choices.filter(([n]) => !isGuard(n));
    if (variables.length !== 2 || equations.length !== 2 || nodes.length !== guards.length + 2 || equations[0].length * equations[1].length > 32) return null;
    return unionSystems(equations[0].flatMap((a) => equations[1].map((b) => simultaneous([a, b, ...guards], variables))));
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
        const kept = a.pairs.map((p) => includesPair(b.pairs, p));
        const known = b.pairs.map((p) => includesPair(a.pairs, p));
        if (kept.includes(null) || known.includes(null)) return { kind: 'unsupported', code: 'system', feedback: msg('solve.student.system') };
        const lostPairs = a.pairs.filter((_, i) => !kept[i]);
        const addedPairs = b.pairs.filter((_, i) => !known[i]);
        if (!lostPairs.length && !addedPairs.length) return same;
        const lost = showPairs(lostPairs);
        const added = showPairs(addedPairs);
        const result = { kind: 'incorrect', lostPairs, addedPairs };
        if (!addedPairs.length && lostPairs.every((p) => excludedBy(b.guards, p)?.op === '!='))
            return { ...result, code: 'lost-pairs', feedback: msg('solve.student.dividedPairs', { lost }) };
        if (!lostPairs.length) {
            const guard = a.guards?.find((g) => g.op !== '!=' && addedPairs.every((p) => excludedBy([g], p)));
            if (guard) return { ...result, code: 'extra-pairs', feedback: msg('solve.student.signPairs', { added, condition: (l) => tex(guard, l) }) };
            if (addedPairs.every((p) => excludedBy(a.guards, p)?.op === '!='))
                return { ...result, code: 'extra-pairs', feedback: msg('solve.student.excludedPairs', { added }) };
        }
        if (!addedPairs.length) {
            const v = Object.keys(lostPairs[0]).find((key) => lostPairs.every((p) => includesPair(b.pairs, { ...p, [key]: neg(p[key]) })));
            const feedback = v ? msg('solve.student.oppositePairs', { lost, v }) : msg('solve.student.lostPairs', { lost });
            return { ...result, code: 'lost-pairs', feedback };
        }
        if (!lostPairs.length) return { ...result, code: 'extra-pairs', feedback: msg('solve.student.extraPairs', { added }) };
        return { ...result, code: 'pairs-changed', feedback: msg('solve.student.pairsChanged', { lost, added }) };
    }
    if (!a.empty && !b.empty) {
        if (a.pairs && !b.pairs) return lostCondition;
        if (a.rows && b.rows) {
            if (b.parametric && b.rows.length > a.rows.length)
                return { kind: 'incorrect', code: 'missing-parameters', feedback: msg('solve.student.missingParameters') };
            if (b.rows.length < a.rows.length) return lostCondition;
            if (a.rows.length === b.rows.length && a.rows.every((row, i) => row.every((q, j) => q.eq(b.rows[i][j])))) return same;
        }
    }
    return { kind: 'incorrect', code: 'system-changed', feedback: msg('solve.student.systemChanged') };
}

// A temporary enlargement is justified only when a single isolated root
// or absolute value was squared and all companion equations stayed intact.
function squaredGuard(a, b) {
    if (a.join !== 'and' || b.join !== 'and' || a.branches.length !== b.branches.length) return null;
    const changed = a.branches.map(({ node }, i) => [node, b.branches[i].node]).filter(([n, m]) => !nodeEquals(n, m));
    if (changed.length !== 1) return null;
    const [[before, after]] = changed;
    const change = squareCondition(before, freeVars(before));
    if (!change || !polynomialEquation(after, freeVars(before))) return null;
    const lhs = add(change.equation.lhs, neg(change.equation.rhs));
    const rhs = add(after.lhs, neg(after.rhs));
    return exactZero(add(lhs, neg(rhs))) || exactZero(add(lhs, rhs)) ? change.guard : null;
}

export function systemTransition(a, b, required) {
    const result = compareSystems(a.system, b.system);
    if (result.code === 'extra-pairs') {
        const guard = squaredGuard(a, b);
        if (guard && result.addedPairs.every((p) => excludedBy([guard], p))) {
            const feedback = msg('solve.student.squaredPairs', { added: showPairs(result.addedPairs), condition: (l) => tex(guard, l) });
            return { ...result, kind: 'conditional', code: 'squared', feedback };
        }
    }
    if (!required || result.code !== 'lost-pairs') return result;
    // Candidate removal is safe only if every original pair is still present.
    const remaining = compareSystems(required, b.system);
    if (remaining.kind === 'correct') return { kind: 'correct', code: 'verified', feedback: msg('solve.student.verifiedPairs') };
    if (remaining.code === 'extra-pairs') return { kind: 'correct', code: 'filtered', feedback: msg('solve.student.filteredPairs') };
    return remaining;
}
