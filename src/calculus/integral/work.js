// calculus/integral/work — check each student claim against the original integral.
import { add, freeVars, mul, neg, num } from '../../core/ast.js';
import { eachLanguage, msg, wordsPattern } from '../../i18n/index.js';
import { exactZero } from '../../solve/index.js';
import { formulaDomain } from '../derivative/index.js';
import {
    at,
    covers,
    definiteValue,
    difference,
    differential,
    endpoint,
    infinity,
    invalid,
    issue,
    match,
    prepare,
    pullback,
    sameConstant,
    verifyPrimitive,
    wrong,
} from './claims.js';
import { bound, coefficient, constant, parsed as readBare, integral, read, show, startsIntegral } from './notation.js';

const tell = (key) => msg(`calculus.integral.work.${key}`);
const verdict = (code, kind = 'correct', detail) => ({ kind, code: 'int-' + code, feedback: tell(code), ...detail });

function fail(e) {
    if (e.integralCode) return verdict(e.integralCode, e.kind, e.detail);
    if (e.msg && ['syntax', 'brackets', 'empty', 'no-arg', 'arity', 'unknown-fn', 'not-expr'].includes(e.code))
        return { kind: 'invalid', code: e.code, feedback: e.msg };
    return verdict('unknown', 'unsupported');
}

function start(item, text, opts, state) {
    if (item.header || item.section) invalid();
    const task = integral(text, opts.lang);
    if (task.length !== text.length) invalid();
    const { q, v, lo, hi, f, a, b } = task;
    if (opts.v && opts.v !== v) issue('variable', 'invalid');
    Object.assign(state, prepare(f, v, a, b));
    return { line: item.line, node: f, integration: { q, v, lo, hi }, formula: eachLanguage(task.label), explanation: tell(a ? 'definite' : 'task') };
}

function hint(s) {
    if (s.diverges) return tell(s.diverges === 'tail' ? 'checkTail' : 'checkPole');
    if (s.improper && s.F) return tell('limits');
    if (s.back) return tell('restore');
    if (s.needC) return tell('constant');
    if (s.a && s.F) return tell('subtract');
    if (s.dv && !s.names.has('v')) return tell('findV');
    if (s.dv && s.names.has('u')) return tell('parts');
    if (s.names.size && !s.changed) return tell('replace');
    if (s.changed) return tell('inner');
    if (s.a) return tell('findF');
    if (s.f.type === 'add') return tell('sum');
    if (s.f.type === 'div') return tell('quotient');
    if (s.f.type === 'mul') return tell('product');
    return tell('table');
}

function target(lhs, state) {
    if (!lhs) return state.previous ?? { type: 'answer', label: () => 'I' };
    const lim = /^lim\(\s*F\(([a-z])\)\s*[,;]\s*([a-z])\s*[,;]\s*(.+)\)$/.exec(lhs);
    if (lim) {
        if (!state.a || !state.F || lim[1] !== state.v || lim[2] !== state.v) invalid();
        const raw = lim[3].trim();
        const sign = /[+-]$/.test(raw) ? raw.slice(-1) : '';
        const x = bound(sign ? raw.slice(0, -1) : raw, state.lang);
        const point = [state.a, state.b].find((t) => (infinity(x) ? infinity(x) === infinity(t) : !infinity(t) && exactZero(add(x, neg(t))) === true));
        if (!point) issue('bounds', 'invalid');
        const side = (point === state.a) !== state.reverse ? '+' : '-';
        if (sign && sign !== side) wrong('side');
        return {
            type: 'limit',
            x: point,
            label: (l) => '\\lim_{' + state.v + '\\to ' + show(point)(l) + (infinity(point) ? '' : '^{' + side + '}') + '} F(' + state.v + ')',
        };
    }
    if (lhs === 'I') return { type: 'answer', label: () => 'I' };
    if (startsIntegral(lhs)) {
        const t = integral(lhs, state.lang);
        if (t.length !== lhs.length) invalid();
        match(state.f, pullback(t, state), state.v, state.scope, 'rewrite');
        return { type: 'answer', label: t.label };
    }
    const differential = /^d([a-z])$/.exec(lhs);
    if (differential) return { type: 'differential', name: differential[1], label: () => lhs };
    const derivative = /^([a-zF])'(?:\(([a-z])\))?$/.exec(lhs) ?? /^d([a-zF])\s*\/\s*d([a-z])$/.exec(lhs);
    if (derivative) {
        if (derivative[2] && derivative[2] !== state.v) issue('variable', 'invalid');
        return { type: 'derivative', name: derivative[1], label: () => derivative[1] + "'" };
    }
    const m = /^([a-zF])(?:\((.+)\))?$/.exec(lhs);
    if (!m || [state.v, 'i', 'e'].includes(m[1])) invalid();
    const [, name, arg] = m;
    const x = arg && arg.trim() !== state.v ? constant(arg, state.lang) : null;
    const label = (l) => name + (arg ? '(' + (x ? show(x)(l) : state.v) + ')' : '');
    if (x) return { type: 'point', name, label, x };
    return { type: name === 'F' ? 'primitive' : 'define', name, label };
}

