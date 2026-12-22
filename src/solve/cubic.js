// solve/cubic — Exact real roots after rational factors have been removed.
import { add, div, fn, mul, neg, num, sym, substitute } from '../core/ast.js';
import { Q } from '../core/rational.js';
import { Poly } from '../core/poly.js';
import { step } from '../core/steps.js';
import { eachLanguage, msg } from '../i18n/index.js';
import { approxOf, PI, simpOr, sq, tex } from './common.js';
import { radicalSign } from './surd.js';

const tell = (key, params) => msg(`solve.cubic.${key}`, params);
const lines = (render) => eachLanguage((l) => '\\begin{aligned} &' + render(l).join('\\\\ &') + '\\end{aligned}');

// x = t+s removes the quadratic term. D is the monic discriminant,
// R the radicand under the square root in Cardano's formula.
export function cubicData(poly) {
    const [c, b, a] = poly.monic().c;
    const s = a.neg().div(3);
    const p = b.sub(s.pow(2).mul(3)),
        q = c.add(s.mul(b)).sub(s.pow(3).mul(2));
    const A = p.neg().div(3),
        B = q.neg().div(2);
    const R = B.pow(2).sub(A.pow(3));
    return { s, p, q, A, B, R, D: R.mul(-108) };
}

// Evaluate the ordered root with a certified bracket when cancellation
// makes the printed formula inaccurate in binary64. Compare a rational
// test point with the root using the two turning points and the cubic sign.
function approximation(poly, { s, A, R }, index, initial) {
    const p = poly.monic();
    function compare(q) {
        const x = Q.of(String(q));
        if (R.isPos()) return p.evalAt(x).sign();
        const t = x.sub(s);
        const branch = t.pow(2).le(A) ? 1 : t.isNeg() ? 0 : 2;
        return branch === index ? p.evalAt(x).sign() * (index === 1 ? -1 : 1) : branch - index;
    }
    if (Number.isFinite(initial)) {
        const radius = Math.abs(initial) * 2e-14;
        if (Number.isFinite(initial + radius) && Number.isFinite(initial - radius) && compare(initial - radius) <= 0 && compare(initial + radius) >= 0)
            return initial;
    }
    const sign = -Math.sign(compare(0));
    if (!sign) return 0;
    // Positive finite floats are ordered by their unsigned bit patterns.
    const buffer = new ArrayBuffer(8),
        bits = new BigUint64Array(buffer),
        value = new Float64Array(buffer);
    value[0] = Number.MAX_VALUE;
    let low = 0n,
        high = bits[0];
    if (sign * compare(sign * value[0]) < 0) return NaN;
    while (high - low > 1n) {
        bits[0] = (low + high) / 2n;
        const delta = sign * compare(sign * value[0]);
        if (!delta) return sign * value[0];
        if (delta < 0) low = bits[0];
        else high = bits[0];
    }
    bits[0] = high;
    return sign * value[0];
}

export function realCubic(poly) {
    const data = cubicData(poly);
    const { s, A, B, R } = data;
    if (R.isZero()) return null;
    const shift = (t) => (s.isZero() ? t : add(num(s), t));
    let nodes;
    if (R.isPos()) {
        const h = simpOr(sq(num(R)));
        const terms = [h, neg(h)].map((t) => fn('root', simpOr(add(num(B), t)), num(3)));
        nodes = [A.isZero() ? simpOr(shift(fn('root', num(B.mul(2)), num(3)))) : shift(add(...terms))];
        data.terms = terms;
    } else {
        const h = simpOr(sq(num(A)));
        const ratio = simpOr(div(num(B.div(A)), h));
        const angle = fn('acos', ratio);
        // For θ in (0,π/3), θ+2π/3, θ−2π/3, θ give increasing cosines.
        nodes = [2, -2, 0].map((k) => simpOr(shift(mul(num(2), h, fn('cos', div(add(angle, mul(num(k), PI)), num(3)))))));
        Object.assign(data, { h, ratio });
    }
    const polynomial = poly.toNode('x');
    const roots = [];
    for (const node of nodes) {
        const approx = approximation(poly, data, roots.length, approxOf(node));
        if (!Number.isFinite(approx) || radicalSign(substitute(polynomial, { x: node })) !== 0) return null;
        if (roots.length && radicalSign(add(node, neg(roots.at(-1).node))) !== 1) return null;
        roots.push({ node, approx, mult: 1, minPoly: poly });
    }
    return { data, roots };
}

