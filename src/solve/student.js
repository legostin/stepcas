// solve/student — read one line of a student's work, preserving its domain before any cancellation.

import { radicalSign } from './surd.js';
import { add, neg, freeVars, isConst, list, nodeSize, nodeSome, numValue, rel, substitute, sym } from '../core/ast.js';
import { parse } from '../core/parse.js';
import { MathError } from '../core/rational.js';
import { eachLanguage, msg, wordsPattern } from '../i18n/index.js';
import { approxOf, exactZero, simp, tex } from './common.js';
import { solveEquation } from './equation.js';
import { domainSet, solveInequality } from './inequality.js';
import { IntervalSet, intervalTex, parseIntervalSet, parseNamedSet } from './intervals.js';
import { phaseOf } from './periods.js';
import { expressionDomain, indexedIntervals, integerSuffix } from './arcwork.js';
import { trigPreimage } from './trigineq.js';
import { trigAtom } from './trigexact.js';
import { indexedLine, trigLine } from './trigwork.js';
import { ratParts } from './signs.js';

const relation = (n) => n.type === 'rel' || n.type === 'chain';
const equation = (n) => n.type === 'rel' && n.op === '=';
const unknown = () => ({ kind: 'unsupported', code: 'unknown', feedback: msg('solve.student.unknown') });

// A numeric search can disprove a proposed root but cannot certify that no others exist.
function usable(set) {
    return set && set.parts.every((p) => [p.lo, p.hi].every((e) => !e || (!e.approx && Number.isFinite(e.x))));
}

export function solutions(n, v) {
    if (n.type === 'chain') {
        let set = IntervalSet.all();
        for (const [i, op] of n.ops.entries()) {
            const part = solutions(rel(op, n.items[i], n.items[i + 1]), v);
            if (!part) return null;
            set = set.intersect(part);
        }
        return set;
    }
    // An identity may become a constant only after expansion. The caller still intersects
    // with the domain of the unsimplified line, e.g. (x²-1)/(x-1) = x+1.
    const difference = add(n.lhs, neg(n.rhs));
    const parts = ratParts(difference, v);
    if (parts && (parts.N.isZero() || (parts.N.degree === 0 && parts.L.degree === 0))) {
        const sign = parts.N.isZero() ? 0 : parts.N.lead.sign() * parts.L.lead.sign();
        const holds = { '=': sign === 0, '!=': sign !== 0, '<': sign < 0, '>': sign > 0, '<=': sign <= 0, '>=': sign >= 0 };
        return holds[n.op] ? IntervalSet.all() : IntervalSet.empty();
    }
    if (!freeVars(n).length) return null;
    if (!equation(n)) {
        const r = solveInequality(n, v, { steps: false });
        return r.approx || r.signChart?.points.some((p) => p.approx) || !usable(r.set) ? null : r.set;
    }
    const r = solveEquation(n, v, { steps: false });
    if (r.numeric || r.periodic || r.families || r.odzPartial || r.roots.some((x) => x.approxOnly || !Number.isFinite(x.approx))) return null;
    if (r.kind === 'none') return IntervalSet.empty();
    if (r.kind === 'roots') return IntervalSet.points(r.roots.map((x) => x.node));
    return usable(r.set) ? r.set : null;
}

// domainSet handles variable restrictions. Refuse undefined constant parts (also 1/(x-x))
// and functions with restrictions that the domain collector does not cover.
export function unsafe(n) {
    if (isConst(n)) return n.name === 'i' || n.name === 'inf';
    if (n.type === 'div' && exactZero(n.den) === true) return true;
    if (n.type === 'fn') {
        if (['fact', 'coth', 'acosh', 'atanh'].includes(n.name)) return true;
        if (n.name === 'root' && !numValue(n.args[1])?.isPos()) return true;
        if (n.name === 'log' && !freeVars(n.args[0]).length) {
            const base = approxOf(n.args[0]);
            if (!(base > 0) || base === 1) return true;
        }
    }
    if (n.type === 'pow' && !freeVars(n.base).length && freeVars(n.exp).length && !(approxOf(n.base) > 0)) return true;
    if (n.type !== 'fn' && n.type !== 'pow' && n.type !== 'div') return false;
    const s = simp(n);
    return !s || (!freeVars(s).length && !Number.isFinite(approxOf(s)));
}

