// solve/triplework — Checking the auxiliary cubic keeps the original system and all its orders.
import { add, freeVars, list, neg, nodeSize, num, pow, rel, substitute, sym } from '../core/ast.js';
import { parse } from '../core/parse.js';
import { Poly } from '../core/poly.js';
import { msg, wordsPattern } from '../i18n/index.js';
import { N0, simpOr, texB } from './common.js';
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

function invariant(rows, plan, active, ctx) {
    for (const n of rows) {
        const items = sides(n);
        const name = items[0]?.name;
        const key = Object.keys(plan.labels).find((k) => plan.labels[k] === name);
        if (!key || ctx.vars.includes(name) || operations(n).some((op) => op !== '=')) return null;
        if (items.slice(1).some((item) => freeVars(item).includes(name))) return unknown();
        const value = num(plan.values[key]);
        const expected = texB(rel('=', sym(name), value));
        // Evaluate an expression using x, y, z in every order, never just
        // the first permutation. Constant-only claims also work for no real triples.
        for (const point of plan.pairs.length ? plan.pairs : [{}]) {
            const check = checkChain(items, operations(n), { ...point, ...active.constants, [name]: value });
            if (check.ok === null) return unknown();
            if (!check.ok) {
                const error = fail('wrong-symmetric-value', 'wrongValue', { expected });
                return { ...error, feedback: check.explain(error.feedback) };
            }
        }
        active.constants[name] = value;
    }
    return pass('symmetric-value', 'valueOk');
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
    if (items.slice(1).some((k) => freeVars(k).length)) return null;
    const check = checkChain([value, ...items.slice(1)], operations(n), {});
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

export function tripleLine(input, previous, ctx, names) {
    const plan = previous?.system?.triple;
    if (!plan || previous.kind || typeof input !== 'string' || !input.includes('=') || /^\s*\d+\)/.test(input)) return null;
    try {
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
        if (Object.values(plan.labels).includes(label) && !names?.[label] && !or.test(input)) {
            if (rows.some((n) => names?.[sides(n)[0]?.name])) return null;
            result = invariant(rows, plan, active, ctx);
        } else if (active.name && (label === active.name || label?.startsWith(active.name + '_'))) {
            const indexed = label !== active.name;
            if ((indexed && or.test(input)) || (!indexed && and.test(input))) result = unknown();
            else result = roots(rows, plan, active, indexed);
        } else if (rows.length === 1) result = cubic(rows[0], plan, active, ctx, names);
        if (!result) return null;
        const written = rows.length === 1 ? rows[0] : list(rows);
        return { row: { ...previous, written, formula: texB(written), cubic: result.kind === 'correct' ? active : previous.cubic }, result };
    } catch {
        return null;
    }
}
