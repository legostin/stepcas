// solve/triples — Exact finite real solution sets of three simultaneous polynomial equations.
// All reduction paths are reversible or enumerate a complete list of candidates.
import { add, div, freeVars, mul, neg, nodeSize, num, numValue, pow, rel, substitute, sym } from '../core/ast.js';
import { collectTerms } from '../core/expand.js';
import { Poly } from '../core/poly.js';
import { Q } from '../core/rational.js';
import { matRref } from '../linalg/index.js';
import { N0, expd, simpOr, sq } from './common.js';
import { distinctPairs, equalAtPair, projectionRoots } from './pairs.js';
import { restore } from './powerpairs.js';
import { radicalSign } from './surd.js';
import { allowedAt, isGuard, polynomialEquation, rationalSystemRows, systemPairs } from './systemdomain.js';

const equation = (a, b) => rel('=', a, b);
const delta = (a, b) => add(a, neg(b));
const point = (vars, values) => Object.fromEntries(vars.map((v, i) => [v, values[i]]));
const fresh = (vars) => ['t', 'u', 'v', 'w', 's', 'r'].filter((v) => !vars.includes(v));
const degree = (key) => [...key].reduce((s, c) => s + Number(c), 0);

// Short exponent vectors are keys, with each component bounded by eight.
function rationalRow(n, vars) {
    const terms = new Map();
    function collect(node, key) {
        if (key.length === 3) {
            const value = numValue(node);
            if (!value || terms.size >= 64) return false;
            if (!value.isZero()) terms.set(key, value);
            return true;
        }
        const parts = collectTerms(node, vars[key.length]);
        if (!parts) return false;
        for (const [exponent, c] of parts) {
            if (!Number.isInteger(exponent) || exponent < 0 || degree(key) + exponent > 8 || !collect(c, key + exponent)) return false;
        }
        return true;
    }
    return collect(n, '') ? terms : null;
}

const types = {
    S: ['100', '010', '001'],
    P: ['110', '101', '011'],
    Q: ['111'],
    squares: ['200', '020', '002'],
    cubes: ['300', '030', '003'],
};
function symmetric(rows, vars) {
    const values = {};
    for (const row of rows) {
        const size = row.size - Number(row.has('000'));
        const match = Object.entries(types).find(([, keys]) => size === keys.length && keys.every((k) => row.get(k)?.eq(row.get(keys[0]) ?? Q.ZERO)));
        if (!match || values[match[0]]) return null;
        values[match[0]] = (row.get('000') ?? Q.ZERO).neg().div(row.get(match[1][0]));
    }
    const { S, squares, cubes } = values;
    if (!S) return null;
    const P = values.P ?? (squares && S.pow(2).sub(squares).div(2));
    if (!P) return null;
    const product = values.Q ?? (cubes && cubes.sub(S.pow(3)).add(S.mul(P).mul(3)).div(3));
    if (!product) return null;
    const polynomial = new Poly([product.neg(), P, S.neg(), Q.ONE]);
    const spare = ['A', 'B', 'C'].filter((v) => !vars.includes(v));
    const labels = Object.fromEntries(['S', 'P', 'Q'].map((v) => [v, vars.includes(v) ? spare.shift() : v]));
    const base = { method: 'symmetric', polynomial, values: { S, P, Q: product, squares, cubes }, labels, name: fresh(vars)[0] };
    if (polynomial.discriminant().isNeg()) return { ...base, roots: [], pairs: [] };
    const roots = [];
    for (const { poly, mult } of polynomial.factor().factors) {
        const group = projectionRoots(poly);
        if (!group || group.length !== poly.degree) return null;
        for (let i = 0; i < mult; i++) roots.push(...group);
    }
    if (roots.length !== 3) return null;
    const pairs = [];
    for (const [i, a] of roots.entries()) for (const [j, b] of roots.entries()) if (i !== j) pairs.push(point(vars, [a, b, roots[3 - i - j]]));
    return { ...base, roots, pairs };
}

