// solve/branches — alternatives, simultaneous conditions, and numbered edits that keep the other parts in place.

import { freeVars, list, rel, substitute, sym } from '../core/ast.js';
import { parse } from '../core/parse.js';
import { MathError } from '../core/rational.js';
import { eachLanguage, inLanguage, msg, notation, wordsPattern } from '../i18n/index.js';
import { checkChain } from './vietawork.js';
import { equalAtPair } from './pairs.js';
import { hasCoordinates } from './coordinates.js';
import { affineSystem, systemOf, unionSystems } from './systemcheck.js';
import { polynomialEquation } from './systemdomain.js';
import { tex } from './common.js';
import { integerSuffix } from './arcwork.js';
import { combineArcs, asArcs } from './arcs.js';
import { boundedStart, restrictSeries } from './trigwork.js';
import { combinePeriods } from './periods.js';
import { IntervalSet } from './intervals.js';
import { expandNames, studentLine } from './student.js';
import { casesTex, sortVars } from './systems.js';

const badPart = () => ({ kind: 'invalid', code: 'part', feedback: msg('solve.student.part') });
const unsupported = () => ({ kind: 'unsupported', code: 'system', feedback: msg('solve.student.system') });
const mixed = () => ({ kind: 'unsupported', code: 'mixed-logic', feedback: msg('solve.student.mixedLogic') });

// "and" binds within each "or" case. A parenthesised disjunction can instead occupy one row.
function separate(input, op) {
    if (typeof input !== 'string') return [{ value: input, offset: 0 }];
    const separator = new RegExp(`\\s+(?:${wordsPattern(op)})\\s+|${op === 'and' ? '∧' : '∨'}`, 'gi');
    return partition(input, separator);
}

