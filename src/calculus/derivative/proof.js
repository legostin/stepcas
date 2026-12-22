// calculus/derivative/proof — verify identities on the original domain, before cancelling factors.
import { add, div, fn, freeVars, mapNode, mul, neg, nodeSize, nodeSome, num, numValue, pow, substitute } from '../../core/ast.js';
import { Poly } from '../../core/poly.js';
import { algebraicIdentity, waveIdentity } from './identity.js';
import { ratFunctionOf } from './clean.js';
import { expand } from '../../core/expand.js';
import { parse } from '../../core/parse.js';
import { combineFractions } from '../../core/fractions.js';
import {
    arcDifference,
    combineArcs,
    comparable,
    compareTrigExpressions,
    constantArcs,
    domainSet,
    exactZero,
    fullArcs,
    IntervalSet,
    openPeriodicDomain,
    ratParts,
    selectArcs,
    unsafe,
} from '../../solve/index.js';
import { quickDerivative } from './quick.js';
import { trySimp } from '../display.js';

// Cycles carry strict restrictions only. Never use a single period as the
// full domain or assume that a bounded and a periodic set are comparable.
class Periodic {
    constructor(cycle) {
        this.cycle = cycle;
    }
    isEmpty() {
        return this.cycle.set.isEmpty();
    }
    isFinite() {
        return this.isEmpty();
    }
    isAll() {
        return fullArcs(this.cycle);
    }
    contains(x) {
        const slice = selectArcs(this.cycle, IntervalSet.point(x));
        if (!slice) throw new RangeError();
        return !slice.isEmpty();
    }
}
export function restrict(a, b) {
    if (a.isAll()) return b;
    if (b.isAll()) return a;
    if (a.cycle || b.cycle) {
        const c = combineArcs([a.cycle, b.cycle], 'and');
        if (!c) throw new RangeError();
        return new Periodic(c);
    }
    if (!comparable(a, b)) throw new RangeError();
    return a.intersect(b);
}

export function missing(a, b) {
    if (b.isAll()) return null;
    if (a.cycle || b.cycle) {
        const change = arcDifference(a.isAll() ? constantArcs(true) : a.cycle, b.cycle);
        if (!change) throw new RangeError();
        return change.lost.set.isEmpty() ? null : true;
    }
    if (!comparable(a, b)) throw new RangeError();
    const lost = a.minus(b);
    return lost.isEmpty() ? null : lost;
}

// Only ordinary two-sided derivatives. A closed endpoint of the original
// function does not automatically belong to its derivative's domain.
export function interior(domain) {
    if (domain.cycle) return domain;
    return new IntervalSet(domain.parts.map(({ lo, hi }) => ({ lo, hi, loC: false, hiC: false })));
}

export function formulaDomain(node, v) {
    if (nodeSize(node) > 1200) return null;
    if (nodeSome(node, (n) => unsafe(n) || (n.type === 'fn' && ['floor', 'ceil', 'sign', 'round', 'frac', 'mod'].includes(n.name)))) return null;
    if (freeVars(node).some((x) => x !== v)) return entireExpression(node) ? IntervalSet.all() : null;
    if (nodeSome(node, (x) => x.type === 'fn' && x.name === 'root' && !numValue(x.args[1])?.isInt())) return null;
    const d = domainSet(node, v);
    if (!d || d.parts.some((p) => [p.lo, p.hi].some((e) => e && (e.approx || !Number.isFinite(e.x))))) {
        const cycle = openPeriodicDomain(node, v);
        return cycle ? new Periodic(cycle) : null;
    }
    return d;
}

