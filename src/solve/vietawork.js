// solve/vietawork — an auxiliary quadratic is a calculation about the
// current pairs. It never replaces the original two-variable solution set.
import { add, freeVars, list, mul, neg, nodeSize, num, pow, rel, substitute, sym } from '../core/ast.js';
import { collectTerms } from '../core/expand.js';
import { parse } from '../core/parse.js';
import { joined, msg, wordsPattern } from '../i18n/index.js';
import { expd, simpOr, texB } from './common.js';
import { includesPair } from './pairs.js';
import { expandNames } from './student.js';
import { radicalSign } from './surd.js';
import { polynomialEquation } from './systemdomain.js';

const delta = (a, b) => add(a, neg(b));
const equal = (a, b) => radicalSign(delta(a, b)) === 0;

// The two possible assignments must already describe precisely this case.
// With x-y fixed, the auxiliary roots are x and -y, not x and y.
function basis(pairs, [x, y]) {
    if (!pairs?.length || pairs.length > 2) return null;
    const a = pairs[0][x];
    if (radicalSign(a) === null || radicalSign(pairs[0][y]) === null) return null;
    for (const sign of [1, -1]) {
        const b = simpOr(mul(sign, pairs[0][y]));
        const swapped = { [x]: b, [y]: simpOr(mul(sign, a)) };
        if (includesPair(pairs, swapped) !== true || (pairs.length === 2 && includesPair([pairs[0]], swapped) !== false)) continue;
        const sum = simpOr(add(a, b)),
            product = simpOr(mul(a, b));
        return { a, b, sign, sum, product, roots: equal(a, b) ? [a] : [a, b] };
    }
    return null;
}

function readRows(input, lang, active) {
    const pieces = input.split(new RegExp('\\s+(?:' + wordsPattern('or') + ')\\s+|∨', 'i'));
    if (pieces.length > 8) return null;
    const rows = pieces.flatMap((s) => {
        const n = parse(s, { lang });
        return n.type === 'list' ? n.items : [n];
    });
    if (rows.length > 8 || rows.some((n) => nodeSize(n) > 128)) return null;
    // t=2, 3 has the same meaning as t=2 or t=3.
    if (active && rows[0].op === '=' && rows[0].lhs.name === active) {
        for (let i = 1; i < rows.length; i++) if (!freeVars(rows[i]).length && rows[i].type !== 'rel') rows[i] = rel('=', sym(active), rows[i]);
    }
    return rows;
}

function gradeQuadratic(n, name, info) {
    if (!polynomialEquation(n, [name])) return null;
    const terms = collectTerms(n, name);
    if (!terms || !terms.has(2) || [...terms.keys()].some((k) => ![0, 1, 2].includes(k))) return null;
    const a = terms.get(2),
        b = terms.get(1) ?? num(0),
        c = terms.get(0) ?? num(0);
    if (!radicalSign(a)) return null;
    const sum = radicalSign(add(b, mul(a, info.sum)));
    const product = radicalSign(delta(c, mul(a, info.product)));
    if (sum === null || product === null) return null;
    if (sum || product)
        return {
            kind: 'incorrect',
            code: 'vieta-coefficients',
            feedback: msg('solve.systems.vietaCoefficients', { sum: texB(info.sum), product: texB(info.product) }),
        };
    const discriminant = simpOr(delta(pow(b, 2), mul(4, a, c)));
    return { kind: 'correct', code: 'vieta-quadratic', feedback: msg('solve.systems.vietaQuadratic'), discriminant };
}

// Keep the first failing comparison, even if the chain ends in the
// correct number. Only render it once a root assignment is unambiguous.
export function checkChain(items, ops, constants) {
    for (const [i, op] of ops.entries()) {
        const left = items[i],
            right = items[i + 1];
        const sign = radicalSign(substitute(delta(left, right), constants));
        if (sign === null) return { ok: null };
        if ({ '=': sign === 0, '<': sign < 0, '>': sign > 0, '<=': sign <= 0, '>=': sign >= 0, '!=': sign !== 0 }[op]) continue;
        return {
            ok: false,
            index: i,
            explain(hint) {
                const value = (n) => simpOr(substitute(n, constants));
                const detail = msg('solve.quadraticWork.comparison', {
                    claim: texB(rel(op, left, right)),
                    actual: texB(rel(sign === 0 ? '=' : sign < 0 ? '<' : '>', value(left), value(right))),
                });
                return joined([detail, hint]);
            },
        };
    }
    return { ok: true };
}

function gradeDiscriminant(n, expected) {
    const items = n.type === 'chain' ? n.items : n.type === 'rel' ? [n.lhs, n.rhs] : [];
    if (items[0]?.type !== 'sym' || items[0].name !== 'D' || items.slice(1).some((i) => freeVars(i).length)) return null;
    const check = checkChain(items, n.ops ?? [n.op], { D: expected });
    if (check.ok === null) return null;
    if (!check.ok)
        return { kind: 'incorrect', code: 'vieta-discriminant', feedback: check.explain(msg('solve.systems.vietaWrongD', { expected: texB(expected) })) };
    return { kind: 'correct', code: 'vieta-discriminant', feedback: msg('solve.systems.vietaD') };
}

