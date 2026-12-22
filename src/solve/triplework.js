// solve/triplework — Checking the auxiliary cubic keeps the original system and all its orders.
import { add, freeVars, list, neg, nodeSize, num, pow, rel, substitute, sym } from '../core/ast.js';
import { parse } from '../core/parse.js';
import { Q as Rational } from '../core/rational.js';
import { Poly } from '../core/poly.js';
import { msg, wordsPattern } from '../i18n/index.js';
import { N0, simpOr, texB } from './common.js';
import { projectionRoots } from './pairs.js';
import { polynomialEquation } from './systemdomain.js';
import { radicalSign } from './surd.js';
import { checkChain } from './vietawork.js';

const tell = (key, params) => msg(`solve.triples.${key}`, params);
const pass = (code, key) => ({ kind: 'correct', code, feedback: tell(key) });
const fail = (code, key, params) => ({ kind: 'incorrect', code, feedback: tell(key, params) });
const unknown = () => ({ kind: 'unsupported', code: 'triple-calculation', feedback: tell('uncertain') });
const same = (a, b) => radicalSign(add(a, neg(b)));
const sides = (n) => (n.type === 'chain' ? n.items : [n.lhs, n.rhs]);
const operations = (n) => n.ops ?? [n.op];

// Evaluate the Newton sums from the coefficients, including for an
// auxiliary cubic later discarded because two roots are nonreal.
function coefficients(part, ctx, active) {
    const { S, P, Q } = part.values;
    const env = Object.fromEntries(Object.entries(part.labels).map(([k, v]) => [v, num(part.values[k])]));
    const powers = [Rational.of(3), S, S.pow(2).sub(P.mul(2))];
    for (let i = 3; i <= 8; i++)
        powers.push(
            S.mul(powers[i - 1])
                .sub(P.mul(powers[i - 2]))
                .add(Q.mul(powers[i - 3])),
        );
    for (const [i, c] of powers.entries()) if (active.name !== 'p' && !ctx.vars.includes('p_' + i)) env['p_' + i] = num(c);
    if (active.name) for (const v of ['D', 'Delta']) if (!ctx.vars.includes(v) && v !== active.name) env[v] = num(part.polynomial.discriminant());
    return env;
}

function usable(plan) {
    if (!plan.variants) return [plan];
    const real = plan.variants.filter((p) => p.pairs.length);
    return real.length ? real : plan.variants;
}

// A calculation must hold across every admissible coefficient set and every
// ordering within it. A root list before case splitting can also include the
// algebraic candidates which still require a real-root test.
function invariant(rows, plan, active, ctx, alternatives) {
    const parts = usable(plan);
    if (!parts.length) return null;
    const possible = parts.map((p) => coefficients(p, ctx, active));
    const first = sides(rows[0])[0].name;
    if (alternatives) {
        if (!Object.hasOwn(possible[0], first) || !rows.every((n) => n.op === '=' && n.lhs.name === first && !freeVars(n.rhs).length)) return null;
        const proposed = rows.map((n) => n.rhs);
        const sets = [possible, ...(plan.variants ? [plan.variants.map((p) => coefficients(p, ctx, active))] : [])];
        for (const envs of sets) {
            const matrix = envs.map((e) => proposed.map((r) => same(e[first], r)));
            if (matrix.some((row) => row.includes(null))) return unknown();
            if (matrix.every((row) => row.includes(0)) && proposed.every((_, i) => matrix.some((row) => row[i] === 0)))
                return pass('coefficient-candidates', 'testCandidates');
        }
        return fail('wrong-coefficient-list', 'wrongCandidates');
    }
    for (const n of rows) {
        const items = sides(n),
            left = items[0],
            name = left.name;
        const variables = freeVars(left);
        if (!variables.length || !variables.every((v) => Object.hasOwn(possible[0], v))) return null;
        const discriminant = ['D', 'Delta'].includes(name);
        if (!discriminant && operations(n).some((op) => op !== '=')) return null;
        if (name && items.slice(1).some((item) => freeVars(item).includes(name))) return unknown();
        const constant = name && possible.every((e) => same(e[name], possible[0][name]) === 0);
        for (const [i, part] of parts.entries()) {
            const env = possible[i];
            const hasAxes = freeVars(n).some((v) => ctx.vars.includes(v));
            for (const point of hasAxes && part.pairs.length ? part.pairs : [{}]) {
                const check = checkChain(items, operations(n), { ...point, ...active.constants, ...active.assigned, ...env });
                if (check.ok === null) return unknown();
                if (!check.ok) {
                    const key = discriminant ? 'wrongDiscriminant' : constant ? 'wrongValue' : 'wrongIdentity';
                    const error = fail(
                        discriminant ? 'wrong-cubic-discriminant' : 'wrong-symmetric-value',
                        key,
                        constant ? { expected: texB(rel('=', sym(name), env[name])) } : {},
                    );
                    return { ...error, feedback: check.explain(error.feedback) };
                }
            }
        }
        if (constant) active.constants[name] = possible[0][name];
    }
    if (['D', 'Delta'].includes(first) && parts.length === 1)
        return pass('cubic-discriminant', parts[0].polynomial.discriminant().isNeg() ? 'conjugates' : 'threeReal');
    return pass('symmetric-value', 'valueOk');
}

