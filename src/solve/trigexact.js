// solve/trigexact — Certify periodic solutions of rational trigonometric equations. Set
// t = tan(theta/2). The missing angle theta = pi is evaluated separately.
import { add, div, fn, freeVars, mapNode, mul, neg, nodeSize, nodeSome, num, numValue } from '../core/ast.js';
import { Poly } from '../core/poly.js';
import { bigBitLength, bigGcd, bigLcm, Q } from '../core/rational.js';
import { approxOf, simpOr } from './common.js';
import { radicalSign } from './surd.js';
import { angle, phaseOf, piCoefficient, progression, shiftedAngle } from './periods.js';
import { inverseTurn, minusTurn, symbolicTurn } from './turns.js';

const one = new Poly([1]);
const zero = new Poly();
const unit = new Poly([1, 0, 1]);
export const trigLimit = Symbol();
export const trigAtom = (n) => n.type === 'fn' && ['sin', 'cos', 'tan', 'cot'].includes(n.name);

function bounded(p) {
    if (p.degree > 48 || p.c.some((q) => bigBitLength(q.n) + bigBitLength(q.d) > 1024)) throw trigLimit;
    return p;
}

// (1 + it)^(2m) has real and imaginary parts cos(m theta) and
// sin(m theta) multiplied by (1+t²)^m.
function harmonic(m) {
    let c = one,
        s = zero;
    const a = new Poly([1, 0, -1]),
        b = new Poly([0, 2]);
    for (let i = 0; i < m; i++) [c, s] = [a.mul(c).sub(b.mul(s)), b.mul(c).add(a.mul(s))];
    return { c, s };
}

// The number of distinct real roots by Sturm's theorem. The signs at
// +/- infinity depend only on the leading coefficient and degree.
export function realCount(p) {
    if (p.degree <= 0) return 0;
    const signs = [];
    let next = p.derivative();
    while (!p.isZero()) {
        signs.push([p.lead.sign(), p.degree % 2 ? -1 : 1]);
        if (next.isZero()) break;
        const r = p.divmod(next).r.neg();
        p = next;
        next = bounded(r.primitive().scale(r.lead.sign()));
    }
    const changes = (values) => values.slice(1).filter((s, i) => s !== values[i]).length;
    return changes(signs.map(([s, k]) => s * k)) - changes(signs.map(([s]) => s));
}

// Rational separators between consecutive zeros of sin(m theta).
// Floating point proposes cuts only. Exact opposite signs in all 2m-1
// intervals certify their order and exhaust the degree of the polynomial.
const grids = new Map();
function grid(m) {
    if (grids.has(m)) return grids.get(m);
    const p = harmonic(m).s;
    const cuts = [];
    for (let k = -m; k < m; k++) {
        const x = Math.tan((Math.PI * (k + 0.5)) / (2 * m));
        cuts.push(new Q(BigInt(Math.round(x * 10000)), 10000n));
    }
    const signs = cuts.map((x) => p.evalAt(x).sign());
    if (p.degree !== cuts.length - 1 || signs.some((s, i) => !s || (i && (cuts[i].cmp(cuts[i - 1]) <= 0 || s === signs[i - 1])))) throw trigLimit;
    const result = { p, cuts };
    grids.set(m, result);
    return result;
}

// Remove repeated roots and every forbidden denominator factor first.
// A divisor of a grid polynomial has only simple real roots, one at most
// per certified interval. Refuse if even one other real root remains.
function exactAngles(numerator, restrictions, proof) {
    if (numerator.isZero()) return null;
    let p = numerator.divmod(numerator.gcd(numerator.derivative())).q.primitive();
    for (const d of restrictions) {
        if (d.isZero()) return null;
        if (d.degree > 0) p = p.divmod(p.gcd(d)).q.primitive();
    }
    let remaining = realCount(p);
    if (proof) Object.assign(proof, { polynomial: p, count: remaining, factors: [] });
    const result = [];
    for (const m of [12, 5, 7, 8, 9, 10, 14, 15, 16, 18, 20, 24, 28, 30]) {
        if (!remaining) break;
        const { p: full, cuts } = grid(m);
        const factor = p.gcd(full);
        if (!factor.degree) continue;
        if (proof) proof.factors.push({ m, factor: factor.primitive() });
        let prev = factor.evalAt(cuts[0]).sign();
        for (let i = 1; i < cuts.length; i++) {
            const sign = factor.evalAt(cuts[i]).sign();
            if (sign !== prev) result.push(new Q(BigInt(i - m), BigInt(m)));
            prev = sign;
        }
        p = p.divmod(factor).q.primitive();
        remaining -= factor.degree;
    }
    return remaining ? null : result;
}

