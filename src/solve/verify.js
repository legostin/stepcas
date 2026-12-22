// solve/verify — compare adjacent lines of a student's work, including domain restrictions and pending checks.

import { add, neg, mul, pow, sym, num, nodeEquals, freeVars, substitute, rel } from '../core/ast.js';
import { step } from '../core/steps.js';
import { eachLanguage, msg } from '../i18n/index.js';
import { exactZero, simp, tex, texB } from './common.js';
import { IntervalSet, intervalTex } from './intervals.js';
import { baseComparison } from './logorder.js';
import { ratParts } from './signs.js';
import { comparable, solutions } from './student.js';
import { compareArcs, compareTrigExpressions } from './arcwork.js';
import { comparePeriodic } from './trigwork.js';
import { outline, readWork } from './blocks.js';
import { parameterWork } from './parameterwork.js';
import { compareSystems, systemTransition } from './systemcheck.js';
import { completed, nextHint } from './coach.js';

const diff = (a, b) => add(a, neg(b));
const equal = (a, b) => exactZero(diff(a, b)) === true;
const pass = (code, feedback) => ({ kind: 'correct', code, feedback });
const fail = (code, feedback, data) => ({ kind: 'incorrect', code, feedback, ...data });
const unknown = () => ({ kind: 'unsupported', code: 'unknown', feedback: msg('solve.student.unknown') });

function show(set, v) {
    return (l) => {
        const x = tex(sym(v), l);
        return set.isFinite() && set.parts.length === 1 ? `${x} = ${tex(set.pointList[0].node, l)}` : `${x} \\in ${intervalTex(set, l)}`;
    };
}

// Only exact differences can confirm an identity. Substitution can supply a counterexample, never a proof.
function expressions(a, b, v) {
    if (a.trigDomain || b.trigDomain) return compareTrigExpressions(a, b, v) ?? unknown();
    if (!comparable(a.domain, b.domain)) return unknown();
    const lost = a.domain.minus(b.domain);
    const added = b.domain.minus(a.domain);
    if (!lost.isEmpty() || !added.isEmpty()) {
        const p = { lost: show(lost, v), added: show(added, v) };
        const message = lost.isEmpty() ? msg('solve.student.wider', p) : added.isEmpty() ? msg('solve.student.narrower', p) : msg('solve.student.domains', p);
        return fail('domain-changed', message, { lost, added });
    }
    const d = diff(a.main, b.main);
    const zero = exactZero(d);
    const rational = zero === null ? ratParts(d, v) : null;
    if (zero || rational?.N.isZero()) return pass('identity', msg('solve.student.identity'));
    const finite = a.domain.isFinite();
    const points = finite ? a.domain.pointList.map((p) => p.node) : [0, 1, -1, 2, -2, 3, -3, 5, 10].map((x) => num(x));
    let proved = 0;
    for (const x of points) {
        if (!a.domain.contains(x)) continue;
        const left = substitute(a.main, { [v]: x });
        const right = substitute(b.main, { [v]: x });
        const same = exactZero(diff(left, right));
        if (same === true) proved++;
        if (same !== false) continue;
        const values = (l) => `${tex(simp(left) ?? left, l)} \\ne ${tex(simp(right) ?? right, l)}`;
        if (!freeVars(d).length) return fail('value-changed', msg('solve.student.arithmetic', { values }));
        const at = (l) => `${tex(sym(v), l)} = ${tex(x, l)}`;
        return fail('value-changed', msg('solve.student.counterexample', { at, values }), { witness: x });
    }
    if (finite && proved === points.length) return pass('identity', msg('solve.student.identity'));
    if (!finite && (zero === false || rational)) return fail('value-changed', msg('solve.student.different'));
    if (!a.domain.isAll()) {
        // For instance |x| equals x on x >= 0. Require the full stated domain to lie in the equality set.
        const where = solutions(rel('=', a.main, b.main), v);
        if (where && comparable(a.domain, where) && a.domain.minus(where).isEmpty()) return pass('identity', msg('solve.student.identity'));
    }
    return unknown();
}

const reverse = { '<': '>', '>': '<', '<=': '>=', '>=': '<=' };
const single = (n) => n?.type === 'rel';
const equation = (n) => single(n) && n.op === '=';

