// calculus/limit/expansion — one-sided Laurent expansions with exact coefficients.
// Write x = a ± h^6 or x = ±h^(-6), h → 0+. The choice of 6 also admits
// square and cube roots. Each result retains its first *unknown* power.
// An empty truncated series is O(h^cut), never a proof of exact zero.
import { add, div, fn, mul, neg, nodeSize, num, pow, sym } from '../../core/ast.js';
import { Q } from '../../core/rational.js';
import { radicalSign } from '../../solve/index.js';
import { N0, N1, NM1, simp, isNum, isZero } from '../display.js';

const unknown = Symbol(),
    outside = Symbol();
function stop() {
    throw unknown;
}
function absent() {
    throw outside;
}

export function exactSign(n) {
    if (isNum(n)) return n.value.sign();
    if (n.name === 'pi' || n.name === 'e' || n.name === 'exp') return 1;
    if (n.type === 'neg') {
        const s = exactSign(n.arg);
        return s === null ? null : -s;
    }
    if (n.type === 'mul' || n.type === 'add') {
        const signs = n.args.map(exactSign);
        if (!signs.includes(null)) {
            if (n.type === 'mul') return signs.reduce((a, b) => a * b, 1);
            if (!signs.includes(1)) return signs.includes(-1) ? -1 : 0;
            if (!signs.includes(-1)) return 1;
        }
    }
    if (n.type === 'pow' && exactSign(n.base) === 1) return 1;
    if (n.type === 'fn' && n.name === 'ln' && isNum(n.args[0]) && n.args[0].value.isPos()) return n.args[0].value.sub(1).sign();
    return radicalSign(n);
}

const signed = (n) => exactSign(n) ?? stop();
const plus = (a, b) => (isNum(a) && isNum(b) ? num(a.value.add(b.value)) : simp(add(a, b)));
const times = (a, b) => (isNum(a) && isNum(b) ? num(a.value.mul(b.value)) : simp(mul(a, b)));
const signOf = (s) => (s.lead ? signed(s.lead) || stop() : s.cut === Infinity ? 0 : stop());

