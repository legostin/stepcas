// solve/branches — alternatives, simultaneous conditions, and numbered edits that keep the other parts in place.

import { freeVars, list, rel, sym } from '../core/ast.js';
import { parse } from '../core/parse.js';
import { MathError } from '../core/rational.js';
import { eachLanguage, inLanguage, msg, wordsPattern } from '../i18n/index.js';
import { systemOf, unionSystems } from './systemcheck.js';
import { tex } from './common.js';
import { IntervalSet } from './intervals.js';
import { studentLine } from './student.js';
import { casesTex } from './systems.js';

const badPart = () => ({ kind: 'invalid', code: 'part', feedback: msg('solve.student.part') });
const unsupported = () => ({ kind: 'unsupported', code: 'system', feedback: msg('solve.student.system') });
const mixed = () => ({ kind: 'unsupported', code: 'mixed-logic', feedback: msg('solve.student.mixedLogic') });

// "and" binds within each "or" case. A parenthesised disjunction can instead occupy one row.
function separate(input, op) {
    if (typeof input !== 'string') return [{ value: input, offset: 0 }];
    const separator = new RegExp(`\\s+(?:${wordsPattern(op)})\\s+|${op === 'and' ? '∧' : '∨'}`, 'gi');
    const parts = [];
    let offset = 0;
    let depth = 0;
    let j = 0;
    for (const m of input.matchAll(separator)) {
        for (; j < m.index; j++) {
            if ('([{'.includes(input[j])) depth++;
            if (')]}'.includes(input[j])) depth--;
        }
        if (depth) continue;
        parts.push({ value: input.slice(offset, m.index), offset });
        offset = m.index + m[0].length;
    }
    parts.push({ value: input.slice(offset), offset });
    return parts;
}

function split(input) {
    const cases = separate(input, 'or');
    if (cases.length > 1) return { parts: cases, join: 'or' };
    const parts = separate(input, 'and');
    return { parts, join: parts.length > 1 ? 'and' : undefined };
}

function unwrap(p) {
    const m = typeof p.value === 'string' && /^(\s*\()(.*)\)\s*$/.exec(p.value);
    if (!m) return p;
    let depth = 0;
    for (const ch of m[2]) {
        if (ch === '(') depth++;
        if (ch === ')' && --depth < 0) return p;
    }
    return depth ? p : { value: m[2], offset: p.offset + m[1].length };
}

function formulaOf(branches, join) {
    return eachLanguage((l) => {
        const lines = branches.map((b) => {
            const s = inLanguage(b.formula, l);
            return b.join && !b.system ? `\\left(${s}\\right)` : s;
        });
        return join === 'and' ? casesTex(lines) : lines.join(`\\quad\\text{${msg('solve.student.or').in(l)}}\\quad `);
    });
}

function systemRow(nodes, variables) {
    const system = systemOf(nodes, variables);
    if (!system) return unsupported();
    const branches = nodes.map((node) => {
        if (node.type !== 'list') return { node, formula: eachLanguage((l) => tex(node, l)) };
        const items = node.items.map((n) => ({ node: n, formula: eachLanguage((l) => tex(n, l)) }));
        return { node, join: 'or', formula: formulaOf(items, 'or') };
    });
    return { system, branches, join: 'and', formula: formulaOf(branches, 'and') };
}

function systemCases(branches) {
    const system = unionSystems(branches.map((b) => b.system));
    return system ? { system, branches, join: 'or', formula: formulaOf(branches, 'or') } : unsupported();
}

// A coordinate pair is meaningful only after the variables have been established.
// A semicolon leaves a decimal comma inside either coordinate unambiguous.
function coordinates(p, vars, read) {
    if (vars?.length !== 2 || typeof p.value !== 'string') return null;
    const inner = unwrap(p);
    if (inner === p || /[=<>]/.test(inner.value)) return null;
    const separator = inner.value.includes(';') ? ';' : ',';
    const values = inner.value.split(separator);
    if (values.length !== 2) return null;
    const nodes = values.map((value, i) => read({ value, offset: inner.offset + (i ? values[0].length + 1 : 0) }));
    if (nodes.some((n) => freeVars(n).length)) return null;
    return nodes.map((n, i) => rel('=', sym(vars[i]), n));
}

function combine(branches, join) {
    let set = join === 'or' ? IntervalSet.empty() : IntervalSet.all();
    for (const b of branches) {
        if (!b.set) return unsupported();
        set = join === 'or' ? set.union(b.set) : set.intersect(b.set);
    }
    return { set, formula: formulaOf(branches, join), branches, join };
}

