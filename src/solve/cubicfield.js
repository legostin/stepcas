// solve/cubicfield — An ordered real extension by r³ = m r + d.
// Use the real cube root (m = 0), or the unique root in (1,2) (m = 3, |d| < 2).
// Coefficients can belong to earlier extensions, even a dependent one.
import { Q } from '../core/rational.js';
import { numValue } from '../core/ast.js';

const { ZERO, ONE, HALF } = Q;
const three = Q.of(3);
const two = Q.of(2);

// Read (±acos(u) + kπ)/3, allowing rational factors to be distributed.
// Special angles such as π/9 arise when the simplifier evaluates acos(1/2).
function angle(n, limit) {
    let pi = ZERO,
        coefficient = ZERO,
        argument;
    function visit(t, scale) {
        if (t.type === 'sym' && t.name === 'pi') pi = pi.add(scale);
        else if (t.type === 'fn' && t.name === 'acos' && !argument) {
            coefficient = scale;
            argument = t.args[0];
        } else if (t.type === 'add') t.args.forEach((part) => visit(part, scale));
        else if (t.type === 'neg') visit(t.arg, scale.neg());
        else if (t.type === 'div' && numValue(t.den)?.sign()) visit(t.num, scale.div(numValue(t.den)));
        else if (t.type === 'mul') {
            let factor;
            for (const part of t.args) {
                const q = numValue(part);
                if (q) scale = scale.mul(q);
                else if (!factor) factor = part;
                else throw limit;
            }
            if (factor) visit(factor, scale);
            else if (!scale.isZero()) throw limit;
        } else if (!numValue(t)?.isZero()) throw limit;
    }
    visit(n, three);
    if (argument && (!coefficient.abs().isOne() || !pi.isInt())) throw limit;
    if (coefficient.isNeg()) pi = pi.neg();
    return { pi, argument };
}

