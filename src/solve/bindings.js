// solve/bindings — introduce a local name without changing the current solution set.
import { freeVars, isConst, nodeSize, nodeSome, numValue, rel, substitute, sym } from '../core/ast.js';
import { parse } from '../core/parse.js';
import { MathError } from '../core/rational.js';
import { msg, wordsPattern } from '../i18n/index.js';
import { tex, texB } from './common.js';
import { intervalTex } from './intervals.js';
import { comparable, expandNames, studentLine } from './student.js';
import { radicalSign } from './surd.js';
import { allowedAt } from './systemdomain.js';
import { showPairs } from './systemcheck.js';

const unknown = () => ({ kind: 'unsupported', code: 'substitution', feedback: msg('solve.student.cannotDefine') });
const invalid = () => ({ kind: 'invalid', code: 'definition', feedback: msg('solve.student.freshName') });

function excludesPair(value, pair) {
    return nodeSome(substitute(value, pair), (n) => {
        if (n.type === 'div') return radicalSign(n.den) === 0;
        if (n.type === 'fn' && n.name === 'sqrt') return radicalSign(n.args[0]) === -1;
        return n.type === 'pow' && numValue(n.exp)?.isNeg() && radicalSign(n.base) === 0;
    });
}

function checkDomain(previous, value, guards, ctx) {
    const failure = (excluded) => ({ kind: 'incorrect', code: 'substitution-domain', feedback: msg('solve.student.substitutionDomain', { excluded }) });
    if (previous.system) {
        const pairs = previous.system.pairs;
        if (!pairs?.length) return unknown();
        const conditions = guards.map((g) => expandNames(g, ctx.names).node);
        const lostPairs = pairs.filter((p) => excludesPair(value, p) || conditions.some((g) => allowedAt(g, p) === false));
        if (lostPairs.length) return { ...failure(showPairs(lostPairs)), lostPairs };
        if (pairs.some((p) => radicalSign(substitute(value, p)) === null || conditions.some((g) => allowedAt(g, p) !== true))) return unknown();
        return null;
    }
    const row = studentLine(value, { v: ctx.v, lang: ctx.lang });
    if (!row.domain) return unknown();
    let domain = row.domain;
    for (const guard of guards) {
        const restriction = studentLine(guard, ctx);
        if (!restriction.set || !comparable(domain, restriction.set)) return unknown();
        domain = domain.intersect(restriction.set);
    }
    if (!comparable(previous.set, domain)) return unknown();
    const lost = previous.set.minus(domain);
    return lost.isEmpty() ? null : { ...failure((l) => tex(sym(ctx.v), l) + ' \\in ' + intervalTex(lost, l)), lost };
}

function feedback(definition) {
    const { lhs, rhs } = definition;
    const name = texB(lhs);
    if ((rhs.type === 'pow' && numValue(rhs.exp)?.eq(2)) || (rhs.type === 'fn' && ['sqrt', 'abs'].includes(rhs.name)))
        return msg('solve.student.nonnegativeName', { name });
    if (rhs.type === 'pow' && numValue(rhs.base)?.isPos()) return msg('solve.student.positiveName', { name });
    return msg('solve.student.defined', { name });
}

// A plain "t = ..." only introduces a fresh name. Once bound, t=1 is
// a mathematical claim to check, even if it appears in a case heading.
export function definitionOf(input, previous, ctx, names) {
    if (previous?.kind || !(previous?.set || previous?.system) || !(ctx.v || ctx.vars)) return null;
    const variables = ctx.vars ?? [ctx.v];
    let written = input;
    let explicit = false;
    let offset = 0;
    try {
        if (typeof input === 'string') {
            const prefix = new RegExp('^\\s*(?:' + wordsPattern('let') + ')\\s+', 'i').exec(input);
            explicit = !!prefix;
            offset = prefix?.[0].length ?? 0;
            const source = input.slice(offset);
            const name = /^\s*([a-zA-Z])\s*=/.exec(source)?.[1];
            if (!name || variables.includes(name) || names?.[name] || isConst(sym(name))) return explicit ? { result: invalid() } : null;
            written = parse(source, { lang: ctx.lang, vars: variables });
        }
        const [first, ...guards] = written?.type === 'list' ? written.items : [written];
        const name = first?.lhs?.name;
        if (
            first?.type !== 'rel' ||
            first.op !== '=' ||
            first.lhs.type !== 'sym' ||
            !/^[a-zA-Z]$/.test(name) ||
            isConst(first.lhs) ||
            variables.includes(name) ||
            names?.[name] ||
            !freeVars(first.rhs).length ||
            guards.some((g) => g.type !== 'rel' || g.op === '=')
        )
            return explicit ? { result: invalid() } : null;
        const formula = texB(written);
        const value = expandNames(first.rhs, names).node;
        if (freeVars(value).some((v) => !variables.includes(v)) || nodeSome(value, (n) => ['rel', 'list', 'chain'].includes(n.type)))
            return explicit ? { formula, result: invalid() } : null;
        if (nodeSize(value) > 256 || Object.keys(names ?? {}).length >= 8) return { formula, result: unknown() };
        const next = { ...names, [name]: value };
        const error = checkDomain(previous, value, guards, { ...ctx, names: next });
        if (error) return { formula, result: error };
        const definition = rel('=', first.lhs, value);
        return { formula, written, definition, names: next, result: { kind: 'correct', code: 'substitution', feedback: feedback(definition) } };
    } catch (error) {
        if (explicit && error instanceof MathError && error.pos != null)
            return { result: { kind: 'invalid', code: error.code, feedback: error.msg, pos: error.pos + offset, len: error.len } };
        return explicit ? { result: invalid() } : null;
    }
}
