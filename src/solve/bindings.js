// solve/bindings — introduce a local name without changing the current solution set.
import { add, freeVars, isConst, neg, nodeEquals, nodeSize, nodeSome, numValue, fn, num, rel, substitute, sym } from '../core/ast.js';
import { parse } from '../core/parse.js';
import { MathError } from '../core/rational.js';
import { eachLanguage, inLanguage, msg, wordsPattern } from '../i18n/index.js';
import { tex, texB } from './common.js';
import { asArcs, arcAnswer, arcDifference, combineArcs, selectArcs } from './arcs.js';
import { periodicInequality } from './trigineq.js';
import { intervalTex } from './intervals.js';
import { comparable, expandNames, studentLine } from './student.js';
import { exactTrig, phaseCoordinates, tableValue, trigAtom } from './trigexact.js';
import { amplitude, harmonicForm } from './trigphase.js';
import { phaseOf, shiftedAngle, angle, combinePeriods, piCoefficient, piNode, seriesTex } from './periods.js';
import { symbolicTurn } from './turns.js';
import { radicalSign } from './surd.js';
import { realConstant } from './coordinates.js';
import { allowedAt } from './systemdomain.js';
import { showPairs } from './systemcheck.js';

const unknown = () => ({ kind: 'unsupported', code: 'substitution', feedback: msg('solve.student.cannotDefine') });
const invalid = () => ({ kind: 'invalid', code: 'definition', feedback: msg('solve.student.freshName') });

