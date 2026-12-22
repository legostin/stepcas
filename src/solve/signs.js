// solve/signs — sign charts: the method of intervals.

import { notation } from '../i18n/index.js';
import { numDen } from '../core/fractions.js';
import { Poly } from '../core/poly.js';
import { Q } from '../core/rational.js';
import { add, div, neg, num, containsVar, summands } from '../core/ast.js';
import { approxNode, approxOf, simpOr, sq, simp, tex, texB, relHoldsNum } from './common.js';
import { radicalSign } from './surd.js';
import { IntervalSet, endOf } from './intervals.js';
import { solveAnyPoly } from './polynomial.js';
import { polyLcm } from './rational.js';
import { mergeRoots, sameRoot } from './roots.js';

// ---------------------------------------------------------------- sign charts (the method of intervals)

/** Sum of polynomial fractions → {N, L} with E = N / L (L primitive, no cancelling), or null. */
export function ratParts(E, v) {
    const parts = [];
    for (const t of summands(E)) {
        let nd;
        try {
            nd = numDen(t);
        } catch {
            return null;
        }
        const Pn = Poly.fromNode(nd.num, v);
        const Pd = Poly.fromNode(nd.den, v);
        if (!Pn || !Pd || Pd.isZero()) return null;
        parts.push({ Pn, Pd });
    }
    let L = new Poly([Q.ONE]);
    for (const p of parts) L = polyLcm(L, p.Pd.monic());
    let N = new Poly([]);
    for (const p of parts) {
        const { q, r } = L.divmod(p.Pd);
        if (!r.isZero()) return null;
        N = N.add(p.Pn.mul(q));
    }
    const Lp = L.primitive();
    return { N: N.scale(Lp.lead.div(L.lead)), L: Lp };
}

/** Distinct real roots with multiplicities (square-free decomposition, so numeric roots get them right too). */
export function realRootsMult(P, v) {
    if (P.degree < 1) return [];
    const out = [];
    for (const { poly, mult } of P.squareFree()) {
        const r = solveAnyPoly(poly, { v, domain: 'real' });
        for (const x of r.roots) out.push({ ...x, mult });
    }
    return mergeRoots(out, true);
}

function testPoint(a, b) {
    if (a === null && b === null) return Q.ZERO;
    if (a === null) return Q.of(Math.floor(b.approx) - 1);
    if (b === null) return Q.of(Math.ceil(a.approx) + 1);
    const m = (a.approx + b.approx) / 2;
    return Q.of(Number(m.toPrecision(15)).toString());
}

/** Sign chart of N/L: {points: [{node, approx, kind, mN, mL, approxOnly}], signs: [+1|-1, …]} */
export function chartOf(N, L, v) {
    const zn = realRootsMult(N, v);
    const zl = L ? realRootsMult(L, v) : [];
    const pts = [];
    for (const r of zn) pts.push({ node: r.node, approx: r.approx, approxOnly: r.approxOnly, mN: r.mult, mL: 0 });
    for (const r of zl) {
        const p = pts.find((x) => sameRoot(x, r));
        if (p) p.mL = r.mult;
        else pts.push({ node: r.node, approx: r.approx, approxOnly: r.approxOnly, mN: 0, mL: r.mult });
    }
    pts.sort((a, b) => a.approx - b.approx);
    const signs = [];
    for (let k = 0; k <= pts.length; k++) {
        const t = testPoint(k ? pts[k - 1] : null, k < pts.length ? pts[k] : null);
        const a = N.evalAt(t).sign();
        const b = L ? L.evalAt(t).sign() : 1;
        signs.push(a * b);
    }
    for (const p of pts) p.kind = p.mL > 0 ? 'pole' : 'zero';
    return { points: pts, signs };
}

/** The set where N/L op 0 (op: > >= < <= != =) from its chart. */
export function setFromChart(chart, op) {
    const { points: pts, signs } = chart;
    const want = op === '>' || op === '>=' ? 1 : op === '<' || op === '<=' ? -1 : null;
    const parts = [];
    for (let k = 0; k <= pts.length; k++) {
        const s = signs[k];
        if ((want !== null && s === want) || (op === '!=' && s !== 0)) {
            parts.push({ lo: k ? endOfPoint(pts[k - 1]) : null, hi: k < pts.length ? endOfPoint(pts[k]) : null, loC: false, hiC: false });
        }
    }
    if (op === '>=' || op === '<=' || op === '=') {
        for (const p of pts)
            if (p.kind === 'zero') {
                const e = endOfPoint(p);
                parts.push({ lo: e, hi: e, loC: true, hiC: true });
            }
    }
    for (const p of pts) p.included = (op === '>=' || op === '<=' || op === '=') && p.kind === 'zero';
    return new IntervalSet(parts);
}

