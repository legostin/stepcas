// calculus/study/order — certify the order of elementary heights before merging their images.
// Bounds are outward-rounded integers in units of 2^-192. Never identify
// a rounded decimal with an exact logarithm or power by a tolerance.
import { add, neg, nodeSize, numValue } from '../../core/ast.js';
import { bigIsqrt, Q } from '../../core/rational.js';
import { exactZero, radicalSign, phaseOf, atanRoot } from '../../solve/index.js';
import { sameValue } from '../limit/index.js';
import { trySimp } from '../display.js';

const S = 1n << 192n;
const fail = Symbol();
const down = (a, b) => (a < 0n ? -((-a + b - 1n) / b) : a / b);
const up = (a, b) => -down(-a, b);
const plus = ([a, b], [c, d]) => [a + c, b + d];
const minus = ([a, b]) => [-b, -a];
const times = ([a, b], [c, d]) => {
    const p = [a * c, a * d, b * c, b * d];
    return [
        down(
            p.reduce((x, y) => (x < y ? x : y)),
            S,
        ),
        up(
            p.reduce((x, y) => (x > y ? x : y)),
            S,
        ),
    ];
};
function inverse([a, b]) {
    if (a <= 0n && b >= 0n) throw fail;
    return b < 0n ? minus(inverse([-b, -a])) : [down(S * S, b), up(S * S, a)];
}

function expAt(x) {
    if (x < 0n) return inverse(expAt(-x));
    if (x > 512n * S) throw fail;
    let d = 1n;
    while (x > (d * S) / 2n) d *= 2n;
    const y = up(x, d);
    x = x / d;
    // From x<=1/2 each term is at most half its predecessor.
    let l = S,
        h = S,
        a = S,
        b = S;
    for (let i = 1n; i <= 64n; i++) {
        a = down(a * x, S * i);
        b = up(b * y, S * i);
        l += a;
        h += b;
        if (b <= 1n) break;
    }
    let result = [l, h + b];
    while (d > 1n) {
        result = times(result, result);
        d /= 2n;
    }
    return result;
}

// ln(x) = 2 atanh((x-1)/(x+1)) for 1<=x<=2. The squared
// ratio is at most 1/9, so twice the next term bounds the tail.
function unitLog(x) {
    const t = [down((x - S) * S, x + S), up((x - S) * S, x + S)];
    const square = times(t, t);
    let p = t,
        l = 0n,
        h = 0n;
    for (let d = 1n; d <= 131n; d += 2n) {
        l += down(p[0], d);
        h += up(p[1], d);
        p = times(p, square);
        if (p[1] <= 1n) break;
    }
    return [2n * l, 2n * h + 4n * p[1]];
}
const ln2 = unitLog(2n * S);
function logAt(x) {
    if (x <= 0n || x > S << 512n) throw fail;
    let d = S,
        k = 0n;
    while (x < d) {
        d >>= 1n;
        k--;
    }
    while (x >= 2n * d) {
        d <<= 1n;
        k++;
    }
    return plus([unitLog(down(x * S, d))[0], unitLog(up(x * S, d))[1]], times([k * S, k * S], ln2));
}
const lift = (fn, [a, b]) => [fn(a)[0], fn(b)[1]];
const logarithm = (x) => lift(logAt, x);
const exponential = (x) => lift(expAt, x);

// For 0 < x < 1, asin(x) = atan(sqrt(x²/(1-x²))).
// Reciprocal slopes keep the argument to atanRoot in [0,1].
const pi = atanRoot(Q.ONE, 192).map((t) => 4n * t);
const halfPi = pi.map((t) => t / 2n);
function angleAt(x, circular) {
    if (x < 0n) return minus(angleAt(-x, circular));
    if (x === 0n) return [0n, 0n];
    if (circular && x > S) throw fail;
    if (circular && x === S) return halfPi;
    const a = x * x,
        b = circular ? S * S - a : S * S;
    return a > b ? plus(halfPi, minus(atanRoot(new Q(b, a), 192))) : atanRoot(new Q(a, b), 192);
}

function bounds(n) {
    const q = numValue(n);
    if (q) return [down(q.n * S, q.d), up(q.n * S, q.d)];
    if (n.type === 'sym' && n.name === 'pi') return pi;
    if (n.type === 'sym' && n.name === 'e') return expAt(S);
    if (n.type === 'neg') return minus(bounds(n.arg));
    if (n.type === 'div') return times(bounds(n.num), inverse(bounds(n.den)));
    if (n.type === 'add' || n.type === 'mul') return n.args.map(bounds).reduce(n.type === 'add' ? plus : times);
    if (n.type === 'pow') {
        const e = numValue(n.exp);
        if (e?.isInt() && e.abs().le(64)) {
            let p = bounds(n.base),
                r = [S, S];
            for (let k = e.abs().n; k; k >>= 1n) {
                if (k & 1n) r = times(p, r);
                if (k > 1n) p = times(p, p);
            }
            return e.isNeg() ? inverse(r) : r;
        }
        const power = bounds(n.exp);
        return exponential(n.base.name === 'e' ? power : times(logarithm(bounds(n.base)), power));
    }
    if (n.type === 'fn') {
        const arg = bounds(n.args.at(-1));
        if (['atan', 'acot', 'asin', 'acos'].includes(n.name)) {
            const x = lift((t) => angleAt(t, n.name === 'asin' || n.name === 'acos'), arg);
            return n.name === 'acos' || n.name === 'acot' ? plus(halfPi, minus(x)) : x;
        }
        if (n.name === 'sqrt' && arg[0] >= 0n) return [bigIsqrt(arg[0] * S), bigIsqrt(arg[1] * S) + 1n];
        if (n.name === 'exp') return exponential(arg);
        if (n.name === 'ln') return logarithm(arg);
        if (n.name === 'log' || n.name === 'lg') return times(logarithm(arg), inverse(n.name === 'lg' ? logAt(10n * S) : logarithm(bounds(n.args[0]))));
    }
    throw fail;
}

export function compareHeights(a, b) {
    const d = trySimp(add(a, neg(b)));
    if (!d || nodeSize(d) > 240) return null;
    const sign = radicalSign(d);
    if (sign !== null) return sign;
    const phase = phaseOf(d);
    if (phase) return phase.sign();
    if (exactZero(d) === true || sameValue(a, b) === true) return 0;
    try {
        const [lo, hi] = bounds(d);
        return lo > 0n ? 1 : hi < 0n ? -1 : null;
    } catch (e) {
        if (e === fail) return null;
        throw e;
    }
}
