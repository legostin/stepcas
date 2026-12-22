// calculus/derivative/work — grade function definitions, intermediate derivatives, slopes and tangent lines.
import { add, containsVar, freeVars, mul, neg, nodeEquals, num, pow, sym } from '../../core/ast.js';
import { eachLanguage, msg } from '../../i18n/index.js';
import { exactZero, comparable, IntervalSet, intervalTex, parseIntervalSet } from '../../solve/index.js';
import { compareFormula, derived, missing } from './proof.js';
import { constant, expression, issue, marks, primes, readFormula, referenceKey, request, show, subject, valueOf } from './notation.js';
import { quickDerivative } from './quick.js';

const tell = (key, params) => msg(`calculus.derivative.work.${key}`, params);
const verdict = (kind, code, params) => ({ kind, code: 'diff-' + code, feedback: tell(code, params) });
const pass = (code) => verdict('correct', code);
const bad = (code) => verdict('incorrect', code);
const same = (a, b) => nodeEquals(a, b) || exactZero(add(a, neg(b))) === true;

function rule(n, v) {
    if (!containsVar(n, v)) return 'constant';
    if (n.type === 'div' && containsVar(n.den, v)) return 'quotient';
    if (n.type === 'mul' && n.args.filter((x) => containsVar(x, v)).length > 1) return 'product';
    if (n.type === 'add') return 'sum';
    if (n.type === 'pow' && containsVar(n.exp, v) && containsVar(n.base, v)) return 'logarithmic';
    const inner = argument(n, v);
    if (inner && inner.name !== v && containsVar(inner, v)) return 'chain';
    if (n.type === 'pow' && !containsVar(n.exp, v)) return 'power';
    return 'table';
}
function argument(n, v) {
    if (n.type === 'pow') return containsVar(n.exp, v) ? n.exp : n.base;
    if (n.type === 'fn') return n.name === 'root' ? n.args[0] : n.args.at(-1);
}

function mistake(source, expected, actual, v) {
    const type = rule(source, v);
    if (same(neg(expected), actual)) return 'sign';
    if (type === 'chain') {
        const inner = argument(source, v);
        if (same(mul(actual, quickDerivative(inner, v)), expected)) return 'chainFactor';
    }
    if (type === 'quotient' && compareFormula({ expr: neg(expected), domain: subject(expected, v).domain }, actual, v).same) return 'sign';
    if (type === 'quotient' && compareFormula({ expr: mul(expected, source.den), domain: subject(expected, v).domain }, actual, v).same)
        return 'squareDenominator';
    if (type === 'product' && source.args.length === 2) {
        const [u, w] = source.args;
        const du = quickDerivative(u, v),
            dw = quickDerivative(w, v);
        if (same(actual, mul(du, w)) || same(actual, mul(u, dw))) return 'missingTerm';
        if (same(actual, mul(du, dw))) return 'multiplyDerivatives';
    }
    if (type === 'power' && same(actual, pow(source.base, add(source.exp, num(-1))))) return 'powerFactor';
    return 'wrong' + type[0].toUpperCase() + type.slice(1);
}

function start(item, task, state) {
    const { v, lang } = state;
    if (task.invalid || item.header || item.section || !/^[a-z]$/.test(v) || ['e', 'i', task.name].includes(v)) issue('notation', 'invalid');
    const f = expression(task.q, lang);
    if (freeVars(f).some((x) => !state.variables.includes(x))) issue('variable', 'invalid');
    const source = subject(f, v);
    state.names.set(task.name, [source]);
    state.known.add(task.name);
    state.at = task.at ? constant(task.at, lang) : null;
    const target = valueOf(state, task.name, task.order, state.at);
    if (task.tangent) {
        const y = valueOf(state, task.name, 0, state.at).expr;
        state.k = target.expr;
        state.b = add(y, neg(mul(state.k, state.at)));
        state.line = add(mul(state.k, sym(v)), state.b);
    }
    const goal = (l) =>
        task.variables
            ? '\\quad \\frac{\\partial f}{\\partial ' + v + '}'
            : task.tangent
              ? '\\quad x_0=' + show(state.at)(l)
              : task.at || task.order > 1
                ? '\\quad ' + task.name + marks(task.order) + '(' + (task.at ? show(state.at)(l) : v) + ')'
                : '';
    return {
        line: item.line,
        node: f,
        differentiation: task,
        formula: eachLanguage((l) => task.name + '(' + state.variables.join(',') + ')=' + show(f)(l) + goal(l)),
        explanation: tell(task.tangent ? 'tangentTask' : task.at ? 'pointTask' : 'task'),
    };
}