function squared(a, b) {
    if (!equation(a) || !equation(b)) return false;
    const d = diff(pow(a.lhs, 2), pow(a.rhs, 2));
    return equal(d, diff(b.lhs, b.rhs)) || equal(d, diff(b.rhs, b.lhs));
}

function squaredOrder(a, b) {
    if (!single(a) || !single(b) || !reverse[a.op] || ![a.op, reverse[a.op]].includes(b.op)) return false;
    const delta = diff(pow(a.lhs, 2), pow(a.rhs, 2));
    return equal(delta, a.op === b.op ? diff(b.lhs, b.rhs) : diff(b.rhs, b.lhs));
}

function missedSign(a, kept, lost) {
    if (!equation(a) || !kept.isFinite() || !lost.isFinite() || kept.parts.length !== 1 || lost.parts.length !== 1) return false;
    const square = (n) => n.type === 'pow' && n.base.type === 'sym' && equal(n.exp, num(2));
    return (square(a.lhs) || square(a.rhs)) && equal(kept.pointList[0].node, neg(lost.pointList[0].node));
}

function movedWithWrongSign(a, b) {
    if (!single(a) || !single(b) || a.op !== b.op) return false;
    const change = diff(b.lhs, a.lhs);
    return !equal(change, num(0)) && equal(change, diff(a.rhs, b.rhs));
}

function dividesOut(a, b, v, lost) {
    if (!equation(a) || !equation(b) || !lost.isFinite() || lost.parts.length !== 1) return false;
    const factor = diff(sym(v), lost.pointList[0].node);
    return equal(a.lhs, mul(factor, b.lhs)) && equal(a.rhs, mul(factor, b.rhs));
}

function sameSolutions(a, b) {
    if (single(a) && single(b)) {
        if (a.op === b.op && equal(a.lhs, b.lhs) && equal(a.rhs, b.rhs)) return pass('simplified', msg('solve.student.simplified'));
        if (a.op === b.op && equal(diff(a.lhs, b.lhs), diff(a.rhs, b.rhs))) return pass('balanced', msg('solve.student.balanced'));
        if (reverse[a.op] === b.op && equal(diff(a.lhs, a.rhs), diff(b.rhs, b.lhs))) return pass('reversed', msg('solve.student.reversed'));
    }
    return pass('same-solutions', msg('solve.student.same'));
}

