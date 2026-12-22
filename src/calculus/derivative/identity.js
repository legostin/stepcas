// calculus/derivative/identity — rational identities with algebraic coefficients.
// For example a partial fraction decomposition over sqrt(2) is outside
// Poly's rational coefficient field. Clear denominators and compare every
// coefficient with zero, only after checking the original domains.
import { add, containsVar, mul, neg, nodeSize, nodeSome, num, numValue, nodeEquals, mapNode, sym, div, pow } from '../../core/ast.js';
import { exactZero } from '../../solve/index.js';
import { Poly } from '../../core/poly.js';
import { ratFunctionOf } from './clean.js';
import { expand } from '../../core/expand.js';
import { trySimp } from '../display.js';

const zero = num(0),
    one = num(1);
const limit = Symbol();
const isZero = (x) => x.type === 'num' && x.value.isZero();

export function algebraicIdentity(node, v) {
    if (nodeSize(node) > 380) return null;
    if (!nodeSome(node, (n) => (n.type === 'fn' && n.name === 'sqrt') || (n.type === 'pow' && numValue(n.exp)?.d === 2n))) return null;
    let budget = 1200;
    function reduced(n) {
        if (--budget < 0 || nodeSize(n) > 750) throw limit;
        const t = trySimp(expand(n));
        if (!t) throw limit;
        return t;
    }
    function plus(a, b) {
        return Array.from({ length: Math.max(a.length, b.length) }, (_, i) => reduced(add(a[i] ?? zero, b[i] ?? zero)));
    }
    function times(a, b) {
        if (a.length + b.length > 34) throw limit;
        const c = Array(a.length + b.length - 1).fill(zero);
        for (let i = 0; i < a.length; i++)
            if (!isZero(a[i])) {
                for (let j = 0; j < b.length; j++) if (!isZero(b[j])) c[i + j] = reduced(add(c[i + j], mul(a[i], b[j])));
            }
        return c;
    }
    const product = ([p, q], [r, s]) => [times(p, r), times(q, s)];
    const sum = ([p, q], [r, s]) =>
        q.length === s.length && q.every((x, i) => nodeEquals(x, s[i])) ? [plus(p, r), q] : [plus(times(p, s), times(q, r)), times(q, s)];
    const inverse = ([p, q]) => [q, p];
    function read(n) {
        if (!containsVar(n, v)) {
            if (exactZero(n) === null) throw limit;
            return [[n], [one]];
        }
        if (n.type === 'sym') return [[zero, one], [one]];
        if (n.type === 'neg') return product([[neg(one)], [one]], read(n.arg));
        if (n.type === 'add') return n.args.map(read).reduce(sum);
        if (n.type === 'mul') return n.args.map(read).reduce(product);
        if (n.type === 'div') return product(read(n.num), inverse(read(n.den)));
        if (n.type === 'pow') {
            const k = numValue(n.exp);
            if (!k?.isInt() || k.abs().gt(12)) throw limit;
            const r = read(n.base);
            let result = [[one], [one]];
            for (let j = 0; j < k.abs().n; j++) result = product(result, r);
            return k.isNeg() ? inverse(result) : result;
        }
        throw limit;
    }
    try {
        const [p, q] = read(node);
        if (!q.some((c) => exactZero(c) === false)) return null;
        const coefficients = p.map((x) => exactZero(x));
        return coefficients.includes(false) ? false : coefficients.every(Boolean) ? true : null;
    } catch (e) {
        if (e !== limit) throw e;
        return null;
    }
}

// The rational parametrization covers the unit circle except (-1, 0).
// For a nonconstant common phase, polynomial identity and continuity
// on the checked open domain settle the omitted point as well.
export function waveIdentity(node, v) {
    if (nodeSize(node) > 160) return null;
    const t = sym('phase__'),
        square = pow(t, num(2)),
        den = add(one, square);
    let phase = null,
        valid = true;
    const rational = mapNode(node, (n) => {
        if (n.type !== 'fn' || !['sin', 'cos'].includes(n.name)) return;
        if (!phase) phase = n.args[0];
        if (!nodeEquals(phase, n.args[0])) valid = false;
        return div(n.name === 'sin' ? mul(num(2), t) : add(one, neg(square)), den);
    });
    if (!valid || !phase || containsVar(rational, v) || !(Poly.fromNode(phase, v)?.degree > 0)) return null;
    const normal = trySimp(rational);
    if (!normal) return null;
    const p = ratFunctionOf(normal, t.name);
    return p ? p.num.isZero() : algebraicIdentity(normal, t.name);
}
