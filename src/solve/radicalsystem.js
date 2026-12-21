// solve/radicalsystem — keep domains before expanding or combining radical terms.
import { add, freeVars, mapNode, mul, neg, nodeEquals, nodeKey, nodeSome, num, numValue, pow, rel, sym } from '../core/ast.js';
import { collectTerms } from '../core/expand.js';
import { linearForm } from '../core/poly.js';
import { expd, simpOr } from './common.js';
import { radicalSign } from './surd.js';

// Internal symbols live only while collecting coefficients. Neither the student
// nor the solver has to pick names for the auxiliary unknowns.
const names = ['#root0', '#root1'];
const eq = (a, b) => rel('=', a, b);
const sq = (n) => pow(n, 2);
const nonnegative = (n) => rel('>=', n, 0);

function atom(n) {
    if (n.type === 'fn' && n.name === 'abs') return { absolute: true, argument: n.args[0] };
    if (n.type === 'fn' && (n.name === 'sqrt' || (n.name === 'root' && numValue(n.args[1])?.eq(2)))) return { argument: n.args[0] };
    if (n.type === 'pow' && numValue(n.exp)?.eq('1/2')) return { argument: n.base };
    return null;
}

// Replace each variable square root or absolute value by a distinct symbol.
// Screen the original arguments and the rest of the expression independently.
// Never let expansion cancel a domain restriction (including zero times a root).
export function maskRadicals(n, variables, allowed) {
    if (!nodeSome(n, (x) => atom(x) && freeVars(x).length) || freeVars(n).some((v) => !variables.includes(v) || names.includes(v))) return null;
    const atoms = [];
    let invalid = false;
    const masked = mapNode(n, (x) => {
        const item = atom(x);
        if (!item || !freeVars(x).length) return;
        if (!allowed(item.argument, variables)) {
            invalid = true;
            return;
        }
        const key = (item.absolute ? 'abs:' : 'root:') + nodeKey(item.argument);
        let i = atoms.findIndex((r) => r.key === key);
        if (i < 0) {
            if (atoms.length >= 2) {
                invalid = true;
                return;
            }
            i = atoms.length;
            atoms.push({ ...item, key, value: x, square: item.absolute ? sq(item.argument) : item.argument });
        }
        return sym(names[i]);
    });
    if (invalid || !atoms.length || !allowed(masked, [...variables, ...names])) return null;
    const domains = atoms.filter((r) => !r.absolute).map((r) => nonnegative(r.argument));
    return { masked, atoms, domains };
}

// Reduce squares R²=P and S²=Q in the expanded expression. Keeping both
// original radicands is essential even when only their product survives.
function components({ masked, atoms }) {
    const parts = new Map();
    try {
        const first = collectTerms(masked, names[0]);
        if (!first) return null;
        for (const [i, c] of first) {
            const second = collectTerms(c, names[1]);
            if (!second) return null;
            for (const [j, d] of second) {
                if (!Number.isInteger(i) || !Number.isInteger(j) || i < 0 || j < 0 || i + j > 2) return null;
                const key = (i % 2) + 2 * (j % 2);
                const term = i === 2 ? mul(d, atoms[0].square) : j === 2 ? mul(d, atoms[1].square) : d;
                parts.set(key, add(parts.get(key) ?? num(0), term));
            }
        }
    } catch {
        return null;
    }
    const constant = expd(parts.get(0) ?? num(0));
    if (!constant) return null;
    const terms = [];
    for (const k of [1, 2, 3]) {
        if (!parts.has(k)) continue;
        const coefficient = expd(parts.get(k));
        if (!coefficient) return null;
        if (numValue(coefficient)?.isZero()) continue;
        if (k === 3) {
            if (terms.length) return null;
            terms.push({ value: mul(atoms.map((a) => a.value)), square: mul(atoms.map((a) => a.square)), coefficient, product: true });
        } else terms.push({ ...atoms[k - 1], coefficient });
    }
    return { constant, terms };
}

// A R = U with R nonnegative. Squaring gives A²P=U². A and U
// must have compatible signs. A may vanish, so never divide by it.
function stage(term, other, equation) {
    const { value, coefficient: a } = term;
    const sign = radicalSign(a);
    const guard = sign === 1 ? nonnegative(other) : sign === -1 ? rel('<=', other, 0) : nonnegative(simpOr(mul(a, other)));
    const left = numValue(a)?.isOne() ? value : mul(a, value);
    const isolated = eq(left, other);
    return { isolated, guard, equation, coefficient: a, absolute: term.absolute, product: term.product, variable: sign === null };
}

