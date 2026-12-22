// solve/surd — exact signs for real constants built from rationals and real square and cubic extensions.
// A value is either a Q or a + b√d or a + br + cr², with a, b and d built at earlier levels.
// We do not assume the radicals are independent. In particular, a nonzero
// coefficient vector can represent zero, as in √(3+2√2) - 1 - √2.
import { nodeKey, numValue } from '../core/ast.js';
import { bigBitLength, Q } from '../core/rational.js';

import { cubicField } from './cubicfield.js';

const limit = Symbol();
const level = (x) => x.root?.index ?? 0;
const scalar = (x, n) => x instanceof Q && x.eq(n);
const pair = (root, a, b) => (scalar(b, 0) ? a : { root, a, b });

// Return -1, 0, 1 or null. Unknown, undefined and over-budget expressions
// are never classified by a floating point estimate.
export function radicalSign(expression) {
    const radicals = new Map();
    let budget = 40000;
    let cubic;
    function extension() {
        return (cubic ??= cubicField({ add, mul, negative, sign, inverse, squareRoot, register, read, limit }));
    }
    function register(key, d, m) {
        if (key === 'angle') {
            // Equality of the arguments is an exact test in the earlier levels.
            for (const root of radicals.values()) if (root.m?.eq(3) && !sign(add(root.d, negative(d)))) return root;
            key += ':' + radicals.size;
        }
        if (!radicals.has(key)) {
            if (radicals.size >= 8) throw limit;
            radicals.set(key, { index: radicals.size + 1, d, m });
        }
        return radicals.get(key);
    }
    function checked(q) {
        if (bigBitLength(q.n) + bigBitLength(q.d) > 8192) throw limit;
        return q;
    }
    function add(x, y) {
        if (--budget < 0) throw limit;
        if (level(x) < level(y)) return add(y, x);
        if (x instanceof Q) return checked(x.add(y));
        if (x.root.m) return x.root === y.root ? cubic.pack(x.root, add(x.a, y.a), add(x.b, y.b), add(x.c, y.c)) : cubic.pack(x.root, add(x.a, y), x.b, x.c);
        if (level(x) > level(y)) return pair(x.root, add(x.a, y), x.b);
        return pair(x.root, add(x.a, y.a), add(x.b, y.b));
    }
    function mul(x, y) {
        if (--budget < 0) throw limit;
        if (level(x) < level(y)) return mul(y, x);
        if (x instanceof Q) return checked(x.mul(y));
        if (scalar(y, 0) || scalar(y, 1)) return scalar(y, 0) ? Q.ZERO : x;
        if (x.root.m) return cubic.times(x, y);
        if (level(x) > level(y)) return pair(x.root, mul(x.a, y), mul(x.b, y));
        const a = add(mul(x.a, y.a), mul(x.root.d, mul(x.b, y.b)));
        const b = add(mul(x.a, y.b), mul(x.b, y.a));
        return pair(x.root, a, b);
    }
    const negative = (x) => mul(x, Q.ONE.neg());
    const norm = ({ a, b, root }) => add(mul(a, a), negative(mul(root.d, mul(b, b))));
    function sign(x) {
        if (x instanceof Q) return x.sign();
        if (x.root.m) return cubic.direction(x);
        const a = sign(x.a);
        const b = sign(x.b);
        if (!a || !b || a === b) return a || b;
        // d is strictly positive. For opposite signs compare the squared magnitudes.
        const s = sign(norm(x));
        return s && a * s;
    }
    function inverse(x) {
        if (!sign(x)) throw limit;
        if (x instanceof Q) return x.inv();
        if (x.root.m) return cubic.reciprocal(x);
        const n = norm(x);
        // If only the conjugate vanishes, a = b√d and the divisor is exactly 2a.
        if (!sign(n)) return inverse(add(x.a, x.a));
        return mul(pair(x.root, x.a, negative(x.b)), inverse(n));
    }
    function squareRoot(d, key) {
        const s = sign(d);
        if (s < 0) throw limit;
        if (!s) return Q.ZERO;
        if (d instanceof Q) {
            const q = d.exactRoot(2);
            if (q) return q;
            key = 'q:' + d.toString();
        }
        return pair(register(key, d), Q.ZERO, Q.ONE);
    }
    function read(n) {
        if (--budget < 0) throw limit;
        if (n.type === 'num') return checked(n.value);
        if (n.type === 'neg') return negative(read(n.arg));
        if (n.type === 'add') return n.args.map(read).reduce(add);
        if (n.type === 'mul') return n.args.map(read).reduce(mul);
        if (n.type === 'div') return mul(read(n.num), inverse(read(n.den)));
        let base, e;
        if (n.type === 'fn' && n.name === 'cos') return extension().cosine(n.args[0]);
        if (n.type === 'fn' && n.name === 'abs') {
            const x = read(n.args[0]);
            return sign(x) < 0 ? negative(x) : x;
        }
        if (n.type === 'fn' && n.name === 'sqrt') return squareRoot(read(n.args[0]), nodeKey(n.args[0]));
        if (n.type === 'fn' && n.name === 'root') {
            const index = numValue(n.args[1]);
            if (!index?.isPos() || !index.isInt()) throw limit;
            base = n.args[0];
            e = index.inv();
        } else if (n.type === 'pow') {
            base = n.base;
            e = numValue(n.exp);
        } else throw limit;
        if (!e || e.n < -4096n || e.n > 4096n || ![1n, 2n, 3n, 4n, 8n, 16n].includes(e.d)) throw limit;
        let x = read(base);
        if (e.d === 3n) x = extension().cubeRoot(x, nodeKey(base));
        else for (let k = 1n; k < e.d; k *= 2n) x = squareRoot(x, (k === 1n ? '' : k + ':') + nodeKey(base));
        if (e.isNeg()) x = inverse(x);
        let result = Q.ONE;
        for (let k = Number(e.abs().n); k; k >>= 1) {
            if (k & 1) result = mul(result, x);
            if (k > 1) x = mul(x, x);
        }
        return result;
    }
    try {
        return sign(read(expression));
    } catch (error) {
        if (error === limit) return null;
        throw error;
    }
}
