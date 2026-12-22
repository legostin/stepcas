// calculus/limit/claims — distinguish identities on a punctured neighbourhood,
// asymptotic equivalents, equal limits and differentiation of a quotient.
import { add, div, neg, nodeSome, nodeSize } from '../../core/ast.js';
import { expand } from '../../core/expand.js';
import { combineFractions } from '../../core/fractions.js';
import { exactZero, ratParts } from '../../solve/index.js';
import { quickDerivative } from '../derivative/index.js';
import { N0, N1 } from '../display.js';
import { expansion, exactSign } from './expansion.js';
import { infinite, localLimit, localSide, sameValue } from './local.js';

export function issue(code = 'unknown', kind = 'unsupported') {
    throw { limitCode: code, kind };
}
export const wrong = (code) => issue(code, 'incorrect');
export const invalid = (code = 'notation') => issue(code, 'invalid');
const zero = (v) => sameValue(v, N0) === true;
const check = (ok, code) => {
    if (ok === false) wrong(code);
    if (!ok) issue();
};
export function expect(f, v, P) {
    const r = localLimit(f, v, P);
    if (!r) issue();
    if (r.outside) issue('absent');
    return r;
}
function sideValue(f, s, side) {
    const r = localSide(f, s.v, { ...s.P, side });
    if (!r) issue();
    if (r.outside) wrong('lostSide');
    return r.value;
}
export function evaluateAnswer(value, s) {
    const want = s.result.value;
    if (value === 'dne' || want === 'dne') {
        if (value !== want)
            wrong(want === 'dne' ? (Object.values(s.result.paths).some((path) => path.value === 'dne') ? 'oscillation' : 'differentSides') : 'exists');
        return 'dne';
    }
    if (infinite(want) && infinite(value) && want !== value) wrong('sign');
    check(sameValue(value, want), s.sub ? 'sideError' : 'answerError');
    return s.sub ? 'sideOK' : 'answer';
}
export function rewrite(g, s) {
    const next = localLimit(g, s.v, s.P);
    if (!next) issue();
    for (const [side, r] of Object.entries(s.result.paths)) {
        if (!next.paths[side]) wrong('lostSide');
        if (r.value === 'dne') issue('oscillation');
        check(sameValue(next.paths[side].value, r.value), 'rewriteError');
    }
    check(sameValue(next.value, s.result.value), 'rewriteError');
}
export function equivalent(f, g, s) {
    for (const side of Object.keys(s.result.paths)) {
        const a = sideValue(f, s, side),
            b = sideValue(g, s, side);
        if (a === 'dne' || b === 'dne') issue();
        const ratio = localSide(div(f, g), s.v, { ...s.P, side });
        if (ratio?.outside) wrong('equivalentError');
        if (!ratio) issue();
        check(sameValue(ratio.value, N1), 'equivalentError');
    }
}

export function identity(f, g, s, code = 'identityError') {
    const diff = add(f, neg(g));
    const sides = Object.keys(s.result.paths);
    for (const side of sides) {
        const a = sideValue(f, s, side),
            b = sideValue(g, s, side);
        if (sameValue(a, b) === false) wrong(code);
    }
    if (exactZero(diff) === true) return;
    const parts = ratParts(diff, s.v);
    if (parts) return check(parts.N.isZero(), code);
    if (nodeSize(diff) < 90 && exactZero(combineFractions(expand(diff))) === true) return;
    for (const side of sides) {
        const d = expansion(diff, s.v, { ...s.P, side }, true);
        if (d?.c && exactSign(d.c)) wrong(code);
        if (!d || d.cut !== Infinity || d.c) issue();
    }
}

function sideForm(f, s, side) {
    const at = (n) => sideValue(n, s, side);
    if (f.type === 'div') {
        const a = at(f.num),
            b = at(f.den);
        if (zero(a) && zero(b)) return '0/0';
        if (infinite(a) && infinite(b)) return 'inf/inf';
    }
    if (f.type === 'pow') {
        const a = at(f.base),
            b = at(f.exp);
        if (sameValue(a, N1) === true && infinite(b)) return '1^inf';
        if (zero(a) && zero(b)) return '0^0';
        if (infinite(a) && zero(b)) return 'inf^0';
    }
    if (f.type === 'add' || f.type === 'mul') {
        const vals = f.args.map(at);
        if (f.type === 'add' && vals.includes('inf') && vals.includes('-inf')) return 'inf-inf';
        if (f.type === 'mul' && vals.some(zero) && vals.some(infinite)) return '0*inf';
    }
    return null;
}
export function formOf(s) {
    const forms = Object.keys(s.result.paths).map((side) => sideForm(s.current, s, side));
    return forms.every((f) => f === forms[0]) ? forms[0] : null;
}
export function hopital(next, s) {
    const f = s.current;
    if (f.type !== 'div' || !['0/0', 'inf/inf'].includes(formOf(s))) wrong('hopitalForm');
    if (next.type !== 'div') invalid('quotient');
    if (nodeSome(f, (n) => n.type === 'fn' && ['abs', 'floor', 'ceil', 'sign'].includes(n.name))) issue();
    const numerator = quickDerivative(f.num, s.v),
        denominator = quickDerivative(f.den, s.v);
    identity(numerator, next.num, s, 'numerator');
    identity(denominator, next.den, s, 'denominator');
    for (const side of Object.keys(s.result.paths)) {
        const slope = expansion(denominator, s.v, { ...s.P, side });
        if (!slope?.c || !exactSign(slope.c)) issue();
        if (sideValue(next, s, side) === 'dne') wrong('hopitalLimit');
    }
    rewrite(next, s);
}
