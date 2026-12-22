// calculus/integral/rational — rational functions: division, partial fractions over Q, completing the square, and the even
// quartic x⁴ + px² + q through positive quadratic factors.

import { num, mul, pow, div, fn, add, sym, neg, substitute, nodeKey } from '../../core/ast.js';
import { bigLcm, Q } from '../../core/rational.js';
import { ratFunctionOf } from '../derivative/index.js';
import { step } from '../../core/steps.js';
import { Poly } from '../../core/poly.js';
import { iTex, lnAbs, q, canonicalRational, qn } from './common.js';
import { msg, eachLanguage } from '../../i18n/index.js';
import { simp, trySimp, N0, N1, N2, HALF, calcTex } from '../display.js';

// ---- rational functions

export function solveQ(A, b) {
    const n = A.length;
    const M = A.map((row, i) => [...row, b[i]]);
    for (let col = 0; col < n; col++) {
        let p = col;
        while (p < n && M[p][col].isZero()) p++;
        if (p === n) return null;
        [M[col], M[p]] = [M[p], M[col]];
        const inv = M[col][col].inv();
        for (let j = col; j <= n; j++) M[col][j] = M[col][j].mul(inv);
        for (let i = 0; i < n; i++) {
            if (i === col || M[i][col].isZero()) continue;
            const k = M[i][col];
            for (let j = col; j <= n; j++) M[i][j] = M[i][j].sub(k.mul(M[col][j]));
        }
    }
    return M.map((row) => row[n]);
}

/** ∫ A/(ax + b)^k dx */
function intLinearPiece(A, lin, k, v) {
    const a = lin.coeff(1);
    const base = lin.toNode(v);
    if (k === 1) return mul(qn(A.div(a)), lnAbs(base, v));
    return mul(qn(A.neg().div(a.mul(k - 1))), pow(base, num(1 - k)));
}

/** ∫ dt/(t² + m2)^k (m2 > 0 rational, t a node) by the reduction formula. */
function intJ(k, tNode, m2) {
    const m = pow(qn(m2), HALF);
    if (k === 1) return mul(div(N1, m), fn('atan', div(tNode, m)));
    const kk = k - 1;
    const first = div(tNode, mul(qn(m2.mul(2 * kk)), pow(add(pow(tNode, N2), qn(m2)), num(kk))));
    const coef = qn(q(2 * k - 3).div(m2.mul(2 * kk)));
    return add(first, mul(coef, intJ(k - 1, tNode, m2)));
}

/** ∫ (Bx + C)/(ax² + bx + c)^k dx for a quadratic without rational roots. */
function intQuadPiece(B, Cc, quad, k, v) {
    const X = sym(v);
    const [c, b, a] = [quad.coeff(0), quad.coeff(1), quad.coeff(2)];
    const qNode = quad.toNode(v);
    const M = B.div(a.mul(2));
    const Nn = Cc.sub(B.mul(b).div(a.mul(2)));
    const disc = b.mul(b).sub(a.mul(c).mul(4));
    const parts = [];
    const lin2 = add(mul(qn(a.mul(2)), X), qn(b)); // 2ax + b
    if (k === 1) {
        if (!M.isZero()) parts.push(mul(qn(M), lnAbs(qNode, v)));
        if (!Nn.isZero()) {
            if (disc.isNeg()) {
                const s = pow(qn(disc.neg()), HALF);
                parts.push(mul(qn(Nn.mul(2)), div(N1, s), fn('atan', div(lin2, s))));
            } else {
                const s = pow(qn(disc), HALF);
                parts.push(mul(qn(Nn), div(N1, s), lnAbs(div(add(lin2, neg(s)), add(lin2, s)), v)));
            }
        }
        return add(parts);
    }
    if (!disc.isNeg()) return null;
    if (!M.isZero()) parts.push(mul(qn(M.div(1 - k)), pow(qNode, num(1 - k))));
    if (!Nn.isZero()) {
        const tNode = add(X, qn(b.div(a.mul(2))));
        const m2 = disc.neg().div(a.mul(a).mul(4));
        parts.push(mul(qn(Nn.mul(a.inv().pow(BigInt(k)))), intJ(k, tNode, m2)));
    }
    return add(parts);
}