// Choose theta = k*x + s*pi. Every original argument must be an integral
// multiple of theta plus a quarter turn.
function coordinates(atoms, v) {
    const angles = atoms.map((n) => angle(n.args[0], v));
    if (angles.some((a) => !a)) return null;
    const k = angles.map((a) => a.k.abs()).reduce((a, b) => new Q(bigGcd(a.n, b.n), bigLcm(a.d, b.d)));
    const multiples = angles.map((a) => a.k.div(k));
    if (multiples.some((m) => !m.isInt() || m.abs().gt(16))) return null;
    const s = angles[0].s.div(multiples[0]);
    const map = new Map();
    for (const [i, n] of atoms.entries()) {
        const turns = angles[i].s.sub(s.mul(multiples[i])).mul(2);
        if (!turns.isInt()) return null;
        map.set(n, { m: Number(multiples[i].n), q: Number(((turns.n % 4n) + 4n) % 4n) });
    }
    return { k, s, map };
}

// For the half-angle substitution, atPi tracks the missing point separately.
// For a direct substitution t = f(x), only the polynomials and restrictions matter.
export function trigFraction(expression, { coords, variable }) {
    const restrictions = [];
    let excludedPi = false;
    function fraction(n, d, atPi) {
        return { n: bounded(n), d: bounded(d), atPi };
    }
    function divide(a, b) {
        restrictions.push(b.n);
        if (b.atPi.isZero()) excludedPi = true;
        return fraction(a.n.mul(b.d), a.d.mul(b.n), b.atPi.isZero() ? Q.ZERO : a.atPi.div(b.atPi));
    }
    function multiply(a, b) {
        return fraction(a.n.mul(b.n), a.d.mul(b.d), a.atPi.mul(b.atPi));
    }
    function plus(a, b) {
        return fraction(a.n.mul(b.d).add(b.n.mul(a.d)), a.d.mul(b.d), a.atPi.add(b.atPi));
    }
    function read(n) {
        const value = numValue(n);
        if (value) return fraction(new Poly([value]), one, value);
        if (variable && n.type === 'sym' && n.name === variable) return fraction(new Poly([0, 1]), one, Q.ZERO);
        if (coords?.map.has(n)) {
            const { m, q } = coords.map.get(n);
            const { c, s } = harmonic(Math.abs(m));
            const signed = s.scale(Math.sign(m));
            const d = unit.pow(Math.abs(m));
            const cp = Q.of(m % 2 ? -1 : 1);
            const turns = [fraction(c, d, cp), fraction(signed.neg(), d, Q.ZERO), fraction(c.neg(), d, cp.neg()), fraction(signed, d, Q.ZERO)];
            const cos = turns[q],
                sin = turns[(q + 3) % 4];
            if (n.name === 'cos') return cos;
            if (n.name === 'sin') return sin;
            return n.name === 'tan' ? divide(sin, cos) : divide(cos, sin);
        }
        if (n.type === 'neg') {
            const a = read(n.arg);
            return fraction(a.n.neg(), a.d, a.atPi.neg());
        }
        if (n.type === 'div') return divide(read(n.num), read(n.den));
        if (n.type === 'add' || n.type === 'mul') return n.args.map(read).reduce(n.type === 'add' ? plus : multiply);
        if (n.type === 'pow') {
            const e = numValue(n.exp);
            if (!e?.isInt() || e.isZero() || e.abs().gt(12)) throw trigLimit;
            const a = read(n.base),
                m = Number(e.abs().n);
            if (Math.max(a.n.degree, a.d.degree) * m > 48) throw trigLimit;
            const raised = fraction(a.n.pow(m), a.d.pow(m), a.atPi.pow(m));
            return e.isNeg() ? divide(fraction(one, one, Q.ONE), raised) : raised;
        }
        throw trigLimit;
    }
    return { r: read(expression), restrictions, excludedPi };
}

function rationalAngles(expression, coords, proof) {
    const { r, restrictions, excludedPi } = trigFraction(expression, { coords });
    const roots = exactAngles(r.n, [r.d, ...restrictions], proof);
    if (!roots) return null;
    const includePi = !excludedPi && r.atPi.isZero();
    if (proof) Object.assign(proof, { includePi, excludedPi, angles: [...roots], k: coords.k, s: coords.s });
    if (includePi) roots.push(Q.ONE);
    return roots;
}

