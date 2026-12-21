// solve/trigwork — read integer-indexed answers and check exact periodic steps.
import { freeVars, mapNode, substitute, num, numValue, nodeSome } from '../core/ast.js';
import { parse } from '../core/parse.js';
import { eachLanguage, msg } from '../i18n/index.js';
import { IntervalSet, intervalTex, parseIntervalSet } from './intervals.js';
import { tex, texB } from './common.js';
import { shiftedAngle, indexedOffset, comparePeriods, linearPi, progression, selectPeriods, seriesTex } from './periods.js';
import { minusTurn } from './turns.js';
import { indexedChain, integerSuffix, restrictArcs } from './arcwork.js';
import { holds, trigRelation, periodicInequality } from './trigineq.js';
import { asArcs, combineArcs, constantArcs, offset, reduceArcs } from './arcs.js';
import { exactTrig, trigAtom } from './trigexact.js';
import { phaseFeedback } from './trigphase.js';

const unknown = () => ({ kind: 'unsupported', code: 'periodic', feedback: msg('solve.student.periodicUnknown') });
const fail = (code, feedback) => ({ kind: 'incorrect', code, feedback });
const pass = (code, feedback) => ({ kind: 'correct', code, feedback });
// On even and odd indices, (-1)^(ak+b) is a constant. Require integer
// coefficients and a genuine linear progression in each parity class.
function family(n, v, index) {
    if (n.type !== 'rel' || n.op !== '=') return null;
    const lhs = shiftedAngle(n.lhs, v);
    if (!lhs) return null;
    const alternating = nodeSome(n.rhs, (x) => x.type === 'pow' && numValue(x.base)?.eq(-1) && freeVars(x.exp).includes(index));
    const series = [];
    for (const parity of alternating ? [0, 1] : [0]) {
        const rhs = alternating
            ? mapNode(n.rhs, (x) => {
                  if (x.type !== 'pow' || !numValue(x.base)?.eq(-1)) return;
                  const parts = linearPi(x.exp, index);
                  if (!parts || !parts[0].isInt() || !parts[1].isZero() || !parts[2].isInt() || !parts[3].isZero()) return;
                  return num(parts[0].add(parts[2].mul(parity)).n % 2n ? -1 : 1);
              })
            : n.rhs;
        const terms = indexedOffset(rhs, index);
        if (!terms || terms.period.isZero()) return null;
        const base = minusTurn(terms.base, lhs.s).add(terms.period.mul(parity)).div(lhs.k);
        const step = terms.period.mul(alternating ? 2 : 1).div(lhs.k);
        series.push(progression(base, step));
    }
    return series;
}

export function indexedLine(input, ctx) {
    if (!ctx.periodic || !ctx.v) return null;
    const suffix = typeof input === 'string' && integerSuffix.exec(input);
    if (!suffix && !ctx.index && typeof input === 'string' && !/[nkm]/.test(input)) return null;
    if (!suffix && typeof input === 'string' && /[∈∪∅ℝ]|\\in\b/.test(input)) return null;
    const source = suffix ? input.slice(0, suffix.index) : input;
    const written = typeof source === 'string' ? parse(source, { lang: ctx.lang, vars: [ctx.v] }) : source;
    const node = ctx.angles ? substitute(written, ctx.angles) : written;
    const names = freeVars(node).filter((v) => v !== ctx.v);
    if (!names.length && !suffix) return null;
    const index = suffix?.[1] ?? ctx.index ?? names[0];
    if (!suffix && !ctx.index && (!['n', 'k', 'm'].includes(index) || ctx.names?.[index])) return null;
    if (names.length !== 1 || index !== names[0] || ctx.names?.[index]) return suffix ? unknown() : null;
    const formula = eachLanguage((l) => tex(written, l) + ',\\quad ' + index + '\\in\\mathbb{Z}');
    if (node.type === 'chain') return indexedChain(node, ctx.v, index, formula);
    const rows = node.type === 'list' ? node.items : [node];
    const parts = rows.map((n) => family(n, ctx.v, index));
    if (parts.some((p) => !p)) return unknown();
    return { node, formula, periodic: parts.flat(), index, explicitSeries: rows.every((n) => n.lhs.type === 'sym' && n.lhs.name === ctx.v) };
}