/** A partial fraction for display: (2 − x)/(3(x² − x + 1)) rather than (2/3 − x/3)/(x² − x + 1), sign in front. */
function fracPiece(numP, denNode, v) {
    let P = numP;
    let sign = false;
    if (P.lead.isNeg() && P.c.every((c) => !c.isPos())) {
        sign = true;
        P = P.neg();
    }
    let l = 1n;
    for (const c of P.c) l = bigLcm(l, c.d);
    const top = P.scale(new Q(l)).toNode(v);
    const bottom = l === 1n ? denNode : mul(num(l), denNode);
    const d = div(top, bottom);
    return sign ? neg(d) : d;
}

export function mRational(f, ctx) {
    const { v } = ctx;
    const r = ratFunctionOf(f, v);
    if (!r) return null;
    if (r.den.degree < 1) {
        // a polynomial in disguise, (x² − 1)/(x − 1) − x: integrate its plain form
        const P0 = canonicalRational(f, v);
        if (!P0 || nodeKey(P0) === nodeKey(f)) return null;
        const rp = ctx.integrate(P0);
        if (!rp) return null;
        return {
            ...rp,
            step: step({
                title: msg('calculus.integral.rational.simplify_fraction'),
                tex: eachLanguage((L) => `${calcTex(f, L)} = ${calcTex(P0, L)}`),
                text: msg('calculus.integral.rational.fraction_cancels_leaving_polynomial_under_integral'),
                rule: 'simplify',
                sub: [rp.step],
            }),
        };
    }
    const P = r.num;
    const D = r.den;
    const { q: polyPart, r: rem } = P.divmod(D);
    const { constant, factors } = D.factor();
    if (factors.some((x) => x.poly.degree > 2)) return null;
    // partial fractions: unknowns per (factor, power)
    const terms = [];
    for (const { poly, mult } of factors) for (let k = 1; k <= mult; k++) terms.push({ poly, k });
    const N = D.degree;
    const cols = [];
    for (const t of terms) {
        const base = D.divmod(t.poly.pow(t.k)).q;
        if (t.poly.degree === 1) cols.push({ t, kind: 'A', p: base });
        else {
            cols.push({ t, kind: 'B', p: base.mul(new Poly([Q.ZERO, Q.ONE])) });
            cols.push({ t, kind: 'C', p: base });
        }
    }
    if (cols.length !== N) return null;
    const A = [];
    const bvec = [];
    for (let i = 0; i < N; i++) {
        A.push(cols.map((c) => c.p.coeff(i)));
        bvec.push(rem.coeff(i));
    }
    const sol = rem.isZero() ? cols.map(() => Q.ZERO) : solveQ(A, bvec);
    if (!sol) return null;
    const pieces = [];
    let ci = 0;
    for (const t of terms) {
        if (t.poly.degree === 1) {
            pieces.push({ t, A: sol[ci++] });
        } else {
            pieces.push({ t, B: sol[ci++], C: sol[ci++] });
        }
    }
    // integrate
    const Fparts = [];
    const subs = [];
    if (!polyPart.isZero()) {
        const pp = polyPart.toNode(v);
        const rp = ctx.integrate(simp(pp));
        if (!rp) return null;
        Fparts.push(rp.F);
        subs.push(rp.step);
    }
    const pieceNodes = [];
    for (const pc of pieces) {
        const denNode = pc.t.k === 1 ? pc.t.poly.toNode(v) : pow(pc.t.poly.toNode(v), num(pc.t.k));
        let node;
        let Fp;
        if (pc.t.poly.degree === 1) {
            if (pc.A.isZero()) continue;
            node = fracPiece(new Poly([pc.A]), denNode, v);
            Fp = intLinearPiece(pc.A, pc.t.poly, pc.t.k, v);
        } else {
            if (pc.B.isZero() && pc.C.isZero()) continue;
            node = fracPiece(new Poly([pc.C, pc.B]), denNode, v);
            Fp = intQuadPiece(pc.B, pc.C, pc.t.poly, pc.t.k, v);
            if (!Fp) return null;
        }
        pieceNodes.push(node);
        Fparts.push(Fp);
        subs.push(pieceStep(node, Fp, pc, v));
    }
    const F = add(Fparts.length ? Fparts : [N0]);
    // steps
    const steps = [];
    const fNode = div(P.toNode(v), D.toNode(v));
    if (!polyPart.isZero()) {
        steps.push(
            step({
                title: msg('calculus.integral.rational.divide_polynomials'),
                tex: eachLanguage(
                    (L) =>
                        `${calcTex(fNode, L)} = ${calcTex(polyPart.toNode(v), L)}${
                            rem.isZero()
                                ? ''
                                : (() => {
                                      const r = calcTex(fracPiece(rem, D.toNode(v), v), L);
                                      return r.startsWith('-') ? ' - ' + r.slice(1) : ' + ' + r;
                                  })()
                        }`,
                ),
                text: msg('calculus.integral.rational.numerator_has_at_least_degree_of'),
                rule: 'division',
            }),
        );
    }
    const factoredD = factorNode(constant, factors, v);
    const simpleDen = factors.length === 1 && factors[0].mult === 1;
    if (!rem.isZero() && !simpleDen) {
        steps.push(
            step({
                title: msg('calculus.integral.rational.factor_denominator'),
                tex: eachLanguage((L) => `${calcTex(D.toNode(v), L)} = ${calcTex(factoredD, L)}`),
                text: msg('calculus.integral.rational.find_roots_of_denominator_and_split'),
                rule: 'factor',
            }),
        );
        steps.push(
            step({
                title: msg('calculus.integral.rational.partial_fractions'),
                tex: eachLanguage(
                    (L) =>
                        `${calcTex(fracPiece(rem, D.toNode(v), v), L)} = ${pieceNodes
                            .map((n, i) => {
                                const s = calcTex(n, L);
                                return i === 0 ? s : s.startsWith('-') ? ' - ' + s.slice(1) : ' + ' + s;
                            })
                            .join('')}`,
                ),
                text: msg('calculus.integral.rational.split_proper_fraction_into_partial_fractions'),
                rule: 'partial-fractions',
            }),
        );
    }
    if (steps.length === 0 && subs.length === 1) {
        // a single simple fraction: its own step says everything
        return { F, method: 'rational', step: { ...subs[0], title: msg('calculus.integral.rational.rational_function'), rule: 'rational' } };
    }
    steps.push(
        step({
            title: msg('calculus.integral.rational.integrate_each_fraction'),
            tex: eachLanguage((L) => `${iTex(f, v, L)} = ${calcTex(simp(F), L)}`),
            rule: 'sum',
            sub: subs,
        }),
    );
    return {
        F,
        method: 'rational',
        step: step({
            title: msg('calculus.integral.rational.rational_function'),
            tex: eachLanguage((L) => `${iTex(f, v, L)} = ${calcTex(simp(F), L)}`),
            text: msg('calculus.integral.rational.integrand_is_ratio_of_polynomials_such'),
            rule: 'rational',
            sub: steps,
        }),
    };
}

