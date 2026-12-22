// calculus/study/claims — compare both periodic sets and pointwise
// statements on the original domain, without numerical sampling.
import { add, freeVars, num, substitute, sym } from '../../core/ast.js';
import { parse } from '../../core/parse.js';
import { toTex } from '../../core/print.js';
import { Q } from '../../core/rational.js';
import { eachLanguage, msg, wordsPattern } from '../../i18n/index.js';
import { IntervalSet, arcDifference, asArcs, compareArcs, constantArcs, phaseOf, selectArcs, workLine, comparable } from '../../solve/index.js';
import { checkExpr, simp } from '../display.js';
import { compareFormula, formulaDomain, quickDerivative } from '../derivative/index.js';
import { cycleOf } from './waves.js';
import { compareHeights } from './order.js';

const tex = (n, l) => toTex(n, { lang: l });
const verdict = (kind, key, params) => ({ kind, code: 'study-' + key, feedback: msg(`calculus.study.${key}`, params) });
const pass = (key) => verdict('correct', key);
const wrong = (key, params) => verdict('incorrect', key, params);
const unknown = () => verdict('unsupported', 'unknown');
const invalid = () => verdict('invalid', 'notation');
const read = (s, lang) => {
    const f = parse(s.trim(), { lang });
    checkExpr(f);
    return f;
};

// An exact witness disproves a formula. Failure to find one never
// establishes equality. Use the same domain as the symbolic proof.
function prove(expected, written, v) {
    const answer = compareFormula(expected, written, v);
    if (answer.same !== undefined || expected.domain.cycle) return answer;
    for (const value of [0, 1, 2, -1, Q.HALF]) {
        const x = num(value);
        if (!comparable(IntervalSet.point(x), expected.domain) || !expected.domain.contains(x)) continue;
        const evaluate = (n) => substitute(n, { [v]: x });
        if (compareHeights(evaluate(expected.expr), evaluate(written))) return { same: false, witness: x };
    }
    return answer;
}

// When normal interval comparison is undecided (for instance e vs a
// decimal), compare corresponding endpoints with certified bounds.
export function sameEndpoints(a, b) {
    if (a.parts.length !== b.parts.length) return false;
    let sure = true;
    for (const [i, p] of a.parts.entries()) {
        const q = b.parts[i];
        if (p.loC !== q.loC || p.hiC !== q.hiC) return false;
        for (const key of ['lo', 'hi']) {
            if (!p[key] || !q[key]) {
                if (p[key] !== q[key]) return false;
                continue;
            }
            const diff = compareHeights(p[key].node, q[key].node);
            if (diff) return false;
            if (diff === null) sure = false;
        }
    }
    return sure || null;
}

export function repeatClaim(ctx, row, expected, raw) {
    const { p, v, lang } = ctx;
    const options = { v, lang, periodic: true, afterRelation: true };
    const exclude = new RegExp('^' + v + '\\s*(?:!=|≠)\\s*(.+)$').exec(raw);
    let parsed = workLine(exclude ? v + '=' + exclude[1] : raw, options);
    if (!exclude && parsed.kind && !/[<>=∈]/.test(raw.split(/[,;]/)[0])) parsed = workLine(v + '=' + raw, options);
    if (parsed.kind) return parsed.kind === 'unsupported' ? unknown() : invalid();
    if (exclude) {
        const holes = asArcs(parsed);
        if (!holes) return unknown();
        const domain = arcDifference(constantArcs(true), holes)?.lost;
        if (!domain) return unknown();
        parsed = { arcs: domain };
    }
    row.formula = parsed.formula;
    const comparison = compareArcs({ arcs: cycleOf(expected, p.period) }, parsed, v);
    return comparison.kind === 'correct' ? pass('setOK') : comparison;
}

