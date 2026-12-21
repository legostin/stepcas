// solve/branches — alternatives, simultaneous conditions, and numbered edits that keep the other parts in place.

import { freeVars, nodeSome, numValue } from '../core/ast.js';
import { parse } from '../core/parse.js';
import { linearForm } from '../core/poly.js';
import { MathError } from '../core/rational.js';
import { eachLanguage, inLanguage, msg, wordsPattern } from '../i18n/index.js';
import { matRref } from '../linalg/index.js';
import { tex } from './common.js';
import { IntervalSet } from './intervals.js';
import { studentLine } from './student.js';
import { casesTex } from './systems.js';

const badPart = () => ({ kind: 'invalid', code: 'part', feedback: msg('solve.student.part') });
const unsupported = () => ({ kind: 'unsupported', code: 'system', feedback: msg('solve.student.system') });

function split(input) {
    if (typeof input !== 'string') return { parts: [{ value: input, offset: 0 }] };
    const separator = new RegExp(`(?:\\s+(?:${wordsPattern('or')})\\s+|∨)|(\\s+(?:${wordsPattern('and')})\\s+|∧)`, 'gi');
    const parts = [];
    let offset = 0;
    let join;
    for (const m of input.matchAll(separator)) {
        const op = m[1] ? 'and' : 'or';
        if (join && op !== join) return { kind: 'unsupported', code: 'mixed-logic', feedback: msg('solve.student.mixedLogic') };
        join = op;
        parts.push({ value: input.slice(offset, m.index), offset });
        offset = m.index + m[0].length;
    }
    parts.push({ value: input.slice(offset), offset });
    return { parts, join };
}

function formulaOf(branches, join) {
    return eachLanguage((l) => {
        const lines = branches.map((b) => {
            const s = inLanguage(b.formula, l);
            return b.join ? `\\left(${s}\\right)` : s;
        });
        return join === 'and' ? casesTex(lines) : lines.join(`\\quad\\text{${msg('solve.student.or').in(l)}}\\quad `);
    });
}

// Row operations preserve a consistent system exactly when the augmented matrices
// have the same nonzero rows in reduced row echelon form. All contradictions mean ∅.
function system(nodes, variables) {
    const matrix = [];
    for (const n of nodes) {
        if (n.type !== 'rel' || n.op !== '=' || freeVars(n).some((v) => !variables.includes(v))) return unsupported();
        // Reject hidden restrictions before linearForm can cancel a variable denominator.
        if (
            nodeSome(
                n,
                (x) =>
                    x.type === 'fn' ||
                    (x.type === 'div' && !numValue(x.den)?.sign()) ||
                    (x.type === 'pow' && (!numValue(x.exp)?.isInt() || numValue(x.exp).isNeg())),
            )
        )
            return unsupported();
        const form = linearForm(n, variables);
        if (!form) return unsupported();
        matrix.push([...variables.map((v) => form.coeffs[v]), form.constant.neg()]);
    }
    const reduced = matRref(matrix);
    const empty = reduced.pivots.includes(variables.length);
    const rows = reduced.matrix.a.slice(0, reduced.rank);
    const branches = nodes.map((node) => ({ node, formula: eachLanguage((l) => tex(node, l)) }));
    return { system: { rows, empty }, branches, join: 'and', formula: formulaOf(branches, 'and') };
}

export function sameSystem(a, b) {
    if (a.empty || b.empty) return a.empty === b.empty;
    return a.rows.length === b.rows.length && a.rows.every((row, i) => row.every((q, j) => q.eq(b.rows[i][j])));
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

export function workLine(input, ctx, previous) {
    const prefix = typeof input === 'string' && /^\s*(\d+)\)\s*/.exec(input);
    const part = prefix ? Number(prefix[1]) : null;
    if (prefix && (!part || !previous?.branches?.[part - 1])) return badPart();
    const start = prefix ? prefix[0].length : 0;
    const spec = split(prefix ? input.slice(start) : input);
    if (spec.kind) return spec;
    const join = prefix ? previous.join : spec.join;
    const branches = prefix ? [...previous.branches] : [];
    let offset = start;
    try {
        if (ctx.vars || (join === 'and' && !previous && !ctx.v)) {
            if (ctx.vars && (spec.join === 'or' || (prefix && spec.join))) return unsupported();
            if (ctx.vars && !join && typeof input === 'string' && new RegExp(`^\\s*(?:∅|\\{\\s*\\}|${wordsPattern('none')})\\s*$`, 'i').test(input))
                return { system: { empty: true, rows: [] }, formula: '\\varnothing' };
            const nodes = prefix ? branches.map((b) => b.node) : [];
            for (const p of spec.parts) {
                offset = start + p.offset;
                const node = typeof p.value === 'string' ? parse(p.value, { lang: ctx.lang }) : p.value;
                if (prefix) nodes[part - 1] = node;
                else nodes.push(node);
            }
            const vars = ctx.vars ?? [...new Set(nodes.flatMap(freeVars))].sort();
            if (vars.length > 1) {
                const row = system(nodes, vars);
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
