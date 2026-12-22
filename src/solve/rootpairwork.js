// solve/rootpairwork — Two successive squarings. Remember each missing restriction at the
// first line which needs it, independently in each parameter case.
import { add, containsVar, freeVars, isConst, mul, neg, num, numValue, rel, substitute, sym } from '../core/ast.js';
import { collectTerms } from '../core/expand.js';
import { Poly } from '../core/poly.js';
import { parse } from '../core/parse.js';
import { msg, wordsPattern } from '../i18n/index.js';
import { workLine } from './branches.js';
import { N0, exactZero, expd, texB } from './common.js';
import { IntervalSet } from './intervals.js';
import { difference, fail, has, multiple, namesFor, pass, polynomial, same, show, signTest, unknown, verdict } from './radicalhelpers.js';
import { liftPair, rootPairIdentity } from './rootpair.js';
import { comparable, solutions } from './student.js';
import { radicalSign } from './surd.js';

function nonnegative(expr, v) {
    if (containsVar(expr, v)) return solutions(rel('>=', expr, N0), v);
    const s = radicalSign(expr);
    return s === null ? null : s >= 0 ? IntervalSet.all() : IntervalSet.empty();
}

// Reduce t²=R, u²=S in the first square. Only a constant multiple of
// 2km tu - y is reversible without any further case analysis.
function firstSquare(expr, x, a, d) {
    const [t, u] = ['t', 'u', 'v', 'w'].filter((v) => v !== x && v !== a);
    const lifted = liftPair(expr, x, d, t, u);
    if (!lifted || !polynomial(lifted)) return null;
    const outer = collectTerms(lifted, t);
    if (!outer) return null;
    let value = N0,
        cross;
    for (const [i, part] of outer) {
        const inner = collectTerms(part, u);
        if (!inner) return null;
        for (const [j, c] of inner) {
            if (i === 1 && j === 1) cross = numValue(c);
            else if (i === 2 && j === 0) value = add(value, mul(c, d.p));
            else if (i === 0 && j === 2) value = add(value, mul(c, d.q));
            else if (!i && !j) value = add(value, c);
            else return null;
        }
    }
    if (!cross?.sign()) return null;
    const delta = expd(add(mul(num(d.k.mul(d.m).mul(2)), value), mul(num(cross), d.y)));
    const coeffs = delta && collectTerms(delta, x);
    if (!coeffs) return null;
    for (const term of coeffs.values()) {
        const p = Poly.fromNode(term, a);
        if (!p) return null;
        if (!p.isZero()) return false;
    }
    return true;
}

function confirm(row, state, keys, code, key, params) {
    const pending = state.dualPending;
    const before = pending.size;
    for (const k of keys) {
        state.dualKnown.add(k);
        pending.delete(k);
    }
    if (before) {
        row.signReview = pending.values().next().value ?? null;
        if (!pending.size) code = 'verified';
    }
    return pass(row, code, key, params);
}

function square(row, state, graph, x, line, second) {
    const d = graph.radical.dual;
    const needed = { domain: show(x, graph.domain), first: texB(rel('>=', d.sign1, N0)) };
    if (second) needed.second = texB(rel('>=', d.sign2, N0));
    const before = state.dualPending.size;
    for (const [k, expected] of Object.entries(needed)) {
        if (state.dualKnown.has(k) || state.dualPending.has(k)) continue;
        state.dualPending.set(k, { line, hint: msg('solve.parameter.dualMissing', { expected }) });
    }
    if (state.dualPending.size > before) {
        row.signReview = state.dualPending.values().next().value;
        return verdict(row, 'conditional', 'squared', 'dualWarning', { expected: needed[[...state.dualPending.keys()].at(-1)] });
    }
    const guarded = Object.keys(needed).every((k) => state.dualKnown.has(k));
    return pass(row, second ? 'dual-second' : 'dual-first', guarded ? 'dualSafe' : 'candidates');
}

