// solve/turns — exact offsets in units of π. Ordinary multiples stay Q.
// Otherwise keep a rational linear combination of radians and principal
// angles atan(sqrt(r)), 0 < r < 1. The original notation survives printing.
import { add, fn, mul, neg, num, numValue } from '../core/ast.js';
import { bigBitLength, bigIsqrt, MathError, Q } from '../core/rational.js';
import { msg } from '../i18n/index.js';
import { PI, simpOr } from './common.js';
import { radicalSign } from './surd.js';

const { ZERO, ONE, HALF } = Q;
function undecided() {
    throw new MathError(msg('solve.trigIneq.angleLimit'), null, null, 'angle-limit');
}

// All lower and upper bounds below are integers in units of 2^-bits.
// Half the angle has tangent sqrt(r)/(1+sqrt(1+r)) < 1/2. For atan
// of this tangent use alternating partial sums, rounding outwards at
// every multiplication and division. The next term bounds the tail.
export function atanRoot(r, bits) {
    if (r.isNeg() || r.gt(1)) undecided();
    const s = 1n << BigInt(bits);
    const down = (x) => bigIsqrt((x.n * s * s) / x.d);
    const up = (a, b) => (a + b - 1n) / b;
    const a = down(r),
        b = down(r.add(1));
    const l = (a * s) / (s + b + 1n),
        h = up((a + 1n) * s, s + b);
    const l2 = (l * l) / s,
        h2 = up(h * h, s);
    let lo = 0n,
        hi = 0n,
        x = l,
        y = h;
    for (let k = 0n; ; k++) {
        const d = 2n * k + 1n;
        if (k % 2n) {
            lo -= up(y, d);
            hi -= x / d;
        } else {
            lo += x / d;
            hi += up(y, d);
        }
        x = (x * l2) / s;
        y = up(y * h2, s);
        if (y <= 1n) return [2n * (lo - 1n), 2n * (hi + 1n)];
    }
}

const piBounds = new Map();
const enclosures = new WeakMap();
function bounds(term, bits) {
    let cache = enclosures.get(term);
    if (!cache) enclosures.set(term, (cache = new Map()));
    if (cache.has(bits)) return cache.get(bits);
    // π = 4 atan(1). Divide the angle enclosure by positive π.
    if (!piBounds.has(bits))
        piBounds.set(
            bits,
            atanRoot(ONE, bits).map((n) => 4n * n),
        );
    const [p, q] = piBounds.get(bits);
    const unit = 1n << BigInt(bits);
    const [lo, hi] = term.ratio ? atanRoot(term.ratio, bits) : [unit, unit];
    const result = [new Q(lo, q), new Q(hi, p)];
    cache.set(bits, result);
    return result;
}

function combine(a, b) {
    const pi = a.pi.add(b.pi);
    const terms = new Map(a.terms.map((t) => [t.angle.key, t]));
    for (const t of b.terms) {
        const key = t.angle.key,
            other = terms.get(key);
        const coeff = other ? other.coeff.add(t.coeff) : t.coeff;
        if (coeff.isZero()) terms.delete(key);
        else terms.set(key, { angle: other?.angle ?? t.angle, coeff });
    }
    if (terms.size > 8) undecided();
    return terms.size
        ? new Turn(
              pi,
              [...terms.values()].sort((x, y) => (x.angle.key < y.angle.key ? -1 : 1)),
          )
        : pi;
}