function helper(t, r, s) {
    const { type, name } = t,
        { v, scope, closed, names } = s;
    const { expr } = r;
    if (r.terms?.length) invalid();
    if (type === 'limit' || (name === 'F' && type === 'point')) {
        sameConstant(s.factor ?? num(0), r.factor ?? num(0), 'pointConstant');
    } else if (r.arbitrary) invalid();
    const known = name === 'F' ? s.F : names.get(name);
    if (type === 'limit') {
        sameConstant(endpoint(s.F, s, t.x), expr, 'limitError');
        return 'limit';
    }
    if (type === 'point') {
        if (!known) issue('undefinedName', 'invalid');
        sameConstant(at(known, v, t.x), expr, name === 'F' ? 'pointError' : 'boundError');
        return name === 'F' ? 'point' : 'bound';
    }
    if (type === 'define') {
        covers(closed, formulaDomain(expr, v));
        if (known) match(known, expr, v, scope, 'definitionError');
        if (name === 'v' && s.dv) match(s.dv, differential(expr, s), v, scope, 'vError');
        if (name === 'u' && s.dv) match(s.f, mul(expr, s.dv), v, scope, 'uvError');
        if (!known) names.set(name, expr);
        return name === 'v' && s.dv ? 'vOK' : 'defined';
    }
    if (name === 'v' && v !== 'v' && (s.dv || !known || type === 'differential')) {
        covers(closed, formulaDomain(expr, v));
        if (names.has('u')) match(s.f, mul(names.get('u'), expr), v, scope, 'uvError');
        if (s.dv) match(s.dv, expr, v, scope, 'definitionError');
        if (known) match(expr, differential(known, s), v, scope, 'vError');
        s.dv = expr;
        return 'dvOK';
    }
    if (!known && name !== 'F') issue('undefinedName', 'invalid');
    const expected = name === 'F' ? s.f : differential(known, s);
    match(expected, expr, v, scope, 'differentialError');
    return name === 'F' ? 'checked' : 'differential';
}

function checkTerms(r, s) {
    const { v, scope } = s;
    covers(s.closed, formulaDomain(r.expr, v));
    s.transformed = null;
    if (s.a && r.terms.length > 1) {
        // Splitting the interval is legitimate if the oriented pieces
        // have the claimed total. Verify each by an exact primitive.
        let total = r.expr;
        for (const t of r.terms) {
            if (t.v !== v || !t.a) issue('mixed');
            const part = prepare(t.f, v, t.a, t.b);
            total = add(total, mul(t.factor, definiteValue(part)));
        }
        sameConstant(definiteValue(s), total, 'splitError');
        return 'split';
    }
    const pulled = r.terms.map((t) => mul(t.factor, pullback(t, s)));
    if (s.a && exactZero(r.expr) !== true) {
        if (freeVars(r.expr).length) wrong('number');
        const [t] = r.terms;
        const part = prepare(t.f, t.v, t.a, t.b);
        sameConstant(definiteValue(s), add(r.expr, mul(t.factor, definiteValue(part))), 'splitError');
        return 'split';
    }
    const base = exactZero(r.expr) === true ? num(0) : differential(r.expr, s);
    const changed = r.terms.some((t) => t.v !== v);
    const parts = !!s.dv && s.names.has('u');
    match(s.f, add(base, ...pulled), v, scope, r.terms.some((t) => t.flipped) ? 'reversed' : parts ? 'partsError' : changed ? 'subError' : 'rewrite');
    if (s.a && changed && r.terms.length === 1) {
        const t = r.terms[0];
        const transformed = prepare(mul(t.factor, t.f), t.v, t.a, t.b);
        if (transformed.diverges) wrong(transformed.diverges);
        s.transformed = { ...transformed, lang: s.lang, names: new Map() };
    }
    s.changed = changed;
    return parts ? 'partsOK' : changed ? 'changed' : 'split';
}

function answer(r, s, primitive) {
    if (r.terms.length) {
        if (primitive) invalid();
        if (s.a && r.arbitrary) wrong('extraC');
        return checkTerms(r, s);
    }
    if (s.a && !primitive) {
        if (r.arbitrary) wrong('extraC');
        const value = definiteValue(s);
        if (freeVars(r.expr).length) wrong('number');
        if (exactZero(value) === false && exactZero(add(value, r.expr)) === true) wrong('reversed');
        sameConstant(value, r.expr);
        s.finished = true;
        return 'value';
    }
    if (s.equal) issue('domain');
    verifyPrimitive(r.expr, s);
    if (primitive) {
        if (s.F) {
            match(s.F, r.expr, s.v, s.scope, 'definitionError');
            sameConstant(s.factor ?? num(0), r.factor ?? num(0), 'pointConstant');
        } else {
            s.F = r.expr;
            s.factor = r.factor;
        }
    }
    if (s.diverges) return s.diverges === 'tail' ? 'checkTail' : 'checkPole';
    if (s.a) return s.improper ? 'limits' : 'foundF';
    s.back = r.pending;
    s.needC = !r.arbitrary;
    s.finished = !s.back && !s.needC;
    return s.back ? 'restore' : s.needC ? 'constant' : 'family';
}