// A header such as Q=-174: may be a genuine algebraic candidate with
// no real orders. Let the student show why it must be discarded.
export function coefficientCase(input, base, ctx) {
    const plan = base.system?.triple;
    if (!plan?.variants || typeof input !== 'string') return null;
    try {
        const n = parse(input, { lang: ctx.lang });
        if (n.op !== '=' || !Object.values(plan.labels).includes(n.lhs.name)) return null;
        const value = substitute(n.rhs, base.quadratic?.assigned ?? {});
        if (freeVars(value).length) return null;
        const name = n.lhs.name;
        if (radicalSign(value) === null) return null;
        const matches = plan.variants.map((p) => same(coefficients(p, ctx, {})[name], value));
        if (matches.includes(null)) return unknown();
        const variants = plan.variants.filter((_, i) => matches[i] === 0);
        const formula = texB(n);
        if (!variants.length) return { ...fail('wrong-coefficient-case', 'wrongCase'), formula, written: n };
        const pairs = variants.flatMap((v) => v.pairs);
        const constants = { ...base.cubic?.constants, [name]: simpOr(value) };
        return {
            written: n,
            formula,
            cubic: { constants, assigned: {} },
            system: { pairs, nonlinear: true, empty: !pairs.length, triple: { ...plan, variants, pairs } },
        };
    } catch {
        return null;
    }
}

function productLine(input, previous, ctx, plan) {
    if (!plan.products) return null;
    const n = parse(input, { lang: ctx.lang });
    if (!['rel', 'chain'].includes(n.type) || operations(n).some((op) => op !== '=') || nodeSize(n) > 128) return null;
    const items = [...sides(n)];
    const names = plan.productSystem?.names ?? [];
    const env = Object.fromEntries(names.map((v, i) => [v, num(plan.products[i])]));
    const left = items[0],
        variables = freeVars(left);
    const label = left.name;
    const product =
        left.type === 'mul' && left.args.length === 2 && left.args.every((k) => k.type === 'sym' && ctx.vars.includes(k.name)) && variables.length === 2;
    if (!product && (!variables.length || !variables.every((v) => names.includes(v)))) return null;
    if (label && items.slice(1).some((k) => freeVars(k).includes(label))) return null;
    if (items.slice(1).some((k) => freeVars(k).some((v) => ctx.vars.includes(v))) && !label) return null;
    // The linear system determines the product even when its signs
    // rule out every real triple. The ordered products are xy, xz, yz.
    if (product && !plan.pairs.length) {
        const missing = ctx.vars.findIndex((v) => !variables.includes(v));
        items[0] = num(plan.products[2 - missing]);
    }
    let result = pass('pairwise-product', 'rightProduct');
    for (const p of plan.pairs.length ? plan.pairs : [{}]) {
        const check = checkChain(items, operations(n), { ...p, ...env });
        if (check.ok === null) return null;
        if (!check.ok) {
            result = fail('wrong-pairwise-product', 'badProduct');
            result.feedback = check.explain(result.feedback);
            break;
        }
    }
    return { row: { ...previous, productClaim: true, written: n, formula: texB(n) }, result };
}

function cubic(n, plan, active, ctx, names) {
    if (n.op !== '=') return null;
    const normalized = substitute(n, active.constants);
    const vars = freeVars(normalized);
    const [v] = vars;
    if (
        vars.length !== 1 ||
        ctx.vars.includes(v) ||
        names?.[v] ||
        !/^[a-zA-Z]$/.test(v) ||
        Object.values(plan.labels).includes(v) ||
        !polynomialEquation(normalized, vars)
    )
        return null;
    if (v === 'p' && [1, 2, 3].some((i) => active.constants['p_' + i])) return unknown();
    const p = Poly.fromNode(normalized, v);
    if (!p || (active.name ? active.name !== v : p.degree !== 3)) return null;
    if (p.degree !== 3 || !p.monic().equals(plan.polynomial))
        return fail('wrong-cubic', 'wrongCubic', { expected: texB(rel('=', plan.polynomial.toNode(v), N0)) });
    active.name = v;
    return pass('triple-cubic', 'cubicOk');
}