// In a numerical case the twice-squared polynomial can have extra roots
// from either sign choice or from a pair of negative radicands.
function local(item, graph, state, x, a, at, lang) {
    const d = graph.radical.dual;
    const row = workLine(item.value, { v: x, lang, afterRelation: true, names: { [a]: at } });
    if (!row.set) return null;
    const sub = (n) => substitute(n, { [a]: at });
    const all = solutions(sub(d.twice), x);
    if (!all) return null;
    let expected = all;
    for (const filter of [graph.domain, nonnegative(sub(d.sign1), x), nonnegative(sub(d.sign2), x)]) {
        if (!filter || !comparable(expected, filter)) return null;
        expected = expected.intersect(filter);
    }
    if (!comparable(row.set, expected)) return unknown(row);
    const params = { expected: show(x, expected) };
    if (same(row.set, expected)) return confirm(row, state, ['domain', 'first', 'second'], 'parameter-equation', 'filtered', params);
    if (
        row.node?.type === 'rel' &&
        row.node.op === '=' &&
        polynomial(row.node) &&
        same(row.set, all) &&
        row.node.lhs.type !== 'sym' &&
        row.node.rhs.type !== 'sym'
    )
        return square(row, state, graph, x, item.line, true);
    return fail(row, 'parameter-roots', 'dualRoots', params, { lost: expected.minus(row.set), added: row.set.minus(expected) });
}

// For complementary linear radicands, the two nonnegative magnitudes
// trace a quarter circle. Check calculations in the student's own letters.
function namedTerms(item, graph, x, a, lang, state, hasX) {
    const d = graph.radical.dual;
    const raw = item.value.trim().replace(new RegExp('^(?:' + wordsPattern('let') + ')\\s+', 'i'), '');
    const name = /^([a-z])\s*=(?!=)/.exec(raw)?.[1];
    const aliases = state.aliases ?? {};
    const defining = hasX && name && name !== a && name !== x && !isConst(sym(name)) && !Object.hasOwn(aliases, name);
    if (!defining && !Object.keys(aliases).some((v) => has(raw, v))) return null;
    const node = parse(raw, { lang });
    const row = { node, formula: texB(node) };
    const params = { left: texB(d.terms[0]), right: texB(d.terms[1]), sum: texB(d.sum) };
    if (defining) {
        const chain = node.type === 'chain' && node.ops.length === 2 && node.ops[0] === '=';
        const value = chain ? node.items[1] : node.rhs;
        if (!value || freeVars(value).some((v) => v !== x)) return unknown(row);
        if (chain && !signTest(rel(node.ops[1], sym(name), node.items[2]), sym(name), name, a)) return fail(row, 'wrong-dual-range', 'changeSign', { t: name });
        const [t, u] = ['t', 'u', 'v'].filter((v) => v !== x);
        const lifted = liftPair(value, x, d, t, u);
        if (!lifted || !polynomial(lifted)) return unknown(row);
        const index = d.terms.findIndex((root) => exactZero(add(lifted, neg(liftPair(root, x, d, t, u)))) === true);
        if (index < 0 || Object.values(aliases).includes(index)) return fail(row, 'wrong-dual-name', 'dualNames', params);
        state.aliases = { ...aliases, [name]: index };
        return pass(row, 'dual-name', 'dualNamed', { t: name, root: texB(d.terms[index]) });
    }
    if (node.type !== 'rel' || !polynomial(node) || freeVars(node).some((v) => v !== x && v !== a && !Object.hasOwn(aliases, v))) return unknown(row);
    if (node.op !== '=') {
        const t = Object.keys(aliases).find((v) => containsVar(node, v));
        if (!t) return unknown(row);
        return signTest(node, sym(t), t, a)
            ? pass(row, 'dual-range', 'dualNamed', { t, root: texB(d.terms[aliases[t]]) })
            : fail(row, 'wrong-dual-range', 'changeSign', { t });
    }
    const roots = Object.fromEntries(Object.entries(aliases).map(([v, i]) => [v, d.terms[i]]));
    const expr = substitute(difference(node), roots);
    const parts = collectTerms(expr, a);
    if (!parts) return unknown(row);
    if (parts.has(2)) {
        const match = firstSquare(expr, x, a, d);
        if (match === null) return unknown(row);
        return match ? square(row, state, graph, x, item.line, false) : fail(row, 'wrong-first-square', 'wrongFirst', { expected: texB(d.once) });
    }
    const dependent = parts.has(1);
    if ([...parts.keys()].some((i) => i > 1) || (dependent && !numValue(parts.get(1))?.sign())) return unknown(row);
    const check = rootPairIdentity(substitute(expr, { [a]: graph.expr }), x, d);
    if (check === null) return unknown(row);
    if (!check) return fail(row, 'wrong-dual-relation', 'dualRelation', { ...params, level: texB(d.sign1) });
    const keys = dependent && Object.keys(aliases).length === 2 ? ['first'] : [];
    return confirm(row, state, keys, 'dual-relation', 'dualRelation', { ...params, level: texB(d.sign1) });
}

