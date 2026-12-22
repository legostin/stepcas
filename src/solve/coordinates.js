// solve/coordinates — coordinate changes for finite systems. Each active map is a bijection on
// its stated domain. Both rows must use the same map for a given variable.
import { add, div, freeVars, isConst, mapNode, mul, neg, nodeKey, nodeSize, nodeSome, num, numValue, pow, rel, sym } from '../core/ast.js';
import { linearForm } from '../core/poly.js';
import { Q } from '../core/rational.js';
import { N0, qGcd, simpOr } from './common.js';
import { baseInfo, baseNode, E_SYM, exactPower, isE, logNode, sameBase } from './exponential.js';
import { radicalSign } from './surd.js';

const logarithm = (n) => n.type === 'fn' && ['ln', 'log', 'lg'].includes(n.name);
const exponential = (n) => n.type === 'fn' && n.name === 'exp';
const exponent = (n) => (exponential(n) ? n.args[0] : n.exp);
const powerOfVariable = (n) => (n.type === 'pow' || exponential(n)) && freeVars(exponent(n)).length;
export const hasCoordinates = (n) => nodeSome(n, (t) => logarithm(t) || powerOfVariable(t) || exponential(t) || isE(t));

function info(n) {
    const base = n.type === 'pow' ? n.base : n.name === 'log' ? n.args[0] : n.name === 'lg' ? num(10) : E_SYM;
    const q = numValue(base);
    return isE(base) ? baseInfo(base) : q && baseInfo(num(q));
}

// Prove definedness before simplifying even a cancelling expression.
// In particular, log(-1)-log(-1) cannot select a case or certify an answer.
export function realConstant(n) {
    if (radicalSign(n) !== null || isE(n)) return true;
    if (n.type === 'neg') return realConstant(n.arg);
    if (n.type === 'mul' || n.type === 'add') return n.args.every(realConstant);
    if (n.type === 'div') return !!radicalSign(n.den) && realConstant(n.num);
    if (n.type === 'pow' || exponential(n)) return !!info(n) && realConstant(exponent(n));
    if (!logarithm(n) || !info(n)) return false;
    const arg = n.args.at(-1);
    return radicalSign(arg) === 1 || isE(arg) || ((arg.type === 'pow' || exponential(arg)) && !!info(arg) && realConstant(exponent(arg)));
}

// Compare like inverse images by monotonicity. This also distinguishes
// the two permutations of a symbolic pair without evaluating either value.
function inverseDifference(a, b) {
    const power = (n) => n.type === 'pow' || exponential(n) || isE(n);
    const exp = (n) => (isE(n) ? num(1) : exponent(n));
    if (power(a) && power(b)) {
        const x = info(a),
            y = info(b);
        if (x && y && sameBase(x.c, y.c)) return radicalSign(add(mul(num(x.k), exp(a)), neg(mul(num(y.k), exp(b)))));
    }
    if (logarithm(a) && logarithm(b)) {
        const x = info(a),
            y = info(b);
        if (x && y && sameBase(x.c, y.c) && x.k.eq(y.k)) {
            const s = radicalSign(add(a.args.at(-1), neg(b.args.at(-1))));
            if (s !== null) return s * x.k.sign();
        }
    }
    if (logarithm(a) && numValue(b)) {
        const x = info(a);
        if (x && x.c !== 'e') {
            const d = radicalSign(add(a.args.at(-1), neg(pow(baseNode(x.c), num(x.k.mul(numValue(b)))))));
            if (d !== null) return x.k.sign() * d;
        }
    }
    return null;
}

// Evaluate guards and case headings after replacing the original variables.
// Unknown signs stay unknown, including comparisons of unrelated logarithms.
export function pairSign(n) {
    const sign = radicalSign(n);
    if (sign !== null || !hasCoordinates(n) || nodeSize(n) > 512 || !realConstant(n)) return sign;
    if (n.type === 'add' && n.args.length === 2 && n.args[1].type === 'neg') {
        const [a, b] = [n.args[0], n.args[1].arg];
        const d = inverseDifference(a, b);
        if (d !== null) return d;
        const r = inverseDifference(b, a);
        if (r !== null) return -r;
    }
    const reduced = simpOr(mapNode(n, (a) => (exponential(a) ? pow(E_SYM, a.args[0]) : undefined)));
    if (isE(reduced) || (reduced.type === 'pow' && info(reduced))) return 1;
    if (logarithm(reduced)) {
        const b = info(reduced);
        const d = radicalSign(add(reduced.args.at(-1), num(-1)));
        if (b && d !== null) return b.k.sign() * d;
    }
    return radicalSign(reduced);
}

