// solve/radicalwork — check a nonnegative substitution or a guarded square in a parameter problem.

import { add, containsVar, div, isConst, mul, neg, nodeKey, nodeSome, num, numValue, rel, substitute, sym } from '../core/ast.js';
import { collectTerms } from '../core/expand.js';
import { parse } from '../core/parse.js';
import { Poly } from '../core/poly.js';
import { eachLanguage, msg, wordsPattern } from '../i18n/index.js';
import { workLine } from './branches.js';
import { N0, exactZero, expd, simpOr, tex, texB } from './common.js';
import { graphProfile } from './graphprofile.js';
import { graphStep } from './graphwork.js';
import { IntervalSet, intervalTex } from './intervals.js';
import { comparable, solutions } from './student.js';

const nonnegative = IntervalSet.above(0, true);
const verdict = (row, kind, code, key, params, extra) => ({ row, result: { kind, code, feedback: msg(`solve.parameter.${key}`, params), ...extra } });
const pass = (row, code, key, params) => verdict(row, 'correct', code, key, params);
const fail = (row, code, key, params, extra) => verdict(row, 'incorrect', code, key, params, extra);
const unknown = (row) => verdict(row, 'unsupported', 'radical-work', 'radicalUnknown');
const difference = (n) => add(n.lhs, neg(n.rhs));
const show = (v, set) => (l) => v + ' \\in ' + intervalTex(set, l);
const same = (a, b) => a.minus(b).isEmpty() && b.minus(a).isEmpty();
const has = (raw, v) => v && raw.replace(/\\?(?:infty|infinity|inf|in|cup|emptyset|varnothing|mathbb|sqrt|root|and|or|abs)/g, '').includes(v);
const polynomial = (n) =>
    !nodeSome(
        n,
        (t) =>
            t.type === 'fn' || (t.type === 'div' && !numValue(t.den)?.sign()) || (t.type === 'pow' && (!numValue(t.exp)?.isInt() || numValue(t.exp).isNeg())),
    );

// Match the polynomial identity coefficient by coefficient. A nonconstant
// multiplier might vanish on a whole parameter case.
function multiple(left, right, x, a, positive = false) {
    if (!polynomial(left) || !polynomial(right)) return null;
    const lhs = collectTerms(left, x),
        rhs = collectTerms(right, x);
    if (!lhs || !rhs) return null;
    if (lhs.size !== rhs.size) return false;
    let factor;
    for (const [degree, part] of rhs) {
        if (!lhs.has(degree)) return false;
        const p = Poly.fromNode(lhs.get(degree), a),
            q = Poly.fromNode(part, a);
        if (!p || !q || q.isZero()) return null;
        factor ??= p.lead.div(q.lead);
        if (!factor.sign() || (positive && factor.isNeg()) || !p.equals(q.scale(factor))) return false;
    }
    return true;
}

function signTest(n, expr, x, a) {
    if (n.type !== 'rel' || !['>=', '<='].includes(n.op)) return false;
    return multiple(n.op === '>=' ? difference(n) : neg(difference(n)), expr, x, a, true);
}

// A, B, C and D refer to the student's last polynomial, including its
// scale. S and P are used for the sum and product of two substitution roots.
function namesFor(node, x, substitution) {
    const terms = collectTerms(node, x);
    if (!terms || [...terms.keys()].some((i) => i < 0 || i > 2)) return {};
    const [A, B, C] = [2, 1, 0].map((i) => terms.get(i) ?? N0);
    if (!numValue(A)?.sign()) return { B, C };
    const D = expd(add(mul(B, B), neg(mul(num(4), A, C))));
    const names = { A, B, C, D };
    if (substitution) Object.assign(names, { S: simpOr(div(neg(B), A)), P: simpOr(div(C, A)) });
    return names;
}

function rangeCheck(row, t, range) {
    if (!row.set || !comparable(row.set, range)) return unknown(row);
    if (same(range, nonnegative))
        return same(row.set, range) ? pass(row, 'radical-range', 'range', { t }) : fail(row, 'wrong-radical-range', 'changeSign', { t });
    const expected = show(t, range);
    return same(row.set, range)
        ? pass(row, 'radical-range', 'pairRange', { expected })
        : fail(row, 'wrong-radical-range', 'wrongPairRange', { expected }, { lost: range.minus(row.set), added: row.set.minus(range) });
}