// Isolate a single trigonometric term through constant shifts and
// nonzero scale factors, including coefficients with square roots.
function isolate(n, atom, value, direction) {
    if (n === atom) return value;
    if (n.type === 'neg') {
        if (direction) direction.sign *= -1;
        return isolate(n.arg, atom, neg(value), direction);
    }
    if (n.type === 'div') {
        const sign = radicalSign(n.den);
        if (!sign) return null;
        if (direction) direction.sign *= sign;
        return isolate(n.num, atom, mul(value, n.den), direction);
    }
    if (n.type !== 'add' && n.type !== 'mul') return null;
    const variable = n.args.filter((x) => freeVars(x).length);
    if (variable.length !== 1) return null;
    const constants = n.args.filter((x) => x !== variable[0]);
    if (n.type === 'add') return isolate(variable[0], atom, add(value, neg(add(constants))), direction);
    const c = mul(constants);
    const sign = radicalSign(c);
    if (!sign) return null;
    if (direction) direction.sign *= sign;
    return isolate(variable[0], atom, div(value, c), direction);
}

const root = (n) => fn('sqrt', num(n));
const firstQuadrant = [
    num(0),
    div(add(root(6), neg(root(2))), num(4)),
    num(Q.HALF),
    div(root(2), num(2)),
    div(root(3), num(2)),
    div(add(root(6), root(2)), num(4)),
    num(1),
];

// Reduce to the first quadrant. Besides the usual 15-degree table,
// cos(pi/5) and the positive half-angle identity cover finer grids.
function cosine(q) {
    q = q.sub(q.div(2).floor().mul(2));
    if (q.gt(1)) q = Q.TWO.sub(q);
    if (q.gt(Q.HALF)) {
        const c = cosine(Q.ONE.sub(q));
        return c && neg(c);
    }
    const j = q.mul(12);
    if (j.isInt()) return firstQuadrant[6 - Number(j.n)];
    if (q.d === 5n) return div(add(root(5), num(q.n === 1n ? 1 : -1)), num(4));
    if (q.d === 15n) {
        // q = a/3 + b/5 with a = ±1 and 0 < |b| < 5.
        const a = q.n % 3n === 2n ? 1 : -1;
        const b = (Number(q.n) - 5 * a) / 3;
        const c = cosine(Q.of(b).div(5));
        const s = fn('sqrt', add(num(1), neg(mul(c, c))));
        return div(add(c, mul(num(-a * Math.sign(b)), root(3), s)), num(2));
    }
    if (q.d % 2n || q.d > 48n) return null;
    const c = cosine(q.mul(2));
    return c && fn('sqrt', div(add(num(1), c), num(2)));
}

function pole(name, q) {
    return (name === 'tan' && q.sub(Q.HALF).isInt()) || (name === 'cot' && q.isInt());
}

export function tableValue(name, q) {
    if (pole(name, q)) return null;
    const s = cosine(Q.HALF.sub(q)),
        c = cosine(q);
    if (name === 'sin') return s;
    if (name === 'cos') return c;
    if (!s || !c) return null;
    return name === 'tan' ? div(s, c) : div(c, s);
}

// Express a phase difference as exact coordinates on the unit circle.
// Each inverse term in a Turn is atan(sqrt(r)) in the first quadrant.
export function phaseCoordinates(delta) {
    const pi = symbolicTurn(delta) ? delta.pi : delta;
    let s = tableValue('sin', pi),
        c = tableValue('cos', pi);
    if (!s || !c || delta.terms?.length > 2) return null;
    for (const { angle, coeff } of delta.terms ?? []) {
        if (!angle.ratio || !coeff.isInt() || coeff.abs().gt(2)) return null;
        const cos = simpOr(fn('sqrt', num(angle.ratio.add(1).inv())));
        const sin = simpOr(mul(num(coeff.sign()), fn('sqrt', num(angle.ratio.div(angle.ratio.add(1))))));
        for (let i = 0; i < Number(coeff.abs().n); i++) [s, c] = [simpOr(add(mul(s, cos), mul(c, sin))), simpOr(add(mul(c, cos), neg(mul(s, sin))))];
    }
    return { s, c };
}

// Resolve e.g. sin(atan(1/2)) from the exact coordinates of its angle.
function constantTrig(atom) {
    try {
        const q = phaseOf(atom.args[0]);
        if (!q) return null;
        if (!symbolicTurn(q)) return tableValue(atom.name, q);
        const point = phaseCoordinates(q);
        if (!point) return null;
        const { s, c } = point;
        if (atom.name === 'sin') return s;
        if (atom.name === 'cos') return c;
        const [n, d] = atom.name === 'tan' ? [s, c] : [c, s];
        return radicalSign(d) ? simpOr(div(n, d)) : null;
    } catch {
        return null;
    }
}

