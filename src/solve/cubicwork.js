// solve/cubicwork — Arithmetic in the depressed cubic. A new symbol is only
// available on later lines after its value has been checked. The relation,
// its domain and all orders of an auxiliary cubic stay in force.
import { add, div, fn, freeVars, list, mapNode, mul, neg, nodeSize, num, numValue, rel, substitute, sym } from '../core/ast.js';
import { collectTerms } from '../core/expand.js';
import { parse } from '../core/parse.js';
import { Poly } from '../core/poly.js';
import { msg, wordsPattern } from '../i18n/index.js';
import { simpOr, sq, texB } from './common.js';
import { cubicData } from './cubic.js';
import { phaseOf } from './periods.js';
import { compareTurns } from './turns.js';
import { radicalSign } from './surd.js';
import { polynomialEquation } from './systemdomain.js';
import { checkChain } from './vietawork.js';

const tell = (key, params) => msg(`solve.cubic.${key}`, params);
const correct = (code, key) => ({ kind: 'correct', code, feedback: tell(key) });
const wrong = (code, key, params) => ({ kind: 'incorrect', code, feedback: tell(key, params) });
const uncertain = () => ({ kind: 'unsupported', code: 'cubic-work', feedback: tell('uncertain') });
const difference = (x, y) => radicalSign(add(x, neg(y)));

function source(row, ctx) {
    if (row.system) {
        const plan = row.system.triple;
        if (!row.cubic?.name || !plan) return null;
        const parts = plan.variants?.filter((p) => p.pairs.length) ?? [plan];
        if (parts.length !== 1) return null;
        return { poly: parts[0].polynomial, v: row.cubic.name, system: true };
    }
    if (row.depressed) return row.depressed;
    const n = row.main;
    if (!row.set || row.branches || row.definition || !ctx.v || n?.type !== 'rel' || nodeSize(n) > 192 || !polynomialEquation(rel('=', n.lhs, n.rhs), [ctx.v]))
        return null;
    const poly = Poly.fromNode(rel('=', n.lhs, n.rhs), ctx.v);
    if (poly?.degree !== 3) return null;
    return { poly, v: ctx.v, op: n.op };
}

function parameters(poly) {
    const { s, p, q, D, R, A, B } = cubicData(poly);
    const expected = { s: num(s), p: num(p), q: num(q), R: num(R), D: num(D), Delta: num(D), D_0: num(poly.discriminant()) };
    if (R.isNeg()) {
        expected.h = simpOr(sq(num(A)));
        expected.k = simpOr(div(num(B.div(A)), expected.h));
        expected.theta = div(fn('acos', expected.k), num(3));
    }
    return { expected, D, R, B };
}

// Unlike a set of possible cosines, θ here denotes the principal angle.
// A full turn added to it does not preserve this definition.
function angleCheck(items, constants, expected) {
    const goal = phaseOf(expected);
    if (!goal) return uncertain();
    for (const item of items.slice(1)) {
        const value = phaseOf(substitute(item, constants));
        if (!value) return uncertain();
        if (compareTurns(goal, value) !== 0) return wrong('wrong-cubic-angle', 'badAngle', { expected: texB(expected) });
    }
    return correct('cubic-angle', 'anglesNext');
}

// Check the change of variable as an identity in the new letter. In
// particular, evaluating at just one root would accept a wrong reduction.
function reduction(n, z, known) {
    if (n.op !== '=' || z.reserved.includes(z.t)) return null;
    const { v, t, expected } = z;
    const changed = substitute(n, known);
    const vars = freeVars(changed);
    if (!vars.includes(t)) return null;
    if (n.lhs.name === v && vars.length === 2 && polynomialEquation(changed, vars)) {
        const shift = Poly.fromNode(changed.rhs, t);
        if (shift?.degree !== 1) return null;
        return shift.equals(new Poly([expected.s.value, 1]))
            ? correct('cubic-shift', 'checkReduced')
            : wrong('wrong-cubic-shift', 'badShift', { s: texB(expected.s) });
    }
    if (vars.length !== 1 || !polynomialEquation(changed, [t])) return null;
    const poly = Poly.fromNode(changed, t);
    if (!poly || poly.degree !== 3) return null;
    const target = new Poly([expected.q.value, expected.p.value, 0, 1]);
    return poly.monic().equals(target)
        ? correct('cubic-reduced', 'parameterOk')
        : wrong('wrong-cubic-reduced', 'badReduction', { expected: texB(rel('=', target.toNode(t), num(0))) });
}