// At a zero of g the table formula for |g| divides by zero. For P |g|ⁿ,
// n>1 or P divisible by g makes the whole product differentiable even there.
// Differentiate directly and use the limit of the difference quotient at g=0.
export function smoothAbsolute(node, v) {
    if (!nodeSome(node, (n) => (n.type === 'fn' && ['abs', 'sqrt'].includes(n.name)) || (n.type === 'pow' && n.base.type === 'pow'))) return null;
    const simple = trySimp(node);
    if (!simple) return null;
    if (simple.type === 'add') {
        const slopes = simple.args.map((t) => smoothAbsolute(t, v));
        if (!slopes.some(Boolean)) return null;
        return trySimp(add(...simple.args.map((t, i) => slopes[i] ?? quickDerivative(t, v))));
    }
    const factors = simple.type === 'mul' ? simple.args : [simple];
    const term = factors.find((t) => {
        const u = t.type === 'pow' ? t.base : t;
        return u.type === 'fn' && u.name === 'abs';
    });
    if (!term) return null;
    let n = term.type === 'pow' ? numValue(term.exp) : num(1).value;
    if (!n?.isInt() || !n.isPos() || n.gt(40)) return null;
    let g = (term.type === 'pow' ? term.base : term).args[0];
    if (g.type === 'pow' && numValue(g.exp)?.isInt() && numValue(g.exp).isPos()) {
        n = n.mul(numValue(g.exp));
        g = g.base;
    }
    if (n.gt(40)) return null;
    const p = Poly.fromNode(mul(num(1), ...factors.filter((t) => t !== term)), v);
    const a = Poly.fromNode(g, v);
    if (!p || !a || a.degree < 1) return null;
    const abs = fn('abs', g);
    const da = a.derivative();
    let slope;
    if (n.isOne()) {
        const { q, r } = p.divmod(a);
        if (!r.isZero()) return null;
        slope = mul(abs, p.derivative().add(q.mul(da)).toNode(v));
    } else {
        const coefficient = p.derivative().mul(a).add(p.mul(da).scale(n));
        slope = mul(n.eq(2) ? num(1) : pow(abs, num(n.sub(2))), g, coefficient.toNode(v));
    }
    return trySimp(slope);
}

// Canonical fractional powers also encode real odd roots. Preserve both
// signs of the argument on the source domain when testing implicit guards.
export function realSlope(expr, v) {
    const slope = smoothAbsolute(expr, v) ?? quickDerivative(expr, v);
    if (!nodeSome(expr, (n) => n.type === 'fn' && n.name === 'root')) return slope;
    return mapNode(slope, (t) => {
        if (t.type !== 'pow') return;
        const e = numValue(t.exp);
        if (!e || e.d === 1n || e.d % 2n === 0n || e.abs().gt(40)) return;
        const r = fn('root', pow(t.base, num(e.abs().n)), num(e.d));
        return e.isNeg() ? div(num(1), r) : r;
    });
}

// Compute one-sided first-order terms for compositions of smooth functions
// and absolute values. At u(a)=0 the coefficient of h in |u(a+h)| is
// sign(h)*|u'±(a)|. If u'±(a)=0 either sign gives the same first-order term.
export function absoluteSlopes(node, v, at) {
    if (!nodeSome(node, (n) => n.type === 'fn' && n.name === 'abs')) return null;
    const value = (n) => trySimp(substitute(n, { [v]: at }));
    function side(direction) {
        let valid = true;
        const branch = mapNode(node, (n) => {
            if (n.type !== 'fn' || n.name !== 'abs' || !valid) return;
            const arg = n.args[0];
            if (!entireExpression(arg)) {
                valid = false;
                return;
            }
            const signAt = (t) => {
                const x = value(t);
                return x && numValue(x)?.sign();
            };
            let sign = signAt(arg);
            if (sign === 0) {
                sign = signAt(quickDerivative(arg, v));
                if (sign != null) sign *= direction;
            }
            if (sign == null) {
                valid = false;
                return;
            }
            return sign < 0 ? neg(arg) : arg;
        });
        if (!valid || !entireExpression(branch)) return null;
        return value(quickDerivative(branch, v));
    }
    const left = side(-1),
        right = side(1);
    if (!left || !right) return null;
    const same = exactZero(add(left, neg(right)));
    return same === null ? null : { left, right, same };
}

export function derived(source, v) {
    if (source.joins?.length) return null;
    const expr = realSlope(source.expr, v);
    const d = formulaDomain(expr, v);
    if (!d) return null;
    let domain = interior(restrict(source.domain, d));
    const joins = [];
    if (!domain.cycle && !source.domain.cycle && !domain.isAll() && nodeSome(source.expr, (n) => n.type === 'fn' && n.name === 'abs')) {
        const holes = interior(source.domain).minus(domain);
        if (!holes.isFinite() || holes.pointList.length > 24) return null;
        for (const { node: at } of holes.pointList) {
            const slopes = absoluteSlopes(source.expr, v, at);
            if (!slopes) return null;
            if (!slopes.same) continue;
            joins.push({ at, value: slopes.left });
            domain = domain.union(IntervalSet.point(at));
        }
    }
    return domain.isEmpty() ? null : { expr, domain, joins };
}

function ratios(n) {
    return mapNode(n, (x) => {
        if (x.type !== 'fn') return;
        const u = x.args[0],
            s = fn('sin', u),
            c = fn('cos', u);
        if (x.name === 'tan') return div(s, c);
        if (x.name === 'cot') return div(c, s);
        if (x.name === 'sec') return div(num(1), c);
        if (x.name === 'csc') return div(num(1), s);
    });
}

