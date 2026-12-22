// calculus/integral/notation — read integral signs, function values and linear combinations of integrals.
import { add, div, freeVars, mul, neg, nodeSize, nodeSome, num, substitute, sym } from '../../core/ast.js';
import { parse } from '../../core/parse.js';
import { toTex } from '../../core/print.js';
import { checkExpr, simp } from '../display.js';
import { formulaDomain } from '../derivative/index.js';
import { at, differential, invalid, issue, wrong } from './claims.js';
import { iTex } from './common.js';

export const show = (expr) => (l) => toTex(expr, { lang: l });
export const startsIntegral = (s) => /^(?:∫|(?:int|integral)\s*\()/i.test(s);
const variable = /^[a-df-hj-z]$/;
const atom = (name) => ' J_' + name + ' ';

export function parsed(s, lang) {
    if (s.length > 4096) issue('complex');
    const n = parse(s, { lang });
    checkExpr(n);
    if (nodeSize(n) > 600) issue('complex');
    return n;
}

export function bound(s, lang) {
    if (/^\+?(?:inf|∞)$/i.test(s.trim())) return sym('inf');
    if (/^[-−](?:inf|∞)$/i.test(s.trim())) return neg(sym('inf'));
    return constant(s, lang);
}

export function constant(s, lang) {
    const n = parsed(s, lang);
    if (freeVars(n).length) invalid();
    if (!formulaDomain(n, 'x')?.isAll()) issue('bounds');
    return n;
}

function close(s, open) {
    let depth = 1;
    for (let i = open + 1; i < s.length; i++) {
        if (s[i] === '(') depth++;
        if (s[i] === ')' && !--depth) return i;
    }
    invalid();
}

function fields(s) {
    const result = [];
    let depth = 0,
        start = 0;
    for (let i = 0; i < s.length; i++) {
        if (s[i] === '(' || s[i] === '[') depth++;
        if (s[i] === ')' || s[i] === ']') depth--;
        if (!depth && /[,;]/.test(s[i])) {
            result.push(s.slice(start, i).trim());
            start = i + 1;
        }
    }
    result.push(s.slice(start).trim());
    if (depth || result.some((x) => !x)) invalid();
    return result;
}

// The function notation is unambiguous inside a sum. The integral sign
// consumes everything up to its differential, including an unbracketed sum.
export function integral(s, lang) {
    let q, v, lo, hi, length;
    if (s.startsWith('∫')) {
        const m = /^∫\s*(?:\[([^\]]+)\])?\s*(.*?)\s*d([a-z])\b/.exec(s);
        if (!m) invalid();
        [, , q, v] = m;
        q = q.trim().replace(/\*$/, '') || '1';
        if (m[1]) {
            const ends = fields(m[1]);
            if (ends.length !== 2) invalid();
            [lo, hi] = ends;
        }
        length = m[0].length;
    } else {
        const p = s.indexOf('('),
            end = close(s, p);
        const args = fields(s.slice(p + 1, end));
        if (![1, 2, 4].includes(args.length)) invalid();
        [q, v = 'x', lo, hi] = args;
        length = end + 1;
    }
    if (!variable.test(v)) invalid();
    const a = lo ? bound(lo, lang) : null,
        b = hi ? bound(hi, lang) : null;
    const f = parsed(q, lang);
    const label = (l) => (a ? '\\int_{' + show(a)(l) + '}^{' + show(b)(l) + '}\\left(' + show(f)(l) + '\\right)\\,d' + v : iTex(f, v, l));
    return { q, v, lo, hi, f, a, b, length, label };
}

// Only constants may multiply an unevaluated integral or the arbitrary
// constant C. Keep both separate from the ordinary expression until graded.
function linear(n, atoms) {
    if (n.type === 'sym' && atoms.has(n.name)) return { base: num(0), terms: [{ ...atoms.get(n.name), factor: num(1) }] };
    if (!nodeSome(n, (t) => t.type === 'sym' && atoms.has(t.name))) return { base: n, terms: [] };
    if (n.type === 'add') {
        const children = n.args.map((t) => linear(t, atoms));
        return { base: add(children.map((x) => x.base)), terms: children.flatMap((x) => x.terms) };
    }
    if (!['neg', 'mul', 'div'].includes(n.type)) issue('linear');
    const args = n.type === 'neg' ? [num(-1), n.arg] : n.type === 'mul' ? n.args : [n.num, div(num(1), n.den)];
    if (n.type === 'div' && freeVars(n.den).some((k) => atoms.has(k))) issue('linear');
    const parts = args.map((t) => linear(t, atoms));
    const indices = parts.flatMap((p, i) => (p.terms.length ? [i] : []));
    if (indices.length !== 1) issue('linear');
    const j = indices[0];
    const coefficient = mul(parts.filter((p, i) => i !== j).map((p) => p.base));
    if (freeVars(coefficient).length) wrong(parts[j].terms.some((t) => t.C) ? 'variableC' : 'variableFactor');
    if (!formulaDomain(coefficient, 'x')?.isAll()) issue('domain');
    return { base: mul(coefficient, parts[j].base), terms: parts[j].terms.map((t) => ({ ...t, factor: mul(coefficient, t.factor) })) };
}