export function trigLine(node, v, formula) {
    if (
        node.type === 'list' &&
        node.items.some((n) => trigRelation(n, v)) &&
        node.items.every((n) => trigRelation(n, v) || (n.type === 'rel' && numValue(n.lhs) && numValue(n.rhs)))
    ) {
        // As for algebraic steps, leading equations are alternatives and
        // trailing inequalities restrict the entire line.
        const firstGuard = node.items.findIndex((n) => n.op !== '=');
        const count = firstGuard < 0 ? node.items.length : Math.max(1, firstGuard);
        if (node.items.slice(count).some((n) => n.op === '=')) return unknown();
        const parts = node.items.map((n) => {
            if (trigRelation(n, v)) return trigLine(n, v);
            // After cancellation a constant comparison can still carry a guard.
            const s = numValue(n.lhs).cmp(numValue(n.rhs));
            return { arcs: constantArcs(holds(n.op, s)) };
        });
        if (firstGuard < 0 && parts.every((p) => p?.periodic)) return { node, formula, periodic: parts.flatMap((p) => p.periodic) };
        const cycles = parts.map(asArcs);
        const main = combineArcs(cycles.slice(0, count), 'or');
        const all = combineArcs([main, ...cycles.slice(count)], 'and');
        return all ? { node, formula, main: node.items[0], arcs: reduceArcs(all) } : unknown();
    }
    if (node.op !== '=' && trigRelation(node, v)) {
        const cycle = periodicInequality(node, v)?.cycle;
        return cycle
            ? { node, main: node, arcs: cycle, formula }
            : { formula, kind: 'unsupported', code: 'trig-inequality', feedback: msg('solve.trigIneq.unsupported') };
    }
    if (node.type !== 'rel' || node.op !== '=' || !nodeSome(node, (n) => trigAtom(n) && freeVars(n).includes(v))) return null;
    const periodic = exactTrig(node, v);
    if (!periodic) {
        // An identity may hold everywhere except at the original poles.
        const cycle = periodicInequality(node, v)?.cycle;
        if (cycle) {
            if (!cycle.set.isFinite()) return { node, main: node, arcs: cycle, formula };
            const points = cycle.set.parts.map((p) => ({ base: offset(p.lo), period: cycle.period }));
            return { node, main: node, periodic: points, formula };
        }
    }
    return periodic ? { node, main: node, periodic, formula } : { formula, ...unknown() };
}

export function comparePeriodic(a, b, v) {
    if (!a.periodic && !a.set?.isEmpty()) {
        if (!a.set?.isFinite() || !b.periodic?.length) return unknown();
        return fail('infinite-answer', msg('solve.student.infiniteAnswer'));
    }
    if (!b.periodic && !b.set?.isEmpty()) {
        if (!b.set?.isFinite() || !a.periodic?.length) return unknown();
        return fail('finite-answer', msg('solve.student.finiteAnswer'));
    }
    const changes = comparePeriods(a.periodic ?? [], b.periodic ?? []);
    if (!changes) return unknown();
    const { lost, added } = changes;
    const p = { lost: (l) => (lost.length ? seriesTex(lost[0], v, l) : ''), added: (l) => (added.length ? seriesTex(added[0], v, l) : '') };
    if (lost.length || added.length) {
        const [code, key] =
            lost.length && added.length
                ? ['changed-series', 'solve.student.changedSeries']
                : lost.length
                  ? ['lost-series', 'solve.student.lostSeries']
                  : ['extra-series', 'solve.student.extraSeries'];
        let feedback = lost.length && added.length ? phaseFeedback(a.main, b.main, v, p) : null;
        if (a.main?.op === '=') {
            const { lhs, rhs } = a.main;
            const bound = lhs.name === 'abs' ? rhs : rhs.name === 'abs' ? lhs : null;
            if (bound && code === 'lost-series') feedback = msg('solve.trigIneq.absLost', p);
            if (bound && code === 'extra-series' && bound.name !== 'abs' && freeVars(bound).includes(v))
                feedback = msg('solve.trigIneq.absExtra', { ...p, bound: texB(bound) });
        }
        return { ...fail(code, feedback ?? msg(key, p)), lostSeries: lost, addedSeries: added };
    }
    return pass('same-series', msg('solve.student.sameSeries'));
}

// A bounded task fixes the interval for the entire derivation. Restrict
// periodic steps, but never silently discard an outside value in a final list.
export function boundedStart(input, ctx) {
    if (typeof input !== 'string') return null;
    const m = /^(.+?);\s*([a-zA-Z])\s*(?:∈|\bin\b|\\in\b)\s*([[(].*[\])])\s*$/.exec(input);
    if (!m) return null;
    const [, source, v, interval] = m;
    const node = parse(source, { lang: ctx.lang });
    if ((ctx.v && ctx.v !== v) || freeVars(node).length !== 1 || freeVars(node)[0] !== v) return null;
    const row = trigLine(node, v);
    if (!row || row.kind) return row;
    const set = parseIntervalSet(interval, ctx.lang, v);
    if (set.parts.length !== 1) return unknown();
    ctx.v = v;
    ctx.range = set;
    const formula = eachLanguage((l) => tex(node, l) + ',\\quad ' + v + '\\in ' + intervalTex(set, l));
    return restrictSeries({ ...row, formula, interval }, ctx);
}

export function restrictSeries(row, ctx) {
    if (ctx.range && row.arcs) return restrictArcs(row, ctx);
    if (!ctx.range || !row.periodic) return row;
    const selected = selectPeriods(row.periodic, ctx.range.parts[0]);
    if (!selected) return unknown();
    const { periodic, ...rest } = row;
    return { ...rest, series: periodic, domain: ctx.range, set: IntervalSet.points(selected) };
}