// Three pairwise products. Division is justified only when all are nonzero.
function pairProducts(rows, vars) {
    const products = [];
    for (const key of types.P) {
        const row = rows.find((r) => r.has(key) && r.size === 1 + Number(r.has('000')));
        if (!row) return null;
        products.push((row.get('000') ?? Q.ZERO).neg().div(row.get(key)));
    }
    const zeroes = products.filter((p) => p.isZero()).length;
    if (zeroes === 1) return { method: 'products', products, contradiction: true, pairs: [] };
    if (zeroes > 1) return null;
    const [a, b, c] = products;
    const square = a.mul(b).div(c);
    const root = square.isNeg() ? null : simpOr(sq(num(square)));
    const pairs = root ? [neg(root), root].map((x) => point(vars, [x, simpOr(div(num(a), x)), simpOr(div(num(b), x))])) : [];
    return { method: 'products', products, square, pairs };
}

function powerAxis(rows, i, v, name) {
    const key = (d) => [0, 1, 2].map((j) => (i === j ? d : 0)).join('');
    const degree = Math.max(...rows.flatMap((row) => [...row.keys()].map((k) => Number(k[i]))));
    if (![1, 2, 3, 4, 5, 7, 8].includes(degree)) return null;
    const coeffs = rows.map((row) => row.get(key(degree)) ?? Q.ZERO);
    let center;
    if (degree === 2) {
        const j = coeffs.findIndex((c) => !c.isZero());
        center = (rows[j].get(key(1)) ?? Q.ZERO).neg().div(coeffs[j].mul(2));
        if (rows.some((row, k) => !(row.get(key(1)) ?? Q.ZERO).eq(center.mul(-2).mul(coeffs[k])))) return null;
        if (center.isZero()) center = undefined;
    } else if (rows.some((row) => [...row.keys()].some((k) => Number(k[i]) && Number(k[i]) !== degree))) return null;
    const base = center ? simpOr(delta(sym(v), num(center))) : sym(v);
    return { v, degree, name: degree === 1 ? v : name, center, coeffs, expression: degree === 1 ? base : pow(base, degree) };
}

function powerSystem(rows, vars) {
    if (rows.some((row) => [...row.keys()].some((k) => k.replaceAll('0', '').length > 1))) return null;
    const names = fresh(vars);
    const axes = vars.map((v, i) => powerAxis(rows, i, v, names[i]));
    if (!axes.every(Boolean) || axes.every((a) => a.degree === 1)) return null;
    const matrix = rows.map((row, i) => {
        const rhs = axes.reduce((s, a) => (a.center ? s.add(a.coeffs[i].mul(a.center.pow(2))) : s), (row.get('000') ?? Q.ZERO).neg());
        return [...axes.map((a) => a.coeffs[i]), rhs];
    });
    const reduced = matRref(matrix);
    const equations = matrix.map((row) => equation(simpOr(add(...axes.map((a, i) => mul(num(row[i]), sym(a.name))))), num(row[3])));
    const plan = { method: 'powers', axes, equations };
    if (reduced.pivots.includes(3)) return { ...plan, pairs: [] };
    if (reduced.rank !== 3) return null;
    const values = reduced.matrix.a.map((row) => num(row[3]));
    const options = axes.map((a, i) => restore(a, values[i]));
    if (!options.every(Boolean)) return null;
    const pairs = [];
    for (const x of options[0]) for (const y of options[1]) for (const z of options[2]) pairs.push(point(vars, [x, y, z]));
    return { ...plan, values, options, pairs };
}

function reduceAt(nodes, vars, index, v, value) {
    const rest = vars.filter((s) => s !== v);
    const rows = nodes.filter((_, i) => i !== index).map((n) => equation(substitute(n.lhs, { [v]: value }), substitute(n.rhs, { [v]: value })));
    if (rows.some((n) => nodeSize(n) > 384)) return null;
    const reduced = systemPairs(rows, rest);
    if (!reduced || reduced.pairs.length > 32) return null;
    const pairs = reduced.pairs.map((p) =>
        point(
            vars,
            vars.map((w) => (w === v ? simpOr(substitute(value, p)) : p[w])),
        ),
    );
    return { rows, reduced, pairs, value };
}