function excludesPair(value, pair) {
    return nodeSome(substitute(value, pair), (n) => {
        if (n.type === 'div') return radicalSign(n.den) === 0;
        if (n.type === 'fn' && ['log', 'ln', 'lg'].includes(n.name)) return [-1, 0].includes(radicalSign(n.args.at(-1)));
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
        if (!pairs?.length) {
            // If no pair survives, allow only a substitution whose domain
            // was already certified when the two equations were reduced.
            return !guards.length && previous.system.coordinates?.some((a) => nodeEquals(a.expression, value)) ? null : unknown();
        }
        const conditions = guards.map((g) => expandNames(g, ctx.names).node);
        const lostPairs = pairs.filter((p) => excludesPair(value, p) || conditions.some((g) => allowedAt(g, p) === false));
        if (lostPairs.length) return { ...failure(showPairs(lostPairs)), lostPairs };
        if (pairs.some((p) => !realConstant(substitute(value, p)) || conditions.some((g) => allowedAt(g, p) !== true))) return unknown();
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

// Intermediate facts about the rotation leave the problem in x unchanged.
// Check every equality in R = sqrt(a²+b²) = r, even if the last r is right.
function phaseFact(written, previous, ctx, names) {
    if (nodeSize(written) > 128) return null;
    const formula = texB(written);
    const fail = (code, key) => ({ formula, result: { kind: 'incorrect', code, feedback: msg(key) } });
    const parts = written.type === 'chain' && written.ops.every((op) => op === '=') ? written.items : written.op === '=' ? [written.lhs, written.rhs] : [];
    const lhs = parts[0];
    if (lhs?.type === 'sym' && lhs.name === 'R' && ctx.v !== 'R') {
        const form = harmonicForm(previous.trigDomain ? rel('=', previous.main, num(0)) : previous.main, ctx.v);
        if (!names?.R && (!form?.sa || !form.sb)) return null;
        const radius = names?.R ?? amplitude(form.a, form.b);
        for (const value of parts.slice(1)) {
            const sign = radicalSign(add(expandNames(value, names).node, neg(radius)));
            if (sign === null) return { formula, result: unknown() };
            if (sign) return fail('wrong-amplitude', 'solve.trigIneq.wrongAmplitude');
        }
        return {
            formula,
            written,
            definition: rel('=', lhs, radius),
            names: { ...names, R: radius },
            result: { kind: 'correct', code: 'amplitude', feedback: msg('solve.trigIneq.phaseHint') },
        };
    }
    const rows = written.type === 'list' ? written.items : [written];
    if (
        !rows.every(
            (r) => r.op === '=' && r.lhs.type === 'fn' && ['cos', 'sin'].includes(r.lhs.name) && r.lhs.args[0].type === 'sym' && names?.[r.lhs.args[0].name],
        )
    )
        return null;
    if (freeVars(expandNames(written, names).node).length) return null;
    for (const row of rows) {
        const delta = phaseOf(names[row.lhs.args[0].name]);
        const coordinates = delta && phaseCoordinates(delta);
        if (!coordinates) return { formula, result: unknown() };
        const { s, c } = coordinates;
        const sign = radicalSign(add(row.lhs.name === 'cos' ? c : s, neg(expandNames(row.rhs, names).node)));
        if (sign === null) return { formula, result: unknown() };
        if (sign) return fail('wrong-coordinate', 'solve.trigIneq.wrongCoordinate');
    }
    return { formula, written, definition: rows[0], names, result: { kind: 'correct', code: 'angle-coordinate', feedback: msg('solve.trigIneq.coordinate') } };
}

// A plain "t = ..." only introduces a fresh name. Once bound, t=1 is
// a mathematical claim to check, even if it appears in a case heading.
export function definitionOf(input, previous, ctx, names) {
    if (previous?.kind || !(previous?.set || previous?.periodic || previous?.arcs || previous?.system || previous?.trigDomain) || !(ctx.v || ctx.vars))
        return null;
    const variables = ctx.vars ?? [ctx.v];
    const trig = previous.arcs || previous.periodic || ctx.range || previous.trigDomain;
    let written = input;
    let explicit = false;
    let offset = 0;
    try {
        if (typeof input === 'string') {
            const prefix = new RegExp('^\\s*(?:' + wordsPattern('let') + ')\\s+', 'i').exec(input);
            explicit = !!prefix;
            offset = prefix?.[0].length ?? 0;
            const source = input.slice(offset);
            if (trig && (/^\s*R\s*=/.test(source) || (names && /^\s*(?:sin|cos)\s*\(/.test(source)))) {
                const fact = phaseFact(parse(source, { lang: ctx.lang, vars: variables }), previous, ctx, names);
                if (fact) return fact;
            }
            // A pair of fresh names can be introduced on one physical
            // line. Commit neither name if the second definition fails.
            if (previous.system) {
                const parts = source.split(new RegExp('\\s+(?:' + wordsPattern('and') + ')\\s+|∧|;\\s*(?=[a-zA-Z]\\s*=(?!=))', 'i'));
                if (parts.length === 2 && parts.every((t) => /^\s*[a-zA-Z]\s*=/.test(t))) {
                    const first = definitionOf(parts[0], previous, ctx, names);
                    if (!first?.definition) return first;
                    const second = definitionOf(parts[1], previous, ctx, first.names);
                    if (!second?.definition) return second ?? (explicit ? { result: invalid() } : null);
                    const formula = eachLanguage((l) => inLanguage(first.formula, l) + '\\qquad ' + inLanguage(second.formula, l));
                    return { ...second, formula, result: { kind: 'correct', code: 'substitution', feedback: msg('solve.systems.coordinateNames') } };
                }
            }
            const name = /^\s*(\\?[a-zA-Z]+|[αβγθφ])\s*=/.exec(source)?.[1];
            if (!name || variables.includes(name) || names?.[name] || isConst(sym(name))) return explicit ? { result: invalid() } : null;
            written = parse(source, { lang: ctx.lang, vars: variables });
        } else if (trig && written?.type) {
            const fact = phaseFact(written, previous, ctx, names);
            if (fact) return fact;
        }
        const entries = written?.type === 'list' ? written.items : [written];
        const [first, ...restrictions] =
            previous.system && entries[0]?.type === 'chain' && entries[0].ops[0] === '='
                ? [...entries[0].ops.map((op, i) => rel(op, entries[0].items[i], entries[0].items[i + 1])), ...entries.slice(1)]
                : entries;
        const guards = restrictions.flatMap((g) => (g.type === 'chain' ? g.ops.map((op, i) => rel(op, g.items[i], g.items[i + 1])) : [g]));
        const name = first?.lhs?.name;
        // A named constant is part of the final answer, unlike t = sin(x).
        // Resolve it only inside the current scope, never as an integer index.
        if (
            trig &&
            first?.op === '=' &&
            first.lhs.type === 'sym' &&
            ['alpha', 'beta', 'gamma', 'theta', 'phi', 'a', 'b'].includes(name) &&
            !variables.includes(name) &&
            !names?.[name] &&
            !guards.length &&
            nodeSome(first.rhs, (n) => (n.type === 'fn' && ['asin', 'acos', 'atan', 'acot'].includes(n.name)) || (n.type === 'sym' && n.name === 'pi'))
        ) {
            const formula = texB(written);
            const value = expandNames(first.rhs, names).node;
            if (!freeVars(value).length) {
                if (nodeSize(value) > 64 || !phaseOf(value)) return { formula, result: unknown() };
                return {
                    formula,
                    written,
                    definition: first,
                    names: { ...names, [name]: value },
                    result: { kind: 'correct', code: 'angle-name', feedback: msg('solve.trigIneq.angleName', { name: texB(first.lhs) }) },
                };
            }
        }
        if (previous.trigDomain) return null;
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