// Both orders of Cardano's terms are valid, but the same order has to
// work on every line. The product and the sum of cubes do not fix it.
function cardano(items, ops, z, known) {
    const names = ['u', 'v', 'w'].filter((n) => n !== z.v && !z.reserved.includes(n));
    const used = freeVars(items[0]).filter((n) => names.includes(n));
    const base = items[0].type === 'pow' && numValue(items[0].exp)?.eq(3) ? items[0].base : items[0];
    const name = base.type === 'sym' && names.includes(base.name) ? base.name : null;
    const definition =
        items[0].name === z.t &&
        items.length === 2 &&
        items[1].type === 'add' &&
        items[1].args.length === 2 &&
        items[1].args.every((t) => names.includes(t.name));
    if (definition && freeVars(items[1]).length !== 2) return wrong('wrong-cardano-pair', 'pairNext');
    if (!used.length && !definition) return null;
    const both = definition ? freeVars(items[1]) : used;
    if (both.length === 2 && !name) {
        if ((z.pair && !both.every((v) => z.pair.includes(v))) || Object.keys(z.terms).some((v) => !both.includes(v)))
            return wrong('wrong-cardano-term', 'badTerm');
        z.pair = both;
        if (definition) return correct('cardano-sum', 'pairNext');
    } else if (!name || used.length !== 1) return null;
    const cubes = [sq(num(z.R)), neg(sq(num(z.R)))].map((t) => fn('root', simpOr(add(num(z.B), t)), num(3)));
    if (!name) {
        for (const [i, j] of [
            [0, 1],
            [1, 0],
        ]) {
            if (z.terms[both[0]] === j || z.terms[both[1]] === i) continue;
            const check = checkChain(items, ops, { ...known, [both[0]]: cubes[i], [both[1]]: cubes[j] });
            if (check.ok === null) return uncertain();
            if (!check.ok) return { kind: 'incorrect', code: 'wrong-cardano-pair', feedback: check.explain(tell('pairNext')) };
        }
        return correct('cardano-pair', 'useCubes');
    }
    if (z.pair && !z.pair.includes(name)) return wrong('wrong-cardano-term', 'badTerm');
    const candidates = cubes.filter((_, i) => (z.terms[name] !== undefined ? z.terms[name] === i : !Object.values(z.terms).includes(i)));
    const tests = candidates.map((c) => checkChain(items, ops, { ...known, [name]: c }));
    const i = tests.findIndex((t) => t.ok);
    if (i < 0) return tests.some((t) => t.ok === null) ? uncertain() : wrong('wrong-cardano-term', 'badTerm');
    z.constants[name] = candidates[i];
    z.terms[name] = cubes.indexOf(candidates[i]);
    return correct('cardano-term', Object.keys(z.terms).length === 2 ? 'addTerms' : 'otherTerm');
}