// A recognised squaring may temporarily add candidates. Keep the required solutions until all extras
// have been removed. An unrelated error cannot be repaired simply by writing the right last line.
function relations(a, b, v, required) {
    const target = required ?? a.set;
    if (!comparable(a.set, b.set) || !comparable(target, b.set)) return unknown();
    const lost = target.minus(b.set);
    const added = b.set.minus(a.set);
    const p = { lost: show(lost, v), added: show(added, v) };
    const changes = { lost, added };
    if (!required && single(a.main) && (!lost.isEmpty() || !added.isEmpty())) {
        const pair = baseComparison(a.main, v);
        if (pair && !pair.log && !lost.isEmpty() && added.isEmpty()) {
            const atOne = solutions(rel('=', pair.base, num(1)), v);
            if (atOne && comparable(lost, atOne) && lost.minus(atOne).isEmpty()) return fail('lost-base-one', msg('solve.student.baseOneLost', p), changes);
        }
        if (pair && reverse[pair.cmp] && single(b.main) && reverse[b.main.op] && b.node === b.main) {
            const { base, left, right, cmp } = pair;
            const forward = equal(diff(left, right), diff(b.main.lhs, b.main.rhs));
            const backward = equal(diff(left, right), diff(b.main.rhs, b.main.lhs));
            if ((forward || backward) && cmp.length === b.main.op.length) {
                const increasing = forward ? cmp === b.main.op : cmp !== b.main.op;
                const wrong = solutions(rel(increasing ? '<' : '>', base, num(1)), v);
                const affected = lost.union(added).intersect(a.domain);
                if (wrong && comparable(wrong, affected) && !affected.intersect(wrong).isEmpty()) {
                    const where = show(affected.intersect(wrong), v);
                    return fail('base-direction', msg(increasing ? 'solve.student.decreasingBase' : 'solve.student.increasingBase', { where }), changes);
                }
            }
        }
    }
    if (!lost.isEmpty()) {
        if (squaredOrder(a.main, b.main)) return fail('unsafe-square', msg('solve.student.lostBySquare', p), changes);
        if (single(a.main) && reverse[a.main.op] && single(b.main) && reverse[b.main.op] && b.node === b.main && !required) {
            const op = reverse[b.main.op];
            const flipped = solutions(rel(op, b.main.lhs, b.main.rhs), v)?.intersect(b.domain);
            if (flipped && comparable(target, flipped) && target.minus(flipped).isEmpty() && flipped.minus(target).isEmpty())
                return fail('inequality-direction', msg('solve.student.direction', { op: { '<=': '\\le', '>=': '\\ge' }[op] ?? op }), changes);
        }
        if (!added.isEmpty() && movedWithWrongSign(a.main, b.main)) return fail('transfer-sign', msg('solve.student.transfer'), changes);
        if (!added.isEmpty()) return fail('solutions-changed', msg('solve.student.changed', p), changes);
        if (missedSign(a.main, b.set, lost)) return fail('lost-solutions', msg('solve.student.bothSigns', p), changes);
        if (dividesOut(a.main, b.main, v, lost)) return fail('division-by-zero', msg('solve.student.division', p), changes);
        return fail('lost-solutions', msg('solve.student.lost', p), changes);
    }
    if (!added.isEmpty()) {
        if (squaredOrder(a.main, b.main)) {
            b.pendingHint = msg('solve.student.checkOrder');
            return { kind: 'conditional', code: 'squared', feedback: msg('solve.student.extraBySquare', p), added };
        }
        const excluded = a.domain && added.minus(a.domain);
        if (excluded && !excluded.isEmpty()) return fail('outside-domain', msg('solve.student.outside', { excluded: show(excluded, v) }), changes);
        if (squared(a.main, b.main)) return { kind: 'conditional', code: 'squared', feedback: msg('solve.student.squared', p), added };
        return fail('extra-solutions', msg('solve.student.extra', p), changes);
    }
    if (required && b.set.minus(required).isEmpty()) return pass('verified', msg('solve.student.verified'));
    if (required && !a.set.minus(b.set).isEmpty()) return pass('filtered', msg('solve.student.filtered'));
    return sameSolutions(a.main, b.main);
}

// Explain what changed in the student's notation only after proving
// equivalence in the original coordinates. Keep pending checks visible.
function explainSubstitution(a, b, verdict) {
    if (
        verdict.kind !== 'correct' ||
        !['unchanged', 'simplified', 'balanced', 'same-solutions', 'same-series', 'same-arcs', 'same-system'].includes(verdict.code)
    )
        return verdict;
    const branches = b.branches ?? [b];
    const impossible = branches.find((r) => r.using && (r.set?.isEmpty() || r.periodic?.length === 0) && equation(r.written));
    if (impossible) return pass('unreachable', msg('solve.student.unreachable', { case: texB(impossible.written), definition: texB(impossible.using[0]) }));
    const active = (r) => r.using || r.branches?.some((p) => p.using);
    if (active(a) && !active(b)) return pass('back-substitution', msg('solve.student.restored'));
    if ((!active(a) || a.definition) && active(b)) return pass('substituted', msg('solve.student.applied'));
    return verdict;
}

function compare(a, b, v, required) {
    try {
        return compareRows(a, b, v, required);
    } catch (e) {
        if (e.code !== 'angle-limit') throw e;
        return { kind: 'unsupported', code: e.code, feedback: e.msg };
    }
}

