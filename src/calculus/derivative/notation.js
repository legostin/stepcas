// calculus/derivative/notation — student notation for functions, local names, primes and point values.
import { freeVars, nodeSize, substitute } from '../../core/ast.js';
import { IntervalSet } from '../../solve/index.js';
import { parse } from '../../core/parse.js';
import { toTex } from '../../core/print.js';
import { checkExpr } from '../display.js';
import { absoluteSlopes, derived, formulaDomain, restrict } from './proof.js';

export const primes = (s) => s.replace(/[′’]/g, "'").replace(/″/g, "''").replace(/‴/g, "'''").trim();
export const marks = (n) => "'".repeat(n);
export const show = (expr) => (l) => toTex(expr, { lang: l });
export const issue = (code, kind = 'unsupported') => {
    throw { workCode: code, kind };
};

export function request(items, opts) {
    const raw = items[0]?.value;
    if (typeof raw !== 'string') return null;
    const s = primes(raw);
    const partial = /^f\s*\(\s*([a-z](?:\s*,\s*[a-z]){1,3})\s*\)\s*=\s*(.+?)\s*;\s*[∂d]f\s*\/\s*[∂d]([a-z])$/.exec(s);
    if (partial) {
        const variables = partial[1].split(/\s*,\s*/);
        const invalid = new Set(variables).size !== variables.length || !variables.includes(partial[3]) || variables.some((x) => ['e', 'i', 'f'].includes(x));
        return { name: 'f', v: partial[3], q: partial[2], order: 1, variables, invalid };
    }
    const direct = /^d\s*\/\s*d([a-z])\s*\((.+)\)$/.exec(s);
    if (direct) return { name: direct[1] === 'f' ? 'g' : 'f', v: direct[1], q: direct[2], order: 1 };
    const def = /^([fghy])\s*\(\s*([a-z])\s*\)\s*=\s*(.+)$/.exec(s);
    const y = /^y\s*=\s*(.+)$/.exec(s);
    if (!def && !(y && items.slice(1).some((i) => typeof i.value === 'string' && /(?:\by\s*['′’″‴]|dy\s*\/\s*d[a-z])/.test(i.value)))) return null;
    const name = def?.[1] ?? 'y',
        v = def?.[2] ?? opts.v ?? 'x';
    const body = def?.[3] ?? y[1];
    const spec = { name, v, q: body, order: 1 };
    const marker = body.lastIndexOf(';');
    if (marker < 0) return spec;
    const tail = body.slice(marker + 1).trim();
    const goal = /^([fghy])('{1,4})\s*\((.+)\)$/.exec(tail);
    const tangent = /^(?:tangent|касательная)\s*\((.+)\)$/i.exec(tail);
    if (!goal && !tangent) return spec;
    if (goal && goal[1] !== name) return { ...spec, invalid: true };
    spec.q = body.slice(0, marker).trim();
    spec.tangent = !!tangent;
    spec.order = goal?.[2].length ?? 1;
    const at = (goal?.[3] ?? tangent[1]).trim();
    if (at !== v) spec.at = at;
    if ((spec.tangent && !spec.at) || (spec.at && spec.order > 1)) spec.invalid = true;
    return spec;
}

export function expression(text, lang) {
    const n = parse(text, { lang });
    checkExpr(n);
    if (nodeSize(n) > 600) issue('complex');
    return n;
}

export function constant(text, lang) {
    const n = expression(text, lang);
    if (freeVars(n).length || !formulaDomain(n, 'x')?.isAll()) issue('point');
    return n;
}

export function subject(expr, v) {
    const domain = formulaDomain(expr, v);
    if (!domain || domain.isEmpty()) issue('domain');
    return { domain, expr };
}

export function valueOf(state, name, order = 0, at = null) {
    const list = state.names.get(name);
    if (!list || order > 4) issue('undefinedName', 'invalid');
    while (list.length <= order) {
        const next = derived(list.at(-1), state.v);
        if (!next) issue('domain');
        list.push(next);
    }
    const value = list[order];
    const label = (l) => name + marks(order) + (at ? '(' + show(at)(l) + ')' : '');
    if (!at) return { ...value, label };
    if (!list[0].domain.contains(at)) issue('excluded', 'incorrect');
    for (const join of value.joins ?? []) {
        if (join.at === at || IntervalSet.point(join.at).contains(at)) return { expr: join.value, domain: state.all, label };
    }
    if (!value.domain.contains(at)) {
        if (order && value.domain.cycle) {
            const sides = absoluteSlopes(list[order - 1].expr, state.v, at);
            if (sides?.same) return { expr: sides.left, domain: state.all, label };
        }
        issue('corner', 'incorrect');
    }
    return { expr: substitute(value.expr, { [state.v]: at }), domain: state.all, label };
}

// Convert derivative references to temporary atoms only while parsing.
// Neither an uncomputed prime nor a repeated reference to the target can
// count as a completed calculation. The TeX shows the student's notation.
export function readFormula(raw, state) {
    const { names, v, lang, known } = state;
    if (raw.length > 4096 || /Z[_₀-₉]/.test(raw)) issue('complex');
    const symbols = Object.create(null);
    const labels = [];
    let pending = false;
    let domain = state.all;
    function atom(value, done) {
        if (labels.length >= 48) issue('complex');
        const key = 'Z_' + labels.length;
        symbols[key] = value.expr;
        labels.push(value.label);
        if (!done) pending = true;
        domain = restrict(domain, value.domain);
        return ' ' + key + ' ';
    }
    function assemble(s) {
        const written = expression(s, lang);
        if (freeVars(written).some((x) => names.has(x) && !known.has(x))) pending = true;
        const expr = substitute(written, symbols);
        if (nodeSize(expr) > 1200) issue('complex');
        if (freeVars(expr).some((x) => !state.variables.includes(x))) issue('undefinedName', 'invalid');
        const refs = labels.slice();
        const label = (l) => show(written)(l).replace(/Z_\{(\d+)\}/g, (_, i) => refs[i](l));
        return { expr, label };
    }
    let s = raw.replace(/\bd([a-z])\s*\/\s*d([a-z])\b/g, (_, name, x) => {
        if (x !== v) issue('variable', 'invalid');
        return name + "'";
    });
    // Named references, including adjacent products such as u'v+uv'.
    s = s.replace(/([a-zA-Z])('+)(?:\s*\(([^()]*)\))?|(?<![a-zA-Z])([a-zA-Z])\s*\(([^()]*)\)/g, (full, letter, ticks, arg, call, point) => {
        const name = letter ?? call;
        if (!letter && (!names.has(name) || (state.task.tangent && ['k', 'b'].includes(name)))) return full;
        const a = (arg ?? point ?? v).trim();
        const at = a === v ? null : constant(a, lang);
        const order = ticks?.length ?? 0;
        return atom(valueOf(state, name, order, at), known.has(referenceKey(name, order, at)));
    });
    for (const [name, values] of names) {
        symbols[name] = values[0].expr;
    }
    // (x^2)' and (sin(3x))' are valid intermediate terms of a rule.
    while (s.includes("'")) {
        const pos = s.indexOf("'");
        let right = pos - 1;
        while (right >= 0 && /\s/.test(s[right])) right--;
        if (s[right] !== ')') issue('notation', 'invalid');
        let left = right,
            depth = 1;
        while (left > 0 && depth) {
            left--;
            if (s[left] === '(') depth--;
            if (s[left] === ')') depth++;
        }
        if (depth) issue('notation', 'invalid');
        const fn = /[a-zA-Z]+$/.exec(s.slice(0, left))?.[0];
        if (fn && fn.length > 1) left -= fn.length;
        const term = assemble(s.slice(left, right + 1));
        const value = derived(subject(term.expr, v), v);
        if (!value) issue('domain');
        const replacement = atom({ ...value, label: (l) => '\\left(' + term.label(l) + "\\right)'" }, false);
        s = s.slice(0, left) + replacement + s.slice(pos + 1);
    }
    const result = assemble(s);
    return { ...result, domain, pending };
}
export function referenceKey(name, order, at) {
    return name + marks(order) + (at ? '(' + toTex(at) + ')' : '');
}