function define(row, node, graph, x, a, state) {
    const { change, root, rhs, guard } = graph.radical;
    const [first, ...guards] =
        node.type === 'list'
            ? node.items
            : node.type === 'chain' && node.ops.length === 2
              ? [rel(node.ops[0], node.items[0], node.items[1]), rel(node.ops[1], node.items[0], node.items[2])]
              : [node];
    const t = first.lhs?.name;
    if (!change || first.op !== '=' || first.lhs.type !== 'sym' || !t || t === a || t === x || isConst(first.lhs)) return unknown(row);
    if (guard) {
        // The square root equals H on the original equation. Its domain
        // varies with a, so do not project it onto the x axis here.
        if (nodeKey(first.rhs) !== nodeKey(root) && !(polynomial(first.rhs) && exactZero(add(first.rhs, neg(rhs))) === true))
            return fail(row, 'wrong-radical-substitution', 'wrongChange', { t, root: texB(rhs) });
    } else {
        const { domain } = workLine(first.rhs, { v: x });
        if (!domain || !comparable(graph.domain, domain)) return unknown(row);
        if (!graph.domain.minus(domain).isEmpty() || exactZero(add(first.rhs, neg(root))) !== true)
            return fail(row, 'wrong-radical-substitution', 'wrongChange', { t, root: texB(root) });
    }
    if (guards.some((g) => signTest(g, sym(t), t, a) !== true)) return fail(row, 'wrong-radical-range', 'changeSign', { t });
    const rename = (n) => substitute(n, { [change.name]: sym(t) });
    const pair = change.pair;
    const range = pair?.range ?? nonnegative;
    const back = pair ? rename(pair.back) : rel('=', sym(x), rename(change.inverse));
    const equation = rel('=', rename(change.formula), sym(a));
    const aux = graphProfile(equation, t, a);
    if (!aux) return unknown(row);
    aux.graph.domain = range;
    for (const key of Object.keys(aux.graph.signs)) aux.graph.signs[key] = aux.graph.signs[key].intersect(range);
    const representsSide = guard && polynomial(first.rhs);
    state.change = { t, back, pair, range, equation, aux, representsSide, state: { scope: IntervalSet.all() } };
    state.names = namesFor(equation, t, true);
    state.inT = true;
    if (representsSide && guards.length) {
        if (state.pending) return checkedGuard(row, state, rhs);
        state.guarded = true;
    }
    return pair
        ? pass(row, 'radical-substitution', 'pairChange', { t, x, expected: show(t, range), back: texB(back) })
        : pass(row, 'radical-substitution', 'change', { t, x });
}

function checkedGuard(row, state, rhs) {
    const code = state.pending ? 'verified' : 'radical-guard';
    state.guarded = true;
    state.pending = false;
    return pass(row, code, 'guarded', { rhs: texB(rhs) });
}

function candidates(row, state, rhs, added) {
    if (state.guarded || state.pending) return pass(row, 'radical-polynomial', state.guarded ? 'safeSquare' : 'candidates');
    state.pending = true;
    row.pendingHint = msg('solve.parameter.checkSign', { rhs: texB(rhs) });
    return verdict(row, 'conditional', 'squared', 'squareWarning', { rhs: texB(rhs) }, added ? { added } : undefined);
}

// At a single parameter compare the actual roots, the squared candidates
// and their sign filter. The candidate set can be refined on later lines.
function local(value, v, a, at, lang, r, state, change) {
    const row = workLine(value, { v, lang, afterRelation: true, names: { [a]: at } });
    if (row.kind) return { row, result: row };
    if (!row.set) return unknown(row);
    const sub = (n) => substitute(n, { [a]: at });
    const rhs = change ? sym(v) : sub(r.rhs);
    const all = solutions(sub(change?.equation ?? r.squared), v);
    const keep = change?.range ?? solutions(rel('>=', rhs, N0), v);
    if (!all || !keep || !comparable(all, keep) || !comparable(all, row.set) || !comparable(keep, row.set)) return unknown(row);
    let expected = all.intersect(keep);
    if (state.remaining && !change) {
        if (!comparable(expected, state.scope)) return unknown(row);
        expected = expected.intersect(state.scope);
    }
    if (row.node?.type === 'rel' && ['>=', '<='].includes(row.node.op)) {
        if (same(row.set, keep)) {
            if (change) return rangeCheck(row, v, keep);
            return checkedGuard(row, state, rhs);
        }
        const domain = !change && (r.guard ? solutions(rel('>=', sub(r.radicand), N0), v) : r.inside.union(r.ends));
        if (domain && comparable(row.set, domain) && same(row.set, domain)) return pass(row, 'graph-domain', 'domainSet');
    }
    if (same(row.set, expected)) {
        const code = state.pending ? 'verified' : 'parameter-equation';
        state.pending = false;
        return pass(row, code, 'filtered', { expected: show(v, expected) });
    }
    const lost = expected.minus(row.set),
        added = row.set.minus(expected);
    if (same(row.set, all)) {
        if (!change && !state.guarded) return candidates(row, state, rhs, added);
        if (row.node?.type === 'rel' && row.node.op === '=' && row.node.lhs.type !== 'sym' && row.node.rhs.type !== 'sym')
            return change ? pass(row, 'radical-change', 'changedVariable', { t: v }) : pass(row, 'radical-polynomial', 'safeSquare');
    }
    if (change?.pair) return fail(row, 'radical-roots', 'wrongPairRoots', { expected: show(v, expected), range: show(v, keep) }, { lost, added });
    return fail(row, 'radical-roots', 'wrongFiltered', { expected: show(v, expected), rhs: texB(rhs) }, { lost, added });
}