function setNotation(s, afterRelation) {
    // A list of radical roots can start and end with parentheses too,
    // for instance (1-sqrt(5))/2, (3+sqrt(7)). Its separator is outside
    // the first pair of brackets. Only an interior one denotes an interval.
    if (afterRelation && /^\s*\(.*[,;].*[)\]]\s*$/.test(s) && !/[∪∈]|\\cup|\sU\s/.test(s)) {
        let depth = 0;
        for (const ch of s) {
            if (ch === '(') depth++;
            if ((ch === ')' || ch === ']') && --depth === 0) break;
            if (depth === 1 && (ch === ',' || ch === ';')) return true;
        }
        return false;
    }
    return (
        /[∈∪∅ℝ]|^\s*[a-zA-Z]\s+in\b|^\s*[{[]|\\(?:in\b|cup|emptyset|varnothing|mathbb)/.test(s) ||
        (afterRelation && /^\s*\(.*[,;].*[)\]]\s*$/.test(s)) ||
        new RegExp(`^\\s*(?:R|${wordsPattern('none')}|${wordsPattern('all')})\\s*$`, 'i').test(s)
    );
}

// Definitions store fully expanded expressions. Share the original AST with
// the renderer, and only pass the expanded tree to the mathematical checks.
export function expandNames(written, names) {
    if (!names) return { node: written };
    const using = freeVars(written).filter((v) => Object.hasOwn(names, v));
    if (!using.length) return { node: written };
    const node = substitute(written, names);
    if (nodeSize(node) > 1024) throw new RangeError();
    return { node, written, using: using.map((v) => rel('=', sym(v), names[v])) };
}

// A set written in a temporary variable represents its inverse image.
// Every boundary problem must itself have an exact solution.
function preimage(value, set, v) {
    const domain = domainSet(value, v);
    if (!usable(domain) || !usable(set) || set.parts.length > 64) return null;
    let result = IntervalSet.empty();
    const points = new Set(set.pointList);
    for (const { lo, hi, loC, hiC } of set.parts) {
        const bounds = points.has(lo)
            ? [['=', lo]]
            : [
                  [loC ? '>=' : '>', lo],
                  [hiC ? '<=' : '<', hi],
              ];
        let part = domain;
        for (const [op, end] of bounds) {
            if (!end) continue;
            const side = solutions(rel(op, value, end.node), v);
            if (!usable(side) || !comparable(side, part)) return null;
            part = part.intersect(side);
        }
        if (!comparable(result, part)) return null;
        result = result.union(part);
    }
    return result;
}

// An intermediate line can state a range of function values directly,
// without introducing a temporary variable. Its inverse image is a set of angles.
function functionRange(input, ctx) {
    if (typeof input !== 'string') return null;
    const match = /^\s*(\\?[a-zA-Z]+\s*\(.*?\))\s*(?:∈|\\in\b|\bin\b)\s*(.+)$/.exec(input);
    if (!match) return null;
    const value = parse(match[1], { lang: ctx.lang });
    if (!trigAtom(value)) return null;
    const vars = freeVars(value);
    if (vars.length !== 1 || (ctx.v && ctx.v !== vars[0])) {
        return { kind: 'unsupported', code: 'variable', feedback: msg('solve.student.variable') };
    }
    if (/[∈<>=≤≥≠]|\\in\b|\bin\b/.test(match[2])) return unknown();
    ctx.v ??= vars[0];
    const set = parseIntervalSet(match[2], ctx.lang, ctx.v);
    const formula = eachLanguage((l) => tex(value, l) + ' \\in ' + intervalTex(set, l));
    const arcs = usable(set) && trigPreimage(value, set, ctx.v);
    return arcs ? { arcs, formula } : { formula, ...unknown() };
}