function roots(rows, plan, active, indexed) {
    if (!plan.roots.length) return { kind: 'unsupported', code: 'nonreal-cubic', feedback: tell('conjugates') };
    const name = active.name;
    const labels = [1, 2, 3].map((i) => name + '_' + i);
    const seen = [];
    for (const row of rows) {
        const items = sides(row);
        const label = items[0]?.name;
        if (!(indexed ? labels.includes(label) : label === name) || operations(row).some((op) => op !== '=')) return null;
        const known = { ...active.constants, ...active.assigned };
        const valueExpr = items.slice(1).find((n) => freeVars(n).every((v) => Object.hasOwn(known, v)));
        if (!valueExpr) return unknown();
        const value = simpOr(substitute(valueExpr, known));
        if (radicalSign(value) === null) return unknown();
        const matches = plan.roots.map((r) => same(value, r));
        if (!matches.includes(0)) return matches.includes(null) ? unknown() : fail('wrong-cubic-root', 'wrongRoot', { root: texB(value) });
        const assigned = { ...known, [name]: value };
        if (indexed) {
            for (const item of items)
                if (item.type === 'sym' && labels.includes(item.name)) {
                    if (active.assigned[item.name] && same(active.assigned[item.name], value) !== 0) return fail('cubic-multiplicity', 'wrongCount');
                    active.assigned[item.name] = assigned[item.name] = value;
                }
        }
        const check = checkChain(items, operations(row), assigned);
        if (check.ok === null) return unknown();
        if (!check.ok) return { kind: 'incorrect', code: 'wrong-cubic-root', feedback: check.explain(tell('checkRoot')) };
        seen.push(value);
    }
    if (indexed) {
        const unused = [...plan.roots];
        for (const value of Object.values(active.assigned)) {
            const tests = unused.map((r) => same(value, r));
            if (!tests.includes(0)) return tests.includes(null) ? unknown() : fail('cubic-multiplicity', 'wrongCount');
            unused.splice(tests.indexOf(0), 1);
        }
        active.all = unused.length === 0;
        return pass('cubic-index', active.all ? 'arrange' : 'nextIndex');
    }
    for (const r of plan.roots) {
        const tests = seen.map((v) => same(v, r));
        if (!tests.includes(0)) return tests.includes(null) ? unknown() : fail('missing-cubic-root', 'missingRoot', { root: texB(r) });
    }
    active.all = true;
    return pass('cubic-roots', 'arrange');
}

// A statement about one power is a calculation, not a replacement for
// the system. The linear reduction still determines it if it is negative
// and the original system has no real solutions.
function powerLine(input, previous, ctx, plan) {
    if (!/[\^²³⁴]/.test(input)) return null;
    const n = parse(input, { lang: ctx.lang });
    if (!['chain', 'rel'].includes(n.type) || nodeSize(n) > 128 || operations(n)[0] !== '=') return null;
    const items = sides(n);
    const vars = freeVars(items[0]);
    if (vars.length !== 1 || !ctx.vars.includes(vars[0])) return null;
    const [v] = vars;
    const index = ctx.vars.indexOf(v);
    let base, value;
    if (plan.method === 'products' && !plan.contradiction) {
        const [a, b, c] = plan.products;
        base = pow(sym(v), 2);
        value = num([plan.square, a.mul(c).div(b), b.mul(c).div(a)][index]);
    } else if (plan.method === 'powers' && plan.values && plan.axes[index].degree > 1) {
        base = plan.axes[index].expression;
        value = plan.values[index];
    } else return null;
    if (!polynomialEquation(rel('=', items[0], base), [v]) || !Poly.fromNode(items[0], v)?.equals(Poly.fromNode(base, v))) return null;
    const known = Object.fromEntries((plan.productSystem?.names ?? []).map((v, i) => [v, num(plan.products[i])]));
    if (items.slice(1).some((k) => freeVars(k).some((v) => !Object.hasOwn(known, v)))) return null;
    const check = checkChain([value, ...items.slice(1)], operations(n), known);
    if (check.ok === null) return null;
    let result;
    if (check.ok)
        result = pass(
            'triple-power',
            radicalSign(value) === -1 && (plan.method === 'products' || plan.axes[index].degree % 2 === 0) ? 'impossible' : 'powerOk',
        );
    else {
        result = fail('wrong-triple-power', 'wrongPower', { expected: texB(rel('=', base, value)) });
        result.feedback = check.explain(result.feedback);
    }
    return { row: { ...previous, written: n, formula: texB(n), powerClaim: rel('=', base, value), quadratic: undefined }, result };
}