function angleSolutions(name, q) {
    if (!symbolicTurn(q) && pole(name, q)) return null;
    if (name === 'tan' || name === 'cot') return [progression(q, Q.ONE)];
    const other = name === 'sin' ? minusTurn(Q.ONE, q) : q.neg();
    const first = progression(q, Q.TWO);
    return other.sub(q).div(2).isInt() ? [first] : [first, progression(other, Q.TWO)];
}

function givenAngle(name, value) {
    if (!trigAtom(value) || value.name !== name) return null;
    const q = piCoefficient(value.args[0]);
    return q && !pole(name, q) ? q : null;
}

// Approximation only proposes the principal angle. Require exact equality
// of the original real radicals, or a known angle of the same function.
export function recognizeAngle(name, r, value) {
    if (!Number.isFinite(r)) return null;
    const known = givenAngle(name, value);
    for (let d = 1; d <= 24; d++) {
        const n = Math.round(d * r);
        if (Math.abs(d * r - n) > 1e-7) continue;
        const q = new Q(BigInt(n), BigInt(d));
        if (known && angleSolutions(name, known).some((f) => q.sub(f.base).div(f.period).isInt())) return q;
        const sample = tableValue(name, q);
        if (sample && radicalSign(add(sample, neg(value))) === 0) return q;
        break;
    }
    return null;
}

function fromAngle(atom, q, v) {
    const a = shiftedAngle(atom.args[0], v);
    if (!a) return null;
    return angleSolutions(atom.name, q)?.map((f) => progression(minusTurn(f.base, a.s).div(a.k), f.period.div(a.k))) ?? null;
}

function tableAngle(name, value) {
    const x = approxOf(value);
    const clamped = Math.max(-1, Math.min(1, x));
    const angle = name === 'sin' ? Math.asin(clamped) : name === 'cos' ? Math.acos(clamped) : name === 'tan' ? Math.atan(x) : Math.atan2(1, x);
    return recognizeAngle(name, angle / Math.PI, value);
}

function isolatedAngles(atom, value, v) {
    if ((atom.name === 'sin' || atom.name === 'cos') && radicalSign(add(mul(value, value), num(-1))) === 1) return [];
    const q = tableAngle(atom.name, value) ?? inverseTurn('a' + atom.name, value);
    return q ? fromAngle(atom, q, v) : null;
}

function normalizeAngles(n, v) {
    n = mapNode(n, (x) => {
        if (!trigAtom(x) || freeVars(x).length) return;
        return constantTrig(x) ?? undefined;
    });
    const atoms = [];
    nodeSome(n, (x) => {
        if (trigAtom(x) && freeVars(x).includes(v)) atoms.push(x);
        return false;
    });
    return { node: n, atoms };
}

export function exactTrig(n, v, proof) {
    if (n.type !== 'rel' || n.op !== '=' || nodeSize(n) > 200) return null;
    for (const [atom, value] of [
        [n.lhs, n.rhs],
        [n.rhs, n.lhs],
    ]) {
        if (!trigAtom(atom) || !freeVars(atom).includes(v)) continue;
        const q = givenAngle(atom.name, value);
        if (q) return fromAngle(atom, q, v);
    }
    const { node, atoms } = normalizeAngles(n, v);
    n = node;
    if (!atoms.length || atoms.length > 24) return null;
    try {
        const expression = add(n.lhs, neg(n.rhs));
        if (atoms.length === 1) {
            const value = isolate(expression, atoms[0], num(0));
            if (value) {
                const solutions = isolatedAngles(atoms[0], value, v);
                if (solutions) return solutions;
            }
        }
        const coords = coordinates(atoms, v);
        if (!coords) return null;
        const roots = rationalAngles(expression, coords, proof);
        return roots?.map((q) => progression(q.sub(coords.s).div(coords.k), Q.TWO.div(coords.k))) ?? null;
    } catch {
        return null;
    }
}