// An even quartic with no real roots can be factored into two positive
// quadratics. This gives a single continuous primitive across zero, even
// when the substitution x - sqrt(q)/x would introduce an arctangent jump.
export function mBiquadratic(f, ctx) {
    const { v } = ctx;
    const rf = ratFunctionOf(f, v);
    if (!rf || rf.den.degree !== 4 || rf.num.degree > 3) return null;
    const D = rf.den;
    if (!D.coeff(1).isZero() || !D.coeff(3).isZero()) return null;
    const scale = D.coeff(4).inv();
    const den = D.scale(scale),
        P = rf.num.scale(scale);
    const p = den.coeff(2),
        c = den.coeff(0),
        delta = p.mul(p).sub(c.mul(4));
    if (!c.isPos() || (!p.isPos() && !delta.isNeg()) || delta.isZero()) return null;
    const { factors } = D.factor();
    if (factors.length !== 1 || factors[0].poly.degree !== 4) return null;
    const X = sym(v),
        x2 = pow(X, N2),
        denNode = den.toNode(v);
    const root = (n) => simp(pow(n, HALF));
    const c0 = num(P.coeff(0)),
        c2 = num(P.coeff(2));
    const parts = [],
        steps = [];
    if (!scale.isOne())
        steps.push(
            step({
                title: msg('calculus.integral.rational.take_out_leading_coefficient'),
                tex: eachLanguage((l) => calcTex(f, l) + ' = ' + calcTex(div(P.toNode(v), denNode), l)),
                rule: 'const',
            }),
        );
    if (!P.coeff(1).isZero() || !P.coeff(3).isZero()) {
        const t = v === 't' ? 'z' : 't',
            T = sym(t);
        const odd = mul(X, add(mul(num(P.coeff(3)), x2), num(P.coeff(1))));
        const g = simp(div(add(mul(num(P.coeff(3)), T), num(P.coeff(1))), mul(N2, add(pow(T, N2), mul(num(p), T), num(c)))));
        const calc = ctx.integrate(g, { v: t });
        if (!calc) return null;
        const primitive = substitute(calc.F, { [t]: x2 });
        parts.push(primitive);
        steps.push(
            step({
                title: msg('calculus.integral.rational.oddSquare', { v, t }),
                tex: eachLanguage((l) => iTex(simp(div(odd, denNode)), v, l) + ' = ' + iTex(g, t, l) + ' = ' + calcTex(primitive, l)),
                rule: 'substitution',
                sub: [calc.step],
            }),
        );
    }
    if (!P.coeff(0).isZero() || !P.coeff(2).isZero()) {
        const ev = simp(div(add(mul(c2, x2), c0), denNode));
        let plus, minus, split, F;
        if (delta.isNeg()) {
            // Q± = x² ± ax + r, a² = 2r-p. (x²+r)/D is half the
            // sum of the reciprocals, (x²-r)/D = (log(Q-/Q+))'/(2a).
            const r = root(num(c)),
                a = root(add(mul(N2, r), neg(num(p)))),
                b = root(add(mul(N2, r), num(p)));
            plus = simp(add(x2, mul(a, X), r));
            minus = simp(add(x2, neg(mul(a, X)), r));
            const A = simp(div(add(c2, div(c0, r)), N2)),
                B = simp(div(add(c2, neg(div(c0, r))), N2));
            const angle = (h) => fn('atan', div(add(mul(N2, X), h), b));
            const arc = div(add(angle(a), angle(neg(a))), b);
            const log = div(add(fn('ln', minus), neg(fn('ln', plus))), mul(N2, a));
            split = add(
                mul(div(A, N2), add(div(N1, minus), div(N1, plus))),
                mul(div(B, mul(N2, a)), add(div(add(mul(N2, X), neg(a)), minus), neg(div(add(mul(N2, X), a), plus)))),
            );
            F = simp(add(mul(A, arc), mul(B, log)));
        } else {
            // Two distinct positive roots of u²-pu+c=0 give factors x²+u.
            const d = root(num(delta)),
                u = simp(div(add(num(p), d), N2)),
                w = simp(div(add(num(p), neg(d)), N2));
            plus = add(x2, u);
            minus = add(x2, w);
            const A = simp(div(add(mul(c2, u), neg(c0)), d)),
                B = simp(div(add(c0, neg(mul(c2, w))), d));
            const arc = (n) => div(fn('atan', div(X, root(n))), root(n));
            split = add(div(A, plus), div(B, minus));
            F = simp(add(mul(A, arc(u)), mul(B, arc(w))));
        }
        parts.push(F);
        steps.push(
            step({
                title: msg('calculus.integral.rational.positiveFactors'),
                text: msg('calculus.integral.rational.continuous'),
                tex: eachLanguage((l) => calcTex(denNode, l) + ' = ' + calcTex(mul(plus, minus), l)),
                rule: 'factor',
            }),
        );
        steps.push(
            step({
                title: msg('calculus.integral.rational.partialEven'),
                tex: eachLanguage((l) => calcTex(ev, l) + ' = ' + calcTex(simp(split), l)),
                rule: 'split',
            }),
        );
        steps.push(
            step({
                title: msg('calculus.integral.rational.integrate_each_fraction'),
                text: msg('calculus.integral.rational.squareAndLog'),
                tex: eachLanguage((l) => iTex(ev, v, l) + ' = ' + calcTex(F, l)),
                rule: 'rational',
            }),
        );
    }
    if (!parts.length) return null;
    const F = simp(add(parts));
    return {
        F,
        method: 'biquadratic',
        step: step({
            title: msg('calculus.integral.rational.fraction_over', { v }),
            tex: eachLanguage((l) => iTex(f, v, l) + ' = ' + calcTex(F, l)),
            rule: 'biquadratic',
            sub: steps,
        }),
    };
}