class Turn {
    constructor(pi, terms) {
        this.pi = pi;
        this.terms = terms;
    }
    add(b) {
        return b instanceof Turn ? combine(this, b) : new Turn(this.pi.add(b), this.terms);
    }
    sub(b) {
        return this.add(b instanceof Turn ? b.neg() : Q.of(b).neg());
    }
    mul(q) {
        q = Q.of(q);
        if (q.isZero()) return ZERO;
        return new Turn(
            this.pi.mul(q),
            this.terms.map(({ angle, coeff }) => ({ angle, coeff: coeff.mul(q) })),
        );
    }
    div(q) {
        return this.mul(ONE.div(q));
    }
    neg() {
        return this.mul(-1);
    }
    // A symbolic cancellation has already returned a Q. If distinct
    // expressions still overlap at the limit, never guess their order.
    decide(f) {
        for (const bits of [96, 192, 384, 768]) {
            let lo = this.pi,
                hi = this.pi;
            for (const { angle, coeff } of this.terms) {
                const [l, h] = bounds(angle, bits);
                lo = lo.add(coeff.mul(coeff.isPos() ? l : h));
                hi = hi.add(coeff.mul(coeff.isPos() ? h : l));
            }
            const ans = f(lo, hi);
            if (ans !== null) return ans;
        }
        undecided();
    }
    floor() {
        return this.decide((l, h) => (l.floor().eq(h.floor()) ? l.floor() : null));
    }
    ceil() {
        return this.neg().floor().neg();
    }
    sign() {
        return this.decide((l, h) => (l.isPos() ? 1 : h.isNeg() ? -1 : null));
    }
    cmp(b) {
        return this.sub(b).sign();
    }
    eq(b) {
        return this.cmp(b) === 0;
    }
    isZero() {
        return this.sign() === 0;
    }
    isNeg() {
        return this.sign() < 0;
    }
    isInt() {
        this.floor();
        return false;
    }
    toString() {
        return [this.pi, ...this.terms.map(({ angle, coeff }) => angle.key + '*' + coeff.toString())].join('|');
    }
    node() {
        let p = this.pi;
        const parts = [];
        for (const { angle, coeff } of this.terms) {
            const c = coeff.mul(angle.direction);
            p = p.sub(c.mul(angle.shift));
            parts.push(mul(num(c), angle.node));
        }
        return simpOr(add(mul(num(p), PI), ...parts));
    }
}

export const symbolicTurn = (x) => x instanceof Turn;
export const plusTurn = (a, b) => (symbolicTurn(b) ? b.add(a) : a.add(b));
export const minusTurn = (a, b) => (symbolicTurn(b) ? b.neg().add(a) : a.sub(b));
export const compareTurns = (a, b) => (symbolicTurn(b) ? -b.cmp(a) : a.cmp(b));
export const turnNode = (x) => (symbolicTurn(x) ? x.node() : simpOr(mul(num(x), PI)));
const radian = { key: 'rad', shift: ZERO, direction: 1, node: num(1) };
export const inRadians = (q) => (q.isZero() ? ZERO : new Turn(ZERO, [{ angle: radian, coeff: q }]));

export function inverseTurn(name, value) {
    if (!['asin', 'acos', 'atan', 'acot'].includes(name)) return null;
    const sign = radicalSign(value);
    if (sign === null) return null;
    const complement = name === 'acos' || name === 'acot';
    if (!sign) return complement ? HALF : ZERO;
    const original = mul(value, value);
    const square = numValue(simpOr(original));
    if (!square || !square.isPos() || bigBitLength(square.d) + bigBitLength(square.n) > 4096 || radicalSign(add(original, neg(num(square)))) !== 0) return null;
    const circular = name === 'asin' || name === 'acos';
    if (circular && square.gt(1)) return null;
    if (circular && square.isOne()) return complement ? (sign > 0 ? ZERO : ONE) : HALF.mul(sign);
    // First take the signed acute asin or atan, then use the complement
    // for acos or acot. Reciprocal tangents reduce to the same key.
    let ratio = circular ? square.div(ONE.sub(square)) : square;
    let shift = complement ? HALF : ZERO,
        direction = complement ? -sign : sign;
    if (ratio.gt(1)) {
        ratio = ONE.div(ratio);
        shift = shift.add(HALF.mul(direction));
        direction = -direction;
    }
    if (ratio.isOne()) return shift.add(Q.of(direction).div(4));
    if (ratio.eq('1/3')) return shift.add(Q.of(direction).div(6));
    const angle = { key: ratio.toString(), ratio, shift, direction, node: fn(name, simpOr(value)) };
    return new Turn(shift, [{ angle, coeff: Q.of(direction) }]);
}