export function periodClaim(ctx, row, raw) {
    const { p, v, lang } = ctx;
    if (!p.period || ctx.branch) return unknown();
    const shift = read(raw, lang);
    if (freeVars(shift).length) return invalid();
    row.formula = eachLanguage((l) => 'T=' + tex(shift, l));
    const t = phaseOf(shift);
    if (!(t instanceof Q)) return unknown();
    if (t.isPos()) {
        if (t.div(phaseOf(p.period)).isInt()) return pass('periodOK');
        const domain = formulaDomain(p.expr, v);
        if (!domain) return unknown();
        const moved = substitute(p.expr, { [v]: add(sym(v), shift) });
        const proof = compareFormula({ expr: p.expr, domain }, moved, v);
        if (proof.same) return pass('periodOK');
        if (proof.same === undefined) return unknown();
    }
    return wrong('wrongPeriod', { expected: (l) => tex(p.period, l) });
}

const infinity = (s) => (/^[+-]?(?:inf(?:inity)?|∞)$/i.test(s) ? (s[0] === '-' ? '-inf' : 'inf') : null);
const heightTex = (t, l) => (typeof t === 'string' ? (t === 'inf' ? '+' : '-') + '\\infty' : tex(t, l));
function equal(a, b) {
    if (typeof a === 'string' || typeof b === 'string') return a === b;
    const sign = compareHeights(a, b);
    return sign === null ? null : sign === 0;
}

export function limitClaim(ctx, row, m) {
    const { p, v, lang } = ctx;
    if (!p.limits || ctx.branch) return unknown();
    const arg = m[1].trim().replace(new RegExp('^' + v + '\\s*(?:->|→)\\s*'), '');
    const at = infinity(arg) ?? read(arg.replace(/[+-]$/, ''), lang);
    const dne = new RegExp('^(?:' + wordsPattern('noLimit') + ')$', 'i').test(m[2]);
    const value = dne ? 'dne' : (infinity(m[2]) ?? read(m[2], lang));
    if ([at, value].some((n) => typeof n !== 'string' && freeVars(n).length)) return invalid();
    const side = typeof at === 'string' ? '' : arg.endsWith('-') ? 'left' : arg.endsWith('+') ? 'right' : '';
    row.formula = eachLanguage(
        (l) =>
            '\\lim_{' +
            v +
            '\\to ' +
            heightTex(at, l) +
            (side ? (side === 'left' ? '^{-}' : '^{+}') : '') +
            '} f(' +
            v +
            ')=' +
            (dne ? msg('calculus.study.noLimitTex').in(l) : heightTex(value, l)),
    );
    const limits = p.limits.filter((t) => equal(t.at, at));
    if (!limits.length) return unknown();
    const selected = limits.filter((t) => !side || t.side === side);
    if (!selected.length) return wrong('wrongSide');
    if (selected.length === 2) {
        const same = equal(selected[0].value, selected[1].value);
        if (same === null) return unknown();
        if (!same) return dne ? pass('noLimitOK') : wrong('differentSides');
    }
    for (const t of selected) {
        const same = equal(t.value, value);
        if (same === null) return unknown();
        if (!same) return wrong('wrongLimit', { expected: (l) => heightTex(t.value, l) });
    }
    return pass('limitOK');
}

export function horizontalClaim(ctx, row, rhs) {
    const n = read(rhs, ctx.lang);
    if (freeVars(n).some((x) => x !== ctx.v)) return invalid();
    row.formula = eachLanguage((l) => 'y=' + tex(n, l));
    if (freeVars(n).length) {
        if (!ctx.p.oblique?.length) return unknown();
        const lines = ctx.p.oblique.map((expr) => prove({ expr, domain: IntervalSet.all() }, n, ctx.v).same);
        return lines.includes(true) ? pass('formulaOK') : lines.includes(undefined) ? unknown() : wrong('wrongOblique');
    }
    const tests = ctx.p.horizontal.map((t) => equal(n, t));
    return tests.includes(true) ? pass('formulaOK') : tests.includes(null) ? unknown() : wrong('wrongHorizontal');
}

function member(p, set, x) {
    const point = IntervalSet.point(x);
    if (p.period) {
        const part = selectArcs(cycleOf(set, p.period), point);
        return part ? !part.isEmpty() : null;
    }
    return comparable(point, set) ? set.contains(x) : null;
}

