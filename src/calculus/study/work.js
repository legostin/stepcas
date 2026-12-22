// calculus/study/work — check each claim against the original graph, including work on a single branch.
import { nodeSize, freeVars, rel, nodeEquals } from '../../core/ast.js';
import { parse } from '../../core/parse.js';
import { toTex } from '../../core/print.js';
import { eachLanguage, msg, wordsPattern } from '../../i18n/index.js';
import { comparable, functionAssertion, IntervalSet, intervalTex, parseIntervalSet, workLine, selectArcs } from '../../solve/index.js';
import { checkExpr } from '../display.js';
import { compareFormula, formulaDomain } from '../derivative/index.js';
import { studyProfile } from './profile.js';

import { cycleOf } from './waves.js';
import { powerClaim, repeatClaim, periodClaim, limitClaim, horizontalClaim, analyticClaim, sameEndpoints } from './claims.js';

const tell = (key, params) => msg(`calculus.study.${key}`, params);
const result = (kind, key, extra = {}, params) => ({ kind, code: 'study-' + key, feedback: tell(key, params), ...extra });
const pass = (key) => result('correct', key);
const unknown = () => result('unsupported', 'unknown');
const invalid = () => result('invalid', 'notation');
const tex = (node, l) => toTex(node, { lang: l });
const words = (key) => new RegExp('^(?:' + wordsPattern(key) + ')$', 'i');
const labels = {
    domain: 'D(f)',
    slopeDomain: "D(f')",
    range: 'E(f)',
    increasing: '\\nearrow',
    decreasing: '\\searrow',
    constant: '\\rightarrow',
    zeros: 'f=0',
    stationary: "f'=0",
};
const named = [
    'domain',
    'range',
    'increasing',
    'decreasing',
    'constant',
    'maxima',
    'minima',
    'critical',
    'stationary',
    'inflections',
    'zeros',
    'poles',
    'jumps',
    'holes',
    'asymptote',
];

function nameOf(label, v) {
    const compact = label.replace(/\s+/g, '');
    if (compact === 'D(f)') return 'domain';
    if (compact === "D(f')") return 'slopeDomain';
    if (compact === 'E(f)') return 'range';
    if (compact === v + '_max') return 'maxima';
    if (compact === v + '_min') return 'minima';
    return named.find((k) => words(k).test(label));
}

function substitutionError(v, lost, added) {
    const format = (set) => (l) => (set.isFinite() && set.parts.length === 1 ? v + '=' + tex(set.pointList[0].node, l) : v + '\\in ' + intervalTex(set, l));
    const key = added.isEmpty() ? 'lostAfter' : lost.isEmpty() ? 'extraAfter' : 'wrongReduced';
    return result(
        'incorrect',
        key,
        { lost, added },
        {
            lost: format(lost),
            added: format(added),
        },
    );
}

function compareSet(ctx, row, key, expected, raw, label) {
    if (!expected) return unknown();
    const { lang, v, scope, known, branch } = ctx;
    if (branch && key === 'range') return unknown();
    if (ctx.p.period && key !== 'range') {
        if (!branch) {
            const verdict = repeatClaim(ctx, row, expected, raw);
            if (verdict.kind === 'correct') known.add(key);
            return verdict;
        }
        expected = selectArcs(cycleOf(expected, ctx.p.period), scope);
        if (!expected) return unknown();
    }
    const variable = key === 'range' ? 'y' : v;
    let got;
    try {
        got = parseIntervalSet(raw, lang, variable);
    } catch {
        const parsed = workLine(raw, { v: variable, lang, afterRelation: true });
        if (!parsed.set || parsed.kind) return parsed.kind === 'unsupported' ? unknown() : invalid();
        got = parsed.set;
        row.formula = parsed.formula;
    }
    row.set = got;
    row.formula ??= eachLanguage((l) => (label ?? labels[key] ?? '\\text{' + tell(key).in(l) + '}') + '\\colon ' + intervalTex(got, l));
    if (!comparable(got, scope)) return unknown();
    const exact = !comparable(got, expected);
    const same = exact && ctx.graph.analytic ? sameEndpoints(got, expected.intersect(scope)) : null;
    if (exact && same === null) return unknown();
    const target = expected.intersect(scope);
    const lost = target.minus(got),
        added = got.minus(target);
    if (exact ? !same : !lost.isEmpty() || !added.isEmpty()) {
        if (key === 'sign' && ctx.query?.substituted && !exact) return substitutionError(v, lost, added);
        const error =
            {
                range: 'wrongRange',
                domain: ctx.graph.analytic ? 'wrongGuard' : 'wrongDomain',
                slopeDomain: 'wrongSlopeDomain',
                increasing: 'wrongVariation',
                decreasing: 'wrongVariation',
                constant: 'wrongVariation',
                maxima: 'wrongExtrema',
                minima: 'wrongExtrema',
                inflections: 'wrongInflection',
                jumps: 'wrongJump',
                holes: ctx.p.jumps ? 'wrongHole' : 'wrongBreak',
                poles: ctx.graph.analytic ? 'wrongPole' : 'wrongBreak',
                critical: 'wrongCritical',
                stationary: 'wrongCritical',
                zeros: 'wrongZeros',
            }[key] ?? 'wrongSign';
        return result('incorrect', error, { lost, added }, { expected: (l) => intervalTex(target, l) });
    }
    if (!branch) known.add(key);
    return pass('setOK');
}

