// solve/arcwork — read indexed intervals and compare their full periodic solution sets.
import { add, fn, freeVars, num, numValue, rel, substitute, sym } from '../core/ast.js';
import { collectConds } from './domain.js';
import { parse } from '../core/parse.js';
import { eachLanguage, inLanguage, msg, notation } from '../i18n/index.js';
import { arcs, arcAnswer, arcDifference, asArcs, combineArcs, constantArcs, offset, selectArcs } from './arcs.js';
import { tex } from './common.js';
import { shiftedAngle, indexedOffset, piNode } from './periods.js';
import { compareTurns, minusTurn, plusTurn } from './turns.js';
import { hasVariableDenominator } from './systemdomain.js';
import { periodicInequality } from './trigineq.js';
import { phaseFeedback } from './trigphase.js';

export const integerSuffix = /\s*[,;]?\s*\b([a-zA-Z])\s*(?:∈|\\in\b|\bin\b)\s*(?:ℤ|Z|\\mathbb\s*\{Z\})\s*$/u;
const unknown = () => ({ kind: 'unsupported', code: 'periodic-interval', feedback: msg('solve.trigIneq.notation') });

function indexedBand(left, right, loC, hiC, index, variable) {
    const l = indexedOffset(left, index),
        h = indexedOffset(right, index);
    if (!l || !h || l.period.isZero() || !l.period.eq(h.period) || compareTurns(l.base, h.base) > 0) return null;
    const a = minusTurn(l.base, variable.s).div(variable.k),
        b = minusTurn(h.base, variable.s).div(variable.k);
    const band = variable.k.isPos() ? { lo: a, hi: b, loC, hiC } : { lo: b, hi: a, loC: hiC, hiC: loC };
    return arcs(l.period.div(variable.k).abs(), [band]);
}

export function indexedChain(node, v, index, formula) {
    if (node.items.length !== 3) return unknown();
    const [l, m, h] = node.items;
    const variable = shiftedAngle(m, v);
    if (!variable) return unknown();
    const [a, b] = node.ops;
    const cycle =
        a.startsWith('<') && b.startsWith('<')
            ? indexedBand(l, h, a === '<=', b === '<=', index, variable)
            : a.startsWith('>') && b.startsWith('>')
              ? indexedBand(h, l, b === '>=', a === '>=', index, variable)
              : null;
    if (!cycle) return unknown();
    return { node, arcs: cycle, index, formula, explicitArcs: m.type === 'sym' && m.name === v };
}

// Keep the submitted endpoints for display. A shift outside the brackets
// acts on both endpoints. Parentheses inside a fraction do not close a band.
function readBand(s, ctx) {
    const open = s[0];
    if (!'([{'.includes(open)) return null;
    let depth = 0,
        end = -1;
    for (let i = 0; i < s.length; i++) {
        if ('([{'.includes(s[i])) depth++;
        if (')]}'.includes(s[i]) && --depth === 0) {
            end = i;
            break;
        }
    }
    if (end < 0) return null;
    const close = s[end],
        point = open === '{';
    if (point !== (close === '}')) return null;
    const tail = s.slice(end + 1).trim();
    if (tail && !/^[+\-−]/.test(tail)) return null;
    const read = (t) => parse(t, { lang: ctx.lang });
    const offset = tail ? read(tail) : null;
    const inner = s.slice(1, end);
    const items = point ? [inner] : inner.split(inner.includes(';') ? ';' : ',');
    if (items.length !== (point ? 1 : 2)) return null;
    const ends = items.map((t) => (offset ? add(read(t), offset) : read(t)));
    const formula = (l) => (point ? '\\{' + tex(ends[0], l) + '\\}' : open + ends.map((x) => tex(x, l)).join(notation(l).intervalTex) + close);
    return { ends: ctx.angles ? ends.map((n) => substitute(n, ctx.angles)) : ends, formula, loC: point || open === '[', hiC: point || close === ']' };
}