function resolve(n, state, except) {
    const substitutions = Object.fromEntries([...state.names].filter(([k]) => k !== except));
    const expr = substitute(n, substitutions);
    if (nodeSize(expr) > 1200) issue('complex');
    if (freeVars(expr).some((x) => x !== state.v && x !== except)) issue('undefinedName', 'invalid');
    return expr;
}

export function read(s, state) {
    const { lang, v, names } = state;
    if (!s.trim() || /J[_₀-₉]/.test(s)) invalid();
    const atoms = new Map([['C', { C: true }]]),
        labels = [],
        values = {};
    function slot(label, expr, term) {
        if (labels.length >= 24) issue('complex');
        const i = labels.push(label) - 1;
        if (term) atoms.set('J_' + i, term);
        else values['J_' + i] = expr;
        return atom(i);
    }
    let usesFamily = false;
    let text = '',
        index = 0;
    const token = /∫|(?:int|integral)\s*\(|(?<![a-zA-Z])([a-zF])\s*\(/g;
    for (let m; (m = token.exec(s));) {
        if (m[1] && m[1] !== 'F' && !names.has(m[1])) continue;
        text += s.slice(index, m.index);
        if (m[1]) {
            const name = m[1],
                expr = name === 'F' ? state.F : names.get(name);
            if (!expr) issue('undefinedName', 'invalid');
            const end = close(s, token.lastIndex - 1),
                arg = s.slice(token.lastIndex, end).trim();
            const x = arg === v ? null : constant(arg, lang);
            let value = x ? at(expr, v, x) : expr;
            if (name === 'F' && state.factor) {
                // Keep the same C in every call so it cancels in F(b) - F(a).
                usesFamily = true;
                value = add(value, mul(state.factor, sym('C')));
            }
            text += slot((l) => name + '(' + (x ? show(x)(l) : v) + ')', value);
            index = end + 1;
        } else {
            const term = integral(s.slice(m.index), lang);
            // A transformed integral must use its new variable consistently.
            if (term.v !== v && freeVars(term.f).some((x) => x !== term.v && !(state.dv && term.v === 'u' && x === 'v' && names.has('v'))))
                issue('mixed', 'invalid');
            term.f = resolve(term.f, state, term.v);
            text += slot(term.label, null, term);
            index = m.index + term.length;
        }
        token.lastIndex = index;
    }
    text += s.slice(index);
    const written = parsed(text, lang);
    const label = (l) => show(written)(l).replace(/J_\{(\d+)\}/g, (_, i) => labels[i](l));
    const pending = freeVars(written).some((x) => names.has(x));
    const { base, terms } = linear(substitute(written, values), atoms);
    const expr = resolve(base, state);
    const constants = terms.filter((t) => t.C);
    let factor = null;
    if (constants.length) {
        const coef = simp(add(constants.map((t) => t.factor)));
        if (coef.type !== 'num') issue('linear');
        if (!coef.value.isZero()) factor = coef;
        else if (!state.a && !usesFamily) wrong('cancelledC');
    }
    return { label, expr, terms: terms.filter((t) => !t.C), factor, arbitrary: !!factor, pending };
}

export function coefficient(s, state) {
    const m = /^(.*?)\s*d([a-z])$/.exec(s);
    if (!m) invalid();
    const input = m[1].trim().replace(/\*$/, '');
    const result = read(input || '1', state);
    if (result.arbitrary || result.terms.length) invalid();
    const name = m[2];
    const x = name === state.v ? null : state.names.get(name);
    if (x === undefined) issue('undefinedName', 'invalid');
    const expr = x ? mul(result.expr, differential(x, state)) : result.expr;
    return { expr, label: (l) => (input ? result.label(l) : '') + '\\,d' + name };
}
