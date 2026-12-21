// solve/radicalwork — check a nonnegative substitution or a guarded square in a parameter problem.

import { add, div, isConst, mul, neg, nodeSome, num, numValue, rel, substitute, sym } from '../core/ast.js';
import { collectTerms } from '../core/expand.js';
import { parse } from '../core/parse.js';
import { Poly } from '../core/poly.js';
import { msg, wordsPattern } from '../i18n/index.js';
import { workLine } from './branches.js';
import { N0, exactZero, expd, simpOr, texB } from './common.js';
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

function define(row, node, graph, x, a, state) {
    const { change, root } = graph.radical;
    const [first, ...guards] =
        node.type === 'list'
            ? node.items
            : node.type === 'chain' && node.ops.length === 2
              ? [rel(node.ops[0], node.items[0], node.items[1]), rel(node.ops[1], node.items[0], node.items[2])]
              : [node];
    const t = first.lhs?.name;
    if (!change || first.op !== '=' || first.lhs.type !== 'sym' || !t || t === a || t === x || isConst(first.lhs)) return unknown(row);
    const { domain } = workLine(first.rhs, { v: x });
    if (!domain || !comparable(graph.domain, domain)) return unknown(row);
    if (!graph.domain.minus(domain).isEmpty() || exactZero(add(first.rhs, neg(root))) !== true)
        return fail(row, 'wrong-radical-substitution', 'wrongChange', { t, root: texB(root) });
    if (guards.some((g) => signTest(g, sym(t), t, a) !== true)) return fail(row, 'wrong-radical-range', 'changeSign', { t });
    const rename = (n) => substitute(n, { [change.name]: sym(t) });
    const inverse = rename(change.inverse);
    const equation = rel('=', rename(change.formula), sym(a));
    const aux = graphProfile(equation, t, a);
    if (!aux) return unknown(row);
    aux.graph.domain = nonnegative;
    for (const key of Object.keys(aux.graph.signs)) aux.graph.signs[key] = aux.graph.signs[key].intersect(nonnegative);
    state.change = { t, inverse, equation, aux, state: { scope: IntervalSet.all() } };
    state.names = namesFor(equation, t, true);
    state.inT = true;
    return pass(row, 'radical-substitution', 'change', { t, x });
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
    const keep = solutions(rel('>=', rhs, N0), v);
    if (!all || !keep || !comparable(all, keep) || !comparable(all, row.set) || !comparable(keep, row.set)) return unknown(row);
    const expected = all.intersect(keep);
    if (row.node?.type === 'rel' && ['>=', '<='].includes(row.node.op)) {
        if (same(row.set, keep)) {
            if (change) return pass(row, 'radical-range', 'range', { t: v });
            return checkedGuard(row, state, rhs);
        }
        const domain = !change && r.inside.union(r.ends);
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
    return fail(row, 'radical-roots', 'wrongFiltered', { expected: show(v, expected), rhs: texB(rhs) }, { lost, added });
}

function reduction(node, row, r, x, a, state) {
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
            return fail(row, 'wrong-radical-guard', 'wrongGuard', { rhs: texB(r.rhs) });
        }
        guarded = true;
    }
    if (eq) {
        const match = multiple(difference(eq), difference(r.squared), x, a);
        if (match === null) return unknown(row);
        if (!match) return fail(row, 'wrong-square', 'wrongSquare', { expected: texB(r.squared) });
        state.names = namesFor(eq, x, false);
        state.inT = false;
    }
    if (guarded) return checkedGuard(row, state, r.rhs);
    if (!eq) return pass(row, 'graph-domain', 'domainSet');
    return candidates(row, state, r.rhs);
}

export function radicalStep(item, p, query, lang, state, scope, hasX) {
    const r = p.graph.radical;
    const { v: x, param: a } = query;
    const { value, header } = item;
    if (header || state.branch || typeof value !== 'string') return null;
    const raw = value.trim();
    const singleton = scope.isFinite() && scope.parts.length === 1;
    const at = singleton ? scope.pointList[0].node : null;
    const change = state.change,
        t = change?.t;
    const hasT = has(raw, t);
    const hasA = has(raw, a);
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
            if (!row.set || !comparable(row.set, nonnegative)) return unknown(row);
            return same(row.set, nonnegative) ? pass(row, 'radical-range', 'range', { t }) : fail(row, 'wrong-radical-range', 'changeSign', { t });
        }
    }
    if (!hasX && !hasT) return null;
    if (singleton && !hasT && !state.expected) return local(value, x, a, at, lang, r, state);
    if (!hasT && !hasA) return null;
    const node = parse(joined, { lang });
    const row = { node, formula: texB(node) };
    if (hasT) {
        if (node.type !== 'rel' || node.op !== '=' || !polynomial(node)) return unknown(row);
        const transformed = substitute(difference(node), { [x]: change.inverse });
        const ok = hasA ? multiple(transformed, difference(change.equation), t, a) : multiple(difference(node), add(sym(x), neg(change.inverse)), x, t);
        if (ok === null) return unknown(row);
        if (!ok) return fail(row, 'wrong-radical-change', 'wrongChanged', { expected: texB(hasA ? change.equation : rel('=', sym(x), change.inverse)) });
        if (hasA) state.names = namesFor(rel('=', transformed, N0), t, true);
        state.inT = true;
        return pass(row, 'radical-change', 'changedVariable', { t });
    }
    if (nodeSome(node, (n) => n.type === 'fn' || (n.type === 'pow' && !numValue(n.exp)?.isInt()))) return null;
    return reduction(node, row, r, x, a, state);
}