export function indexedIntervals(input, ctx) {
    if (typeof input !== 'string' || !ctx.periodic || !ctx.v || !/π|pi/i.test(input)) return null;
    const suffix = integerSuffix.exec(input);
    let source = (suffix ? input.slice(0, suffix.index) : input)
        .trim()
        .replace(/\\left|\\right|\\!/g, '')
        .replace(/\\[,;: ]/g, ' ');
    const prefix = /^([a-zA-Z])\s*(?:∈|\bin\b|\\in\b)\s*/.exec(source);
    if (prefix) {
        if (prefix[1] !== ctx.v) return null;
        source = source.slice(prefix[0].length);
    }
    if (!/^[([{]/.test(source) || (!suffix && !ctx.index && !/[nkm]/.test(source))) return null;
    if (!prefix && /[<>=]/.test(source)) return null;
    const parts = source.split(/\s*(?:∪|\\cup|\bU\b)\s*/).map((s) => readBand(s, ctx));
    if (parts.some((p) => !p)) return suffix ? unknown() : null;
    const names = [...new Set(parts.flatMap((p) => p.ends.flatMap(freeVars)))];
    if (!names.length && !suffix) return null;
    const index = suffix?.[1] ?? ctx.index ?? names[0];
    if (names.length !== 1 || index !== names[0] || index === ctx.v || ctx.names?.[index] || (!suffix && !ctx.index && !['n', 'k', 'm'].includes(index)))
        return unknown();
    const variable = shiftedAngle(sym(ctx.v), ctx.v);
    const sets = parts.map(({ ends, loC, hiC }) => indexedBand(ends[0], ends.at(-1), loC, hiC, index, variable));
    if (sets.some((s) => !s)) return unknown();
    const cycle = combineArcs(sets, 'or');
    if (!cycle) return unknown();
    const formula = eachLanguage(
        (l) => tex(sym(ctx.v), l) + ' \\in ' + parts.map((p) => p.formula(l)).join(' \\cup ') + ',\\quad ' + index + '\\in\\mathbb{Z}',
    );
    return { formula, arcs: cycle, index, explicitArcs: true };
}

export function restrictArcs(row, ctx) {
    const selected = selectArcs(row.arcs, ctx.range);
    if (!selected) return unknown();
    const { arcs, ...rest } = row;
    return { ...rest, restrictedArcs: arcs, domain: ctx.range, set: selected };
}

export function compareArcs(a, b, v) {
    const left = asArcs(a),
        right = asArcs(b);
    if (!left || !right) {
        const other = left ? b : a;
        if ((left || right) && other.set) return { kind: 'incorrect', code: 'period-required', feedback: msg('solve.trigIneq.periodRequired') };
        return unknown();
    }
    const difference = arcDifference(left, right);
    if (!difference) return unknown();
    const { lost, added } = difference;
    const less = !lost.set.isEmpty(),
        more = !added.set.isEmpty();
    if (!less && !more) return { kind: 'correct', code: 'same-arcs', feedback: msg('solve.trigIneq.same') };
    const points = lost.set.isFinite() && added.set.isFinite();
    const [code, key] =
        less && more
            ? ['changed-arcs', 'solve.trigIneq.changed']
            : less
              ? points
                  ? ['missing-boundary', 'solve.trigIneq.missingBoundary']
                  : ['lost-arcs', 'solve.trigIneq.lost']
              : points
                ? ['extra-boundary', 'solve.trigIneq.extraBoundary']
                : ['extra-arcs', 'solve.trigIneq.added'];
    const render = (a) => (l) => inLanguage(arcAnswer(a, v).tex, l);
    let explanation = key;
    if (a.main?.type === 'rel' && hasVariableDenominator(a.main)) {
        if (code === 'lost-arcs') explanation = 'solve.trigIneq.lostSign';
        if (code === 'extra-boundary') {
            const domains = [a.main.lhs, a.main.rhs].filter((side) => freeVars(side).length).map((side) => expressionDomain(side, [], v));
            const domain = combineArcs(domains, 'and');
            if (domain && combineArcs([domain, added], 'and')?.set.isEmpty()) explanation = 'solve.trigIneq.restoredPole';
        }
    }
    const witnesses = { lost: render(lost), added: render(added) };
    const phase = less && more ? phaseFeedback(a.main, b.main, v, witnesses) : null;
    return { kind: 'incorrect', code, feedback: phase ?? msg(explanation, witnesses) };
}

// An expression and its declared guards define a partial function. The
// self-equality recovers the domain before any cancellation. A statement
// such as sin(x)/sin(x) = 1 still has to preserve every excluded point.
export function expressionDomain(main, guards, v) {
    const rows = guards.map((n) => periodicInequality(n, v)?.cycle);
    if (freeVars(main).length) rows.push(periodicInequality(rel('=', main, main), v)?.cycle);
    const domain = combineArcs(rows, 'and');
    return domain && !domain.set.isEmpty() ? domain : null;
}

// Strict periodic restrictions define an open set. Include nested guards,
// e.g. cos(x)>0 for ln(cos(x)) as well as cos(x)!=0 for its derivative.
export function openPeriodicDomain(node, v) {
    const conditions = collectConds(node, v);
    if (!conditions.length || conditions.some((c) => c.kind === 'ge0')) return null;
    return (
        combineArcs(
            conditions.map(({ kind, expr }) => {
                if (expr.type === 'fn' && expr.name === 'abs' && ['gt0', 'ne0'].includes(kind)) {
                    // |P/Q| > 0 requires each factor in the numerator and
                    // denominator to be nonzero, including reciprocal powers.
                    const arg = expr.args[0];
                    const terms = arg.type === 'mul' ? arg.args : [arg];
                    return combineArcs(
                        terms.map((t) => {
                            const e = t.type === 'pow' ? numValue(t.exp) : null;
                            const factor = e?.isInt() && e.sign() ? t.base : t;
                            if (factor.type === 'num') return constantArcs(!factor.value.isZero());
                            return periodicInequality(rel('!=', factor, num(0)), v)?.cycle;
                        }),
                        'and',
                    );
                }
                const value = kind === 'cos' || kind === 'sin' ? fn(kind, expr) : expr;
                return periodicInequality(rel(kind === 'gt0' ? '>' : '!=', value, num(0)), v)?.cycle;
            }),
            'and',
        ) ?? null
    );
}

export function compareTrigExpressions(a, b, v) {
    const domain = (row) => row.trigDomain ?? (row.domain?.isAll() ? constantArcs(true) : null);
    const before = domain(a),
        after = domain(b);
    const change = arcDifference(before, after);
    if (!change) return null;
    const { lost, added } = change;
    if (!lost.set.isEmpty() || !added.set.isEmpty()) {
        const render = (c) => (l) => inLanguage(arcAnswer(c, v).tex, l);
        const key = lost.set.isEmpty() ? 'solve.student.wider' : added.set.isEmpty() ? 'solve.student.narrower' : 'solve.student.domains';
        return { kind: 'incorrect', code: 'domain-changed', feedback: msg(key, { lost: render(lost), added: render(added) }) };
    }
    const equality = periodicInequality(rel('=', a.main, b.main), v)?.cycle;
    const unequal = arcDifference(before, equality)?.lost;
    if (!unequal) return null;
    if (unequal.set.isEmpty()) return { kind: 'correct', code: 'identity', feedback: msg('solve.trigIneq.identity') };
    const { lo, hi } = unequal.set.parts[0];
    const witness = piNode(plusTurn(offset(lo), offset(hi)).div(2));
    const at = (l) => tex(sym(v), l) + ' = ' + tex(witness, l);
    return { kind: 'incorrect', code: 'value-changed', witness, feedback: msg('solve.trigIneq.counterexample', { at }) };
}