function movedError(part, offset) {
    return { ...part, pos: part.pos == null ? part.pos : part.pos + offset };
}

function singleVariable(spec, ctx, start) {
    const parts = [];
    for (const p of spec.parts) {
        const row = studentLine(p.value, ctx);
        if (row.kind) return movedError(row, start + p.offset);
        parts.push(row);
    }
    if (spec.join) return combine(parts, spec.join);
    const row = parts[0];
    // A semicolon list of equations has always meant alternatives in student work.
    if (row.node?.type === 'list' && row.node.items.every((n) => n.type === 'rel' && n.op === '=')) {
        return { ...row, branches: row.node.items.map((n) => studentLine(n, ctx)), join: 'or' };
    }
    return row;
}

export function mergeCases(rows) {
    if (rows.length === 1) return rows[0];
    return rows[0].system ? systemCases(rows) : combine(rows, 'or');
}

export function workLine(input, ctx, previous, scope = {}) {
    const marker = typeof input === 'string' && /^\s*(\d+)\)\s*/.exec(input);
    const prefix = marker || scope.part;
    const part = marker ? Number(marker[1]) : scope.part;
    if (prefix && (!part || !previous?.branches?.[part - 1])) return badPart();
    const start = marker ? marker[0].length : 0;
    const spec = split(marker ? input.slice(start) : input);
    const join = prefix ? previous.join : spec.join;
    const branches = prefix ? [...previous.branches] : [];
    let offset = start;
    function read(p) {
        offset = start + p.offset;
        return typeof p.value === 'string' ? parse(p.value, { lang: ctx.lang }) : p.value;
    }
    function equation(p) {
        const inner = unwrap(p);
        const parts = separate(inner.value, 'or');
        return parts.length === 1 ? read(p) : list(parts.map((q) => read({ value: q.value, offset: inner.offset + q.offset })));
    }
    function group(p) {
        const inner = unwrap(p);
        const rows = separate(inner.value, 'and');
        if (rows.length === 1) return coordinates(p, ctx.vars, read);
        return rows.map((q) => equation({ value: q.value, offset: inner.offset + q.offset }));
    }
    try {
        if (spec.join === 'or' && !prefix) {
            const groups = spec.parts.map(group);
            if (groups.some(Boolean)) {
                if (groups.some((g) => !g)) return mixed();
                const vars = ctx.vars ?? [...new Set(groups.flat(1).flatMap(freeVars))].sort();
                if (vars.length !== 2 || ctx.v) return mixed();
                const row = systemCases(groups.map((g) => systemRow(g, vars)));
                if (!row.kind) ctx.vars = vars;
                return row;
            }
        }
        if (ctx.vars || (join === 'and' && !previous && !ctx.v)) {
            if (ctx.vars && !join && typeof input === 'string' && new RegExp(`^\\s*(?:∅|\\{\\s*\\}|${wordsPattern('none')})\\s*$`, 'i').test(input))
                return { system: { empty: true, rows: [], pairs: [] }, formula: '\\varnothing' };
            const full = { value: marker ? input.slice(start) : input, offset: 0 };
            if (prefix && previous.join === 'or') {
                const nodes = group(full);
                if (!nodes) return unsupported();
                branches[part - 1] = systemRow(nodes, ctx.vars);
                return { ...systemCases(branches), part };
            }
            if (!prefix && scope.condition && spec.join !== 'and' && !group(full)) {
                const row = systemRow([scope.condition, equation(full)], ctx.vars);
                if (row.system?.pairs) row.system.nonlinear = true;
                return row;
            }
            if (!prefix && spec.join === 'or') {
                const node = equation(full);
                return freeVars(node).length === 1 ? systemRow([node], ctx.vars) : unsupported();
            }
            if (prefix && spec.join === 'and') return badPart();
            const nodes = prefix ? branches.map((b) => b.node) : spec.join ? spec.parts.map(equation) : (group(full) ?? [read(full)]);
            if (prefix) nodes[part - 1] = equation(full);
            const vars = ctx.vars ?? [...new Set(nodes.flatMap(freeVars))].sort();
            if (vars.length > 1) {
                const row = systemRow(nodes, vars);
                if (!row.kind) ctx.vars = vars;
                return { ...row, part };
            }
        }
        const row = singleVariable(spec, ctx, start);
        if (!prefix || row.kind) return row;
        branches[part - 1] = row;
        return { ...combine(branches, join), part };
    } catch (e) {
        if (e instanceof MathError) return movedError({ kind: 'invalid', code: e.code, feedback: e.msg, pos: e.pos, len: e.len }, offset);
        return unsupported();
    }
}
