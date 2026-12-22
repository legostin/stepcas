// calculus/integral/claims — exact checks for primitives, bounds and substitutions.
// The numerical cross-check used to display a solver candidate is insufficient
// for grading. A primitive must differentiate back on the required domain.
import { add, div, freeVars, mul, neg, num, substitute, sym } from '../../core/ast.js';
import { comparable, exactZero, IntervalSet } from '../../solve/index.js';
import { compareFormula, derived, formulaDomain, interior, missing, ratFunctionOf } from '../derivative/index.js';
import { simp } from '../display.js';
import { limit } from '../limit/index.js';
import { integrate } from './integrate.js';

export function issue(code, kind = 'unsupported', detail) {
    throw { integralCode: code, kind, detail };
}
export const invalid = () => issue('notation', 'invalid');
export const wrong = (code, detail) => issue(code, 'incorrect', detail);

export function covers(scope, domain) {
    if (!domain) issue('domain');
    const lost = missing(scope, domain);
    if (lost) wrong('lostDomain', lost === true ? {} : { lost });
}

export function match(expected, actual, v, domain, code) {
    const proof = compareFormula({ expr: expected, domain }, actual, v);
    if (proof.same === undefined) issue('unknown');
    if (proof.lost) wrong('lostDomain', proof.lost === true ? {} : { lost: proof.lost });
    if (!proof.same) wrong(code, proof.witness ? { witness: proof.witness } : {});
}

export function sameConstant(a, b, code = 'arithmetic') {
    if (freeVars(a).length || freeVars(b).length) wrong('number');
    if (!formulaDomain(b, 'x')?.isAll()) issue('domain');
    const equal = exactZero(add(a, neg(b)));
    if (equal === true) return;
    if (equal === false) wrong(code);
    match(a, b, 'x', IntervalSet.all(), code);
}

// All supported expressions are continuous wherever defined. Check this
// before simplification, including the endpoints of a finite interval.
export function differential(expr, state) {
    const { v, scope, closed } = state;
    const domain = formulaDomain(expr, v);
    covers(closed, domain);
    const result = derived({ expr, domain }, v);
    if (!result || result.joins?.length) issue('domain');
    covers(scope, result.domain);
    return result.expr;
}

export function verifyPrimitive(F, state, code = 'primitiveError') {
    const slope = differential(F, state);
    match(state.f, slope, state.v, state.scope, code);
    return slope;
}

export function at(expr, v, point) {
    const n = substitute(expr, { [v]: point });
    if (!formulaDomain(n, v)?.isAll()) issue('domain');
    return simp(n);
}

export function endpoint(F, state, point) {
    const { v, a, reverse } = state;
    if (!state.improper) return at(F, v, point);
    const side = (point === a) !== reverse ? 'right' : 'left';
    const r = limit(F, v, point, { side });
    if (r.value == null || r.approx !== undefined || typeof r.value !== 'object') issue('improper');
    return r.value;
}

export function difference(F, state) {
    return simp(add(endpoint(F, state, state.b), neg(endpoint(F, state, state.a))));
}

export function infinity(n) {
    if (n.type === 'sym' && n.name === 'inf') return 1;
    return n.type === 'neg' && n.arg.name === 'inf' ? -1 : 0;
}

function interval(a, b) {
    const left = infinity(a),
        right = infinity(b);
    if (left || right) {
        if (left === right) issue('bounds');
        const reverse = left > right;
        const x = left ? null : a,
            y = right ? null : b;
        return { closed: IntervalSet.interval(reverse ? y : x, reverse ? x : y, true, true), reverse, unbounded: true };
    }
    if (!comparable(IntervalSet.point(a), IntervalSet.point(b))) issue('bounds');
    const direct = IntervalSet.interval(a, b, true, true);
    const reverse = direct.isEmpty();
    return { closed: reverse ? IntervalSet.interval(b, a, true, true) : direct, reverse, unbounded: false };
}

export function prepare(f, v, a, b) {
    if (freeVars(f).some((x) => x !== v)) issue('variable', 'invalid');
    const domain = formulaDomain(f, v);
    if (!domain || domain.isEmpty()) issue('domain');
    if (!a) {
        const scope = interior(domain);
        if (scope.isEmpty()) issue('domain');
        return { f, v, scope, closed: scope };
    }
    const { closed, reverse, unbounded } = interval(a, b);
    const equal = !unbounded && exactZero(add(a, neg(b))) === true;
    if (equal && !domain.contains(a)) issue('improper');
    const scope = interior(closed);
    const gap = missing(closed, domain);
    const improper = !!gap || unbounded;
    if (improper) {
        // A real pole of a reduced rational function has order at least
        // one. Its improper integral cannot be evaluated by cancellation.
        const r = ratFunctionOf(f, v);
        const regular = r && formulaDomain(div(num(1), r.den.toNode(v)), v);
        if (regular && missing(closed, regular)) return { f, v, a, b, diverges: 'pole', improper, reverse, scope: interior(domain), closed: interior(domain) };
        if (missing(scope, domain)) issue('improper');
        if (unbounded && r && !r.num.isZero() && r.den.degree - r.num.degree <= 1)
            return { f, v, a, b, diverges: 'tail', improper, reverse, scope, closed: scope };
    }
    return { f, v, a, b, closed: improper ? scope : closed, scope, equal, improper, reverse };
}

// Never infer correctness from a near numerical match. A student's own
// primitive can establish the value even if the solver did not find one.
export function definiteValue(state) {
    if (state.diverges) wrong(state.diverges);
    if (state.equal) return num(0);
    if (state.F) return difference(state.F, state);
    if (state.value) return state.value;
    const F = integrate(state.f, state.v).result;
    if (!F) issue('unknown');
    try {
        verifyPrimitive(F, state);
        state.value = difference(F, state);
    } catch {
        issue('unknown');
    }
    return state.value;
}

export function pullback(term, state) {
    const { v, a, b, closed, scope, names } = state;
    const x = term.v === v ? sym(v) : names.get(term.v);
    if (!x) issue('undefinedName', 'invalid');
    if (!!term.a !== !!a) wrong('boundCount');
    if (a) {
        if (state.improper) issue('improper');
        const lo = at(x, v, a),
            hi = at(x, v, b);
        if (exactZero(add(lo, neg(term.b))) === true && exactZero(add(hi, neg(term.a))) === true && exactZero(add(lo, neg(hi))) !== true) {
            term.flipped = true;
        } else {
            sameConstant(lo, term.a, 'lower');
            sameConstant(hi, term.b, 'upper');
        }
    }
    const g = substitute(term.f, { [term.v]: x });
    covers(closed, formulaDomain(g, v));
    const dx = term.v === v ? num(1) : differential(x, state);
    if (term.v !== v && exactZero(dx) === true) wrong('constantSub');
    const pulled = mul(g, dx);
    covers(scope, formulaDomain(pulled, v));
    return term.flipped ? neg(pulled) : pulled;
}