function partition(input, separator) {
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

function split(input, allowPairs) {
    // Solver text uses "(a, b), (c, d)" or "(a; b); (c; d)". Only interpret
    // punctuation at depth zero, after the system has established both axes.
    if (allowPairs && typeof input === 'string' && !/[=<>]/.test(input)) {
        const set = /^(\s*\{)(.*)\}\s*$/.exec(input);
        const tuples = partition(set ? set[2] : input, /[,;]/g);
        if ((set || tuples.length > 1) && tuples.every((p) => unwrap(p) !== p)) {
            const offset = set?.[1].length ?? 0;
            return { parts: tuples.map((p) => ({ ...p, offset: p.offset + offset })), join: 'or' };
        }
    }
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

function systemRow(inputs, variables, names, selecting, anchors = []) {
    // Keep the spelling and expanded meaning of untouched numbered equations.
    const rows = inputs.map((n) => (n.node ? n : expandNames(n, names)));
    const nodes = rows.map((r) => r.node);
    // A heading such as x+y=√10 only filters already known pairs. Its
    // entire solution curve need not be representable as a system.
    const filter =
        selecting &&
        nodes.length === 1 &&
        (polynomialEquation(nodes[0], variables) || ((rows[0].using || hasCoordinates(nodes[0])) && nodes[0].type === 'rel' && nodes[0].op === '='));
    // Inside x=a: the two remaining equations are numbered 1 and 2.
    // An explicit triple always stands on its own, including any wrong x.
    const implied = variables.length === 3 && !filter && nodes.length + anchors.length === 3 ? anchors : [];
    const system = filter ? null : systemOf([...implied, ...nodes], variables);
    if (!system && !filter) return unsupported();
    const branches = rows.map((row) => {
        if (row.formula) return row;
        // A numbered root is a known constant, so using it can finish a pair.
        if (row.using && row.using.every((d) => !freeVars(d.rhs).length)) row = { ...row, using: undefined };
        const node = row.written ?? row.node;
        if (node.type !== 'list') return { ...row, formula: eachLanguage((l) => tex(node, l)) };
        const items = node.items.map((n) => ({ node: n, formula: eachLanguage((l) => tex(n, l)) }));
        return { ...row, join: 'or', formula: formulaOf(items, 'or') };
    });
    return { system, implied, branches, join: 'and', formula: formulaOf(branches, 'and') };
}

function systemCases(branches) {
    const system = unionSystems(branches.map((b) => b.system));
    return system ? { system, branches, join: 'or', formula: formulaOf(branches, 'or') } : unsupported();
}

// A semicolon leaves a decimal comma inside a coordinate unambiguous.
function tupleValues(p, vars, read) {
    if (!vars || typeof p.value !== 'string') return null;
    const inner = unwrap(p);
    if (inner === p || /[=<>]/.test(inner.value)) return null;
    // A semicolon in root(2;4) is an argument separator, not a tuple separator.
    const semicolons = partition(inner.value, /;/g);
    const parts = semicolons.length > 1 ? semicolons : partition(inner.value, /,/g);
    if (parts.length !== vars.length) return null;
    return parts.map(({ value, offset }) => read({ value, offset: inner.offset + offset }));
}

function coordinates(p, vars, read, names) {
    const nodes = tupleValues(p, vars, read);
    if (!nodes || nodes.some((n) => freeVars(expandNames(n, names).node).length)) return null;
    return nodes.map((n, i) => rel('=', sym(vars[i]), n));
}

function parametric(input, vars, read) {
    const m = /^(\s*\(.*\))\s*[,;]\s*([\p{L}](?:\s*[,;]\s*[\p{L}])*)(?:\s*∈\s*|\s+in\s+)[Rℝ]\s*$/u.exec(input);
    if (!m) return null;
    const nodes = tupleValues({ value: m[1], offset: 0 }, vars, read);
    const parameters = m[2].split(/\s*[,;]\s*/);
    if (!nodes || parameters.some((t) => !freeVars(sym(t)).length)) return unsupported();
    const system = affineSystem(nodes, parameters, vars);
    if (!system) return unsupported();
    const formula = eachLanguage((l) => {
        const items = nodes.map((n) => tex(n, l)).join(notation(l).listTex);
        const names = parameters.map((t) => tex(sym(t), l)).join(',\\ ');
        return '\\left(' + items + '\\right),\\quad ' + names + '\\in\\mathbb{R}';
    });
    return { system, formula };
}

function combine(branches, join) {
    if (branches.some((b) => b.arcs)) {
        const arcs = combineArcs(branches.map(asArcs), join);
        return arcs ? { arcs, formula: formulaOf(branches, join), branches, join } : unsupported();
    }
    if (branches.some((b) => b.periodic)) {
        if (branches.some((b) => !b.periodic && !b.set?.isEmpty())) return unsupported();
        const periodic = combinePeriods(
            branches.map((b) => b.periodic ?? []),
            join,
        );
        return periodic ? { periodic, formula: formulaOf(branches, join), branches, join } : unsupported();
    }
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
    const last = spec.parts.at(-1).value;
    // checkStep may start with a family, without the original trig equation.
    // Infer the unknown only from an isolated left-hand side.
    const first = spec.parts[0].value;
    if (!ctx.periodic && !ctx.afterRelation && typeof first === 'string' && /π|pi/i.test(first)) {
        const name = /^\s*([a-zA-Z])\s*(?:=|∈|\bin\b|\\in\b)/.exec(first)?.[1];
        if (name && (!ctx.v || ctx.v === name)) {
            ctx.v = name;
            ctx.periodic = true;
        }
    }
    const index = ctx.periodic && typeof last === 'string' && integerSuffix.exec(last)?.[1];
    if (index) ctx = { ...ctx, index };
    const parts = [];
    for (const p of spec.parts) {
        const row = restrictSeries(studentLine(p.value, ctx), ctx);
        if (row.kind) return movedError(row, start + p.offset);
        parts.push(row);
    }
    if (spec.join) return combine(parts, spec.join);
    const row = parts[0];
    // A semicolon list of equations has always meant alternatives in student work.
    if (row.node?.type === 'list' && row.node.items.every((n) => n.type === 'rel' && n.op === '=')) {
        return {
            ...row,
            branches: (row.written ?? row.node).items.map((n) =>
                restrictSeries(studentLine(n, row.index ? { ...ctx, periodic: true, index: row.index } : ctx), ctx),
            ),
            join: 'or',
        };
    }
    return row;
}

export function mergeCases(rows) {
    if (rows.length === 1) return rows[0];
    return rows[0].system ? systemCases(rows) : combine(rows, 'or');
}

// Inside a case substitute only coordinates the student has already fixed.
// Checking every link prevents a correct last value from masking a bad division.
function coordinateStep(written, ctx, previous, anchors) {
    const n = expandNames(written, ctx.names).node;
    if (n.op !== '=' && !(n.type === 'chain' && n.ops.every((op) => op === '='))) return null;
    const [left, ...values] = n.items ?? [n.lhs, n.rhs];
    const v = left.name;
    if (left.type !== 'sym' || !ctx.vars.includes(v) || anchors.some((a) => freeVars(a).includes(v))) return null;
    const carried = previous.carried ?? (anchors.length === 1 && previous.implied?.length === 2 ? previous.implied[1] : null);
    const fixed = carried && carried.lhs?.name !== v ? [...anchors, carried] : anchors;
    const known = {};
    for (const eq of fixed) {
        if (eq.op !== '=' || eq.lhs.type !== 'sym' || freeVars(eq.rhs).length) return null;
        known[eq.lhs.name] = eq.rhs;
    }
    if (values.some((a) => freeVars(a).some((name) => !Object.hasOwn(known, name)))) return null;
    const formula = eachLanguage((l) => tex(written, l));
    const feedback = msg('solve.triples.coordinate', { v });
    if (values.length > 1) {
        const check = checkChain(values, n.ops.slice(1), known);
        if (check.ok === null) return unsupported();
        if (!check.ok) return { kind: 'incorrect', code: 'triple-arithmetic', feedback: check.explain(feedback), written, formula };
    }
    const fact = rel('=', left, substitute(values.at(-1), known));
    if (fixed.length === 2) return { ...systemRow([fact], ctx.vars, null, false, fixed), written, formula };
    // The first of two remaining coordinates must hold throughout the
    // selected case. Do not silently narrow it to the first matching triple.
    const matches = previous.system.pairs.map((p) => equalAtPair(fact, p));
    if (matches.includes(null)) return unsupported();
    if (matches.includes(false)) return { kind: 'incorrect', code: 'triple-coordinate', feedback, written, formula };
    return { ...previous, carried: fact, written, formula };
}

export function workLine(input, ctx, previous, scope = {}) {
    const marker = typeof input === 'string' && /^\s*(\d+)\)\s*/.exec(input);
    const prefix = marker || scope.part;
    const part = marker ? Number(marker[1]) : scope.part;
    if (prefix && (!part || !previous?.branches?.[part - 1])) return badPart();
    const start = marker ? marker[0].length : 0;
    const spec = split(marker ? input.slice(start) : input, !prefix && [2, 3].includes(ctx.vars?.length));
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
        return parts.length === 1
            ? read(p)
            : list(
                  parts.flatMap((q) => {
                      const node = read({ value: q.value, offset: inner.offset + q.offset });
                      return node.type === 'list' ? node.items : [node];
                  }),
              );
    }
    function group(p) {
        const inner = unwrap(p);
        const rows = separate(inner.value, 'and');
        if (rows.length === 1) {
            const full = coordinates(p, ctx.vars, read, ctx.names);
            if (full || ctx.vars?.length !== 3 || scope.anchors?.length !== 1) return full;
            const [v] = freeVars(scope.anchors[0]);
            return v && freeVars(scope.anchors[0]).length === 1
                ? coordinates(
                      p,
                      ctx.vars.filter((w) => w !== v),
                      read,
                      ctx.names,
                  )
                : null;
        }
        return rows.map((q) => equation({ value: q.value, offset: inner.offset + q.offset }));
    }
    try {
        if (!previous && !prefix) {
            const bounded = boundedStart(input, ctx);
            if (bounded) return bounded;
        }
        if (!prefix && ctx.vars && typeof input === 'string' && /∈|\sin\s/.test(input)) {
            const row = parametric(input, ctx.vars, read);
            if (row) return row;
        }
        if (spec.join === 'or' && !prefix) {
            const groups = spec.parts.map(group);
            if (groups.some(Boolean)) {
                if (groups.some((g) => !g)) return mixed();
                // The two sign cases of a quotient are unions of intersections
                // in the same variable, including after t = sin(x).
                if (ctx.periodic && ctx.v) {
                    const rows = spec.parts.map((p) => {
                        const inner = unwrap(p);
                        return singleVariable(split(inner.value, false), ctx, start + inner.offset);
                    });
                    return rows.find((r) => r.kind) ?? combine(rows, 'or');
                }
                const vars = ctx.vars ?? sortVars(new Set(groups.flat(1).flatMap(freeVars)));
                if (![2, 3].includes(vars.length) || ctx.v) return mixed();
                const row = systemCases(groups.map((g) => systemRow(g, vars, ctx.names, false, scope.anchors)));
                if (!row.kind) ctx.vars = vars;
                return row;
            }
        }
        if (ctx.vars || (join === 'and' && !previous && !ctx.v)) {
            if (ctx.vars && !join && typeof input === 'string' && new RegExp(`^\\s*(?:∅|\\{\\s*\\}|(?:${wordsPattern('none')})\\.?)\\s*$`, 'i').test(input))
                return { system: { empty: true, rows: [], pairs: [] }, formula: '\\varnothing' };
            const full = { value: marker ? input.slice(start) : input, offset: 0 };
            if (prefix && previous.join === 'or') {
                const nodes = group(full);
                if (!nodes) return unsupported();
                branches[part - 1] = systemRow(nodes, ctx.vars, ctx.names, false, scope.anchors);
                return { ...systemCases(branches), part };
            }
            if (ctx.vars?.length === 2 && !prefix && scope.condition && spec.join !== 'and' && !group(full)) {
                const row = systemRow([scope.condition, equation(full)], ctx.vars, ctx.names);
                if (row.system?.pairs) row.system.nonlinear = true;
                return row;
            }
            if (!prefix && spec.join === 'or') {
                const node = equation(full);
                return freeVars(node).length === 1 ? systemRow([node], ctx.vars, ctx.names, false, scope.anchors) : unsupported();
            }
            if (prefix && spec.join === 'and') return badPart();
            const nodes = prefix ? branches : spec.join ? spec.parts.map(equation) : (group(full) ?? [read(full)]);
            if (prefix) nodes[part - 1] = equation(full);
            const vars = ctx.vars ?? sortVars(new Set(nodes.flatMap(freeVars)));
            if (vars.length > 1) {
                let anchors = scope.anchors;
                if (vars.length === 3 && anchors?.length && nodes.length === 1 && !prefix && !scope.selecting && previous.system?.pairs?.length) {
                    const calculation = coordinateStep(nodes[0], ctx, previous, anchors);
                    if (calculation) return calculation;
                    if (previous.carried) anchors = [...anchors, previous.carried];
                }
                const row = systemRow(nodes, vars, ctx.names, scope.selecting, anchors);
                if (!row.kind) ctx.vars = vars;
                return { ...row, part };
            }
        }
        const row = singleVariable(spec, ctx, start);
        if (!prefix || row.kind) return row;
        branches[part - 1] = row;
        return { ...combine(branches, join), part };
    } catch (e) {
        if (e.code === 'angle-limit') return { kind: 'unsupported', code: e.code, feedback: e.msg };
        if (e instanceof MathError) return movedError({ kind: 'invalid', code: e.code, feedback: e.msg, pos: e.pos, len: e.len }, offset);
        return unsupported();
    }
}