// Dividing by Q(x) is legitimate on the remaining branch only after
// saving every root shared by all parameter values.
function divideStep(eq, row, graph, x, a, state) {
    const other = graphProfile(eq, x, a)?.graph;
    if (!other || other.radical || !other.joins.isEmpty()) return null;
    if (exactZero(add(other.expr, neg(graph.expr))) !== true) return null;
    const {
        fixed,
        domain,
        radical: { guard },
    } = graph;
    const remaining = other.domain.intersect(guard).minus(fixed);
    const retained = other.fixed.intersect(guard);
    if (!comparable(remaining, domain) || !comparable(retained, fixed)) return unknown(row);
    if (!same(remaining, domain) || !retained.minus(fixed).isEmpty()) return fail(row, 'graph-rewrite', 'graphRewrite');
    if (!state.savedFixed && !same(retained, fixed)) {
        const lost = fixed.minus(retained);
        return fail(row, 'lost-fixed-root', 'lostFixed', { where: show(x, lost), a }, { lost });
    }
    state.names = namesFor(eq, x, false);
    return candidates(row, state, graph.radical.rhs);
}

function reduction(node, row, graph, x, a, state) {
    const r = graph.radical;
    const items = node.type === 'list' ? node.items : [node];
    const equations = items.filter((n) => n.type === 'rel' && n.op === '=');
    if (equations.length > 1) return unknown(row);
    const eq = equations[0];
    let guarded = false;
    for (const n of items) {
        if (n === eq) continue;
        if (!['>=', '<=', '>', '<'].includes(n.op)) return unknown(row);
        const match = signTest(n, r.rhs, x, a);
        if (match === null) return unknown(row);
        if (!match) {
            if (signTest(n, r.radicand, x, a) === true) continue;
            if (r.guard && polynomial(n) && !containsVar(n, a)) return fail(row, 'wrong-radical-guard', 'wrongGuard', { rhs: texB(r.rhs) });
            if (r.guard) return fail(row, 'wrong-radicand', 'wrongRadicand', { radicand: texB(r.radicand) });
            return fail(row, 'wrong-radical-guard', 'wrongGuard', { rhs: texB(r.rhs) });
        }
        guarded = true;
    }
    if (eq) {
        const match = multiple(difference(eq), difference(r.squared), x, a);
        if (match !== true && r.guard && !r.skip.isEmpty() && !guarded) {
            const division = divideStep(eq, row, graph, x, a, state);
            if (division) return division;
        }
        if (match === null) return unknown(row);
        if (!match) return fail(row, 'wrong-square', 'wrongSquare', { expected: texB(r.squared) });
        state.names = namesFor(eq, x, r.guard && same(r.guard, nonnegative));
        state.inT = false;
    }
    if (guarded) return checkedGuard(row, state, r.rhs);
    if (!eq) return pass(row, 'graph-domain', r.guard ? 'innerDomain' : 'domainSet');
    return candidates(row, state, r.rhs);
}

// A fixed root can be written on its own line or investigated in an
// indented case. Check the identity there before accepting cancellation.
function fixedCase(item, graph, x, a, lang, state) {
    const {
        fixed,
        domain,
        radical: { guard, rhs },
    } = graph;
    const row = workLine(item.value, { v: x, lang, afterRelation: true });
    if (row.kind) return { row, result: row };
    if (!row.set || !comparable(row.set, fixed)) return unknown(row);
    if (!item.children.length) return { row, result: { kind: 'invalid', code: 'indent', feedback: msg('solve.student.indent') } };
    if (fixed.parts.length === 1 && same(row.set, fixed)) {
        state.savedFixed = true;
        return { ...pass(row, 'case-start', 'case', { where: show(x, fixed) }), branch: { fixedRoot: fixed, scope: fixed } };
    }
    if (!state.savedFixed || domain.isEmpty() || !comparable(row.set, domain)) return null;
    const exactDomain = same(row.set, domain);
    if (!exactDomain && !(state.guarded && same(row.set.intersect(guard), domain))) return null;
    const step = exactDomain && state.pending ? checkedGuard(row, state, rhs) : pass(row, 'case-start', 'case', { where: show(x, domain) });
    return { ...step, branch: { scope: domain, guarded: true, savedFixed: true, remaining: fixed.parts.length } };
}