// Replace only cos(φ) and cos(3φ). A different angle cannot silently
// turn into the promised value k. Verify the cubic before dividing by 2h³.
function cosineStep(items, ops, z, known) {
    if (!items.some((n) => freeVars(n).includes('phi')) || z.reserved.includes('phi')) return null;
    const { h, k } = z.expected;
    const masked = items.map((n) =>
        mapNode(substitute(n, known), (a) => {
            if (a.type !== 'fn' || a.name !== 'cos') return;
            const arg = a.args[0];
            if (arg.name === 'phi') return sym('C');
            if (freeVars(arg).length === 1 && polynomialEquation(rel('=', arg, num(0)), ['phi']) && Poly.fromNode(arg, 'phi')?.equals(new Poly([0, 3])))
                return k;
        }),
    );
    if (items.some((n) => freeVars(n).includes('C')) || masked.some((n) => freeVars(n).includes('phi'))) return wrong('wrong-cubic-cosine', 'badCosine');
    if (masked.some((n) => freeVars(n).includes('C'))) {
        if (masked.length !== 2) return null;
        const setting = masked[0].name === z.t;
        const equation = rel('=', setting ? num(0) : masked[0], masked[1]);
        if (!polynomialEquation(equation, ['C'])) return null;
        const terms = collectTerms(equation, 'C');
        if (!terms) return uncertain();
        const c = (i) => terms.get(i) ?? num(0);
        const scale = c(3);
        const tests = setting
            ? [difference(c(1), neg(mul(num(2), h))), radicalSign(c(0))]
            : [difference(mul(num(4), c(1)), neg(mul(num(3), scale))), difference(mul(num(4), c(0)), neg(mul(k, scale)))];
        if (tests.includes(null)) return uncertain();
        const ok =
            tests.every((t) => t === 0) && [...terms.keys()].every((i) => i === 0 || i === 1 || (!setting && i === 3)) && (setting || radicalSign(scale));
        return ok ? correct('cubic-cosine', setting ? 'identity' : 'useAngles') : wrong('wrong-cubic-cosine', 'badCosine');
    }
    const check = checkChain(masked, ops, { k });
    if (check.ok === null) return uncertain();
    if (!check.ok) return wrong('wrong-cubic-cosine', 'badCosine');
    if (items[0].name === 'k') z.constants.k = k;
    return correct('cubic-cosine', 'useAngles');
}

function validate(n, z, previous) {
    const items = n.items ?? [n.lhs, n.rhs],
        ops = n.ops ?? [n.op];
    const name = items[0].type === 'sym' && items[0].name;
    const { expected, D, R } = z;
    const known = { ...z.constants, ...z.assigned };
    const reduced = reduction(n, z, known);
    if (reduced) return reduced;
    if (freeVars(n).includes(z.v)) return null;
    if (ops.every((op) => op === '=')) {
        const step = R.isPos() ? cardano(items, ops, z, known) : R.isNeg() ? cosineStep(items, ops, z, known) : null;
        if (step) return step;
    }
    if (!name || z.reserved.includes(name)) return null;
    if (items.slice(1).some((item) => freeVars(item).includes(name))) return null;
    if (Object.hasOwn(expected, name)) {
        const value = expected[name];
        if (name === 'theta') {
            if (ops.some((op) => op !== '=')) return null;
            const result = angleCheck(items, known, value);
            if (result.kind === 'correct') z.constants.theta = value;
            return result;
        }
        const check = checkChain(items, ops, { ...known, [name]: value });
        if (check.ok === null) return uncertain();
        if (!check.ok) {
            const error = wrong(['D', 'Delta', 'D_0'].includes(name) ? 'wrong-cubic-discriminant' : 'wrong-cubic-parameter', 'recheck', {
                expected: texB(rel('=', sym(name), value)),
            });
            return { ...error, feedback: check.explain(error.feedback) };
        }
        if (ops[0] === '=') z.constants[name] = value;
        const delta = ['D', 'Delta', 'D_0', 'R'].includes(name);
        return correct(
            delta ? 'cubic-discriminant' : 'cubic-parameter',
            delta ? (D.isZero() ? 'repeated' : R.isPos() ? 'useCubes' : 'useAngles') : 'parameterOk',
        );
    }
    if (ops.some((op) => op !== '=')) return null;
    const indexed = (v) => [1, 2, 3].some((i) => name === v + '_' + i);
    const shifted = indexed(z.t) && !z.reserved.includes(z.t);
    if ((!shifted && (z.system || !indexed(z.v))) || D.isZero()) return null;
    const assigned = shifted ? z.shifted : z.assigned;
    const value = substitute(items[1], known);
    const restored = shifted ? add(value, z.expected.s) : value;
    const at = radicalSign(substitute(z.poly.toNode(z.v), { [z.v]: restored }));
    if (at === null) return uncertain();
    if (at) return wrong('wrong-cubic-root', 'notRoot', { value: texB(restored) });
    const check = checkChain(items, ops, { ...known, [name]: value });
    if (check.ok === null) return uncertain();
    if (!check.ok) return { kind: 'incorrect', code: 'wrong-cubic-root', feedback: check.explain(tell('indexCheck')) };
    for (const [other, r] of Object.entries(assigned)) {
        const delta = difference(r, value);
        if (delta === null) return uncertain();
        if ((name === other) !== (delta === 0)) return wrong('cubic-multiplicity', 'duplicate');
    }
    assigned[name] = value;
    if (shifted) {
        z.constants[name] = value;
        return correct('cubic-reduced-index', Object.keys(assigned).length === (D.isPos() ? 3 : 1) ? 'applyShift' : 'next');
    }
    const count = Object.keys(z.assigned).length;
    z.all = count === (D.isPos() ? 3 : 1);
    const set = previous.set;
    z.finished =
        z.all &&
        z.op === '=' &&
        set.isFinite() &&
        set.pointList.length === count &&
        set.pointList.every((p) => Object.values(z.assigned).some((root) => difference(root, p.node) === 0));
    return correct('cubic-index', z.finished ? 'complete' : z.all ? 'interval' : 'next');
}