function compareRows(a, b, v, required) {
    if (b.kind) return b;
    if (a.kind) return { kind: 'unsupported', code: 'previous', feedback: msg('solve.student.previous') };
    if (a.system && b.system) {
        if (b.part && a.join === 'or') {
            const i = b.part - 1;
            const local = compareSystems(a.branches[i].system, b.branches[i].system);
            if (!required || local.kind !== 'correct') return local;
        }
        return systemTransition(a, b, required);
    }
    if (a.arcs || b.arcs) {
        if (required) return unknown();
        if (b.part && a.join === 'or') {
            const i = b.part - 1;
            return compare(a.branches[i], b.branches[i], v);
        }
        return compareArcs(a, b, v);
    }
    if (a.periodic || b.periodic) {
        if (required) return unknown();
        if (b.part && a.join === 'or') {
            const i = b.part - 1;
            return comparePeriodic(a.branches[i], b.branches[i], v);
        }
        if ((a.periodic?.length === 0 && b.set) || (b.periodic?.length === 0 && a.set)) {
            return relations({ ...a, set: a.set ?? IntervalSet.empty() }, { ...b, set: b.set ?? IntervalSet.empty() }, v);
        }
        return comparePeriodic(a, b, v);
    }
    if (!!a.set !== !!b.set) return { kind: 'unsupported', code: 'mixed', feedback: msg('solve.student.mixed') };
    try {
        if (b.part && a.join === 'or') {
            const i = b.part - 1;
            // When a previous step introduced candidates, this case may discard its own
            // extraneous roots. It still cannot borrow a root from a different case.
            const branch = a.branches[i];
            const local = relations(branch, b.branches[i], v, required?.intersect(branch.set));
            // A local implication cannot certify the other branches. Ask for the missing guard.
            if (local.kind === 'conditional') return { kind: 'unsupported', code: 'guard', feedback: msg('solve.student.guard') };
            if (!required || local.kind !== 'correct') return local;
            // Only the whole line can discharge the outstanding check.
        }
        // A case header can retain the same equation while narrowing its solution set.
        if (a.node && nodeEquals(a.node, b.node) && (!a.set || a.set.equals(b.set))) return pass('unchanged', msg('solve.student.unchanged'));
        return a.set ? relations(a, b, v, required) : expressions(a, b, v);
    } catch {
        return unknown();
    }
}

/**
 * @import { Node } from '../core/ast.js'
 * @import { Step } from '../core/steps.js'
 * @import { Msg, Text } from '../i18n/index.js'
 * @import { Q } from '../core/rational.js'
 * @typedef {{base: Q, period: Q}} SolutionSeries Offsets and periods in units of pi.
 * @import { IntervalSet } from './intervals.js'
 * @typedef {'correct'|'incorrect'|'conditional'|'invalid'|'unsupported'} CheckKind
 * @typedef {{line: number, fromLine: number, part?: number, caseLine?: number, kind: CheckKind, code: string, feedback: Msg, lost?: IntervalSet, added?: IntervalSet, lostSeries?: SolutionSeries[], addedSeries?: SolutionSeries[], lostPairs?: Record<string, Node>[], addedPairs?: Record<string, Node>[], witness?: Node, pos?: number, len?: number}} StepCheck
 * @typedef {{v?: string, lang?: string, steps?: boolean, param?: string, want?: 'two-roots'|'one-root'|'has-roots'|'no-roots'|'infinite-roots'|number}} CheckOptions
 * @typedef {{checks: StepCheck[], steps: Step[], firstIssueLine: number|null, complete: boolean|null, hint: Msg|null, v: string, vars?: string[]} & (
 *   {ok: true, kind: 'correct'|'incorrect'|'conditional', valid: boolean|null, answer: {text: Text, tex: Text}} |
 *   {ok: false, kind: 'invalid'|'unsupported', valid: null, reason: Text, pos?: number, len?: number, code: string}
 * )} SolutionCheck
 */

function display(row, result) {
    const { line, node, set, domain, formula } = row;
    const kind = result?.kind ?? 'start';
    const title = msg(`solve.student.title.${kind === 'conditional' && row.system && result.code === 'squared' ? 'pairs' : kind}`, { line });
    return step({
        title: row.part ? msg('solve.student.edited', { title, part: row.part }) : title,
        rule: 'student-' + kind,
        tex: formula,
        text: result?.feedback ?? row.explanation,
        data: {
            line,
            kind,
            code: result?.code,
            node: row.written ?? node,
            periodic: row.periodic ?? row.series,
            arcs: row.arcs ?? row.restrictedArcs,
            interval: row.interval,
            index: row.index,
            set,
            domain,
            part: row.part,
            depth: row.depth,
            caseLine: row.caseLine,
            header: row.header,
            parameter: row.parameter,
            differentiation: row.differentiation,
            integration: row.integration,
            limiting: row.limiting,
            study: row.study,
            join: row.join,
            branches: row.branches?.map((b) => b.written ?? b.node ?? b.set ?? b.branches?.map((item) => item.written ?? item.node)),
        },
    });
}

