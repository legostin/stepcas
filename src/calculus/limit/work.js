// calculus/limit/work — text notation and independent one-sided calculations.
import { freeVars, nodeSize, nodeSome, num } from '../../core/ast.js';
import { parse } from '../../core/parse.js';
import { eachLanguage, msg, wordsPattern } from '../../i18n/index.js';
import { calcTex, checkExpr } from '../display.js';
import { limTex, lt, makePoint } from './common.js';
import { FORM_TEX } from './forms.js';
import { valueTex } from './limit.js';
import { sameValue } from './local.js';
import { expect, equivalent, evaluateAnswer, identity, formOf, hopital, invalid, issue, rewrite, wrong } from './claims.js';

const tell = (code) => msg(`calculus.limit.work.${code}`);
const verdict = (code, kind = 'correct') => ({ kind, code: 'lim-' + code, feedback: tell(code) });
function fail(e) {
    if (e.limitCode) return verdict(e.limitCode, e.kind);
    if (e.msg && ['syntax', 'brackets', 'empty', 'no-arg', 'arity', 'unknown-fn', 'not-expr'].includes(e.code))
        return { kind: 'invalid', code: e.code, feedback: e.msg };
    return verdict('unknown', 'unsupported');
}
function expression(text, s) {
    if (!text.trim() || text.length > 2048) invalid();
    const f = parse(text, { lang: s.lang });
    checkExpr(f);
    if (nodeSize(f) > 160) issue('complex');
    if (freeVars(f).some((x) => x !== s.v) || nodeSome(f, (n) => n.type === 'sym' && ['i', 'inf'].includes(n.name))) invalid('variable');
    return f;
}
function point(raw, s) {
    const x = raw.trim().replaceAll('−', '-').replaceAll('∞', 'inf').replaceAll('⁻', '-').replaceAll('⁺', '+');
    const sign = /[+-]$/.test(x) ? x.slice(-1) : '';
    const at = (sign ? x.slice(0, -1) : x).trim();
    const infinity = /^[+-]?inf$/i.test(at);
    if (infinity && sign) invalid('point');
    const a = infinity ? parse(at.toLowerCase()) : expression(at, { lang: s.lang });
    return { at, P: makePoint(a, sign === '-' ? 'left' : sign === '+' ? 'right' : 'both') };
}
const starts = /^(?:lim|limit)\s*(?:_\s*)?[({]/i;
function read(text, s) {
    if (text.length > 3072) issue('complex');
    const arrow = /^(?:lim|limit)\s*_?\s*[({]\s*([a-z])\s*(?:->|→)\s*([^})]+)[})]\s*(.+)$/i.exec(text);
    const call = /^(?:lim|limit)\s*\((.+)[,;]\s*([a-z])\s*[,;]\s*([^;,]+)\)$/i.exec(text);
    if (!arrow && !call) invalid();
    const [v, raw, body] = arrow ? arrow.slice(1) : [call[2], call[3], call[1]];
    if (!/^[a-df-hj-z]$/.test(v) || (s.v && v !== s.v)) invalid('variable');
    const { at, P } = point(raw, s);
    const q = body.trim(),
        f = expression(q, { lang: s.lang, v });
    const side = P.a ? P.side : 'both';
    return { v, P, f, at, q, side };
}
function validatePoint(P, s) {
    if (P.a && s.P.a) {
        const same = sameValue(P.a, s.P.a);
        if (same === null) issue();
        if (!same) wrong('point');
    } else if (P.x !== s.P.x) wrong('point');
}
const show = (f, s) => (l) => limTex(s.P, s.v, l) + ' ' + lt(f, l);
const left = new RegExp('^(?:' + wordsPattern('fromLeft') + '|L[-⁻])$', 'i');
const right = new RegExp('^(?:' + wordsPattern('fromRight') + '|L[+⁺])$', 'i');
const missingLimit = new RegExp('^(?:' + wordsPattern('noLimit') + ')$', 'i');
const formName = new RegExp('^(?:' + wordsPattern('limitForm') + ')\\s*[:=]?\\s*(.+)$', 'i');
const rule = new RegExp('^(?:' + wordsPattern('hopital') + ')\\s*\\((.+)\\)$', 'i');
const sideName = (t) => (left.test(t) ? 'left' : right.test(t) ? 'right' : null);
function sideState(s, side) {
    if (!s.P.a || side === 'both' || (s.P.side !== 'both' && s.P.side !== side)) wrong('direction');
    if (!s.result.paths[side]) wrong('absent');
    const P = { ...s.P, side };
    return { ...s, P, sub: true, current: s.f, result: expect(s.f, s.v, P), finished: false };
}
function form(text) {
    const m = formName.exec(text);
    const key = (m ? m[1] : text)
        .replace(/^\[(.*)\]$/, '$1')
        .replace(/\s/g, '')
        .replaceAll('∞', 'inf')
        .replace(/[·×]/g, '*')
        .replaceAll('−', '-')
        .toLowerCase();
    if (Object.hasOwn(FORM_TEX, key)) return key;
    if (m) invalid();
    return null;
}
function number(text, s) {
    if (/^\+?(?:inf|∞)$/i.test(text)) return 'inf';
    if (/^[-−](?:inf|∞)$/i.test(text)) return '-inf';
    if (missingLimit.test(text)) return 'dne';
    const n = expression(text, s);
    if (freeVars(n).length) return null;
    expect(n, s.v, makePoint(num(0), 'right'));
    return n;
}
function stepLine(text, s, row) {
    if (text.length > 4096) issue('complex');
    const shape = form(text.replace(/^(?:L\s*)?=\s*(?=\[)/, ''));
    if (shape) {
        row.formula = '\\left[' + FORM_TEX[shape] + '\\right]';
        if (shape !== formOf(s)) wrong('formError');
        return 'form';
    }
    const eq = text.split(/[~∼]/);
    if (eq.length > 1) {
        if (eq.length !== 2) invalid();
        const f = expression(eq[0], s),
            g = expression(eq[1], s);
        row.formula = eachLanguage((l) => calcTex(f, l) + '\\sim ' + calcTex(g, l));
        equivalent(f, g, s);
        return 'equivalent';
    }
    const parts = text.split('=').map((x) => x.trim());
    const prefix = parts.length > 1 ? parts[0] : '';
    const branch = sideName(prefix);
    let ctx = s;
    const labels = [];
    if (branch) {
        ctx = sideState(s, branch);
        labels.push(show(ctx.f, ctx));
        parts.shift();
    } else if (prefix === 'L' || (parts.length > 1 && !prefix)) {
        parts.shift();
        labels.push(() => 'L');
    } else if (starts.test(prefix)) {
        const t = read(prefix, s);
        validatePoint(t.P, s);
        if (t.P.side !== s.P.side) ctx = sideState(s, t.P.side);
    }
    let last = null,
        code;
    for (const part of parts) {
        if (!part) invalid();
        const push = (label, node) => {
            labels.push(label);
            row.formula = eachLanguage((l) => labels.map((x) => x(l)).join('='));
            row.node = node;
        };
        if (starts.test(part)) {
            if (last) wrong('identityError');
            const t = read(part, ctx);
            push(show(t.f, t), t.f);
            validatePoint(t.P, ctx);
            if (t.P.side !== ctx.P.side) {
                if (t.P.side !== ctx.result.domainSide) wrong('direction');
                ctx = sideState(ctx, t.P.side);
            }
            rewrite(t.f, ctx);
            ctx.current = t.f;
            ctx.finished = false;
            last = null;
            code = 'rewrite';
            continue;
        }
        const h = rule.exec(part);
        if (h) {
            if (last) wrong('identityError');
            const next = expression(h[1], ctx);
            push(show(next, ctx), next);
            hopital(next, ctx);
            ctx.current = next;
            ctx.finished = false;
            last = null;
            code = 'hopital';
            continue;
        }
        if (form(part)) wrong('indeterminate');
        const value = number(part, ctx);
        if (value !== null) {
            push((l) => valueTex(value, l), typeof value === 'object' ? value : undefined);
            if (last) {
                if (typeof value === 'string') wrong('identityError');
                identity(last, value, ctx);
            }
            code = evaluateAnswer(value, ctx);
            ctx.finished = true;
            last = null;
        } else {
            const f = expression(part, ctx);
            push((l) => calcTex(f, l), f);
            // A bare expression is a claimed algebraic rewrite. An
            // explicit equality f=g can also be a supporting identity.
            if (parts.length === 1 || labels.length > 1) identity(last ?? ctx.current, f, ctx);
            if (labels.length === 1 || last) last = f;
            if (parts.length === 1 || prefix === 'L' || !prefix) ctx.current = f;
            ctx.finished = false;
            code = 'identity';
        }
    }
    if (ctx !== s && ctx.finished) {
        s[ctx.P.side] = true;
        if (s.sub || s.P.side === ctx.P.side || s.result.domainSide === ctx.P.side) s.finished = true;
    }
    return code;
}

function hint(s) {
    if (s.unfinished) return tell('finishSide');
    if (s.P.side === 'both' && s.result.domainSide) return tell('domain');
    if (s.left || s.right) return tell(s.left && s.right ? 'compare' : s.left ? 'needRight' : 'needLeft');
    if (s.result?.value === 'dne' && s.P.side === 'both') return tell('sides');
    if (!s.P.a) return tell('infinity');
    if (s.current.type === 'div') {
        if (nodeSome(s.current, (n) => n.name === 'sqrt')) return tell('conjugate');
        if (nodeSome(s.current, (n) => ['sin', 'cos', 'ln', 'exp', 'tan'].includes(n.name))) return tell('standard');
        return tell('factor');
    }
    if (s.current.type === 'pow' && freeVars(s.current.exp).length) return tell('power');
    return tell('start');
}
export function limitWork(items, opts) {
    const raw = items[0]?.value;
    if (typeof raw !== 'string') return null;
    const text = raw.trim().replace(/^L\s*=\s*/, '');
    if (!starts.test(text)) return null;
    const state = { lang: opts.lang, v: opts.v, finished: false };
    let row;
    try {
        if (items[0].header || items[0].section) invalid();
        const { q, v, at, side, f, P } = read(text, state);
        Object.assign(state, { v, P, f, current: f, result: expect(f, v, P) });
        row = { line: items[0].line, node: f, limiting: { q, v, at, side }, formula: eachLanguage(show(f, state)), explanation: tell('task') };
    } catch (e) {
        const result = fail(e);
        row = { line: items[0].line, ...result };
        return { entries: [{ row, result }], last: row, complete: false };
    }
    const entries = [{ row }];
    function visit(item, s, caseLine) {
        const from = row;
        row = { line: item.line, caseLine };
        let result, child;
        const draft = { ...s };
        try {
            if (typeof item.value !== 'string' || item.section) invalid();
            const t = item.value.trim();
            if (item.header) {
                const side = sideName(t);
                if (!side || s.sub || s.P.side !== 'both') invalid();
                child = sideState(s, side);
                row.formula = eachLanguage(show(s.f, child));
                result = verdict('branch');
            } else {
                const code = stepLine(t, draft, row);
                Object.assign(s, draft);
                result = verdict(code);
            }
        } catch (e) {
            result = fail(e);
        }
        entries.push({ row, from, result });
        if (child) {
            for (const line of item.children) visit(line, child, item.line);
            if (child.finished) s[child.P.side] = true;
            else s.unfinished = true;
        }
    }
    for (const item of items.slice(1)) visit(item, state);
    return { entries, last: row, v: state.v, complete: state.finished && !state.unfinished, hint: hint(state) };
}