export function constantTuple(nodes, variables) {
    if (nodes.length !== variables.length) return null;
    const pair = {};
    for (const v of variables) {
        const entry = nodes.find((n) => n.op === '=' && [n.lhs, n.rhs].some((s) => s.type === 'sym' && s.name === v));
        if (!entry) return null;
        const value = entry.lhs.type === 'sym' && entry.lhs.name === v ? entry.rhs : entry.lhs;
        if (freeVars(value).length || nodeSize(value) > 128 || !realConstant(value)) return null;
        pair[v] = simpOr(value);
    }
    return { pairs: [pair], guards: [], tuple: true };
}

// Reject expressions with hidden holes before linearForm expands them.
function affine(n, variables) {
    if (nodeSome(n, (t) => isConst(t) || t.type === 'fn' || (t.type === 'div' && !numValue(t.den)?.sign()) || (t.type === 'pow' && !numValue(t)))) return null;
    return linearForm(n, variables);
}

const skip = Symbol();
function requireExact(x) {
    if (!x) throw skip;
    return x;
}

function changeOfVariables(nodes, variables) {
    const names = ['u', 'v', 's', 't'].filter((v) => !variables.includes(v));
    const axes = variables.map((v, i) => ({ v, name: names[i], scale: Q.ONE }));
    const terms = new Map();
    function assign(axis, kind, c) {
        if (axis.kind && (axis.kind !== kind || !sameBase(axis.c, c))) throw skip;
        Object.assign(axis, { kind, c });
    }
    for (const node of nodes) {
        nodeSome(node, (n) => {
            if (powerOfVariable(n)) {
                const { c, k } = requireExact(info(n));
                const form = requireExact(affine(exponent(n), variables));
                const factors = [];
                for (const axis of axes) {
                    const m = form.coeffs[axis.v].mul(k);
                    if (m.isZero()) continue;
                    assign(axis, 'power', c);
                    axis.scale = qGcd(axis.scale, m.abs());
                    factors.push({ axis, m });
                }
                const shift = form.constant.mul(k);
                if (shift.abs().gt(256)) throw skip;
                terms.set(n, () => powerProduct(c, shift, factors));
            }
            if (logarithm(n) && freeVars(n).length) {
                const { c, k } = requireExact(info(n));
                const argument = n.args.at(-1);
                const vars = freeVars(argument);
                if (vars.length !== 1) {
                    terms.set(n, () => simpOr(div(logProduct(argument, c), num(k))));
                    return false;
                }
                const axis = requireExact(axes.find((a) => a.v === vars[0]));
                const form = requireExact(affine(argument, variables));
                const a = form.coeffs[axis.v],
                    b = form.constant;
                if (a.isZero()) throw skip;
                assign(axis, 'log', c);
                if (!axis.arg) Object.assign(axis, { arg: argument, a, b });
                const ratio = a.div(axis.a);
                if (!ratio.isPos() || !axis.b.mul(ratio).eq(b)) throw skip;
                const shift = requireExact(exactPower(c, num(ratio)));
                terms.set(n, () => simpOr(div(add(sym(axis.name), num(shift)), num(k))));
            }
            return false;
        });
    }
    const active = axes.filter((a) => a.kind);
    if (!active.length) return null;
    for (const axis of active) {
        const { kind, name, c, v, scale, arg } = axis;
        axis.expression = kind === 'power' ? pow(baseNode(c), simpOr(mul(num(scale), sym(v)))) : logNode(c, arg);
        axis.guard = rel('>', kind === 'power' ? sym(name) : arg, N0);
    }
    function powerProduct(c, shift, factors) {
        const powers = factors.map(({ axis, m }) => {
            const d = m.div(axis.scale);
            if (!d.isInt() || d.abs().gt(16)) throw skip;
            return pow(sym(axis.name), num(d));
        });
        return simpOr(mul(pow(baseNode(c), num(shift)), ...powers));
    }
    // log(xy) splits only if both individual arguments are already known positive.
    function logProduct(n, c) {
        const axis = axes.find((a) => a.arg && sameBase(a.c, c) && nodeKey(a.arg) === nodeKey(n));
        if (axis) return sym(axis.name);
        if (n.type === 'mul') return add(n.args.map((f) => logProduct(f, c)));
        if (n.type === 'div') return add(logProduct(n.num, c), neg(logProduct(n.den, c)));
        throw skip;
    }
    const rewrites = new Map();
    function record(original, value) {
        const key = nodeKey(original);
        if (!active.some((a) => nodeKey(a.expression) === key)) rewrites.set(key, { original, value });
        return value;
    }
    function rewrite(n) {
        const changed = mapNode(n, (t) => (terms.has(t) ? record(t, terms.get(t)()) : undefined));
        const remaining = freeVars(changed).filter((v) => active.some((a) => a.v === v));
        if (!remaining.length) return changed;
        // x+y=d becomes uv=c^d. Never mix the bases of two coordinates.
        const form = affine(n, variables);
        if (form && axes.every((a) => form.coeffs[a.v].isZero() || a.kind === 'power')) {
            const factors = axes.filter((a) => !form.coeffs[a.v].isZero()).map((axis) => ({ axis, m: form.coeffs[axis.v] }));
            const c = factors[0]?.axis.c;
            if (c && factors.every((f) => sameBase(f.axis.c, c)) && form.constant.abs().le(256))
                return record(n, rel('=', powerProduct(c, Q.ZERO, factors), simpOr(pow(baseNode(c), num(form.constant.neg())))));
        }
        if (active.every((a) => a.kind === 'log' && sameBase(a.c, active[0].c))) {
            for (const [side, rhs] of [
                [n.lhs, n.rhs],
                [n.rhs, n.lhs],
            ]) {
                const q = numValue(rhs);
                if (q?.isPos()) return record(n, rel('=', simpOr(logProduct(side, active[0].c)), num(requireExact(exactPower(active[0].c, num(q))))));
            }
        }
        throw skip;
    }
    const equations = nodes.map(rewrite);
    return { axes, active, equations, rewrites: [...rewrites.values()] };
}