// On each open arc we know a sign. At each boundary the value can
// instead vanish, be undefined (null), or be regular at the chart seam.
function unitChart(expr, atom, v, known) {
    const arg = shiftedAngle(atom.args[0], v);
    if (!arg) return null;
    const direction = { sign: 1 },
        name = atom.name;
    const value = isolate(expr, atom, num(0), direction);
    if (!value) return null;
    const sign = direction.sign;
    const basic = { arg, atom, name, value, sign };
    const bounded = name === 'sin' || name === 'cos';
    if (bounded && !known && radicalSign(add(mul(value, value), num(-1))) === 1) {
        const s = -radicalSign(value) * sign;
        if (!s) return null;
        return { ...basic, period: Q.TWO, cuts: [{ q: Q.ZERO, at: s, after: s }] };
    }
    const q = known ?? tableAngle(name, value) ?? inverseTurn('a' + name, value);
    if (!q) return null;
    if (symbolicTurn(q)) {
        basic.principal = q;
        // Principal asin lies in (-π/2,π/2), acos in (0,π).
        // The endpoints are distinct because the extrema are table values.
        if (bounded) {
            const lo = name === 'sin' ? q : q.neg();
            const hi = name === 'sin' ? minusTurn(Q.ONE, q) : q;
            return {
                ...basic,
                period: Q.TWO,
                cuts: [
                    { q: lo, at: 0, after: sign },
                    { q: hi, at: 0, after: -sign },
                ],
            };
        }
    }
    if (!bounded) {
        const start = name === 'tan' ? Q.HALF.neg() : Q.ZERO;
        const root = symbolicTurn(q) ? q : start.add(progression(q.sub(start), Q.ONE).base);
        const above = name === 'tan' ? sign : -sign;
        if (root.eq(start)) return null;
        return {
            ...basic,
            period: Q.ONE,
            cuts: [
                { q: start, at: null, after: -above },
                { q: root, at: 0, after: above },
            ],
        };
    }
    const center = name === 'sin' ? Q.HALF : Q.ZERO;
    const r = progression(q.sub(center), Q.TWO).base;
    const distance = Q.min(r, Q.TWO.sub(r));
    const cuts = [{ q: center.sub(distance), at: 0, after: distance.isZero() ? -sign : sign }];
    if (!distance.isZero() && !distance.isOne()) cuts.push({ q: center.add(distance), at: 0, after: -sign });
    return { ...basic, period: Q.TWO, cuts };
}

function polynomialChart(expr, coords) {
    const { r, restrictions, excludedPi } = trigFraction(expr, { coords });
    if (r.d.isZero() || restrictions.some((p) => p.isZero())) return null;
    const byAngle = new Map();
    function record(p, excluded, affectsSign) {
        for (const { poly, mult } of p.squareFree()) {
            const roots = exactAngles(poly, []);
            if (!roots) throw trigLimit;
            for (const q of roots) {
                const key = q.toString();
                const cut = byAngle.get(key) ?? { q, at: 0, mult: 0 };
                if (excluded) cut.at = null;
                if (affectsSign) cut.mult += mult;
                byAngle.set(key, cut);
            }
        }
    }
    record(r.n, false, true);
    record(r.d, true, true);
    // A division nested in another denominator can disappear from the
    // resulting fraction. It still excludes its original zeros.
    for (const p of restrictions) record(p, true, false);
    const leftSign = (p) => (p.isZero() ? 0 : p.lead.sign() * (p.degree % 2 ? -1 : 1));
    let sign = leftSign(r.n) * leftSign(r.d);
    const cuts = [{ q: Q.ONE.neg(), at: excludedPi ? null : r.atPi.sign(), after: sign }];
    for (const c of [...byAngle.values()].sort((a, b) => a.q.cmp(b.q))) {
        if (c.mult % 2) sign = -sign;
        cuts.push({ ...c, after: sign });
    }
    return { arg: { k: coords.k, s: coords.s }, period: Q.TWO, cuts, fraction: r };
}

// Exact sign chart for lhs-rhs. Keep the original syntax so that a
// pole survives cancellation. Unsupported algebra never falls back to sampling.
export function trigSignChart(n, v) {
    if (n.type !== 'rel' || nodeSize(n) > 200) return null;
    try {
        const { node, atoms } = normalizeAngles(n, v);
        if (!atoms.length || atoms.length > 24) return null;
        const expression = add(node.lhs, neg(node.rhs));
        if (atoms.length === 1) {
            const atom = atoms[0];
            const known = n.lhs === atom ? givenAngle(atom.name, n.rhs) : n.rhs === atom ? givenAngle(atom.name, n.lhs) : null;
            const basic = unitChart(expression, atom, v, known);
            if (basic) return basic;
        }
        const coords = coordinates(atoms, v);
        return coords ? polynomialChart(expression, coords) : null;
    } catch {
        return null;
    }
}