// For a rational t, sin(t) vanishes only at zero and cos(t) never
// vanishes, since pi is irrational. The domain was checked beforehand.
function nonzero(n) {
    if (n.type === 'neg') return nonzero(n.arg);
    if (n.type === 'mul') return n.args.every(nonzero);
    if (n.type === 'num') return !n.value.isZero();
    if (n.type === 'pow') return n.base.name === 'e' || nonzero(n.base);
    if (n.type === 'fn' && ['sin', 'cos'].includes(n.name)) {
        const q = numValue(n.args[0]);
        return !!q && (n.name === 'cos' || !q.isZero());
    }
    return false;
}

// A single unequal value disproves an identity. No number of matching
// samples, approximate or exact, is used to accept an answer.
export function compareFormula(expected, written, v) {
    const { expr, domain } = expected;
    const actual = formulaDomain(written, v);
    if (!actual) return {};
    const lost = missing(domain, actual);
    if (lost) return { same: false, lost };
    for (const { at, value } of expected.joins ?? []) {
        const same = exactZero(add(value, neg(substitute(written, { [v]: at }))));
        if (same === false) return { same: false, witness: at };
        if (same === null) return {};
    }
    const difference = add(expr, neg(written));
    const zero = exactZero(difference);
    if (zero !== null) return { same: zero };
    const parts = ratParts(difference, v);
    if (!parts && !domain.isFinite()) {
        const rational = ratFunctionOf(difference, v);
        if (rational) return { same: rational.num.isZero() };
    }
    if (parts && !domain.isFinite()) return { same: parts.N.isZero() };
    if (!domain.isFinite()) {
        const identity = algebraicIdentity(difference, v);
        if (identity !== null) return { same: identity };
    }
    const normalized = mapNode(difference, (x) => {
        // sqrt(t^(2m+1)) = t^(m+1/2) wherever the original is real.
        if (x.type === 'fn' && x.name === 'sqrt' && x.args[0].type === 'pow') {
            const t = x.args[0],
                n = numValue(t.exp);
            if (n?.isInt() && n.isPos() && n.n % 2n) return pow(t.base, num(n.div(2)));
        }
        if (x.type === 'div' || (x.type === 'pow' && numValue(x.exp)?.isNeg())) {
            const r = ratFunctionOf(x, v);
            if (r) return div(r.num.toNode(v), r.den.toNode(v));
        }
    });
    if (exactZero(normalized) === true) return { same: true };
    const reduced = combineFractions(expand(ratios(normalized)));
    if (exactZero(reduced) === true) return { same: true };
    if ((domain.cycle || domain.isAll()) && nodeSome(difference, (n) => n.type === 'fn' && ['sin', 'cos', 'tan', 'cot'].includes(n.name))) {
        const wave = waveIdentity(difference, v);
        if (wave !== null) return { same: wave };
        const scope = domain.cycle ? { trigDomain: domain.cycle } : { domain };
        const equal = compareTrigExpressions({ ...scope, main: expr }, { ...scope, main: written }, v);
        if (equal) return { same: equal.kind === 'correct', witness: equal.witness };
    }
    const points = domain.cycle
        ? ['0', 'pi/4', 'pi/2', 'pi', '3pi/4'].map((s) => parse(s))
        : [0, 1, -1, 2, -2, 3, -3, 5, 10].map((n) => num(n)).concat(parse('1/2'), parse('1/3'));
    const parameters = freeVars(difference).filter((x) => x !== v);
    for (const x of points) {
        if (!domain.contains(x)) continue;
        const value = substitute(difference, { [v]: x });
        if (exactZero(value) === false || nonzero(trySimp(value) ?? value)) return { same: false, witness: x };
        if (
            parameters.length &&
            exactZero(substitute(difference, { [v]: x, ...Object.fromEntries(parameters.map((name, i) => [name, num(i + 2)])) })) === false
        )
            return { same: false };
    }
    // For entire combinations such as x² sin(3x), the values at zero
    // can coincide while the first few Taylor coefficients differ.
    if (entireExpression(difference) && interior(domain).contains(num(0))) {
        let current = trySimp(difference);
        for (let i = 0; i < 6 && current && nodeSize(current) <= 160; i++) {
            current = quickDerivative(current, v);
            if (exactZero(substitute(current, { [v]: num(0) })) === false) return { same: false };
        }
    }
    return {};
}

const entireExpression = (n) =>
    !nodeSome(
        n,
        (x) =>
            (x.type === 'fn' && !['exp', 'cos', 'sin', 'sinh', 'cosh'].includes(x.name)) ||
            (x.type === 'div' && !numValue(x.den)?.sign()) ||
            (x.type === 'pow' && x.base.name !== 'e' && !(numValue(x.exp)?.isInt() && !numValue(x.exp).isNeg())),
    );
