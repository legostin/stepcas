// solve/quadraticwork — coefficients, discriminants and named roots are
// calculations about a relation. Keep the relation and all its restrictions
// until the student actually gives a new equation, case or answer.
import { add, div, freeVars, list, mul, neg, nodeSize, pow, rel, substitute, sym } from '../core/ast.js';
import { collectTerms } from '../core/expand.js';
import { parse } from '../core/parse.js';
import { joined, msg, wordsPattern } from '../i18n/index.js';
import { N0, simpOr, texB } from './common.js';
import { radicalSign } from './surd.js';
import { polynomialEquation } from './systemdomain.js';
import { realQuadratic } from './reciprocal.js';
import { checkChain } from './vietawork.js';

const equal = (x, y) => radicalSign(add(x, neg(y))) === 0;
const success = (code, key) => ({ kind: 'correct', code, feedback: msg(`solve.quadraticWork.${key}`) });
const failure = (code, key, params) => ({ kind: 'incorrect', code, feedback: msg(`solve.quadraticWork.${key}`, params) });
const uncertain = () => ({ kind: 'unsupported', code: 'quadratic-work', feedback: msg('solve.quadraticWork.unknown') });

function coefficients(n, v) {
    if (n?.type !== 'rel' || nodeSize(n) > 192 || !polynomialEquation(rel('=', n.lhs, n.rhs), [v])) return null;
    // Use the coefficients as written. Clearing fractions, cancelling a
    // common factor or changing signs can change the discriminant.
    const terms = collectTerms(n, v);
    if (!terms?.has(2) || [...terms.keys()].some((k) => ![0, 1, 2].includes(k))) return null;
    const a = terms.get(2),
        b = terms.get(1) ?? N0,
        c = terms.get(0) ?? N0;
    if (!radicalSign(a) || radicalSign(b) === null || radicalSign(c) === null) return null;
    return { a, b, c };
}

function resolve(n, scope) {
    if (!n || !scope.names) return n;
    return substitute(n, Object.fromEntries(Object.entries(scope.names).filter(([, v]) => !freeVars(v).length)));
}

function source(row, ctx, scope, part) {
    if (!row || row.kind || row.definition || row.auxiliary) return null;
    if (row.quadratic && (!part || row.quadratic.part === part)) return row.quadratic;
    const auxiliary = row.powerClaim ?? row.coefficientEquation;
    if (auxiliary && !part) {
        const [v] = freeVars(auxiliary);
        const co = coefficients(auxiliary, v);
        return co && { ...co, v, op: '=', power: !!row.powerClaim, coefficient: !!row.coefficientEquation, constants: {}, assigned: {} };
    }
    let target = row;
    if (row.system) {
        if (row.join !== 'and') return null;
        part ??= row.part ?? (scope.condition && ctx.vars?.length === 2 ? 2 : undefined);
        const options = part ? [part] : row.branches.map((_, i) => i + 1);
        const hits = options.filter((i) => {
            const r = row.branches[i - 1],
                n = resolve(r?.written ?? r?.node, scope);
            const vars = n && freeVars(n);
            return vars?.length === 1 && coefficients(n, vars[0]);
        });
        if (hits.length !== 1) return null;
        part = hits[0];
        target = row.branches[part - 1];
    } else if (!row.set || row.branches) return null;
    const n = resolve(target.written ?? target.main ?? target.node, scope);
    if (n?.type !== 'rel') return null;
    const vars = freeVars(n);
    if (vars.length !== 1) return null;
    const v = vars[0];
    if (!(ctx.vars ?? [ctx.v]).includes(v) && !scope.names?.[v]) return null;
    const co = coefficients(n, v);
    return co && { ...co, v, op: n.op, part, constants: {}, assigned: {} };
}

function compute(q) {
    const { a, b, c, v } = q;
    const solved = realQuadratic(a, b, c);
    if (!solved) return null;
    const { D, sign, roots } = solved;
    const S = simpOr(div(neg(b), a)),
        P = simpOr(div(c, a));
    return { ...q, sign, roots, keys: [v + '_1', v + '_2'], expected: { a, b, c, A: a, B: b, C: c, D, Delta: D, S, P } };
}

// A zero-finding subproblem in an inequality needs its own arithmetic,
// but solving it never replaces the original inequality by a finite set.
function boundary(n, q) {
    if (q.op === '=' || n?.op !== '=' || !freeVars(n).includes(q.v)) return null;
    const co = coefficients(n, q.v);
    if (!co || !equal(mul(co.b, q.a), mul(q.b, co.a)) || !equal(mul(co.c, q.a), mul(q.c, co.a))) return null;
    return compute({ ...q, ...co, constants: {}, assigned: {}, boundary: true });
}