export function rootPairStep(item, p, query, lang, state, scope, hasX, target, last) {
    const { value, header, line } = item;
    const raw = typeof value === 'string' ? value.trim() : '';
    if (header || state.branch || /^(?:[fg]\s*['′’]?|max|min)\s*\(/.test(raw)) return null;
    const { v: x, param: a } = query;
    const graph = p.graph,
        d = graph.radical.dual;
    const known = (state.dualKnown ??= new Set());
    const pending = (state.dualPending ??= new Map());
    if (graph.domain.isAll()) known.add('domain');
    if (d.terms && raw && !scope.isFinite()) {
        const step = namedTerms(item, graph, x, a, lang, state, hasX);
        if (step) return step;
    }
    const guards = {};
    for (const [k, n] of [
        ['first', d.sign1],
        ['second', d.sign2],
    ]) {
        if (containsVar(n, x)) continue;
        const set = nonnegative(n, a);
        if (!set || !comparable(scope, set)) continue;
        if (scope.minus(set).isEmpty()) known.add(k);
        guards[k] = set;
    }
    if (!hasX) {
        if (!Object.keys(guards).length || /^[ABCDSP]\s*=/.test(raw)) return null;
        const row = workLine(value, { v: a, lang, afterRelation: true, names: state.names });
        if (!row.set || row.kind || !comparable(row.set, target)) return null;
        const matches = (set) => set && comparable(row.set, set) && same(row.set, set);
        const keys = Object.keys(guards).filter((k) => matches(guards[k]));
        if (guards.first && guards.second && matches(guards.first.intersect(guards.second))) keys.push('first', 'second');
        if (!keys.length) return null;
        const answer = last && (matches(target) || !pending.size);
        if (answer && !pending.size) return null;
        const result = confirm(row, state, keys, 'dual-sign', 'dualSign');
        if (answer) {
            // Let the ordinary parameter checker mark a complete final answer.
            state.finalReview = row.signReview;
            return null;
        }
        return result;
    }
    const hasA = typeof value === 'string' ? has(raw, a) : containsVar(value, a);
    if (state.expected && !hasA) return null;
    const at = scope.isFinite() && scope.parts.length === 1 && scope.pointList[0].node;
    if (!hasA) {
        const row = workLine(value, { v: x, lang, afterRelation: true });
        if (row.set && comparable(row.set, graph.domain) && (!at || row.node?.op !== '=')) {
            if (same(row.set, graph.domain)) return confirm(row, state, ['domain'], 'graph-domain', 'domainSet');
            const parts = ['left', 'right'].filter((k) => comparable(row.set, d[k]) && same(row.set, d[k]));
            if (parts.length) {
                if (['left', 'right'].every((k) => parts.includes(k) || known.has(k))) parts.push('domain');
                return confirm(row, state, parts, 'dual-domain', 'dualPart', { expected: show(x, graph.domain) });
            }
        }
        return at ? local(item, graph, state, x, a, at, lang) : null;
    }
    const node = typeof value === 'string' ? parse(raw, { lang }) : value;
    if (node.type !== 'rel' || freeVars(node).some((v) => v !== x && v !== a)) return null;
    const row = { node, formula: texB(node) };
    if (node.op !== '=') {
        const keys = ['first', 'second'].filter((k) => signTest(node, k === 'first' ? d.sign1 : d.sign2, x, a) === true);
        if (keys.length) return confirm(row, state, keys, 'dual-sign', 'dualSign');
        if (!polynomial(node)) return unknown(row);
        return fail(row, 'wrong-dual-sign', 'dualSigns', { first: texB(rel('>=', d.sign1, N0)), second: texB(rel('>=', d.sign2, N0)) });
    }
    const expr = difference(node);
    if (!polynomial(expr)) {
        const ok = firstSquare(expr, x, a, d);
        if (ok === null) return null;
        if (!ok) return fail(row, 'wrong-first-square', 'wrongFirst', { expected: texB(d.once) });
        return square(row, state, graph, x, line, false);
    }
    const match = multiple(expr, difference(d.twice), x, a);
    if (match === null) return unknown(row);
    if (!match) return at ? local(item, graph, state, x, a, at, lang) : fail(row, 'wrong-second-square', 'wrongSquare', { expected: texB(d.twice) });
    state.names = namesFor(node, x, false);
    return square(row, state, graph, x, line, true);
}