// Numbered roots may be computed on separate lines. Verify every
// equality, never letting the last number hide a bad intermediate step.
function indexedRoots(rows, active, expected) {
    const assigned = { ...active.assigned };
    const keys = [active.name + '_1', active.name + '_2'];
    const fail = () => ({ kind: 'incorrect', code: 'vieta-index', feedback: msg('solve.systems.vietaIndex') });
    for (const n of rows) {
        const items = n.type === 'chain' && n.ops.every((op) => op === '=') ? n.items : n.op === '=' ? [n.lhs, n.rhs] : [];
        if (items[0]?.type !== 'sym' || !keys.includes(items[0].name)) return null;
        const key = items[0].name;
        const value = items[1];
        if (radicalSign(value) === null) return null;
        const tests = expected.map((v) => radicalSign(delta(v, value)));
        if (!tests.includes(0)) return tests.includes(null) ? null : fail();
        const root = expected[tests.indexOf(0)];
        const check = checkChain(items, n.ops ?? [n.op], { [key]: root });
        if (check.ok === null) return null;
        if (!check.ok) {
            const result = fail();
            return { ...result, feedback: check.explain(result.feedback) };
        }
        if (assigned[key] && !equal(assigned[key], root)) return fail();
        assigned[key] = root;
    }
    const finished = keys.every((k) => assigned[k]);
    if (finished && expected.length === 2 && equal(assigned[keys[0]], assigned[keys[1]])) return fail();
    return {
        kind: 'correct',
        code: 'vieta-index',
        feedback: msg(finished || expected.length === 1 ? 'solve.systems.vietaRoots' : 'solve.systems.vietaNextRoot'),
        assigned,
    };
}

function gradeRoots(rows, name, expected) {
    const values = [];
    for (const n of rows) {
        if (n.op !== '=') return null;
        const value = n.lhs.type === 'sym' && n.lhs.name === name ? n.rhs : n.rhs.type === 'sym' && n.rhs.name === name ? n.lhs : null;
        if (!value || radicalSign(value) === null) return null;
        const tests = expected.map((v) => radicalSign(delta(v, value)));
        if (!tests.includes(0))
            return tests.includes(null)
                ? null
                : { kind: 'incorrect', code: 'vieta-root', feedback: msg('solve.systems.vietaWrongRoot', { value: texB(value) }) };
        values.push(value);
    }
    for (const root of expected) {
        const matches = values.map((v) => radicalSign(delta(v, root)));
        if (!matches.includes(0))
            return matches.includes(null)
                ? null
                : { kind: 'incorrect', code: 'vieta-missing', feedback: msg('solve.systems.vietaMissing', { root: texB(root) }) };
    }
    return { kind: 'correct', code: 'vieta-roots', feedback: msg('solve.systems.vietaRoots') };
}

// The reduced system may have a point that cannot come from any real
// pair. A student can explicitly rule it out. Only admit such a heading
// if it selects a unique, certified negative-discriminant candidate.
export function excludedCase(row, plan, names) {
    const written = row.branches?.[0]?.written;
    if (!plan || !names || written?.op !== '=' || written.lhs.type !== 'sym' || freeVars(written.rhs).length) return null;
    const aliases = {};
    for (const [name, n] of Object.entries(names)) {
        const definition = plan.definitions.find((d) => {
            const diff = expd(delta(n, d.rhs));
            return diff && radicalSign(diff) === 0;
        });
        if (definition) aliases[name] = definition.lhs.name;
    }
    const axis = aliases[written.lhs.name];
    if (!axis) return null;
    const hits = plan.cases.filter((c) => equal(c.values[axis], written.rhs));
    if (hits.length !== 1 || hits[0].direction >= 0) return null;
    const candidate = hits[0];
    const constants = Object.fromEntries(Object.entries(aliases).map(([name, v]) => [name, candidate.values[v]]));
    return { ...row, exclusion: { candidate, constants }, system: { empty: true, nonlinear: true, pairs: [] } };
}