export function cubicSteps({ data, roots }, v) {
    const { s, p, q, R, D, ratio, h, terms } = data;
    const name = v === 't' ? 'r' : 't';
    const reduced = new Poly([q, p, Q.ZERO, Q.ONE]).toNode(name);
    const steps = [
        step({
            rule: 'cubic-reduce',
            title: tell('reduce'),
            text: tell('shift', { v, t: name }),
            data: { s, p, q },
            tex: lines((l) => [
                v + '=' + tex(simpOr(add(sym(name), num(s))), l) + ',\\quad s=' + tex(num(s), l),
                tex(reduced, l) + '=0',
                'p=' + tex(num(p), l) + ',\\quad q=' + tex(num(q), l),
            ]),
        }),
        step({
            rule: 'cubic-discriminant',
            title: tell('discriminant'),
            text: tell(R.isPos() ? 'one' : 'three'),
            data: { D, R },
            tex: lines((l) => [
                'D=-4p^3-27q^2=' + tex(num(D), l) + (D.isPos() ? '>0' : '<0'),
                'R=\\left(\\frac{q}{2}\\right)^2+\\left(\\frac{p}{3}\\right)^3=' + tex(num(R), l),
            ]),
        }),
    ];
    if (R.isPos()) {
        const [u, w] = ['u', 'w', 'z'].filter((n) => n !== v);
        steps.push(
            step({
                rule: 'cubic-cardano',
                title: tell('cardano'),
                text: tell('cancel', { t: name, u, w }),
                tex: lines((l) => [
                    name + '=' + u + '+' + w + ',\\quad ' + u + w + '=-p/3',
                    u + '^3+' + w + '^3=-q,\\quad ' + u + '^3' + w + '^3=(-p/3)^3',
                    u + '=\\sqrt[3]{-q/2+\\sqrt R}=' + tex(terms[0], l),
                    w + '=\\sqrt[3]{-q/2-\\sqrt R}=' + tex(terms[1], l),
                ]),
            }),
        );
    } else {
        steps.push(
            step({
                rule: 'cubic-cosine',
                title: tell('cosine'),
                text: tell('identity'),
                tex: lines((l) => [
                    'h=\\sqrt{-p/3}=' + tex(h, l) + ',\\quad ' + name + '=2h\\cos\\varphi',
                    '2h^3(4\\cos^3\\varphi-3\\cos\\varphi)=-q',
                    'k=\\cos(3\\varphi)=\\frac{-q}{2h^3}=' + tex(ratio, l),
                ]),
            }),
        );
        steps.push(
            step({
                rule: 'cubic-phases',
                title: tell('phases'),
                text: tell('all'),
                tex: lines((l) => [
                    '\\theta=\\frac{1}{3}\\arccos\\left(' + tex(ratio, l) + '\\right)',
                    '\\varphi\\in\\{\\theta+2\\pi/3,\\ \\theta-2\\pi/3,\\ \\theta\\}',
                ]),
            }),
        );
    }
    steps.push(
        step({
            rule: 'cubic-restore',
            title: tell('restore', { v }),
            text: tell('return', { v, t: name }),
            tex: lines((l) => roots.map(({ node }, i) => v + (roots.length === 1 ? '' : '_{' + (i + 1) + '}') + '=' + tex(node, l))),
        }),
    );
    return steps;
}