/** Endpoint of a chart point: exact, or a short decimal marked approx. */
function endOfPoint(p) {
    if (!p.approxOnly) return endOf(p.node);
    return Object.freeze({ node: approxNode(p.approx, 5), x: p.approx, q: null, approx: true });
}

export function signsTex(chart, l) {
    const pts = chart.points;
    const iv = (k) => {
        const a = k ? tex(pts[k - 1].node, l) : '-\\infty';
        const b = k < pts.length ? tex(pts[k].node, l) : '+\\infty';
        return `(${a}${notation(l).intervalTex}${b})`;
    };
    return chart.signs.map((s, k) => `${iv(k)}\\!:\\ ${s > 0 ? '+' : s < 0 ? '-' : '0'}`).join(';\\quad ');
}

/** Public chart shape for widgets. */
export function chartOut(chart) {
    return {
        points: chart.points.map((p) => ({
            x: p.approx,
            tex: p.approxOnly ? texB(approxNode(p.approx, 5), { decimals: true }) : texB(p.node),
            kind: p.kind,
            included: !!p.included,
            mult: p.kind === 'pole' ? p.mL : p.mN,
            approx: !!p.approxOnly,
        })),
        signs: chart.signs.map((s) => (s > 0 ? '+' : s < 0 ? '-' : '0')),
    };
}

/** Silent: the set where expr op 0 for rational expr (null when not rational). */
export function signSet(expr, op, v) {
    const s = simp(expr);
    if (!s) return null;
    if (!containsVar(s, v)) {
        const x = approxOf(s);
        if (!Number.isFinite(x)) return null;
        return relHoldsNum(op, x, 0) ? IntervalSet.all() : IntervalSet.empty();
    }
    const rp = ratParts(s, v);
    if (!rp || rp.N.isZero())
        return rp && rp.N.isZero()
            ? (op === '>=' || op === '<=' || op === '=' ? IntervalSet.all() : IntervalSet.empty()).minus(
                  IntervalSet.points(realRootsMult(rp.L, v).map((r) => r.node)),
              )
            : null;
    return setFromChart(chartOf(rp.N, rp.L.degree >= 1 ? rp.L : null, v), op);
}

// A quartic symmetric about h is quadratic in (x-h)². Only positive
// values yield two simple preimages. A zero at the center has even order.
function symmetricQuartic(poly) {
    const h = poly.coeff(3).neg().div(poly.lead.mul(4));
    const shifted = poly.c.reduceRight((acc, c) => acc.mul(new Poly([h, 1])).add(new Poly([c])), new Poly([]));
    if (!shifted.coeff(1).isZero() || !shifted.coeff(3).isZero()) return null;
    const lower = polynomialSigns(new Poly([shifted.coeff(0), shifted.coeff(2), shifted.coeff(4)]));
    const odd = [],
        even = [];
    for (const { node } of lower.zero.pointList) {
        const s = radicalSign(node);
        if (s === null) return null;
        if (s < 0) continue;
        if (!s) even.push(num(h));
        else {
            const list = lower.zero.pointList.length === 1 ? even : odd;
            list.push(simpOr(add(num(h), neg(sq(node)))), simpOr(add(num(h), sq(node))));
        }
    }
    return { odd, even };
}
// Starting at +infinity, the sign changes at exactly the roots of odd multiplicity.
// Toggle an entire half-line at once. No sampling between nearby roots.
export function polynomialSigns(p) {
    if (p.degree > 16) return null;
    if (p.isZero()) return { zero: IntervalSet.all(), positive: IntervalSet.empty() };
    let positive = p.lead.isPos() ? IntervalSet.all() : IntervalSet.empty();
    const roots = [];
    const factors = p.degree <= 2 ? [{ poly: p, mult: 1 }] : p.factor().factors;
    for (const { poly, mult } of factors) {
        if (!poly.degree) continue;
        let values;
        if (poly.degree === 1) values = [num(poly.coeff(0).neg().div(poly.lead))];
        else if (poly.degree === 2) {
            const d = poly.discriminant();
            if (d.isNeg()) continue;
            const center = num(poly.coeff(1).neg().div(poly.lead.mul(2)));
            if (d.isZero()) {
                roots.push(center);
                continue;
            }
            const delta = div(sq(num(d)), num(poly.lead.mul(2)));
            values = [simpOr(add(center, neg(delta))), simpOr(add(center, delta))];
        } else if (poly.degree === 4) {
            const pair = symmetricQuartic(poly);
            if (!pair) return null;
            roots.push(...pair.even);
            values = pair.odd;
        } else return null;
        roots.push(...values);
        if (mult % 2)
            for (const v of values) {
                const below = IntervalSet.below(v);
                positive = positive.minus(below).union(below.minus(positive));
            }
    }
    const zero = IntervalSet.points(roots);
    return { zero, positive: positive.minus(zero) };
}