function plan(n, info) {
    const { atoms, domains, masked } = info;
    const split = components(info);
    if (!split) return null;
    const { terms, constant } = split;
    const stages = [];
    let equation = eq(constant, num(0));
    if (terms.length) {
        // Prefer the side already occupied by a single radical. Orient the
        // equality so a positive coefficient stays positive where possible.
        let [r, s] = terms;
        if (s && (nodeEquals(s.value, n.lhs) || nodeEquals(s.value, n.rhs))) [r, s] = [s, r];
        let c = simpOr(neg(constant));
        if (radicalSign(r.coefficient) === -1) {
            r = { ...r, coefficient: simpOr(neg(r.coefficient)) };
            if (s) s = { ...s, coefficient: simpOr(neg(s.coefficient)) };
            c = simpOr(neg(c));
        }
        const p = simpOr(mul(sq(r.coefficient), r.square));
        if (!s) {
            equation = eq(sq(c), p);
            stages.push(stage(r, c, equation));
        } else {
            // A R + B S = C. First isolate A R, then expand (C-B S)²
            // using S²=Q. This leaves just one unsquared radical.
            const other = simpOr(add(c, neg(mul(s.coefficient, s.value))));
            const d = simpOr(add(sq(c), mul(sq(s.coefficient), s.square)));
            const k = simpOr(mul(2, c, s.coefficient));
            equation = eq(p, simpOr(add(d, neg(mul(k, s.value)))));
            stages.push(stage(r, other, equation));
            if (!numValue(k)?.isZero()) {
                let u = simpOr(add(d, neg(p)));
                let coefficient = k;
                if (radicalSign(k) === -1) {
                    u = simpOr(neg(u));
                    coefficient = simpOr(neg(k));
                }
                equation = eq(sq(u), simpOr(mul(sq(coefficient), s.square)));
                stages.push(stage({ ...s, coefficient }, u, equation));
            }
        }
    }
    return { original: n, atoms, domains, stages, equation, form: linearForm(masked, names) };
}

export function radicalPlan(n, variables, allowed) {
    if (n.type !== 'rel' || n.op !== '=') return null;
    const info = maskRadicals(n, variables, allowed);
    if (!info) return null;
    // Keep the student's original signs for an already isolated expression.
    if (info.atoms.length === 1) {
        for (const [side, other] of [
            [n.lhs, n.rhs],
            [n.rhs, n.lhs],
        ]) {
            const negative = side.type === 'neg';
            const r = info.atoms[0];
            if (!nodeEquals(negative ? side.arg : side, r.value) || !allowed(other, variables)) continue;
            const equation = eq(sq(other), r.square);
            const guard = rel(negative ? '<=' : '>=', other, 0);
            // Here the equality itself makes a square-root argument nonnegative.
            const stages = [{ isolated: n, guard, equation, absolute: r.absolute }];
            return { original: n, atoms: info.atoms, domains: [], stages, equation, form: linearForm(info.masked, names) };
        }
    }
    return plan(n, info);
}

// Two equations linear in the same pair of radicals can be solved before
// squaring. This avoids creating high-degree equations or unrelated signs.
export function coupledRadicals(plans) {
    if (plans.length !== 2 || plans.some((p) => !p?.form) || !plans.some((p) => p.atoms.length === 2)) return null;
    const { atoms } = plans.find((p) => p.atoms.length === 2);
    if (plans.some((p) => p.atoms.some((a) => !atoms.some((b) => a.key === b.key)))) return null;
    const rows = plans.map(({ atoms: local, form }) => {
        const coefficients = atoms.map((a) => {
            const i = local.findIndex((b) => a.key === b.key);
            return i < 0 ? num(0).value : form.coeffs[names[i]];
        });
        return [...coefficients, form.constant.neg()];
    });
    const [[a, b, c], [d, e, f]] = rows;
    const det = a.mul(e).sub(d.mul(b));
    if (det.isZero()) return null;
    const values = [c.mul(e).sub(f.mul(b)).div(det), a.mul(f).sub(d.mul(c)).div(det)];
    const isolated = atoms.map((r, i) => eq(r.value, num(values[i])));
    return {
        isolated,
        weights: [
            [e, b.neg()],
            [d.neg(), a],
        ],
        det,
    };
}