function equation(ctx, row, key, rhs) {
    const { p, v, lang } = ctx;
    if (ctx.branch) return unknown();
    const asym = key === 'asymptote';
    if (asym && p.horizontal) return horizontalClaim(ctx, row, rhs);
    const expected = asym ? p.asymptote : p.secondDerivative;
    if (!expected) return asym && !ctx.graph.radical && ctx.graph.joins.isEmpty() ? result('incorrect', 'wrongLine') : unknown();
    const domain = asym ? IntervalSet.all() : Object.values(p.secondSigns).reduce((a, b) => a.union(b));
    if (domain.isEmpty()) return unknown();
    const expr = parse(rhs, { lang });
    checkExpr(expr);
    if (freeVars(expr).some((x) => x !== v)) return invalid();
    row.formula = eachLanguage((l) => (asym ? 'y' : "f''(" + v + ')') + '=' + tex(expr, l));
    const proof = compareFormula({ expr: expected, domain }, expr, v);
    return proof.same === undefined ? unknown() : proof.same ? pass('formulaOK') : result('incorrect', asym ? 'wrongLine' : 'wrongSecond');
}

function signClaim(ctx, row, m) {
    const [, ticks, arg, op, raw] = m;
    if (arg && arg !== ctx.v) return invalid();
    const signs = [ctx.p.signs, ctx.p.derivativeSigns, ctx.p.secondSigns][ticks.length];
    if (!signs) return unknown();
    const set = { '=': signs.zero, '>': signs.positive, '<': signs.negative, '>=': signs.positive.union(signs.zero), '<=': signs.negative.union(signs.zero) }[
        op
    ];
    const label = 'f' + ticks + ({ '<=': '\\le ', '>=': '\\ge ' }[op] ?? op) + '0';
    if (raw) return compareSet(ctx, row, 'sign', set, raw, label);
    ctx.query = { set, label, domain: Object.values(signs).reduce((a, b) => a.union(b)) };
    row.formula = label;
    return pass('query');
}

// A substitution is a choice, not a prescribed intermediate formula.
// Compare inverse images on the domain of the original question. This
// also supports many-to-one substitutions such as t=x².
function substitution(s, item, ctx, row) {
    if (!ctx.query || ctx.p.period) return null;
    const m = /^([a-z])\s*=\s*(.+)$/.exec(s);
    if (!m || [ctx.v, 'e', 'i', 'f'].includes(m[1])) return null;
    const expr = parse(m[2], { lang: ctx.lang });
    checkExpr(expr);
    const vars = freeVars(expr);
    if (vars.length !== 1 || vars[0] !== ctx.v) return invalid();
    const domain = ctx.query.domain;
    const defined = formulaDomain(expr, ctx.v);
    if (!domain || !defined || defined.cycle || !comparable(domain, defined)) return unknown();
    if (!domain.minus(defined).isEmpty()) return result('incorrect', 'wrongSubstitution');
    const a = ctx.graph.analytic;
    const restriction = a?.coordinate && nodeEquals(expr, a.coordinate) ? a.coordinateDomain : null;
    row.formula = eachLanguage(
        (l) => m[1] + '=' + tex(expr, l) + (restriction && !restriction.isAll() ? ',\\quad ' + m[1] + '\\in ' + intervalTex(restriction, l) : ''),
    );
    row.header = true;
    ctx.query.substituted = true;
    ctx.child = { ...ctx, branch: item.line, query: null, aux: { name: m[1], target: ctx.query.set, expr, domain }, answered: false };
    return pass('substitution');
}