// The variable belongs to the whole derivation, including each alternative.
export function studentLine(input, ctx) {
    let formula;
    try {
        // Localised solver answers such as "No roots." can be pasted verbatim.
        if (
            typeof input === 'string' &&
            input.trimEnd().endsWith('.') &&
            new RegExp(`^\\s*(?:${wordsPattern('none')}|${wordsPattern('all')})\\.\\s*$`, 'i').test(input)
        )
            input = input.trimEnd().slice(0, -1);
        if (ctx.names) {
            const constants = Object.entries(ctx.names).filter(([, n]) => !freeVars(n).length);
            if (constants.length) ctx = { ...ctx, angles: Object.fromEntries(constants) };
        }
        const range = functionRange(input, ctx);
        if (range) return range;
        const indexedSet = indexedIntervals(input, ctx);
        if (indexedSet) return indexedSet;
        const setInput = typeof input === 'string' && setNotation(input, ctx.afterRelation);
        if (!setInput || integerSuffix.test(input)) {
            const indexed = indexedLine(input, ctx);
            if (indexed) return indexed;
        }
        if (setInput) {
            const v = ctx.v ?? 'x';
            const letter = /^\s*([a-zA-Z])\s*(?:∈|\\in\b|\bin\b)/.exec(input)?.[1];
            const name = letter && ctx.names?.[letter] ? letter : v;
            const set = parseNamedSet(input, ctx.lang, name, ctx.angles);
            formula = eachLanguage((l) => `${tex(sym(name), l)} \\in ${intervalTex(set, l)}`);
            if (name === v) return { set, formula };
            const value = ctx.names[name];
            if (trigAtom(value)) {
                const arcs = trigPreimage(value, set, v);
                return arcs ? { arcs, formula, using: [rel('=', sym(name), value)] } : { formula, ...unknown() };
            }
            const original = preimage(value, set, v);
            return original ? { set: original, formula, using: [rel('=', sym(name), value)] } : { formula, ...unknown() };
        }
        const written = typeof input === 'string' ? parse(input, { lang: ctx.lang, vars: ctx.v ? [ctx.v] : [] }) : input;
        if (!written?.type) return { kind: 'invalid', code: 'input', feedback: msg('solve.student.input') };
        formula = eachLanguage((l) => tex(written, l));
        const { node, using } = expandNames(written, ctx.names);
        if (using) {
            // Expand the shorthand t=1, 4 before replacing t with x².
            const first = written.items?.[0];
            const rest = written.items?.slice(1);
            if (written.type === 'list' && equation(first) && ctx.names[first.lhs.name] && rest.every((n) => !relation(n) && !freeVars(n).length)) {
                return studentLine(list(first, ...rest.map((n) => rel('=', first.lhs, n))), ctx);
            }
            const row = studentLine(node, { ...ctx, names: undefined });
            return { ...row, written, using: using.some((def) => freeVars(def.rhs).length) ? using : undefined, formula };
        }
        const vars = freeVars(node);
        if (vars.length > 1 || (vars.length && ctx.v && vars[0] !== ctx.v)) {
            return { formula, kind: 'unsupported', code: 'variable', feedback: msg('solve.student.variable') };
        }
        ctx.v ??= vars[0];
        const v = ctx.v ?? 'x';
        const rows = node.type === 'list' ? node.items : [node];
        const main = rows[0];
        const trig = trigLine(node, v, formula);
        if (trig) return trig;
        if (!relation(main) && rows.slice(1).every((n) => relation(n) && !equation(n)) && nodeSome(node, (n) => trigAtom(n) && freeVars(n).includes(v))) {
            if (!freeVars(main).length && nodeSome(main, unsafe)) return { formula, ...unknown() };
            const trigDomain = expressionDomain(main, rows.slice(1), v);
            if (trigDomain) return { node, main, formula, trigDomain };
        }
        if (nodeSome(node, unsafe)) return { formula, ...unknown() };
        // Accept a bare list of roots after an equation, including the shorthand x=2, -2.
        const values = equation(main) && main.lhs.name === v && rows.length > 1 ? [main.rhs, ...rows.slice(1)] : rows;
        if (ctx.afterRelation && values.every((n) => !relation(n) && !freeVars(n).length)) {
            const set = IntervalSet.points(values);
            if (!usable(set)) return { formula, ...unknown() };
            return { set, formula: eachLanguage((l) => `${tex(sym(v), l)} \\in ${intervalTex(set, l)}`) };
        }
        // Leading equations are alternatives. Trailing inequalities restrict the whole line.
        let count = 1;
        if (equation(main)) while (count < rows.length && equation(rows[count])) count++;
        if (rows.slice(count).some((n) => !relation(n) || equation(n))) {
            return { formula, kind: 'unsupported', code: 'list', feedback: msg('solve.student.list') };
        }
        let domain = IntervalSet.all();
        let set = count > 1 ? IntervalSet.empty() : null;
        for (const [i, row] of rows.entries()) {
            const d = domainSet(row, v);
            if (!usable(d)) return { formula, ...unknown() };
            const part = relation(row) ? solutions(row, v) : null;
            if (relation(row) && !usable(part)) return { formula, ...unknown() };
            if (count > 1 && i < count) set = set.union(part.intersect(d));
            else if (i === 0) {
                domain = d;
                set = part;
            } else domain = domain.intersect(d).intersect(part);
        }
        if (!set && domain.isEmpty()) return { formula, ...unknown() };
        return { formula, node, main: count > 1 ? null : main, domain, set: set?.intersect(domain) };
    } catch (e) {
        if (e.code === 'angle-limit') return { kind: 'unsupported', code: e.code, feedback: e.msg };
        if (e instanceof MathError && !formula) return { kind: 'invalid', code: e.code, feedback: e.msg, pos: e.pos, len: e.len };
        return { formula, ...unknown() };
    }
}

// Do not let the interval library's floating-point tolerance promote a near miss to an identity.
export function comparable(a, b) {
    const ends = (s) => s.parts.flatMap((p) => [p.lo, p.hi]).filter(Boolean);
    const right = ends(b);
    for (const x of ends(a)) {
        for (const y of right) {
            if ((x.q && y.q) || Math.abs(x.x - y.x) > 1e-10 * Math.max(1, Math.abs(x.x), Math.abs(y.x))) continue;
            if (phaseOf(x.node) && phaseOf(y.node)) continue;
            const difference = add(x.node, neg(y.node));
            if (radicalSign(difference) === null && exactZero(difference) !== true) return false;
        }
    }
    return true;
}