// Even an impossible branch needs arithmetic checks. Comparing two
// empty sets would approve arbitrary values of the product or D.
export function exclusionLine(item, previous, ctx) {
    const source = item.value;
    const { candidate, constants } = previous.exclusion;
    const unknown = () => ({ row: previous, result: { kind: 'unsupported', code: 'vieta', feedback: msg('solve.systems.vietaUnknown') } });
    if (item.header || item.children.length || typeof source !== 'string') return unknown();
    if (new RegExp('^\\s*(?:∅|\\{\\s*\\}|(?:' + wordsPattern('none') + ')\\.?)\\s*$', 'i').test(source)) {
        return {
            row: { system: previous.system, formula: '\\varnothing', exclusion: previous.exclusion },
            result: { kind: 'correct', code: 'vieta-reject', feedback: msg('solve.systems.vietaNegative') },
        };
    }
    try {
        const written = parse(source, { lang: ctx.lang });
        const sides = written.type === 'chain' ? written.items : written.type === 'rel' ? [written.lhs, written.rhs] : [];
        const ops = written.type === 'chain' ? written.ops : [written.op];
        const first = sides[0];
        const values = { ...constants, D: previous.auxiliary?.discriminant ?? candidate.discriminant };
        if (first?.type === 'sym' && Object.hasOwn(values, first.name)) {
            const check = checkChain(sides, ops, values);
            if (check.ok === null) return unknown();
            if (!check.ok)
                return {
                    row: { ...previous, written, formula: texB(written) },
                    result: {
                        kind: 'incorrect',
                        code: 'vieta-candidate',
                        feedback: check.explain(msg('solve.systems.vietaCandidateError', { expected: texB(rel('=', first, values[first.name])) })),
                    },
                };
            return {
                row: { ...previous, written, formula: texB(written) },
                result: { kind: 'correct', code: 'vieta-candidate', feedback: msg('solve.systems.vietaCandidate') },
            };
        }
        return vietaLine(source, previous, ctx, constants) ?? unknown();
    } catch {
        return unknown();
    }
}

export function vietaLine(input, previous, ctx, names) {
    if (
        (!previous?.system?.pairs?.length && !previous?.exclusion) ||
        ctx.vars?.length !== 2 ||
        typeof input !== 'string' ||
        (!input.includes('=') && !(previous.auxiliary && /^\s*D\s*[<>≤≥≠]/.test(input))) ||
        /^\s*\d+\)/.test(input)
    )
        return null;
    const active = previous.auxiliary;
    const simultaneous = input.split(new RegExp('\\s+(?:' + wordsPattern('and') + ')\\s+|∧', 'i'));
    if (simultaneous.length > 1) {
        if (!active || !simultaneous.every((s) => /^\s*[a-zA-Z](?:_[12]|_\{[12]\}|[₁₂])\s*=/.test(s))) return null;
        input = simultaneous.join(';');
    }
    if (!active && !/[\^²(*]/.test(input)) return null;
    try {
        const rows = readRows(input, ctx.lang, active?.name);
        if (!rows) return null;
        const written = rows.length === 1 ? rows[0] : list(rows);
        const node = expandNames(written, names).node;
        const extra = freeVars(node).filter((v) => !ctx.vars.includes(v));
        const name = active?.name ?? extra[0];
        const indexed = active && extra.some((v) => v === name + '_1' || v === name + '_2');
        if (
            !name ||
            !/^[a-zA-Z]$/.test(name) ||
            name === 'D' ||
            ctx.vars.includes('D') ||
            names?.D ||
            extra.some((v) => v !== name && v !== 'D' && !(indexed && (v === name + '_1' || v === name + '_2')))
        )
            return null;
        const claimD = active && /^\s*D\s*[=<>!≤≥≠]/.test(input);
        // An "or" between assignments cannot bind both names for use later.
        if (indexed && new RegExp('\\s+(?:' + wordsPattern('or') + ')\\s+|∨', 'i').test(input))
            return { row: previous, result: { kind: 'unsupported', code: 'vieta', feedback: msg('solve.systems.vietaSeparate') } };
        if (!indexed && !claimD && !extra.includes(name)) return null;
        if (!claimD && extra.includes('D') && !active?.hasD) return null;
        const info = previous.exclusion?.candidate ?? basis(previous.system.pairs, ctx.vars);
        if (!info) return null;
        let result;
        const discriminant = active?.discriminant;
        for (const p of previous.exclusion ? [{}] : previous.system.pairs) {
            const n = substitute(node, !claimD && active?.hasD ? { ...p, D: active.discriminant } : p);
            const check = indexed
                ? indexedRoots(n.type === 'list' ? n.items : [n], active, info.roots)
                : claimD
                  ? gradeDiscriminant(n, discriminant)
                  : (gradeQuadratic(n, name, info) ?? (active ? gradeRoots(n.type === 'list' ? n.items : [n], name, info.roots) : null));
            if (!check) {
                if (!active) return null;
                result = { kind: 'unsupported', code: 'vieta', feedback: msg('solve.systems.vietaUnknown') };
                break;
            }
            if (check.discriminant && result?.discriminant && !equal(check.discriminant, result.discriminant)) return null;
            result = check;
            if (check.kind !== 'correct') break;
        }
        if (!result) return null;
        const { discriminant: next, assigned, ...verdict } = result;
        const auxiliary = assigned
            ? { ...active, assigned }
            : next
              ? { name, discriminant: next }
              : claimD && result.kind === 'correct'
                ? { ...active, hasD: true }
                : active;
        return { row: { ...previous, part: undefined, definition: undefined, auxiliary, written, formula: texB(written) }, result: verdict };
    } catch {
        return null;
    }
}
