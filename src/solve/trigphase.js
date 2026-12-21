// solve/trigphase — a sin(u) + b cos(u) = R sin(u + φ), including the quadrant of φ.
import { add, div, fn, freeVars, mul, neg, nodeSize, nodeSome, num, pow, rel } from '../core/ast.js';
import { Q } from '../core/rational.js';
import { step } from '../core/steps.js';
import { eachLanguage, msg } from '../i18n/index.js';
import { N0, N1, simpOr, tex, texB } from './common.js';
import { phaseOf, piNode, shiftedAngle } from './periods.js';
import { radicalSign } from './surd.js';
import { phaseCoordinates, trigSignChart } from './trigexact.js';
import { minusTurn } from './turns.js';

const square = (a) => pow(a, num(2));
const unsupported = Symbol();

// Read the original, unsimplified expression. Only constants with a proved
// real value may scale a term. In particular a cancelled divisor in x
// must never silently become part of a coefficient.
export function harmonicForm(node, v) {
    if (node?.type !== 'rel' || nodeSize(node) > 200) return null;
    let u,
        base,
        count = 0;
    const sine = [],
        cosine = [],
        constant = [];
    function read(n, scale) {
        if (!freeVars(n).length) {
            if (radicalSign(n) === null) throw unsupported;
            constant.push(mul(scale, n));
            return;
        }
        if (n.type === 'neg') return read(n.arg, neg(scale));
        if (n.type === 'add') return n.args.forEach((term) => read(term, scale));
        if (n.type === 'div') {
            if (!radicalSign(n.den)) throw unsupported;
            return read(n.num, div(scale, n.den));
        }
        if (n.type === 'mul') {
            const terms = n.args.filter((term) => freeVars(term).length);
            if (terms.length !== 1) throw unsupported;
            const coefficient = mul(n.args.filter((term) => term !== terms[0]));
            if (radicalSign(coefficient) === null) throw unsupported;
            return read(terms[0], mul(scale, coefficient));
        }
        if (n.type !== 'fn' || !['cos', 'sin'].includes(n.name) || ++count > 24) throw unsupported;
        const arg = shiftedAngle(n.args[0], v);
        if (!arg) throw unsupported;
        base ??= arg;
        u ??= n.args[0];
        if (!arg.k.abs().eq(base.k.abs())) throw unsupported;
        const sign = arg.k.eq(base.k) ? 1 : -1;
        const delta = minusTurn(arg.s, base.s.mul(sign));
        const coordinates = phaseCoordinates(delta);
        if (!coordinates) throw unsupported;
        const { s, c } = coordinates;
        sine.push(mul(scale, num(sign), n.name === 'sin' ? c : neg(s)));
        cosine.push(mul(scale, n.name === 'sin' ? s : c));
    }
    try {
        read(node.lhs, N1);
        read(node.rhs, num(-1));
        if (count < 2) return null;
        const a = simpOr(add(sine)),
            b = simpOr(add(cosine)),
            c = simpOr(neg(add(constant)));
        const sa = radicalSign(a),
            sb = radicalSign(b);
        if (sa === null || sb === null || radicalSign(c) === null) return null;
        return { a, b, c, sa, sb, u, base };
    } catch (error) {
        if (error === unsupported) return null;
        throw error;
    }
}

export const amplitude = (a, b) => simpOr(fn('sqrt', add(square(a), square(b))));

// Offer a coefficient check only when a student has actually tried a shift.
// The equation/inequality checker still supplies both exact counterexamples.
export function phaseFeedback(before, after, v, witnesses) {
    if (after?.type !== 'rel') return null;
    const form = harmonicForm(before, v);
    if (!form?.sa || !form.sb) return null;
    const shifted = nodeSome(after, (n) => {
        if (n.type !== 'fn' || !['sin', 'cos'].includes(n.name)) return false;
        const arg = shiftedAngle(n.args[0], v);
        return arg && arg.k.eq(form.base.k) && !minusTurn(arg.s, form.base.s).isZero();
    });
    if (!shifted) return null;
    return msg('solve.trigIneq.changedPhase', { ...witnesses, a: texB(form.a), b: texB(form.b), u: texB(form.u) });
}

export function auxiliaryAngle(a, b, u, c, signB) {
    const radius = amplitude(a, b);
    const cosine = simpOr(div(a, radius)),
        sine = simpOr(div(b, radius));
    // acos fixes the cosine sign. The sign of b chooses the half-plane.
    const angle = fn('acos', cosine);
    const phi = simpOr(signB < 0 ? neg(angle) : angle);
    const shifted = simpOr(add(u, phi));
    const value = simpOr(div(c, radius));
    return { a, b, u, radius, cosine, sine, phi, shifted, value };
}

export function auxiliarySteps({ a, b, u, radius, cosine, sine, phi, shifted }) {
    const source = simpOr(add(mul(a, fn('sin', u)), mul(b, fn('cos', u))));
    return [
        step({
            title: msg('solve.trigIneq.amplitude'),
            rule: 'trig-amplitude',
            tex: eachLanguage((l) => 'R = \\sqrt{' + tex(add(square(a), square(b)), l) + '} = ' + tex(radius, l)),
            text: msg('solve.trigIneq.amplitudeText'),
        }),
        step({
            title: msg('solve.trigIneq.choosePhase'),
            rule: 'trig-phase',
            tex: eachLanguage((l) => '\\cos\\varphi = ' + tex(cosine, l) + ',\\quad \\sin\\varphi = ' + tex(sine, l) + ',\\quad \\varphi = ' + tex(phi, l)),
            text: msg('solve.trigIneq.phaseSigns'),
        }),
        step({
            title: msg('solve.trig.auxiliary_angle_method'),
            rule: 'auxiliary-angle',
            tex: rel('=', source, mul(radius, fn('sin', shifted))),
            text: msg('solve.trig.with_here', { R: texB(radius), phi: texB(phi) }),
        }),
    ];
}

// Fall back to the ordinary unit-circle chart after the exact rotation.
// A constant result also covers identities written with different shifts.
export function harmonicChart(node, v) {
    const form = harmonicForm(node, v);
    if (!form) return null;
    const { a, b, c, sa, sb, u, base } = form;
    if (!sa && !sb) {
        const sign = -radicalSign(c);
        return { fixed: rel(node.op, N0, c), arg: base, period: Q.TWO, cuts: [{ q: Q.ZERO, at: sign, after: sign }] };
    }
    if (!sa || !sb) return trigSignChart(rel(node.op, mul(sa ? a : b, fn(sa ? 'sin' : 'cos', u)), c), v);
    const phase = auxiliaryAngle(a, b, u, c, sb);
    const shift = phaseOf(phase.phi);
    if (!shift) return null;
    const atom = fn('sin', add(u, piNode(shift)));
    const chart = trigSignChart(rel(node.op, atom, phase.value), v);
    return chart && { ...chart, phase };
}
