// calculus/study/fractions — rational charts shared by changes of variable and the chain rule.
import { div, num } from '../../core/ast.js';
import { Poly } from '../../core/poly.js';
import { IntervalSet, graphDomain, polynomialSigns, ratParts } from '../../solve/index.js';
import { simp, N0 } from '../display.js';

const one = new Poly([1]),
    all = IntervalSet.all;
const reduced = (N, L = one) => {
    const g = N.gcd(L);
    return { N: N.divmod(g).q, L: L.divmod(g).q };
};
const derive = ({ N, L }) => reduced(N.derivative().mul(L).sub(N.mul(L.derivative())), L.mul(L));
const asNode = ({ N, L }, v) => simp(div(N.toNode(v), L.toNode(v)));
const scale = ({ N, L }, k) => ({ N: N.scale(k), L });
const ratio = (a, b) => reduced(a.N.mul(b.L), a.L.mul(b.N));
const weightedDerivative = ({ N, L }, P) => reduced(N.derivative().mul(L).sub(N.mul(L.derivative())).add(N.mul(L).mul(P)), L.mul(L));

// Original domain must agree with the reduced fraction. In particular,
// don't erase a hole by converting a composite expression into P/Q.
function rational(expr, v, required = all(), keepHoles = false) {
    const raw = ratParts(expr, v);
    if (!raw || raw.N.degree > 12 || raw.L.degree > 12) return null;
    const r = reduced(raw.N, raw.L),
        poles = polynomialSigns(r.L)?.zero;
    const guard = graphDomain(expr, v);
    if (!poles || !guard) return null;
    const domain = guard.intersect(required),
        holes = required.minus(poles).minus(domain);
    if (!domain.intersect(poles).isEmpty() || !holes.isFinite() || (!keepHoles && !holes.isEmpty())) return null;
    return { ...r, domain, holes };
}

function signs(r, domain, orientation = 1) {
    const a = polynomialSigns(r.N),
        b = polynomialSigns(r.L);
    if (!a || !b) return null;
    const zero = a.zero.intersect(domain);
    const negative = a.positive.minus(b.positive).union(b.positive.minus(a.positive)).intersect(domain).minus(zero);
    const positive = domain.minus(zero).minus(negative);
    return orientation > 0 ? { positive, negative, zero } : { negative: positive, positive: negative, zero };
}

function tail({ N, L }) {
    return N.degree > L.degree ? null : N.degree === L.degree ? num(N.lead.div(L.lead)) : N0;
}

const sum = (a, b) => reduced(a.N.mul(b.L).add(b.N.mul(a.L)), a.L.mul(b.L));
const times = (a, b) => reduced(a.N.mul(b.N), a.L.mul(b.L));
export { one, reduced, derive, asNode, scale, ratio, weightedDerivative, rational, signs, tail, sum, times };