// When a coefficient is still unknown, a quadratic giving its possible
// values must retain all its candidates. Only then enable D and Q_1, Q_2.
function coefficientEquation(n, plan, active, ctx) {
    if (!plan.variants?.length || active.name || n.op !== '=') return null;
    const vars = freeVars(n),
        [v] = vars;
    if (vars.length !== 1 || !Object.values(plan.labels).includes(v) || active.constants[v] || !polynomialEquation(n, vars)) return null;
    const p = Poly.fromNode(n, v);
    if (p?.degree !== 2) return null;
    const expected = plan.variants.map((part) => coefficients(part, ctx, active)[v]);
    const roots = projectionRoots(p);
    if (!roots) return null;
    const matches = expected.map((value) => roots.map((root) => same(root, value)));
    if (matches.flat().includes(null)) return { result: unknown() };
    const ok = matches.every((row) => row.includes(0)) && roots.every((_, i) => matches.some((row) => row[i] === 0));
    return ok ? { equation: n, result: pass('coefficient-quadratic', 'nextCoefficient') } : { result: fail('wrong-coefficient-list', 'wrongCandidates') };
}

export function tripleLine(input, previous, ctx, names) {
    const plan = previous?.system?.triple;
    if (!plan || previous.kind || typeof input !== 'string' || !input.includes('=') || /^\s*\d+\)/.test(input)) return null;
    try {
        if (plan.method === 'products') {
            const fact = productLine(input, previous, ctx, plan);
            if (fact) return fact;
        }
        if (plan.method !== 'symmetric') return powerLine(input, previous, ctx, plan);
        const active = { ...previous.cubic, constants: { ...previous.cubic?.constants }, assigned: { ...previous.cubic?.assigned } };
        const or = new RegExp('\\s+(?:' + wordsPattern('or') + ')\\s+|∨', 'i');
        const and = new RegExp('\\s+(?:' + wordsPattern('and') + ')\\s+|∧', 'i');
        const split = new RegExp('\\s+(?:' + wordsPattern('and') + '|' + wordsPattern('or') + ')\\s+|[∧∨]', 'i');
        const pieces = input.split(split);
        if (pieces.length > 6) return null;
        const rows = pieces.flatMap((part) => {
            const n = parse(part, { lang: ctx.lang });
            return n.type === 'list' ? n.items : [n];
        });
        if (!rows.length || rows.length > 6 || rows.some((n) => !['rel', 'chain'].includes(n.type) || nodeSize(n) > 128)) return null;
        const label = sides(rows[0])[0]?.name;
        let result;
        const parts = usable(plan);
        const single = parts.length === 1 ? parts[0] : null;
        if (!parts.length) return null;
        const env = coefficients(parts[0], ctx, active);
        const auxiliary = rows.length === 1 && coefficientEquation(rows[0], plan, active, ctx);
        if (auxiliary) {
            return {
                row: { ...previous, written: rows[0], formula: texB(rows[0]), coefficientEquation: auxiliary.equation, quadratic: undefined, cubic: active },
                result: auxiliary.result,
            };
        }
        const lhs = freeVars(sides(rows[0])[0]);
        if (lhs.length && lhs.every((v) => Object.hasOwn(env, v) && !names?.[v])) {
            if (rows.some((n) => freeVars(sides(n)[0]).some((v) => names?.[v]))) return null;
            result = invariant(rows, plan, active, ctx, or.test(input) || (rows.length > 1 && /±|\\pm/.test(input)));
        } else if (single && active.name && (label === active.name || label?.startsWith(active.name + '_'))) {
            const indexed = label !== active.name;
            // The shift of the auxiliary variable is a polynomial identity,
            // not an assertion that the new letter is a constant root.
            if (!indexed && rows.length === 1 && rows[0].rhs && freeVars(rows[0].rhs).includes(active.name === 't' ? 'r' : 't')) return null;
            if ((indexed && or.test(input)) || (!indexed && and.test(input))) result = unknown();
            else result = roots(rows, single, active, indexed);
        } else if (single && rows.length === 1) {
            result = cubic(rows[0], single, active, ctx, names);
            if (result && !single.roots.length && result.kind === 'correct') result = pass('triple-cubic', 'testDelta');
        }
        if (!result) return null;
        const written = rows.length === 1 ? rows[0] : list(rows);
        const row = { ...previous, written, formula: texB(written), cubic: result.kind === 'correct' ? active : previous.cubic };
        if (active.name) {
            row.coefficientEquation = undefined;
            row.quadratic = undefined;
        }
        return { row, result };
    } catch {
        return null;
    }
}