export function cubicLine(input, previous, ctx, scope) {
    if (
        !previous ||
        previous.kind ||
        typeof input !== 'string' ||
        !/[=<>≤≥≠]/.test(input) ||
        !/^\s*(?:[spqDRhkuvwθΔtr]|\\?(?:theta|Delta|cos)|[a-zA-Z](?:_[{]?[0123][}]?|[₁₂₃])|[a-zA-Z]\s*=\s*[tr]\b|2\s*\*?\s*h)/.test(input)
    )
        return null;
    try {
        const basis = source(previous, ctx);
        if (!basis) return null;
        const { poly, v, system } = basis;
        const state = system ? previous.cubic : basis;
        const z = {
            ...basis,
            ...parameters(poly),
            t: v === 't' ? 'r' : 't',
            pair: state.pair,
            shifted: { ...state.shifted },
            terms: { ...state.terms },
            constants: { ...state.constants },
            assigned: { ...state.assigned },
            reserved: [...(ctx.vars ?? []), ...Object.keys(scope.names ?? {})],
        };
        const pieces = input.split(new RegExp('\\s+(?:' + wordsPattern('and') + ')\\s+|∧', 'i'));
        const rows = pieces.flatMap((piece) => {
            const n = parse(piece, { lang: ctx.lang, vars: [v] });
            return n.type === 'list' ? n.items : [n];
        });
        if (!rows.length || rows.length > 8 || rows.some((n) => nodeSize(n) > 192 || !['rel', 'chain'].includes(n.type))) return null;
        let result;
        for (const n of rows) {
            result = validate(n, z, previous);
            if (!result) return null;
            if (result.kind !== 'correct') break;
        }
        const written = rows.length === 1 ? rows[0] : list(rows);
        const row = { ...previous, written, formula: texB(written) };
        if (result.kind === 'correct') {
            if (system) row.cubic = { ...previous.cubic, constants: z.constants, terms: z.terms, pair: z.pair, shifted: z.shifted };
            else row.depressed = z;
        }
        return { row, result };
    } catch {
        return null;
    }
}
