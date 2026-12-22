// calculus/limit/local — certified local behaviour for the solver and the grader.
// Only exact leading terms and explicit growth rules may certify an answer.
import { add, div, mul, neg, num, pow, sym, nodeSize, freeVars } from '../../core/ast.js';
import { exactZero } from '../../solve/index.js';
import { N0, N1, simp } from '../display.js';
import { expansion, exactSign } from './expansion.js';

export const infinite = (v) => v === 'inf' || v === '-inf';
export function sameValue(a, b) {
    if (a == null || b == null) return null;
    if (typeof a === 'string' || typeof b === 'string') return a === b;
    const d = simp(add(a, neg(b)));
    const s = exactSign(d);
    if (s !== null) return s === 0;
    // Integer linear combinations of logarithms of positive rationals.
    if (d.type === 'add') {
        let ratio;
        for (const t of d.args) {
            const [k, u] = t.type === 'mul' && t.args.length === 2 ? t.args : [N1, t];
            const x = u.args?.[0]?.value;
            if (u.name !== 'ln' || !x?.isPos() || !k.value?.isInt() || k.value.abs().gt(32)) return exactZero(d);
            const p = x.pow(k.value.n);
            ratio = ratio ? ratio.mul(p) : p;
        }
        return ratio.isOne();
    }
    return exactZero(d);
}
const inf = (s) => (s > 0 ? 'inf' : '-inf');
const zero = () => ({ value: N0 });
const sign = (a) => (a?.c ? exactSign(a.c) : null);

// Beyond Laurent series: logs grow more slowly than powers and
// exponentials of poles dominate them. A single bounded sine/cosine of
// a continuous argument tending to infinity has subsequences ±1.
function extra(f, v, P) {
    const get = (n) => expansion(n, v, P);
    const exp = (base, arg) => {
        const a = get(base),
            b = get(arg);
        if (a?.outside || b?.outside) return { outside: true };
        if (!b && base.name === 'e') {
            const inner = extra(arg, v, P);
            if (inner?.outside) return inner;
            if (inner?.value?.type) return { value: simp(pow(base, inner.value)) };
        }
        if (!a || !b || sign(a) !== 1) return null;
        if (a.k !== 0 && b.k > 0) return { value: N1 };
        if (b.k < 0 && sign(b)) {
            const s = a.k !== 0 ? Math.sign(-a.k) : a.c.name === 'e' ? 1 : exactSign(simp(add(a.c, num(-1))));
            if (s) return { value: s * sign(b) > 0 ? 'inf' : N0, fast: true };
        }
        return null;
    };
    function special(n) {
        if (n.type === 'pow') {
            if (n.base.name === 'ln' && n.exp.type === 'num' && n.exp.value.isInt() && n.exp.value.isPos()) {
                const l = special(n.base);
                if (!l?.log) return null;
                const s = n.exp.value.n % 2n ? Math.sign(-l.log) : 1;
                return { value: inf(s), logPower: true };
            }
            return exp(n.base, n.exp);
        }
        if (n.type !== 'fn') return null;
        if (n.name === 'exp') return exp(sym('e'), n.args[0]);
        const a = get(n.args[0]);
        if (a?.outside) return a;
        if (!a || !sign(a)) return null;
        if (n.name === 'ln' && a.k !== 0) return sign(a) < 0 ? { outside: true } : { value: inf(-a.k), log: a.k };
        if (a.k < 0 && ['sin', 'cos'].includes(n.name)) return { value: 'dne', wave: true };
        if (a.k < 0 && n.name === 'atan') return { value: simp(mul(num(sign(a)), div(sym('pi'), num(2)))) };
        return null;
    }
    // Retain a dominant pole when adding bounded oscillations or a
    // logarithm. The discarded terms are little-o of every pole.
    function principal(n) {
        const a = get(n);
        if (a) return a;
        if (n.type !== 'add') return null;
        const keep = [];
        for (const t of n.args) {
            if (get(t)?.value != null) keep.push(t);
            else {
                const r = special(t.type === 'neg' ? t.arg : t);
                if (!r?.wave && !r?.log) return null;
            }
        }
        const p = get(add(keep));
        return p?.k < 0 ? p : null;
    }
    if (f.type === 'add') return principal(f);
    if (f.type === 'div' && (f.num.type === 'add' || f.den.type === 'add')) {
        const a = principal(f.num),
            b = principal(f.den);
        if (a && b && sign(a) && sign(b)) {
            if (a.k === b.k) return { value: simp(div(a.c, b.c)) };
            return a.k < b.k ? { value: inf(sign(a) * sign(b)) } : zero();
        }
    }
    if (f.type !== 'mul' && f.type !== 'div' && f.type !== 'neg') return special(f);
    const top = f.type === 'div' ? f.num : f;
    const bottom = f.type === 'div' ? f.den : N1;
    const items = top.type === 'mul' ? top.args : top.type === 'neg' ? [num(-1), top.arg] : [top];
    const regular = [];
    let factor;
    for (const item of items) {
        const a = get(item);
        if (a?.outside) return a;
        if (a) {
            regular.push(item);
            continue;
        }
        if (factor) return null;
        factor = special(item);
        if (!factor || factor.outside) return factor;
    }
    const d = get(bottom);
    if (d?.outside) return d;
    if (!d) {
        const b = special(bottom);
        if (!b || b.outside) return b;
        if (factor?.log && b.log) {
            const r = get(mul(regular));
            if (!r || r.outside) return r;
            const coeff = simp(div(num(factor.log), num(b.log)));
            if (r.k < 0) return sign(r) ? { value: inf(sign(r) * Math.sign(factor.log * b.log)) } : null;
            return { value: simp(mul(coeff, r.value)) };
        }
        if (factor || b.wave || (!b.fast && !b.log)) return null;
        const a = get(top);
        if (!a) return null;
        if (b.fast && b.value === 'inf') return zero();
        if (b.log && a.k >= 0) return zero();
        if (!sign(a)) return null;
        return { value: inf(sign(a) * (b.log ? Math.sign(-b.log) : 1)) };
    }
    if (!factor) return null;
    const a = get(div(mul(regular), bottom));
    if (!a || a.outside) return a;
    if (factor.wave) return a.k > 0 ? zero() : sign(a) ? { value: 'dne' } : null;
    if (((factor.log || factor.logPower) && a.k > 0) || (factor.fast && factor.value !== 'inf')) return zero();
    if ((factor.log || factor.logPower || factor.fast) && sign(a)) return { value: inf(sign(a) * (factor.value === '-inf' ? -1 : 1)) };
    return null;
}

export function localSide(f, v, P) {
    try {
        return expansion(f, v, P) ?? extra(f, v, P);
    } catch {
        return null;
    }
}

// Both finite sides must be accounted for. A side that is absent
// from the real domain is distinct from a side we could not analyse.
export function localLimit(f, v, P) {
    if (nodeSize(f) > 300 || freeVars(f).some((w) => w !== v)) return null;
    const which = P.side === 'both' ? ['left', 'right'] : [P.side];
    const paths = {};
    for (const side of which) {
        const r = localSide(f, v, { ...P, side });
        if (!r) return null;
        if (!r.outside) paths[side] = r;
    }
    const keys = Object.keys(paths);
    if (!keys.length) return { outside: true, paths };
    const first = paths[keys[0]];
    const out = { value: first.value, paths };
    if (keys.length === 1) {
        if (P.side === 'both') out.domainSide = keys[0];
    } else {
        const same = sameValue(first.value, paths.right.value);
        if (same === null) return null;
        if (!same) out.value = 'dne';
    }
    return out;
}