function reducedClaim(s, ctx, row) {
    const { name, target, expr, domain } = ctx.aux;
    const parsed = workLine(s, { v: name, lang: ctx.lang, afterRelation: true });
    if (!parsed.set || parsed.kind) return parsed.kind === 'unsupported' ? unknown() : invalid();
    row.formula = parsed.formula;
    if (parsed.set.parts.length > 24) return unknown();
    const preimage = (op, t) => workLine(rel(op, expr, t.node), { v: ctx.v, lang: ctx.lang, afterRelation: true }).set;
    let set = IntervalSet.empty();
    for (const part of parsed.set.parts) {
        const { lo, hi, loC, hiC } = part;
        const point = new IntervalSet([part]).isFinite();
        const a = lo ? preimage(point ? '=' : loC ? '>=' : '>', lo) : domain;
        const b = hi && !point ? preimage(hiC ? '<=' : '<', hi) : domain;
        if (!a || !b || !comparable(a, b) || !comparable(a, domain) || !comparable(b, domain)) return unknown();
        const slice = a.intersect(b).intersect(domain);
        if (!comparable(slice, set)) return unknown();
        set = set.union(slice);
    }
    if (!comparable(set, target)) return unknown();
    const lost = target.minus(set),
        added = set.minus(target);
    if (!lost.isEmpty() || !added.isEmpty()) return substitutionError(ctx.v, lost, added);
    return pass('reducedOK');
}