function explainRootError(error, q, items, known, orders, checks, both) {
    // The longest valid prefix may pin down the order. If both orders
    // fail at the same point, only show values independent of that choice.
    const best = checks.filter((c) => checks.every((other) => c.index >= other.index));
    if (!best.length) return error;
    if (best.length === 1) return { ...error, feedback: best[0].explain(error.feedback) };
    if (both) {
        const value = (n, i) => substitute(n, { ...known, ...orders[i] });
        const i = best[0].index;
        const invariant = items.slice(i, i + 2).every((n) => equal(value(n, 0), value(n, 1)));
        return invariant ? { ...error, feedback: best[0].explain(error.feedback) } : error;
    }

    // Test a proposed root by substitution without assigning either index.
    if (freeVars(items[1]).some((k) => q.keys.includes(k))) return error;
    const candidate = simpOr(substitute(items[1], known));
    const remainder = simpOr(add(mul(q.a, pow(candidate, 2)), mul(q.b, candidate), q.c));
    if (!radicalSign(remainder)) return error;
    const detail = msg('solve.quadraticWork.residual', {
        trial: texB(rel('=', sym(q.v), candidate)),
        remainder: texB(rel('!=', remainder, N0)),
    });
    return { ...error, feedback: joined([detail, error.feedback]) };
}

function checkClaim(n, q, scope) {
    const items = n.type === 'chain' ? n.items : n.type === 'rel' ? [n.lhs, n.rhs] : [];
    const ops = n.ops ?? [n.op];
    const left = items[0];
    if (!left) return null;
    const label = left.type === 'sym' ? left.name : null;
    const indexed = q.keys.includes(label);
    const names = freeVars(left);
    const both = names.length === 2 && q.keys.every((k) => names.includes(k)) && ['add', 'mul'].includes(left.type);
    const delta = names.length === 1 && ['D', 'Delta'].includes(names[0]) && (label || left.type === 'div');
    const field = delta ? names[0] : label;
    if (!indexed && !both && !Object.hasOwn(q.expected, field)) return null;
    if (freeVars(n).some((k) => scope.names?.[k] || k === q.v)) return null;
    if (!indexed && !both && !delta && ops[0] !== '=') return null;
    const expected = q.expected;
    const known = { ...q.constants, ...q.assigned };
    // The conventional letters in b²-4ac may be used without a separate
    // coefficient declaration, unless the problem already binds them.
    for (const k of ['a', 'b', 'c', 'A', 'B', 'C']) if (k !== q.v && !scope.names?.[k] && k !== field) known[k] = expected[k];
    if (indexed || both) {
        if (!q.roots.length) return failure('no-real-root', 'noReal');
        if (!ops.every((op) => op === '=')) return null;
        // Test both assignments. A single equation for the sum or product
        // is true in both orders, so it cannot give either index a value.
        const orders = q.roots.map((r, i) => ({ [q.keys[0]]: r, [q.keys[1]]: q.roots[q.roots.length - 1 - i] }));
        const valid = orders.filter((order) => Object.keys(q.assigned).every((k) => equal(q.assigned[k], order[k])));
        const checks = valid.map((order) => checkChain(items, ops, { ...known, ...order }));
        const tests = checks.map((c) => c.ok);
        if (!tests.includes(true)) {
            if (tests.includes(null)) return uncertain();
            const error = failure(both ? 'wrong-vieta' : 'wrong-indexed-root', both ? 'wrongVieta' : 'wrongRoot', {
                sum: texB(expected.S),
                product: texB(expected.P),
            });
            return explainRootError(error, q, items, known, valid, checks, both);
        }
        if (both && !tests.every(Boolean)) return uncertain();
        if (both) return success('quadratic-vieta', 'vieta');
        if (!items.slice(1).some((item) => freeVars(item).every((k) => !q.keys.includes(k) || q.assigned[k]))) return uncertain();
        if (tests.filter(Boolean).length !== 1 || tests.includes(null)) return uncertain();
        const chosen = valid[tests.indexOf(true)];
        for (const item of items) if (item.type === 'sym' && q.keys.includes(item.name)) q.assigned[item.name] = chosen[item.name];
        q.all = q.roots.length === 1 || q.keys.every((k) => q.assigned[k]);
        if (q.coefficient && q.all) return { kind: 'correct', code: 'indexed-root', feedback: msg('solve.triples.testCandidates') };
        return success('indexed-root', !q.all ? 'next' : q.op !== '=' ? 'interval' : q.part || q.power ? 'pairs' : scope.names?.[q.v] ? 'restore' : 'roots');
    }
    if (!delta && ops.some((op) => op !== '=')) return null;
    if (items.slice(1).some((i) => freeVars(i).includes(field))) return uncertain();
    const value = expected[field];
    const check = checkChain(items, ops, { ...known, [field]: value });
    if (check.ok === null) return uncertain();
    const kind = delta ? 'discriminant' : ['S', 'P'].includes(field) ? 'vieta' : 'coefficient';
    if (!check.ok) {
        const error = failure('wrong-' + kind, kind === 'discriminant' ? 'wrongD' : kind === 'vieta' ? 'wrongVieta' : 'wrongCoefficient', {
            value: texB(rel('=', sym(field), value)),
            sum: texB(expected.S),
            product: texB(expected.P),
        });
        return { ...error, feedback: check.explain(error.feedback) };
    }
    if (ops[0] === '=') q.constants[field] = value;
    return success('quadratic-' + kind, delta ? (q.sign < 0 ? 'negative' : q.sign ? 'positive' : 'double') : kind);
}