function seriesAt(f, v, P, width) {
    let budget = 4500;
    function series(entries, cut = Infinity) {
        const m = new Map();
        for (const [k, c] of entries) {
            if (--budget < 0 || !Number.isInteger(k) || Math.abs(k) > 6000 || nodeSize(c) > 100) stop();
            if (k >= cut || isZero(c)) continue;
            const sum = m.has(k) ? plus(m.get(k), c) : c;
            if (isZero(sum)) m.delete(k);
            else m.set(k, sum);
        }
        const k = Math.min(cut, ...m.keys());
        if (m.size)
            for (const key of m.keys())
                if (key > k + width) {
                    m.delete(key);
                    cut = Math.min(cut, key);
                }
        return { m, k, lead: m.get(k), cut };
    }
    const term = (c, k = 0) => series([[k, c]]);
    const zero = term(N0),
        one = term(N1);
    const sum = (a, b) => series([...a.m, ...b.m], Math.min(a.cut, b.cut));
    function product(a, b) {
        if (a.k === Infinity || b.k === Infinity) return zero;
        const pairs = [];
        for (const [i, c] of a.m) for (const [j, d] of b.m) pairs.push([i + j, times(c, d)]);
        return series(pairs, Math.min(a.cut + b.k, b.cut + a.k));
    }
    function shift(a, k, c) {
        return series(
            [...a.m].map(([j, d]) => [j + k, times(c, d)]),
            a.cut + k,
        );
    }
    // Taylor in a vanishing remainder, including its propagated error.
    function compose(u, coefficient) {
        if (u.k <= 0) stop();
        const n = Math.min(18, Math.floor(width / u.k));
        let result = term(coefficient(0)),
            p = one;
        for (let i = 1; i <= n; i++) {
            p = product(p, u);
            const c = coefficient(i);
            if (!isZero(c)) result = sum(result, shift(p, 0, c));
        }
        return series(result.m, Math.min(result.cut, (n + 1) * u.k));
    }
    function power(a, r) {
        // A constant power of e stays symbolic, even when the exponent
        // is larger than the order budget for expanding a polynomial.
        if (a.k === 0 && a.m.size === 1 && a.cut === Infinity && a.lead.name === 'e') return term(simp(pow(a.lead, num(r))));
        if (r.abs().gt(128)) stop();
        if (!a.lead) {
            if (a.cut !== Infinity) stop();
            return r.isPos() ? zero : absent();
        }
        if (r.isInt() && r.isPos()) {
            let b = one;
            for (let i = r.n; i > 0n; i >>= 1n) {
                if (i % 2n) b = product(b, a);
                if (i > 1n) a = product(a, a);
            }
            return b;
        }
        const sign = signOf(a);
        if (sign < 0 && r.d % 2n === 0n) absent();
        const k = r.mul(a.k);
        if (!k.isInt()) stop();
        const c = a.lead;
        // Factor c h^k before raising the unit series to a rational power.
        const rest = series(
            [...a.m].filter(([i]) => i !== a.k),
            a.cut,
        );
        const u = shift(rest, -a.k, simp(div(N1, c)));
        let bin = Q.ONE;
        const b = compose(u, (i) => num(i ? (bin = bin.mul(r.sub(i - 1)).div(i)) : bin));
        const scale = simp(pow(sign < 0 ? simp(neg(c)) : c, num(r)));
        return shift(b, Number(k.n), sign < 0 && r.n % 2n ? simp(neg(scale)) : scale);
    }
    const inv = (a) => power(a, Q.of(-1));
    function analytic(name, a) {
        if (a.k < 0 || a.cut <= 0) stop();
        const c = a.m.get(0) ?? N0;
        const u = series(
            [...a.m].filter(([j]) => j !== 0),
            a.cut,
        );
        if (name === 'ln') {
            if (!a.lead && a.cut !== Infinity) stop();
            if (signOf(a) <= 0) absent();
            if (a.k !== 0) stop();
            const t = shift(u, 0, simp(div(N1, c)));
            return compose(t, (i) => (i ? num(Q.of(i % 2 ? 1 : -1).div(i)) : simp(fn('ln', c))));
        }
        if (name === 'floor' || name === 'ceil') {
            if (!isNum(c)) stop();
            const s = c.value.isInt() ? signOf(u) : 0;
            return term(num(name === 'floor' ? c.value.floor().sub(s < 0 ? 1 : 0) : c.value.ceil().add(s > 0 ? 1 : 0)));
        }
        if (name === 'tan' || name === 'cot') {
            const sin = analytic('sin', a),
                cos = analytic('cos', a);
            return name === 'tan' ? product(sin, inv(cos)) : product(cos, inv(sin));
        }
        if (name === 'atan' && !isZero(c)) return series([[0, simp(fn('atan', c))]], u.k);
        if (name === 'asin' && isZero(c)) {
            let b = Q.ONE;
            return compose(u, (i) => {
                if (i % 2 === 0) return N0;
                if (i > 1) b = b.mul(i - 2).div(i - 1);
                return num(b.div(i));
            });
        }
        if (name === 'atan' && isZero(c)) return compose(u, (i) => (i % 2 ? num(Q.of(i % 4 === 1 ? 1 : -1).div(i)) : N0));
        if (!['sin', 'cos', 'exp', 'sinh', 'cosh'].includes(name)) stop();
        const wave = name === 'cos' || name === 'sin';
        const values =
            name === 'exp' ? [simp(pow(sym('e'), c))] : [simp(fn(name, c)), simp(fn({ sin: 'cos', cos: 'sin', sinh: 'cosh', cosh: 'sinh' }[name], c))];
        let factorial = 1n;
        return compose(u, (i) => {
            if (i) factorial *= BigInt(i);
            const minus = wave && (i + (name === 'cos' ? 1 : 0)) % 4 >= 2;
            return times(values[i % values.length], num(new Q(minus ? -1n : 1n, factorial)));
        });
    }
    const dx = term(P.side === 'left' ? (P.a ? NM1 : N1) : P.a ? N1 : NM1, P.a ? 6 : -6);
    const x = P.a ? sum(term(P.a), dx) : dx;
    function read(n) {
        if (--budget < 0) stop();
        if (isNum(n)) return term(n);
        if (n.type === 'sym') return n.name === v ? x : ['pi', 'e'].includes(n.name) ? term(n) : stop();
        if (n.type === 'neg') return shift(read(n.arg), 0, NM1);
        if (n.type === 'add') return n.args.map(read).reduce(sum);
        if (n.type === 'mul') return n.args.map(read).reduce(product);
        if (n.type === 'div') return product(read(n.num), inv(read(n.den)));
        if (n.type === 'pow') {
            const a = read(n.base),
                b = read(n.exp);
            if (b.k === Infinity) return power(a, Q.ZERO);
            if (b.cut === Infinity && b.k === 0 && b.m.size === 1 && isNum(b.lead)) return power(a, b.lead.value);
            return analytic('exp', product(analytic('ln', a), b));
        }
        if (n.type !== 'fn') stop();
        const a = read(n.args[0]);
        if (n.name === 'abs') return signOf(a) < 0 ? shift(a, 0, NM1) : a;
        if (n.name === 'sign') return term(num(signOf(a)));
        if (n.name === 'sqrt') return power(a, Q.HALF);
        if (n.name === 'root') {
            const k = simp(n.args[1]);
            if (!isNum(k) || !k.value.isInt() || !k.value.isPos()) stop();
            return power(a, k.value.inv());
        }
        if (n.args.length !== 1) stop();
        return analytic(n.name, a);
    }
    const a = read(f);
    if (a.cut <= 0 && !a.lead) stop();
    const value = a.k < 0 ? (signOf(a) > 0 ? 'inf' : '-inf') : a.k === 0 ? a.lead : N0;
    return { value, k: a.k, c: a.lead, cut: a.cut };
}

export function expansion(f, v, P, deep = false) {
    if (nodeSize(f) > 300) return null;
    for (const width of deep ? [54] : [12, 54]) {
        try {
            const a = seriesAt(f, v, P, width);
            if (!a.c && a.cut !== Infinity && width < 54) continue;
            return a;
        } catch (e) {
            if (e === outside) return { outside: true };
            if (e !== unknown) return null;
        }
    }
    return null;
}