function check(item, ctx, row) {
    const { p, v, lang } = ctx;
    if (typeof item.value !== 'string' || item.section) return invalid();
    const s = item.value.trim().replace(/[′’]/g, "'").replace(/″/g, "''").replace(/≤/g, '<=').replace(/≥/g, '>=');
    if (ctx.aux) return item.header ? invalid() : reducedClaim(s, ctx, row);
    if (item.header) {
        if (!item.children.length || ctx.branch) return invalid();
        const sub = substitution(s, item, ctx, row);
        if (sub) return sub;
        const scope = parseIntervalSet(s, lang, v);
        row.formula = eachLanguage((l) => v + '\\in ' + intervalTex(scope, l));
        const full = p.period ? selectArcs(cycleOf(p.domain, p.period), scope) : p.domain;
        if (!full || !comparable(scope, full)) return unknown();
        if (scope.intersect(full).isEmpty()) return result('incorrect', 'emptyCase');
        row.header = true;
        ctx.child = { ...ctx, scope, branch: item.line, query: null };
        return pass('branch');
    }
    const power = powerClaim(s, ctx, row);
    if (power) return power;
    const limit = /^lim\s*\((.+)\)\s*=\s*(.+)$/i.exec(s);
    if (limit) return limitClaim(ctx, row, limit);
    const sign = /^f('*)\s*(?:\(\s*([a-z])\s*\))?\s*(=|[<>]=?)\s*0(?:\s*(?::|=>|⇒|⇔)\s*(.+))?$/.exec(s);
    if (sign && (!sign[2] || sign[2] === v) && (sign[4] || sign[2] || sign[3] !== '=')) return signClaim(ctx, row, sign);
    const namedLine = /^([↗↘→])\s+(.+)$/.exec(s) ?? /^(.+?)\s*(?:=|:|∈)\s*(.+)$/.exec(s);
    if (namedLine) {
        if (namedLine[1] === 'T' || words('period').test(namedLine[1])) return periodClaim(ctx, row, namedLine[2]);
        const key = nameOf(namedLine[1], v);
        if (key === 'asymptote') return equation(ctx, row, key, namedLine[2].replace(/^y\s*=\s*/, ''));
        if (key) return compareSet(ctx, row, key, key === 'zeros' ? p.signs?.zero : p[key], namedLine[2]);
    }
    const second = /^f''\s*(?:\(\s*([a-z])\s*\))?\s*=\s*(.+)$/.exec(s);
    if (ctx.graph.analytic && /^f''/.test(s)) return analyticClaim(s.replace(/^f''\s*=/, "f''(" + v + ')='), ctx, row);
    if (second) return second[1] && second[1] !== v ? invalid() : equation(ctx, row, 'second', second[2]);
    const written = s.replace(/^f('?)\s*=/, 'f$1(' + v + ')=');
    if (/^(?:f'?|max|min)\s*\(/.test(written)) {
        const chain = /^f'\s*\(\s*([a-z])\s*\)\s*=\s*(.+)\s*=\s*0$/.exec(written);
        const expression = chain?.[1] === v ? written.slice(0, written.lastIndexOf('=')).trim() : written;
        const claim = ctx.graph.analytic
            ? { row: {}, result: analyticClaim(expression, ctx, row) }
            : functionAssertion(expression, ctx.graph, v, lang, ctx.scope);
        if (!claim) return invalid();
        Object.assign(row, claim.row);
        const verdict = claim.result;
        if (chain && chain[1] === v && verdict.kind === 'correct') {
            ctx.query = { set: p.stationary, label: "f'=0", domain: p.slopeDomain };
            const formula = row.formula;
            row.formula = eachLanguage((l) => (typeof formula === 'string' ? formula : formula[l]) + '=0');
            return pass('query');
        }
        if (verdict.code === 'graph-function') return pass('formulaOK');
        if (verdict.code === 'wrong-function') return result('incorrect', 'wrongFunction');
        if (verdict.code === 'graph-step') return unknown();
        return verdict;
    }
    if (!ctx.query) return invalid();
    const { set, label } = ctx.query;
    const verdict = compareSet(ctx, row, 'sign', set, s, label);
    if (verdict.kind === 'correct') ctx.answered = true;
    return verdict;
}

function failure(e) {
    if (e.msg && ['syntax', 'brackets', 'empty', 'no-arg', 'arity', 'unknown-fn', 'not-expr', 'interval'].includes(e.code))
        return { kind: 'invalid', code: e.code, feedback: e.msg };
    return unknown();
}

export function studyWork(items, opts) {
    const first = items[0];
    if (typeof first?.value !== 'string') return null;
    const start = new RegExp('^\\s*(?:' + wordsPattern('study') + ')\\s*\\((.+)\\)\\s*$', 'i').exec(first.value);
    if (!start) return null;
    const m = /^(.+)[,;]\s*([a-z])\s*$/.exec(start[1]);
    const v = m?.[2] ?? opts.v ?? 'x',
        q = (m?.[1] ?? start[1]).trim(),
        lang = opts.lang;
    const row = { line: first.line };
    let profile, problem;
    try {
        const node = parse(q, { lang });
        checkExpr(node);
        if (first.header || !/^[a-z]$/.test(v) || ['e', 'i', 'f'].includes(v) || (opts.v && opts.v !== v)) problem = invalid();
        else {
            profile = nodeSize(node) <= 600 && studyProfile(node, v);
            if (!profile) problem = result('unsupported', 'unsupported');
            else Object.assign(row, { node, study: { q, v }, formula: eachLanguage((l) => 'f(' + v + ')=' + tex(node, l)), explanation: tell('task') });
        }
    } catch (e) {
        problem = failure(e);
    }
    if (problem) return { entries: [{ row: { ...row, ...problem }, result: problem }], last: row, v, complete: false };
    const p = profile.features,
        known = new Set(),
        entries = [{ row }];
    const required = ['domain', 'increasing', 'decreasing', ...(!p.constant.isEmpty() ? ['constant'] : []), 'maxima', 'minima', 'range'];
    let pending = false;
    function read(list, ctx, prev) {
        for (const item of list) {
            const next = { line: item.line, caseLine: ctx.branch, depth: ctx.branch ? 1 : 0 };
            let verdict;
            const query = ctx.query;
            try {
                verdict = check(item, ctx, next);
            } catch (e) {
                verdict = failure(e);
            }
            if (ctx.query !== query) {
                if (query && !ctx.answered) pending = true;
                ctx.answered = false;
            } else if (ctx.answered && verdict.kind === 'correct' && verdict.code !== 'study-setOK') ctx.query = null;
            entries.push({ row: next, from: prev, result: verdict });
            if (ctx.child) {
                read(item.children, ctx.child, next);
                delete ctx.child;
            }
            prev = next;
        }
        if (ctx.query && !ctx.answered) pending = true;
    }
    read(items.slice(1), { p, graph: profile.graph, v, lang, known, scope: IntervalSet.all() }, row);
    const missing = required.find((key) => !known.has(key));
    const a = profile.graph.analytic;
    const firstHint = a?.logOf ? 'hintPower' : a?.reason === 'inverseRoot' ? 'hintInverse' : a?.inverse ? 'hintJump' : 'hintdomain';
    const hint = pending ? 'query' : missing === 'domain' ? firstHint : missing ? 'hint' + missing : 'task';
    return { entries, last: entries.at(-1).row, v, complete: !missing && !pending, hint: tell(hint) };
}
