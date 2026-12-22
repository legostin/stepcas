// solve/graphwork — check a function, its derivative, sign chart and heights in a parameter solution.

import { add, freeVars, neg, substitute } from '../core/ast.js';
import { parse } from '../core/parse.js';
import { eachLanguage, msg } from '../i18n/index.js';
import { exactZero, expd, simpOr, tex, texB } from './common.js';
import { intervalTex } from './intervals.js';
import { workLine } from './branches.js';
import { comparable } from './student.js';
import { ratParts } from './signs.js';
import { graphProfile } from './graphprofile.js';
import { radicalIdentity } from './radicalgraph.js';
import { radicalSign } from './surd.js';

const answer = (row, kind, code, key, params, details) => ({ row, result: { kind, code, feedback: msg(`solve.parameter.${key}`, params), ...details } });
const pass = (row, code, key, params) => answer(row, 'correct', code, key, params);
const fail = (row, code, key, params, details) => answer(row, 'incorrect', code, key, params, details);
const unknown = (row = {}) => answer(row, 'unsupported', 'graph-step', 'graphUnsupported');
const show = (x, set) => (l) => x + ' \\in ' + intervalTex(set, l);
const same = (l, r) => l.minus(r).isEmpty() && r.minus(l).isEmpty();
const functionLine = /^(f|g|max|min)\s*(['′’]?)\s*\((.+?)\)\s*(>=|<=|[=<>≤≥])\s*(.+)$/;

function identity(expr, expected, x, radical) {
    const difference = add(expr, neg(expected));
    if (exactZero(difference) === true) return true;
    const parts = ratParts(difference, x);
    return parts ? parts.N.isZero() : radical ? radicalIdentity(difference, x, radical) : null;
}

function definition(row, rhs, derivative, g, x, scope) {
    const region = scope.intersect(derivative ? (g.radical?.inside ?? g.domain.minus(g.corners)) : g.domain);
    if (!comparable(region, rhs.domain)) return unknown(row);
    const lost = region.minus(rhs.domain);
    if (!lost.isEmpty()) return fail(row, 'graph-domain', 'graphDomain', { where: show(x, lost) }, { lost });
    if (region.isEmpty()) return unknown(row);
    for (const t of g.joins.intersect(region).pointList) {
        const check = point(row, t.node, substitute(rhs.main, { [x]: t.node }), derivative, null, g, x, scope);
        if (check.result.kind !== 'correct') return check;
    }
    for (const p of g.patches) {
        const on = region.intersect(p.domain);
        if (on.isEmpty()) continue;
        const expected = derivative ? p.derivative : p.expr;
        if (on.isFinite()) {
            for (const t of on.pointList) {
                const check = point(row, t.node, substitute(rhs.main, { [x]: t.node }), derivative, null, g, x, scope);
                if (check.result.kind !== 'correct') return check;
            }
            continue;
        }
        let matches = identity(rhs.main, expected, x, g.radical);
        if (matches === null && !derivative) matches = identity(rhs.main, g.expr, x, g.radical);
        if (matches === null) return unknown(row);
        if (!matches)
            return fail(row, derivative ? 'wrong-derivative' : 'wrong-function', derivative ? 'wrongDerivative' : 'wrongFunction', {
                expected: texB(expected),
                where: show(x, on),
            });
    }
    return pass(row, derivative ? 'graph-derivative' : 'graph-function', derivative ? 'derivative' : 'function');
}

function point(row, t, rhs, derivative, extremum, g, x, scope) {
    if (freeVars(t).length || freeVars(rhs).length || radicalSign(t) === null) return unknown(row);
    const at = texB(t);
    if (!g.domain.contains(t) || !scope.contains(t)) return fail(row, 'graph-excluded', 'excludedPoint', { x, at });
    if (derivative && g.radical?.ends.contains(t)) return fail(row, 'graph-boundary', g.radical.guard ? 'restrictedEnd' : 'noBoundaryDerivative', { x, at });
    if (derivative && g.corners.contains(t)) return fail(row, 'graph-corner', 'noDerivative', { x, at });
    const point = g.points.find((p) => exactZero(add(p.at, neg(t))) === true);
    const patch = g.patches.find((p) => p.domain.contains(t)) ?? g.patches[g.joins.pointList.findIndex((e) => exactZero(add(e.node, neg(t))) === true)];
    if (!patch) return unknown(row);
    const sub = substitute(derivative ? patch.derivative : patch.expr, { [x]: t });
    const expected = expd(sub) ?? simpOr(sub);
    const correct = exactZero(add(rhs, neg(expected)));
    if (correct === null) return unknown(row);
    if (!correct) return fail(row, 'wrong-graph-value', 'wrongValue', { expected: texB(expected), x, at });
    if (extremum && point?.extremum !== extremum) return fail(row, 'wrong-extremum', 'wrongExtremum', { x, at });
    return pass(row, extremum ? 'graph-extremum' : 'graph-value', extremum ? 'extremum' : 'value');
}

function assertion(match, g, x, lang, state) {
    const [, name, prime, arg, op, raw] = match;
    const derivative = !!prime;
    const extremum = ['max', 'min'].includes(name) ? name : null;
    if (derivative && extremum) return unknown();
    const t = parse(arg, { lang });
    const variable = t.type === 'sym' && t.name === x;
    if (op === '=' && raw.includes('=')) {
        const parts = raw.split('=');
        if (parts.some((s) => !s.trim())) return unknown();
        let checked;
        const expressions = [];
        for (const [i, part] of parts.entries()) {
            if (i < parts.length - 1 && derivative && variable && part.trim() === '0') return unknown();
            checked = assertion([null, name, prime, arg, op, part.trim()], g, x, lang, state);
            if (checked.result.kind !== 'correct') return checked;
            expressions.push(parse(part, { lang }));
        }
        const label = extremum ? '\\' + extremum : name + (prime ? "'" : '');
        checked.row.formula = eachLanguage((l) => label + '(' + tex(t, l) + ') = ' + expressions.map((n) => tex(n, l)).join(' = '));
        return checked;
    }
    const rhs = workLine(raw, { v: x, lang });
    if (rhs.kind) {
        if (rhs.pos != null && match[0]) rhs.pos += match[0].length - raw.length;
        return { row: rhs, result: rhs };
    }
    if (!rhs.main || rhs.set || !rhs.domain || freeVars(rhs.main).some((v) => v !== x)) return unknown();
    const symbol = extremum ? '\\' + extremum : name + (prime ? "'" : '');
    const relation = { '>=': '\\ge ', '≤': '\\le ', '<=': '\\le ', '≥': '\\ge ' }[op] ?? op;
    const row = { formula: eachLanguage((l) => symbol + '(' + tex(t, l) + ') ' + relation + ' ' + tex(rhs.main, l)) };
    if (!state.formulaOnly && derivative && variable && /^[+−-]?0$/.test(raw)) {
        const { zero, positive, negative } = g.signs;
        state.expected = { '=': zero, '>': positive, '<': negative, '\\ge ': positive.union(zero), '\\le ': negative.union(zero) }[relation].intersect(
            state.scope,
        );
        return pass(row, 'graph-query', 'slopeQuery', { x });
    }
    if (op !== '=' || (variable && extremum)) return unknown(row);
    if (!variable) return point(row, t, rhs.main, derivative, extremum, g, x, state.scope);
    state.expected = derivative ? g.signs.zero.intersect(state.scope) : null;
    return definition(row, rhs, derivative, g, x, state.scope);
}

function transformed(node, g, x, a) {
    const row = { node, formula: texB(node) };
    const other = graphProfile(node, x, a)?.graph;
    if (!other || !comparable(g.domain, other.domain) || !comparable(g.fixed, other.fixed)) return unknown(row);
    if (!same(g.domain, other.domain) || !same(g.fixed, other.fixed)) return fail(row, 'graph-rewrite', 'graphRewrite');
    const ok = identity(g.expr, other.expr, x, g.radical);
    if (ok === null) return unknown(row);
    return ok ? pass(row, 'graph-function', 'function') : fail(row, 'graph-rewrite', 'graphRewrite');
}

// In a function study, f'=0 without a query is an actual formula claim.
export function functionAssertion(input, graph, v, lang, scope) {
    const match = functionLine.exec(input);
    return match && assertion(match, graph, v, lang, { scope, formulaOnly: true });
}

export function graphStep(item, profile, query, lang, state, hasX, singleton) {
    const { value, header } = item,
        { v: x, param: a } = query;
    const g = profile.graph;
    const raw = typeof value === 'string' ? value.trim() : '';
    const match = functionLine.exec(raw);
    if (match) {
        if (header) return unknown();
        const checked = assertion(match, g, x, lang, state);
        if (checked.result.pos != null) checked.result.pos += value.length - value.trimStart().length;
        return checked;
    }
    if (!hasX) return state.branch ? unknown() : null;
    if (singleton && !state.expected && !header && !state.branch) return null;
    if (
        !header &&
        !state.branch &&
        (typeof value === 'string'
            ? raw.replace(/\\?(?:infty|infinity|inf|in|cup|emptyset|varnothing|mathbb|sqrt|root|and|or|abs)/g, '').includes(a)
            : freeVars(value).includes(a))
    ) {
        return transformed(typeof value === 'string' ? parse(value, { lang }) : value, g, x, a);
    }
    const row = workLine(value, { v: x, lang, afterRelation: true });
    if (row.kind) return { row, result: row };
    if (!row.set || !comparable(row.set, state.scope)) return unknown(row);
    if (header) {
        const scope = row.set.intersect(state.scope);
        if (!item.children.length) return { row, result: { kind: 'invalid', code: 'indent', feedback: msg('solve.student.indent') } };
        if (scope.intersect(g.domain).isEmpty()) return fail(row, 'graph-empty-case', 'emptyX');
        return { ...pass(row, 'case-start', 'case', { where: show(x, scope) }), branch: { scope, branch: true } };
    }
    const expected = state.expected ?? g.domain.intersect(state.scope);
    if (!comparable(row.set, expected)) return unknown(row);
    const candidate = row.set.intersect(state.scope);
    const lost = expected.minus(candidate),
        added = candidate.minus(expected);
    const slope = !!state.expected;
    return lost.isEmpty() && added.isEmpty()
        ? pass(row, slope ? 'graph-sign' : 'graph-domain', slope ? 'slopeSet' : 'domainSet')
        : fail(
              row,
              slope ? 'wrong-derivative-set' : 'wrong-graph-domain',
              slope ? 'wrongSlope' : g.radical?.guard ? 'restrictedDomain' : g.radical?.dual ? 'dualDomain' : g.radical ? 'radicalDomain' : 'wrongDomain',
              { expected: show(x, expected) },
              { lost, added },
          );
}