/**
 * Check each transition independently. Line numbers are one-based, including blank lines in pasted text.
 * @param {string | readonly (string | Node)[]} input
 * @param {CheckOptions} [opts]
 * @param {Function} [readCalculus] Supplied by the API layer to keep solving independent of calculus.
 * @returns {SolutionCheck}
 */
export function checkSolution(input, opts = {}, readCalculus) {
    const ctx = { v: opts.v, lang: opts.lang, afterRelation: false };
    const items = outline(input);
    const special = parameterWork(items, opts) ?? readCalculus?.(items, opts);
    const { entries, last, missing } = special ?? readWork(items, ctx, compare);
    if (special) ctx.v = special.v ?? special.a;
    const checks = [];
    const steps = [];
    let error;
    // A conditional step in one case cannot be cleared by a different case.
    const outstanding = new Map();
    for (const { row, from: previous, result: header } of entries) {
        const { line, caseLine } = row;
        const result =
            header ??
            (previous ? explainSubstitution(previous, row, compare(previous, row, ctx.v ?? 'x', outstanding.get(caseLine)?.required)) : row.kind ? row : null);
        if (opts.steps !== false) steps.push(display(row, result));
        if (previous) {
            const { formula: _, ...detail } = result;
            const check = { ...detail, fromLine: previous.line, line };
            if (row.part) check.part = row.part;
            if (caseLine) check.caseLine = caseLine;
            checks.push(check);
            if (check.code === 'squared' && !outstanding.has(caseLine))
                outstanding.set(caseLine, { required: previous.system ?? previous.set, line, hint: row.pendingHint });
            if (check.code === 'verified') outstanding.delete(caseLine);
            // Two successive squares can leave different checks on different lines.
            if (row.signReview !== undefined) {
                if (row.signReview) outstanding.set(caseLine, row.signReview);
                else outstanding.delete(caseLine);
            }
        }
        if (result && result.kind !== 'correct' && result.kind !== 'conditional') {
            error ??= { ...result, line };
            outstanding.delete(caseLine);
        }
    }
    const pending = [...outstanding.values()].sort((a, b) => a.line - b.line)[0];
    if (!error && entries.length < 2) error = { kind: 'invalid', line: null, feedback: msg('solve.student.input'), code: 'input' };
    const line = error?.line ?? pending?.line ?? missing ?? null;
    const complete = error ? (error.kind === 'incorrect' ? false : null) : pending || missing ? false : (special?.complete ?? completed(last, ctx.vars));
    const hint =
        !error && missing && !pending
            ? msg('solve.student.hint.cases')
            : last && !complete && (!error || (error.code === 'input' && !last.kind))
              ? (pending?.hint ?? special?.hint ?? nextHint(last, pending))
              : null;
    const common = { v: ctx.v ?? ctx.vars?.[0] ?? 'x', vars: ctx.vars, steps, checks, firstIssueLine: line, complete, hint };
    if (error && error.kind !== 'incorrect') {
        return { ...common, ok: false, kind: error.kind, valid: null, reason: error.feedback, code: error.code, pos: error.pos, len: error.len };
    }
    const kind = error ? 'incorrect' : pending || missing ? 'conditional' : 'correct';
    let summary = kind;
    if (kind === 'conditional' && !pending) summary = 'cases';
    else if (kind === 'conditional' && ctx.vars) summary = 'pairs';
    else if (kind === 'correct' && complete != null) summary = complete ? 'finished' : 'progress';
    const text = msg(`solve.student.summary.${summary}`, { line });
    const answer = { text, tex: eachLanguage((l) => `\\text{${text.in(l)}}`) };
    return { ...common, ok: true, kind, valid: kind === 'conditional' ? null : !error, answer };
}

/**
 * Check a single transition using the same verdicts as checkSolution.
 * @param {string | Node} before
 * @param {string | Node} after
 * @param {CheckOptions} [opts]
 * @returns {SolutionCheck}
 */
export function checkStep(before, after, opts = {}) {
    return checkSolution([before, after], opts);
}