// For positive powers the student may differentiate ln f before
// multiplying by f. Each equality is checked against the same original g.
export function powerClaim(s, ctx, row) {
    const g = ctx.graph.analytic?.logOf;
    if (!g) return null;
    const { v, lang, p } = ctx;
    const line = s.replace(new RegExp("\\bf('?)\\s*\\(\\s*" + v + '\\s*\\)', 'g'), 'f$1');
    const m = /^(ln\s*\(\s*f\s*\)|f'\s*\/\s*f)\s*=\s*(.+)$/.exec(line);
    if (!m) return null;
    const log = m[1].startsWith('ln');
    const expr = log ? g : quickDerivative(g, v);
    const domain = (log ? p.domain : p.slopeDomain).intersect(ctx.scope);
    if (domain.isEmpty()) return unknown();
    const values = m[2].split('=').map((t) => read(t, lang));
    if (values.some((n) => freeVars(n).some((x) => x !== v))) return invalid();
    row.formula = eachLanguage((l) => [log ? '\\ln f' : '\\frac{f\\prime}{f}', ...values.map((n) => tex(n, l))].join('='));
    for (const written of values) {
        const proof = prove({ expr, domain }, written, v);
        if (proof.same === undefined) return unknown();
        if (!proof.same) return wrong(log ? 'wrongPowerLog' : 'wrongPowerSlope');
    }
    return pass(log ? 'powerOK' : 'powerSlopeOK');
}

export function analyticClaim(s, ctx, row) {
    const { v, p, lang, scope } = ctx;
    const m = /^(f'{0,2}|max|min)\s*\((.+?)\)\s*=\s*(.+)$/.exec(s);
    if (!m) return invalid();
    const [, name, arg, raw] = m;
    const order = name.startsWith('f') ? name.length - 1 : 0;
    const expected = [p.expr, p.derivative, p.secondDerivative][order];
    if (!expected) return unknown();
    const formula = arg.trim() === v;
    if (formula && !name.startsWith('f')) return invalid();
    const x = read(arg, lang);
    const values = raw.split('=').map((t) => {
        if (!formula || !order) return read(t, lang);
        const n = read(t.replace(new RegExp('\\bf\\s*\\(\\s*' + v + '\\s*\\)', 'g'), 'f'), lang);
        return substitute(n, { f: p.expr });
    });
    if (freeVars(x).some((k) => k !== v || !formula) || values.some((n) => freeVars(n).some((k) => !formula || k !== v))) return invalid();
    row.formula = eachLanguage((l) => [name + '(' + tex(x, l) + ')', ...values.map((n) => tex(n, l))].join('='));
    if (formula) {
        const domain = p.period ? formulaDomain(p.expr, v) : (order ? p.slopeDomain : p.domain).intersect(scope);
        if (!domain) return unknown();
        for (const written of values) {
            let proof = prove({ expr: expected, domain }, written, v);
            // The displayed derivative may write sqrt(P^3) where the
            // chain rule produces P^(3/2). Keep the same domain in both proofs.
            if (order && proof.same === undefined) {
                let expr = p.expr;
                for (let i = 0; i < order; i++) expr = quickDerivative(expr, v);
                proof = compareFormula({ expr, domain }, written, v);
            }
            if (proof.same === undefined) return unknown();
            if (!proof.same && ctx.branch && p.period) return unknown();
            if (!proof.same) {
                if (order === 1 && ctx.graph.analytic.logOf && compareFormula({ expr: quickDerivative(ctx.graph.analytic.logOf, v), domain }, written, v).same)
                    return wrong('missingPower');
                return wrong(['wrongFunction', 'wrongSlope', 'wrongSecond'][order]);
            }
        }
        return pass('formulaOK');
    }
    const set = name === 'max' ? p.maxima : name === 'min' ? p.minima : order ? p.slopeDomain : p.domain;
    const inside = member(p, set, x);
    if (inside === null || !comparable(scope, IntervalSet.point(x))) return unknown();
    if (!inside || !scope.contains(x)) return wrong(order ? 'undefinedSlope' : 'wrongPoint');
    const value = (!order && ctx.graph.analytic.value?.(simp(x))) || simp(substitute(expected, { [v]: x }));
    for (const written of values) {
        const same = equal(value, written);
        if (same === null) return unknown();
        if (!same) return wrong('wrongPoint');
    }
    return pass('pointOK');
}