function hint(state) {
    const { task, known, at, v } = state;
    const name = task.name;
    for (let n = 0; n < task.order; n++) {
        if (!known.has(name + marks(n + 1))) return tell(rule(valueOf(state, name, n).expr, v));
    }
    if (at && !known.has(referenceKey(name, 1, at))) return tell('substitute');
    if (task.tangent && !known.has(referenceKey(name, 0, at))) return tell('ordinate');
    return tell(task.tangent ? 'line' : 'simplify');
}

// A domain declaration is a separate claim. It cannot silently restrict
// the problem to the points on which a proposed derivative happens to work.
function domainLine(s, state, row) {
    const m = /^D\s*\(\s*([a-z])('*)\s*\)\s*=\s*(.+)$/i.exec(s);
    if (!m) return null;
    const [, name, ticks, raw] = m;
    const value = valueOf(state, name, ticks.length);
    const got = parseIntervalSet(raw, state.lang, state.v);
    row.formula = eachLanguage((l) => 'D(' + name + ticks + ')=' + intervalTex(got, l));
    if (value.domain.cycle || !comparable(value.domain, got)) issue('domain');
    const lost = value.domain.minus(got),
        added = got.minus(value.domain);
    if (lost.isEmpty() && added.isEmpty()) return pass('domainOK');
    return { ...bad('wrongDomain'), lost, added };
}

function claim(lhs, state) {
    const { v, task, lang, all } = state;
    if (!lhs) return state.previous ?? issue('notation', 'invalid');
    if (task.tangent && /^y(?:\s*[+-]|$)/.test(lhs)) {
        const shift = lhs.slice(1).trim();
        const offset = shift ? readFormula(shift, state) : null;
        if (offset && freeVars(offset.expr).length) issue('notation', 'invalid');
        const expr = offset ? add(state.line, offset.expr) : state.line;
        return {
            label: (l) => 'y' + (offset ? '+' + '\\left(' + offset.label(l) + '\\right)' : ''),
            expr,
            domain: all,
            type: 'tangent',
            final: true,
            pending: offset?.pending,
        };
    }
    if (task.tangent && ['k', 'b'].includes(lhs))
        return { label: () => lhs, expr: state[lhs], domain: all, type: lhs === 'k' ? 'slope' : 'intercept', key: lhs };
    const leibniz = /^[∂d]([a-z])\s*\/\s*[∂d]([a-z])$/.exec(lhs);
    if (leibniz && leibniz[2] !== v) issue('variable', 'invalid');
    if (leibniz) lhs = leibniz[1] + "'";
    const formal = /^\((.+)\)'$/.exec(lhs);
    if (formal) {
        const f = readFormula(formal[1], state);
        const arg = subject(f.expr, v);
        const value = derived(arg, v);
        if (!value) issue('domain');
        return {
            label: (l) => '\\left(' + f.label(l) + "\\right)'",
            ...value,
            source: f.expr,
            type: 'derivative',
            final: !task.at && task.order === 1 && nodeEquals(state.names.get(task.name)[0].expr, f.expr),
        };
    }
    const m = /^([a-z])('*)\s*(?:\(\s*(.+?)\s*\))?$/.exec(lhs);
    if (!m || [...state.variables, 'e', 'i'].includes(m[1])) issue('notation', 'invalid');
    const [, name, ticks, point] = m;
    const order = ticks.length;
    const at = point && point !== v ? constant(point, lang) : null;
    const key = referenceKey(name, order, at);
    const label = (l) =>
        leibniz
            ? state.task.variables
                ? '\\frac{\\partial ' + name + '}{\\partial ' + v + '}'
                : '\\frac{d' + name + '}{d' + v + '}'
            : name + ticks + (point ? '(' + (at ? show(at)(l) : v) + ')' : '');
    if (!state.names.has(name) && !order && !at) return { name, key, label, type: 'define' };
    const value = valueOf(state, name, order, at);
    const final = name === task.name && !task.tangent && order === task.order && (state.at ? at && same(state.at, at) : !at);
    const source = order ? valueOf(state, name, order - 1).expr : null;
    return { ...value, label, key, source, type: at ? 'point' : order ? 'derivative' : 'rewrite', final };
}

function check(input, state, row) {
    if (typeof input !== 'string') issue('notation', 'invalid');
    const s = primes(input);
    const scope = domainLine(s, state, row);
    if (scope) return scope;
    const pieces = s.split('=').map((p) => p.trim());
    const task = state.task;
    const defaultLhs = task.tangent ? 'y' : task.name + marks(task.order) + (task.at ? '(' + task.at + ')' : '');
    const lhs = pieces.length > 1 ? pieces.shift() : state.previous ? '' : defaultLhs;
    const target = claim(lhs, state);
    // A continuation still refers to the same claim after a wrong equality.
    // Only a verified definition can introduce a new name.
    if (target.type !== 'define') state.previous = target;
    const terms = [target.label];
    let code, pending;
    for (const [i, part] of pieces.entries()) {
        if (!part) issue('notation', 'invalid');
        const right = readFormula(part, state);
        terms.push(right.label);
        row.formula = eachLanguage((l) => terms.map((f) => f(l)).join('='));
        row.node = right.expr;
        pending = right.pending || target.pending;
        if (target.type === 'define' && !i) {
            Object.assign(target, subject(right.expr, state.v));
            if (missing(target.domain, right.domain)) issue('domain');
            code = 'defined';
            continue;
        }
        if (missing(target.domain, right.domain)) return bad('lostDomain');
        const proof = compareFormula(target, right.expr, state.v);
        if (proof.same === undefined) issue('unknown');
        if (!proof.same) {
            if (proof.lost) return proof.lost === true ? bad('lostDomain') : { ...bad('lostDomain'), lost: proof.lost };
            if (i || !lhs) return bad('wrongEquality');
            if (target.type === 'derivative') return { ...bad(mistake(target.source, target.expr, right.expr, state.v)), witness: proof.witness };
            return bad(
                { point: 'wrongPoint', rewrite: 'wrongRewrite', tangent: 'wrongLine', slope: 'wrongSlope', intercept: 'wrongIntercept' }[target.type] ??
                    'wrongEquality',
            );
        }
        code = {
            derivative: 'correct',
            point: 'pointOK',
            tangent: 'lineOK',
            slope: 'slopeOK',
            intercept: 'interceptOK',
            rewrite: 'rewrite',
            define: 'defined',
        }[target.type];
    }
    if (target.type === 'define') {
        if (pending) issue('unfinished', 'invalid');
        state.names.set(target.name, [{ expr: target.expr, domain: target.domain }]);
        target.type = 'rewrite';
    }
    if (target.type === 'slope' || target.type === 'intercept') state.names.set(target.key, [{ expr: target.expr, domain: state.all }]);
    if (!pending) {
        if (target.key) state.known.add(target.key);
        if (target.final) state.finished = true;
    }
    state.previous = target;
    return pass(pending ? 'rule' : code);
}

function failure(e) {
    if (e.workCode) return verdict(e.kind, e.workCode);
    if (e.msg && ['syntax', 'brackets', 'empty', 'no-arg', 'arity', 'unknown-fn', 'not-expr'].includes(e.code))
        return { kind: 'invalid', code: e.code, feedback: e.msg };
    return verdict('unsupported', 'unknown');
}

export function derivativeWork(items, opts) {
    const task = request(items, opts);
    if (!task) return null;
    const state = {
        task,
        variables: task.variables ?? [task.v],
        lang: opts.lang,
        v: task.v,
        names: new Map(),
        known: new Set(),
        all: IntervalSet.all(),
        finished: false,
    };
    let row;
    try {
        if (opts.v && task.v !== opts.v) issue('variable', 'invalid');
        row = start(items[0], task, state);
    } catch (e) {
        const result = failure(e);
        if (result.kind === 'incorrect') result.kind = 'unsupported';
        row = { line: items[0].line, ...result };
        return { entries: [{ row, result }], last: row, v: task.v, complete: false };
    }
    const entries = [{ row }];
    for (const item of items.slice(1)) {
        const from = row;
        row = { line: item.line };
        let result;
        try {
            if (item.header || item.section || item.children.length) issue('notation', 'invalid');
            result = check(item.value, state, row);
        } catch (e) {
            result = failure(e);
        }
        entries.push({ row, from, result });
    }
    return { entries, last: row, v: task.v, complete: state.finished, hint: hint(state) };
}