function evaluateBounds(raw, state) {
    const m = /^\[(.+)\]_\{?([^{}^]+)\}?\^\{?([^{}]+)\}?$/.exec(raw);
    if (!m) return null;
    if (!state.a) wrong('boundCount');
    const a = constant(m[2], state.lang),
        b = constant(m[3], state.lang);
    const next = state.transformed;
    const current = next && freeVars(readBare(m[1], state.lang)).includes(next.v) ? next : state;
    const F = read(m[1], current);
    if (F.terms.length || F.arbitrary) invalid();
    if (current.improper) issue('improper');
    sameConstant(current.a, a, 'lower');
    sameConstant(current.b, b, 'upper');
    verifyPrimitive(F.expr, current);
    return {
        label: (l) => '\\left[' + F.label(l) + '\\right]_{' + show(a)(l) + '}^{' + show(b)(l) + '}',
        expr: difference(F.expr, current),
        terms: [],
        boundary: F.expr,
        inner: current !== state,
    };
}

function check(item, s, row) {
    if (item.header || item.section || item.children.length || typeof item.value !== 'string') invalid();
    const line = item.value
        .trim()
        .replace(/[′’]/g, "'")
        .replace(new RegExp('^(?:' + wordsPattern('let') + ')\\s+', 'i'), '');
    if (line.length > 4096) issue('complex');
    if (/^(?:I\s*=\s*)?(?:diverges|расходится)$/i.test(line)) {
        row.formula = eachLanguage((l) => 'I\\;' + msg('calculus.integral.definite.diverges').in(l));
        if (!s.a) invalid();
        if (!s.diverges && s.improper) definiteValue(s);
        if (!s.diverges) wrong('converges');
        s.finished = true;
        return verdict(s.diverges === 'tail' ? 'tailCorrect' : 'diverges');
    }

    const pieces = line.split('=').map((x) => x.trim());
    const lhs = pieces.length > 1 ? pieces.shift() : 'I';
    const t = target(lhs, s);
    if (s.diverges && t.type === 'answer') wrong(s.diverges);
    const labels = [t.label];
    let code;
    let prev = lhs ? null : s.lastPrimitive;
    for (const part of pieces) {
        if (!part) invalid();
        const r = t.type === 'differential' ? coefficient(part, s) : (evaluateBounds(part, s) ?? read(part, s));
        labels.push(r.label);
        row.formula = eachLanguage((l) => labels.map((label) => label(l)).join('='));
        row.node = r.expr;
        // A new expression for I supersedes the previous answer, even
        // when the new line still contains an unevaluated integral.
        if (t.type === 'answer') s.finished = false;
        if (!s.a && t.type === 'answer' && !r.terms.length) {
            if (prev?.arbitrary && !r.arbitrary) wrong('droppedC');
            if (prev && !prev.arbitrary && !r.arbitrary) match(prev.expr, r.expr, s.v, s.scope, 'definitionError');
            prev = r;
        } else prev = null;
        if (r.boundary) {
            if (t.type !== 'answer') invalid();
            if (!r.inner && !s.F) s.F = r.boundary;
            if (r.inner) s.value = r.expr;
            code = 'boundary';
        } else code = ['answer', 'primitive'].includes(t.type) ? answer(r, s, t.type === 'primitive') : helper(t, r, s);
    }
    s.lastPrimitive = prev;
    s.previous = t;
    return verdict(code);
}

export function integralWork(items, opts) {
    const raw = items[0]?.value;
    if (typeof raw !== 'string') return null;
    const text = raw.trim().replace(/^I\s*=\s*/, '');
    if (!startsIntegral(text)) return null;
    const state = { lang: opts.lang, names: new Map(), finished: false };
    let row;
    try {
        row = start(items[0], text, opts, state);
    } catch (e) {
        const result = fail(e);
        row = { line: items[0].line, ...result };
        return { entries: [{ row, result }], last: row, complete: false };
    }
    const entries = [{ row }];
    for (const item of items.slice(1)) {
        const from = row;
        row = { line: item.line };
        let result;
        // Commit bindings only when every equality on this line was checked.
        const draft = { ...state, names: new Map(state.names) };
        try {
            result = check(item, draft, row);
            Object.assign(state, draft);
        } catch (e) {
            result = fail(e);
        }
        entries.push({ row, from, result });
    }
    return { entries, last: row, v: state.v, complete: state.finished, hint: hint(state) };
}