function inverse(axis, value) {
    if (!axis.kind) return value;
    const { c, scale, a, b } = axis;
    if (axis.kind === 'power') {
        const q = exactPower(c, value);
        return simpOr(div(q ? num(q) : logNode(c, value), num(scale)));
    }
    // a*x+b = c^value automatically respects the argument domain.
    const q = numValue(value);
    if (q && q.abs().gt(4096)) throw skip;
    return simpOr(div(add(pow(baseNode(c), value), num(b.neg())), num(a)));
}

// A log of a product does not imply that the factors are positive.
// Remove an isolated outer function before analyzing the original axes.
// Keep all denominators in the new rows, even when both sides are equal.
export function inverseRows(nodes, variables, analyze) {
    if (nodes.some((n) => nodeSize(n) > 256)) return null;
    const changes = [];
    const guards = [];
    function invert(left, right) {
        const log = logarithm(left);
        if (!log && !powerOfVariable(left)) return null;
        const base = info(left);
        if (!base) return null;
        const argument = log ? left.args.at(-1) : exponent(left);
        const k = numValue(right);
        if (k) {
            if (log) {
                const e = base.k.mul(k);
                if (e.abs().gt(256)) return null;
                return rel('=', argument, simpOr(pow(baseNode(base.c), num(e))));
            }
            const t = k.isPos() && exactPower(base.c, num(k));
            if (t) return rel('=', argument, num(t.div(base.k)));
            return null;
        }
        if (log ? !logarithm(right) : !powerOfVariable(right)) return null;
        const other = info(right);
        if (!other || !sameBase(base.c, other.c)) return null;
        if (log) {
            if (!base.k.eq(other.k)) return null;
            const value = right.args.at(-1);
            guards.push(rel('>', argument, N0), rel('>', value, N0));
            return rel('=', argument, value);
        }
        return rel('=', mul(num(base.k), argument), mul(num(other.k), exponent(right)));
    }
    const equations = nodes.map((original, i) => {
        const { lhs, rhs } = original;
        const equation = invert(lhs, rhs) ?? invert(rhs, lhs);
        if (!equation) return original;
        changes.push({ index: i + 1, original, equation });
        return equation;
    });
    if (!changes.length) return null;
    const result = analyze([...equations, ...guards], variables);
    const logFactors = changes.some(({ original }) => [original.lhs, original.rhs].some((n) => logarithm(n) && ['mul', 'div'].includes(n.args.at(-1).type)));
    return result && { ...result, inversions: { changes, guards, logFactors } };
}

export function coordinatePairs(nodes, variables, analyze) {
    if (nodes.some((n) => nodeSize(n) > 256 || freeVars(n).some((v) => !variables.includes(v)))) return null;
    try {
        const plan = changeOfVariables(nodes, variables);
        if (!plan) return null;
        const { axes, active, equations } = plan;
        const positive = active.filter((a) => a.kind === 'power').map((a) => a.guard);
        const reduced = analyze(
            [...equations, ...positive],
            axes.map((a) => (a.kind ? a.name : a.v)),
        );
        if (!reduced) return null;
        const restored = reduced.pairs.map((point) => {
            const pair = Object.fromEntries(axes.map((axis) => [axis.v, inverse(axis, point[axis.kind ? axis.name : axis.v])]));
            return { point, pair };
        });
        const guards = active.filter((a) => a.kind === 'log').map((a) => a.guard);
        return { coordinates: { active, equations, reduced, restored, rewrites: plan.rewrites }, guards, pairs: restored.map((r) => r.pair) };
    } catch (error) {
        if (error === skip) return null;
        throw error;
    }
}