function elimination(nodes, vars) {
    const directions = [];
    for (const v of [...vars].reverse()) {
        for (const [index, n] of nodes.entries()) {
            const parts = collectTerms(n, v);
            if (!parts || !parts.has(1) || [...parts.keys()].some((d) => d !== 0 && d !== 1)) continue;
            const coeff = parts.get(1);
            if (freeVars(coeff).length || !radicalSign(coeff)) continue;
            const value = simpOr(div(neg(parts.get(0) ?? N0), coeff));
            directions.push({ v, index, value });
        }
    }
    for (const { v, index, value } of directions.sort((a, b) => nodeSize(a.value) - nodeSize(b.value))) {
        const branch = reduceAt(nodes, vars, index, v, value);
        if (branch) return { method: 'isolate', index, v, branches: [branch], pairs: branch.pairs };
    }
    // Subtract one equation from a multiple of another to remove all
    // higher powers of a coordinate, as in intersecting three spheres.
    for (const v of [...vars].reverse()) {
        const parts = nodes.map((n) => collectTerms(n, v));
        for (let i = 0; i < 3; i++)
            for (let j = i + 1; j < 3; j++) {
                const a = parts[i],
                    b = parts[j];
                if (!a || !b || Math.max(...a.keys(), ...b.keys()) !== 2) continue;
                const u = numValue(a.get(2) ?? N0),
                    w = numValue(b.get(2) ?? N0);
                if (!u || !w || u.isZero() || w.isZero()) continue;
                const factor = u.div(w);
                const expr = expd(delta(delta(nodes[i].lhs, nodes[i].rhs), mul(num(factor), delta(nodes[j].lhs, nodes[j].rhs))));
                if (!expr) continue;
                const terms = collectTerms(expr, v);
                const slope = terms?.get(1);
                if (!slope || freeVars(slope).length || !radicalSign(slope) || [...terms.keys()].some((d) => d !== 0 && d !== 1)) continue;
                const value = simpOr(div(neg(terms.get(0) ?? N0), slope));
                const branch = reduceAt(nodes, vars, i, v, value);
                if (branch) return { method: 'isolate', index: i, v, branches: [branch], difference: { j, factor, expr }, pairs: branch.pairs };
            }
    }
    for (const [index, n] of nodes.entries()) {
        const names = freeVars(n);
        if (names.length !== 1) continue;
        const v = names[0],
            poly = Poly.fromNode(n, v);
        const values = projectionRoots(poly, true);
        if (!values) continue;
        const branches = values.map((value) => reduceAt(nodes, vars, index, v, value));
        if (branches.every(Boolean)) return { method: 'split', index, v, branches, pairs: branches.flatMap((b) => b.pairs) };
    }
    return null;
}

export function systemTriples(nodes, vars) {
    if (vars.length !== 3 || new Set(vars).size !== 3 || nodes.length > 10 || nodes.some((n) => nodeSize(n) > 192 || n.type !== 'rel')) return null;
    const original = nodes.filter((n) => !isGuard(n)),
        conditions = nodes.filter(isGuard);
    if (original.length !== 3 || conditions.some((n) => !polynomialEquation(equation(n.lhs, n.rhs), vars))) return null;
    try {
        const cleared = rationalSystemRows(original, vars);
        if (!cleared) return null;
        const { equations, restrictions } = cleared;
        const guards = [...restrictions, ...conditions];
        const rows = equations.map((n) => rationalRow(n, vars));
        const special = rows.every(Boolean) ? (symmetric(rows, vars) ?? pairProducts(rows, vars) ?? powerSystem(rows, vars)) : null;
        const plan = special ?? elimination(equations, vars);
        if (!plan || plan.pairs.length > 48) return null;
        const unique = distinctPairs(plan.pairs);
        if (!unique) return null;
        const pairs = [],
            excluded = [];
        for (const p of unique) {
            if (equations.some((n) => equalAtPair(n, p) !== true)) return null;
            const tests = guards.map((g) => allowedAt(g, p));
            if (tests.some((t) => t == null)) return null;
            if (tests.every(Boolean)) {
                if (restrictions.length && original.some((n) => equalAtPair(n, p) !== true)) return null;
                pairs.push(p);
            } else excluded.push({ point: p, guard: guards[tests.indexOf(false)] });
        }
        return { ...plan, vars, equations: plan.equations ?? equations, original: equations, restrictions, guards, pairs, excluded };
    } catch {
        return null;
    }
}