export function radicalStep(item, p, query, lang, state, scope, hasX) {
    const r = p.graph.radical;
    const { v: x, param: a } = query;
    const { value, header } = item;
    if (state.branch || typeof value !== 'string') return null;
    const raw = value.trim();
    const singleton = scope.isFinite() && scope.parts.length === 1;
    const at = singleton ? scope.pointList[0].node : null;
    const change = state.change,
        t = change?.t;
    const hasT = has(raw, t);
    const hasA = has(raw, a);
    if (state.fixedRoot) {
        if (header) return unknown({});
        const row = workLine(value, { v: a, lang, afterRelation: true, names: { [x]: state.fixedRoot.pointList[0].node } });
        if (row.kind) return { row, result: row };
        if (!row.set) return unknown(row);
        const params = { where: show(x, state.fixedRoot), a };
        return row.set.isAll()
            ? pass(row, 'radical-fixed', 'savedFixed', params)
            : fail(row, 'wrong-fixed-root', 'wrongFixed', params, { lost: row.set.complement() });
    }
    if (state.preimage) {
        if (header) return unknown({});
        const { selected, roots } = state.preimage;
        const row = workLine(value, { v: x, lang, afterRelation: true, names: { [a]: at, [t]: selected.pointList[0].node } });
        if (row.kind) return { row, result: row };
        if (!row.set || !comparable(row.set, roots)) return unknown(row);
        const params = { expected: show(x, roots), where: show(t, selected) };
        return same(row.set, roots)
            ? pass(row, 'radical-preimage', 'preimage', params)
            : fail(row, 'wrong-preimage', 'wrongPreimage', params, { lost: roots.minus(row.set), added: row.set.minus(roots) });
    }
    if (header) {
        if (r.guard && !p.graph.fixed.isEmpty() && !singleton && hasX && !hasA && !hasT && !state.remaining) return fixedCase(item, p.graph, x, a, lang, state);
        if (!hasT || !singleton || hasX) return null;
        const row = workLine(value, { v: t, lang, afterRelation: true, names: { [a]: at } });
        if (row.kind) return { row, result: row };
        if (!item.children.length) return { row, result: { kind: 'invalid', code: 'indent', feedback: msg('solve.student.indent') } };
        const selected = row.set;
        if (!selected?.isFinite() || selected.parts.length !== 1) return unknown(row);
        const all = solutions(substitute(change.equation, { [a]: at }), t);
        if (!all || !comparable(all, change.range)) return unknown(row);
        const possible = all.intersect(change.range);
        if (!comparable(possible, selected)) return unknown(row);
        if (!selected.minus(possible).isEmpty())
            return fail(row, 'wrong-substitution-case', 'wrongSubCase', { expected: show(t, possible) }, { added: selected });
        const roots = solutions(substitute(change.back, { [t]: selected.pointList[0].node }), x);
        if (!roots?.isFinite() || roots.isEmpty()) return unknown(row);
        return {
            ...pass(row, 'case-start', 'case', { where: show(t, selected) }),
            branch: { change, preimage: { selected, possible, roots }, scope: IntervalSet.all() },
        };
    }
    const formula = /^(?:[fg]\s*['′’]?|max|min)\s*\(/.test(raw);
    if (formula) {
        const argument = /\(\s*([a-z])\s*\)/.exec(raw)?.[1];
        if (argument === x) state.inT = false;
        if (argument === t) state.inT = true;
        if (!change || !state.inT) return null;
        return graphStep(item, change.aux, { ...query, v: t }, lang, change.state, hasT, false);
    }
    const name = /^([a-z])\s*=(?!=)/.exec(raw.replace(new RegExp('^(?:' + wordsPattern('let') + ')\\s+', 'i'), ''))?.[1];
    const joined = raw.replace(new RegExp('\\s+(?:' + wordsPattern('and') + ')\\s+|∧', 'gi'), ';');
    if (name && name !== a && name !== x && name !== t && hasX) {
        const source = joined.slice(joined.indexOf('='));
        const node = parse(name + source, { lang });
        return define({ node, formula: texB(node) }, node, p.graph, x, a, state);
    }
    if (hasT && !hasX) {
        if (!hasA && change.state.expected) return graphStep(item, change.aux, { ...query, v: t }, lang, change.state, true, false);
        if (singleton && !hasA) return local(value, t, a, at, lang, r, state, change);
        if (!hasA) {
            const row = workLine(value, { v: t, lang, afterRelation: true });
            if (row.kind) return { row, result: row };
            const result = rangeCheck(row, t, change.range);
            if (change.representsSide && result.result.kind === 'correct') {
                if (state.pending) return checkedGuard(row, state, r.rhs);
                state.guarded = true;
            }
            return result;
        }
    }
    if (!hasX && !hasT) return null;
    if (singleton && !hasT && !state.expected) return local(value, x, a, at, lang, r, state);
    if (!hasT && !hasA) {
        if (!r.guard || state.expected) return null;
        const row = workLine(value, { v: x, lang, afterRelation: true });
        if (row.kind) return { row, result: row };
        if (!row.set || !comparable(row.set, r.guard)) return unknown(row);
        if (same(row.set, r.guard)) return checkedGuard(row, state, r.rhs);
        const { fixed, domain } = p.graph;
        if (!fixed.isEmpty() && comparable(row.set, fixed) && same(row.set, fixed)) {
            state.savedFixed = true;
            return pass(row, 'radical-fixed', 'savedFixed', { where: show(x, fixed), a });
        }
        if (state.savedFixed && comparable(row.set, domain)) {
            if (same(row.set, domain) && !fixed.isEmpty()) return checkedGuard(row, state, r.rhs);
            if (state.guarded && same(row.set.intersect(r.guard), domain)) return pass(row, 'graph-domain', 'domainSet');
        }
        return fail(row, 'wrong-radical-guard', 'wrongGuard', { rhs: texB(r.rhs) }, { lost: r.guard.minus(row.set), added: row.set.minus(r.guard) });
    }
    if (r.guard && !hasT && !singleton) {
        const parts = raw.split(new RegExp('\\s+(?:' + wordsPattern('or') + ')\\s+|∨', 'i'));
        if (parts.length > 1) {
            if (parts.length > 16) return unknown({});
            const nodes = parts.map((s) => parse(s, { lang }));
            if (!nodes.every((n) => n.type === 'rel' && n.op === '=' && n.lhs.type === 'sym' && n.lhs.name === x && !containsVar(n.rhs, x))) return unknown({});
            const row = { formula: eachLanguage((l) => nodes.map((n) => tex(n, l)).join('\\quad\\text{' + msg('solve.student.or').in(l) + '}\\quad ')) };
            const match = multiple(mul(...nodes.map(difference)), difference(r.squared), x, a);
            if (match === null) return unknown(row);
            if (!match) return fail(row, 'wrong-square', 'wrongSquare', { expected: texB(r.squared) });
            state.savedFixed = true;
            if (state.guarded) return pass(row, 'radical-factors', 'candidateList', { rhs: texB(r.rhs) });
            return candidates(row, state, r.rhs);
        }
    }
    const node = parse(joined, { lang });
    const row = { node, formula: texB(node) };
    if (hasT) {
        if (node.type !== 'rel' || node.op !== '=' || !polynomial(node)) return unknown(row);
        const mixed = change.pair && hasX && hasA;
        const transformed = change.pair ? difference(node) : substitute(difference(node), { [x]: change.back.rhs });
        const ok = mixed
            ? multiple(substitute(transformed, { [t]: r.rhs }), difference(r.squared), x, a)
            : hasA
              ? multiple(transformed, difference(change.equation), t, a)
              : multiple(difference(node), difference(change.back), x, t);
        if (ok === null) return unknown(row);
        if (!ok) return fail(row, 'wrong-radical-change', 'wrongChanged', { expected: texB(hasA ? change.equation : change.back) });
        if (hasA && !mixed) state.names = namesFor(rel('=', transformed, N0), t, true);
        state.inT = true;
        // Naming H(x) alone does not rule out H(x)<0 after squaring.
        // Naming the square root itself already imposes t>=0.
        if (hasA && change.representsSide && !state.guarded) return candidates(row, state, r.rhs);
        if (change.pair) return pass(row, 'radical-change', 'pairRange', { expected: show(t, change.range) });
        return pass(row, 'radical-change', 'changedVariable', { t });
    }
    if (nodeSome(node, (n) => n.type === 'fn' || (n.type === 'pow' && !numValue(n.exp)?.isInt()))) return null;
    return reduction(node, row, p.graph, x, a, state);
}