// Indexed roots finish a plain equation only if they give exactly the
// active set. An inequality, a substitution and a system all need more work.
function finished(q, previous, ctx) {
    if (!q.all || q.op !== '=' || ctx.v !== q.v || !previous.set?.isFinite()) return false;
    const points = previous.set.pointList;
    return points.length === q.roots.length && points.every((p) => q.roots.some((r) => equal(p.node, r)));
}

export function quadraticLine(input, previous, ctx, scope) {
    if (!previous || typeof input !== 'string' || !/[=<>≤≥≠]/.test(input) || previous.kind) return null;
    const marker = /^\s*(\d+)\)\s*/.exec(input);
    if (marker && (!previous.system || !Number(marker[1]))) return null;
    const text = marker ? input.slice(marker[0].length) : input;
    const part = marker ? Number(marker[1]) : scope.part;
    const calculation = /^\s*(?:[abcABCDSPΔ]|\\?Delta)\s*[=<>!≤≥≠/]|^\s*[a-zA-Z](?:_[{]?[12]|[₁₂])/.test(text);
    if (!calculation && !previous.powerClaim && !previous.quadratic?.boundary && !(previous.main?.op && previous.main.op !== '=' && /[\^²(]/.test(text)))
        return null;
    try {
        const basis = source(previous, ctx, scope, part);
        if (!basis) return null;
        const interim = (basis.power || (basis.boundary && !basis.all)) && new RegExp('^\\s*' + basis.v + '\\s*=').test(text);
        if (interim && new RegExp('\\s+(?:' + wordsPattern('and') + ')\\s+|∧', 'i').test(text)) return null;
        const pieces = interim
            ? text.split(new RegExp('\\s+(?:' + wordsPattern('or') + ')\\s+|∨', 'i'))
            : text.split(new RegExp('\\s+(?:' + wordsPattern('and') + ')\\s+|∧', 'i'));
        if (pieces.length > 8) return null;
        const rows = pieces.flatMap((s) => {
            const paired = /^\s*([a-zA-Z])(?:_\{1[,;]2\}|_1[,;]2|₁[,;]₂)\s*=/.exec(s);
            if (paired?.[1] === basis.v && /±|\\pm/.test(s)) {
                const pair = parse(basis.v + '=' + s.slice(paired[0].length), { lang: ctx.lang, vars: [basis.v] });
                if (pair.type === 'list' && pair.items.length === 2 && pair.items.every((r) => r.op === '=' && r.lhs.name === basis.v))
                    return pair.items.map((r, i) => rel('=', sym(basis.v + '_' + (i + 1)), r.rhs));
            }
            const n = parse(s, { lang: ctx.lang, vars: [basis.v] });
            return n.type === 'list' ? n.items : [n];
        });
        if (!rows.length || rows.length > 8 || rows.some((n) => nodeSize(n) > 192)) return null;
        const written = rows.length === 1 ? rows[0] : list(rows);
        // A system can itself have an unknown called a, D or S.
        // A coefficient calculation must never shadow one of its axes.
        if (ctx.vars?.some((name) => freeVars(written).includes(name) && !(interim && basis.power && name === basis.v))) return null;
        const fact = boundary(written, basis);
        let q = fact ?? (basis.expected ? basis : compute(basis));
        if (!q) return null;
        q = { ...q, constants: { ...q.constants }, assigned: { ...q.assigned } };
        let result;
        if (fact) result = success('quadratic-boundary', 'boundary');
        else if (interim) {
            if (!rows.every((r) => r.op === '=' && r.lhs?.name === q.v)) return null;
            const given = rows.map((r) => substitute(resolve(r.rhs, scope), q.constants));
            if (given.some((r) => radicalSign(r) === null)) return null;
            const ok = q.roots.every((r) => given.some((g) => equal(g, r))) && given.every((g) => q.roots.some((r) => equal(g, r)));
            if (q.power) result = ok ? success('power-roots', 'pairs') : failure('wrong-power-roots', 'wrongPowerRoots');
            else result = ok ? success('boundary-roots', 'interval') : failure('wrong-boundaries', 'wrongBoundaries');
            q.all = ok;
        } else
            for (const n of rows) {
                result = checkClaim(resolve(n, scope), q, scope);
                if (!result) return null;
                if (result.kind !== 'correct') break;
            }
        const ok = result.kind === 'correct';
        const quadratic = ok ? { ...q, finished: finished(q, previous, ctx) } : previous.quadratic;
        return { row: { ...previous, part: q.part, quadratic, written, formula: texB(written) }, result };
    } catch {
        return null;
    }
}