function factorNode(constant, factors, v) {
    const fs = [];
    if (!constant.isOne()) fs.push(num(constant));
    for (const { poly, mult } of factors) fs.push(mult === 1 ? poly.toNode(v) : pow(poly.toNode(v), num(mult)));
    return fs.length === 1 ? fs[0] : mul(fs);
}

function pieceStep(node, Fp, pc, v) {
    let text;
    if (pc.t.poly.degree === 1) {
        text = pc.t.k === 1 ? '∫A/(ax + b) dx = (A/a)·ln|ax + b| + C.' : '∫A/(ax + b)ᵏ dx = −A/(a(k − 1)(ax + b)ᵏ⁻¹) + C.';
    } else {
        text =
            pc.t.k === 1
                ? msg('calculus.integral.rational.split_off_derivative_of_denominator_in')
                : msg('calculus.integral.rational.split_off_derivative_of_denominator_and');
    }
    let middle = null;
    if (pc.t.poly.degree === 2 && pc.t.k === 1) {
        // (Bx + C)/(ax² + bx + c) = (B/2a)·(2ax + b)/(…) + (C − Bb/2a)/(a(x + b/2a)² + …)
        const [c, b, a] = [pc.t.poly.coeff(0), pc.t.poly.coeff(1), pc.t.poly.coeff(2)];
        const M = pc.B.div(a.mul(2));
        const Nn = pc.C.sub(pc.B.mul(b).div(a.mul(2)));
        const X = sym(v);
        const qNode = pc.t.poly.toNode(v);
        const lin2 = new Poly([b, a.mul(2)]).toNode(v);
        const h = b.div(a.mul(2));
        const sq = pow(h.isZero() ? X : add(X, qn(h)), N2);
        const kk = c.sub(b.mul(b).div(a.mul(4)));
        const square = kk.isZero() ? (a.isOne() ? sq : mul(qn(a), sq)) : add(a.isOne() ? sq : mul(qn(a), sq), qn(kk));
        const coef = (q0, L, first) => {
            if (q0.isOne()) return first ? '' : ' + ';
            if (q0.eq(-1)) return first ? '-' : ' - ';
            const t = qn(q0.abs()).value.toTex(L);
            return (q0.isNeg() ? (first ? '-' : ' - ') : first ? '' : ' + ') + t;
        };
        middle = (L) => {
            let out = '';
            if (!M.isZero()) out += `${coef(M, L, true)}\\int \\frac{${calcTex(lin2, L)}}{${calcTex(qNode, L)}}\\,d${v}`;
            if (!Nn.isZero()) out += `${coef(Nn, L, !out)}\\int \\frac{d${v}}{${calcTex(square, L)}}`;
            return out;
        };
    }
    return step({
        title: msg('calculus.integral.rational.partial_fraction'),
        tex: eachLanguage((L) => `${iTex(node, v, L)} = ${middle ? middle(L) + ' = ' : ''}${calcTex(trySimp(Fp) ?? Fp, L)}`),
        text,
        rule: 'partial-fraction',
    });
}