export function cubicField({ add, mul, negative, sign, inverse, squareRoot, register, read, limit }) {
    const square = (x) => mul(x, x);
    const product3 = (x, y, z) => mul(mul(x, y), z);
    const sub = (x, y) => add(x, negative(y));
    const sum = (x, y, z) => add(x, add(y, z));
    const pack = (root, a, b, c) => (b instanceof Q && b.isZero() && c instanceof Q && c.isZero() ? a : { root, a, b, c });

    function times({ root, a, b, c }, y) {
        if (root !== y.root) return pack(root, mul(a, y), mul(b, y), mul(c, y));
        const { m, d } = root;
        const high = add(mul(b, y.c), mul(c, y.b)),
            top = mul(c, y.c);
        return pack(
            root,
            add(mul(a, y.a), mul(d, high)),
            sum(mul(a, y.b), mul(b, y.a), add(mul(m, high), mul(d, top))),
            sum(mul(a, y.c), mul(b, y.b), add(mul(c, y.a), mul(m, top))),
        );
    }

    // First column of the adjugate of multiplication by x in the basis 1,r,r².
    // A zero determinant can occur even for nonzero x in a dependent extension.
    function reciprocal({ root, a, b, c }) {
        const { m, d } = root;
        const e = add(a, mul(m, c)),
            f = add(mul(m, b), mul(d, c));
        const u = sub(square(e), mul(b, f)),
            v = sub(mul(c, f), mul(b, e)),
            w = sub(square(b), mul(c, e));
        const det = add(mul(a, u), mul(d, add(mul(c, v), mul(b, w))));
        if (!sign(det)) throw limit;
        return mul(pack(root, u, v, w), inverse(det));
    }

    // Sturm–Tarski on (1,2). The variation drop of P, P'g mod P, … is
    // sign(g(r)), including zero. Pseudo-division uses positive multipliers
    // so no division by a possibly dependent coefficient is required.
    function largestSign({ root: { d }, a, b, c }) {
        const P = [negative(d), three.neg(), ZERO, ONE];
        // (r²-1)(a+b r+c r²) mod (r³-3r-d)
        const G = [sub(mul(d, b), a), add(mul(two, b), mul(d, c)), add(a, mul(two, c))];
        const chain = [P];
        let next = G;
        while (true) {
            while (next.length && !sign(next.at(-1))) next.pop();
            if (!next.length) break;
            const rem = chain.at(-1).slice();
            chain.push(next);
            if (next.length === 1) break;
            const lead = next.at(-1),
                s = sign(lead);
            while (rem.length >= next.length) {
                const offset = rem.length - next.length,
                    k = rem.pop();
                for (let j = 0; j < rem.length; j++) {
                    let t = mul(rem[j], lead);
                    if (j >= offset) t = sub(t, mul(k, next[j - offset]));
                    rem[j] = s < 0 ? negative(t) : t;
                }
            }
            next = rem.map(negative);
        }
        function variations(t) {
            let last = 0,
                count = 0;
            for (const row of chain) {
                const s = sign(row.reduceRight((x, k) => add(mul(t, x), k), ZERO));
                if (!s) continue;
                if (last && last !== s) count++;
                last = s;
            }
            return count;
        }
        return variations(ONE) - variations(two);
    }
    function direction(x) {
        const {
            root: { m, d },
            a,
            b,
            c,
        } = x;
        if (!m.isZero()) return largestSign(x);
        // The norm of a+br+cr² is its value times the squared modulus
        // of its complex conjugate. Handle a=br=cr² separately.
        const A = sign(a),
            B = sign(b) * sign(d),
            C = sign(c);
        if (A === B && B === C) return A;
        const cube = (t) => mul(t, square(t));
        return sign(sub(sum(cube(a), mul(d, cube(b)), mul(square(d), cube(c))), mul(mul(three, d), product3(a, b, c))));
    }

    // Cardano's terms often appear both as cbrt(d) and as k*cbrt(d/k³).
    // Reuse the extension for proportional quadratic surds. The rational
    // parts only suggest a scale. Check the full identity before using it.
    const scaledCubes = [];
    function cubeRoot(d, key) {
        if (!sign(d)) return ZERO;
        if (d instanceof Q) {
            const exact = d.exactRoot(3);
            if (exact) return exact;
            key = 'q:' + d.toString();
        }
        const simple = !(d instanceof Q) && !d.root.m && d.a instanceof Q && !d.a.isZero() && d.b instanceof Q && d.root.d instanceof Q;
        if (simple) {
            for (const previous of scaledCubes) {
                const ratio = d.a.div(previous.d.a);
                const k = ratio.exactRoot(3);
                if (k && !sign(sub(d, mul(ratio, previous.d)))) return pack(previous, ZERO, k, ZERO);
            }
        }
        const root = register('cube:' + key, d, ZERO);
        if (simple) scaledCubes.push(root);
        return pack(root, ZERO, ONE, ZERO);
    }
    function cosine(t) {
        const phase = angle(t, limit);
        const { argument } = phase;
        let { pi } = phase;
        let u;
        if (argument) {
            u = read(argument);
            if (sign(u) < 0) {
                u = negative(u);
                pi = pi.add(ONE).neg();
            }
            if (sign(sub(ONE, u)) <= 0) throw limit;
        } else {
            const nearest = pi.add(HALF).floor();
            const residual = pi.sub(nearest);
            pi = residual.isNeg() ? nearest.neg() : nearest;
            const k = residual.abs();
            if (k.isZero()) {
                const i = Number(((pi.n % 6n) + 6n) % 6n);
                return [ONE, HALF, HALF.neg(), ONE.neg(), HALF.neg(), HALF][i];
            }
            if (k.eq(HALF)) u = ZERO;
            else if (k.eq(HALF.div(3))) u = mul(HALF, squareRoot(three));
            else if (k.eq(HALF.div(2))) u = mul(HALF, squareRoot(two));
            else if (k.eq(ONE.div(3))) u = HALF;
            else throw limit;
        }
        // k=0,2,4 give the largest, smallest and middle root. The
        // remaining phases are their negatives. Share a single generator.
        const i = Number(((pi.n % 6n) + 6n) % 6n);
        const k = i % 2 ? (i + 3) % 6 : i;
        const d = mul(two, u);
        const root = register('angle', d, three);
        const r = sign(u) ? pack(root, ZERO, ONE, ZERO) : squareRoot(three);
        let y = r;
        if (k) {
            const diff = squareRoot(sub(Q.of(12), mul(three, square(r))), 'cos:' + root.index);
            y = mul(HALF, k === 2 ? sub(negative(r), diff) : sub(diff, r));
        }
        return mul(i % 2 ? HALF.neg() : HALF, y);
    }
    return { pack, times, reciprocal, direction, cubeRoot, cosine };
}
