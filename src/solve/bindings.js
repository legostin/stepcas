// solve/bindings — introduce a local name without changing the current solution set.
import { freeVars, isConst, nodeSize, nodeSome, numValue, fn, num, rel, substitute, sym } from '../core/ast.js';
import { parse } from '../core/parse.js';
import { MathError } from '../core/rational.js';
import { inLanguage, msg, wordsPattern } from '../i18n/index.js';
import { tex, texB } from './common.js';
import { asArcs, arcAnswer, arcDifference, combineArcs, selectArcs } from './arcs.js';
import { periodicInequality } from './trigineq.js';
import { intervalTex } from './intervals.js';
import { comparable, expandNames, studentLine } from './student.js';
import { exactTrig, tableValue, trigAtom } from './trigexact.js';
import { phaseOf, shiftedAngle, angle, combinePeriods, piCoefficient, piNode, seriesTex } from './periods.js';
import { symbolicTurn } from './turns.js';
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

// A restriction on a sine or cosine substitution must keep the entire
// original answer. Each progression visits a finite set of phases modulo 2pi.
function checkRange(previous, value, arg, name, guards, ctx, failure) {
    if (!guards.length) return null;
    if (guards.some((g) => freeVars(g).some((v) => v !== name))) return unknown();
    let budget = 400;
    const families = previous.periodic ?? previous.set.pointList.map((x) => ({ base: piCoefficient(x.node) }));
    for (const { base, period } of families) {
        if (!base) return unknown();
        const count = period ? period.mul(arg.k).div(2).d : 1n;
        if (count > BigInt(budget)) return unknown();
        budget -= Number(count);
        for (let i = 0; i < Number(count); i++) {
            const x = period ? base.add(period.mul(i)) : base;
            const t = tableValue(value.name, arg.k.mul(x).add(arg.s));
            if (!t) return unknown();
            for (const guard of guards) {
                const allowed = allowedAt(guard, { [name]: t });
                if (allowed == null) return unknown();
                if (!allowed)
                    return failure((l) =>
                        period ? seriesTex({ base: x, period: period.mul(Number(count)) }, ctx.v, l) : tex(sym(ctx.v), l) + ' = ' + tex(piNode(x), l),
                    );
            }
        }
    }
    return null;
}

function checkDomain(previous, value, guards, ctx, name) {
    const failure = (excluded) => ({ kind: 'incorrect', code: 'substitution-domain', feedback: msg('solve.student.substitutionDomain', { excluded }) });
    const symbolic = (previous.periodic ?? previous.series)?.some((f) => symbolicTurn(f.base));
    if (previous.arcs || previous.restrictedArcs || symbolic) {
        if (!trigAtom(value) || !shiftedAngle(value.args[0], ctx.v)) return unknown();
        const conditions = guards.map((g) => expandNames(g, ctx.names).node);
        if (value.name === 'tan' || value.name === 'cot') {
            const denominator = fn(value.name === 'tan' ? 'cos' : 'sin', value.args[0]);
            conditions.push(rel('!=', denominator, num(0)));
        }
        if (!conditions.length) return null;
        const domain = combineArcs(
            conditions.map((g) => periodicInequality(g, ctx.v)?.cycle),
            'and',
        );
        if (!domain) return unknown();
        if (previous.arcs || previous.periodic) {
            const lost = arcDifference(asArcs(previous), domain)?.lost;
            if (!lost) return unknown();
            return lost.set.isEmpty() ? null : failure((l) => inLanguage(arcAnswer(lost, ctx.v).tex, l));
        }
        const selected = selectArcs(domain, ctx.range);
        if (!selected) return unknown();
        const lost = previous.set.minus(selected);
        return lost.isEmpty() ? null : failure((l) => intervalTex(lost, l));
    }
    if (previous.periodic || previous.series) {
        const arg = trigAtom(value) && angle(value.args[0], ctx.v);
        if (!arg) return unknown();
        if (value.name === 'sin' || value.name === 'cos') return checkRange(previous, value, arg, name, guards, ctx, failure);
        if (guards.length || !previous.periodic) return unknown();
        const denominator = fn(value.name === 'tan' ? 'cos' : 'sin', value.args[0]);
        const poles = exactTrig(rel('=', denominator, num(0)), ctx.v);
        const lost = poles && combinePeriods([previous.periodic, poles], 'and');
        if (!lost) return unknown();
        return lost.length ? failure((l) => seriesTex(lost[0], ctx.v, l)) : null;
    }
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
    if (rhs.type === 'fn' && ['sin', 'cos'].includes(rhs.name)) return msg('solve.student.trigName', { name });
    if ((rhs.type === 'pow' && numValue(rhs.exp)?.eq(2)) || (rhs.type === 'fn' && ['sqrt', 'abs'].includes(rhs.name)))
        return msg('solve.student.nonnegativeName', { name });
    if (rhs.type === 'pow' && numValue(rhs.base)?.isPos()) return msg('solve.student.positiveName', { name });
    return msg('solve.student.defined', { name });
}

// A plain "t = ..." only introduces a fresh name. Once bound, t=1 is
// a mathematical claim to check, even if it appears in a case heading.
export function definitionOf(input, previous, ctx, names) {
    if (previous?.kind || !(previous?.set || previous?.periodic || previous?.arcs || previous?.system) || !(ctx.v || ctx.vars)) return null;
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
            const name = /^\s*(\\?[a-zA-Z]+|[αβγθφ])\s*=/.exec(source)?.[1];
            if (!name || variables.includes(name) || names?.[name] || isConst(sym(name))) return explicit ? { result: invalid() } : null;
            written = parse(source, { lang: ctx.lang, vars: variables });
        }
        const [first, ...restrictions] = written?.type === 'list' ? written.items : [written];
        const guards = restrictions.flatMap((g) => (g.type === 'chain' ? g.ops.map((op, i) => rel(op, g.items[i], g.items[i + 1])) : [g]));
        const name = first?.lhs?.name;
        // A named constant is part of the final answer, unlike t = sin(x).
        // Resolve it only inside the current scope, never as an integer index.
        if (
            (previous.arcs || previous.periodic || ctx.range) &&
            first?.op === '=' &&
            first.lhs.type === 'sym' &&
            ['alpha', 'beta', 'gamma', 'theta', 'phi', 'a', 'b'].includes(name) &&
            !variables.includes(name) &&
            !names?.[name] &&
            !guards.length &&
            !freeVars(first.rhs).length &&
            nodeSome(first.rhs, (n) => n.type === 'fn' && ['asin', 'acos', 'atan', 'acot'].includes(n.name))
        ) {
            const formula = texB(written);
            if (nodeSize(first.rhs) > 64 || !phaseOf(first.rhs)) return { formula, result: unknown() };
            return {
                formula,
                written,
                definition: first,
                names: { ...names, [name]: first.rhs },
                result: { kind: 'correct', code: 'angle-name', feedback: msg('solve.trigIneq.angleName', { name: texB(first.lhs) }) },
            };
        }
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
        const error = checkDomain(previous, value, guards, { ...ctx, names: next }, name);
        if (error) return { formula, result: error };
        const definition = rel('=', first.lhs, value);
        return { formula, written, definition, names: next, result: { kind: 'correct', code: 'substitution', feedback: feedback(definition) } };
    } catch (error) {
        if (explicit && error instanceof MathError && error.pos != null)
            return { result: { kind: 'invalid', code: error.code, feedback: error.msg, pos: error.pos + offset, len: error.len } };
        return explicit ? { result: invalid() } : null;
    }
}
