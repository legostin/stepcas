// solve/trigineq — convert a complete sign chart into repeating intervals and teach the endpoint choices.
import { add, mul, div, num, neg, numValue, nodeEquals, nodeSome, nodeSize, freeVars, rel, sym } from '../core/ast.js';
import { step } from '../core/steps.js';
import { eachLanguage, msg, notation } from '../i18n/index.js';
import { arcs, arcAnswer, arcDifference, constantArcs, combineArcs, fullArcs, radians, reduceArcs, selectArcs } from './arcs.js';
import { simpOr, tex, texB } from './common.js';
import { IntervalSet, intervalTex } from './intervals.js';
import { auxiliarySteps, harmonicChart } from './trigphase.js';
import { absoluteCases } from './trigabs.js';
import { membership, valueReduction } from './trigvalues.js';
import { compareTurns, minusTurn } from './turns.js';
import { piNode } from './periods.js';
import { trigAtom, trigSignChart } from './trigexact.js';

export const holds = (op, s) => s !== null && { '<': s < 0, '<=': s <= 0, '>': s > 0, '>=': s >= 0, '!=': s !== 0, '=': s === 0 }[op];
const unsupported = () => ({ reason: msg('solve.trigIneq.unsupported'), steps: [] });
export const trigRelation = (n, v) => (n.type === 'rel' || n.type === 'chain') && nodeSome(n, (t) => trigAtom(t) && freeVars(t).includes(v));

// Work in units of pi until rendering. A negative slope reverses the
// order of both boundaries, including the corresponding endpoint flags.
function chartIntervals(chart, op) {
    const {
        period,
        cuts,
        arg: { k, s },
    } = chart;
    const x = (q) => minusTurn(q, s).div(k);
    const cells = [],
        bands = [],
        poles = [],
        zeros = [];
    for (let i = 0; i < cuts.length; i++) {
        const c = cuts[i],
            next = cuts[(i + 1) % cuts.length];
        const a = x(c.q),
            b = x(i + 1 < cuts.length ? next.q : next.q.add(period));
        if (c.at === null) poles.push(a);
        if (c.at === 0) zeros.push(a);
        if (holds(op, c.at)) bands.push({ lo: a, hi: a, loC: true, hiC: true });
        const cell = { lo: k.isPos() ? a : b, hi: k.isPos() ? b : a, sign: c.after };
        cells.push(cell);
        if (holds(op, c.after)) bands.push({ ...cell, loC: false, hiC: false });
    }
    const p = period.div(k.abs());
    return { cycle: reduceArcs(arcs(p, bands)), cells: cells.sort((a, b) => compareTurns(a.lo, b.lo)), poles, zeros, period: p };
}

// The letter in a substitution ranges over the original function values.
// Convert each bound back before comparing alternatives.
export function trigPreimage(value, set, v) {
    if (set.parts.length > 32) return null;
    const rows = [];
    for (const p of set.parts) {
        const bounds = [];
        if (p.lo) bounds.push(rel(p.loC ? '>=' : '>', value, p.lo.node));
        if (p.hi) bounds.push(rel(p.hiC ? '<=' : '<', value, p.hi.node));
        // A full range of tangent or cotangent still omits the poles.
        // Separate the two signs to also handle arbitrary radian offsets.
        const all = !bounds.length && trigAtom(value);
        if (all) bounds.push(rel('>=', value, num(0)), rel('<', value, num(0)));
        else if (!bounds.length) bounds.push(rel('>=', value, value));
        const piece = combineArcs(
            bounds.map((n) => {
                if (!trigAtom(value)) return periodicInequality(n, v)?.cycle;
                // A failed elementary bound must not recursively substitute itself.
                const chart = trigSignChart(n, v);
                return chart && chartIntervals(chart, n.op).cycle;
            }),
            all ? 'or' : 'and',
        );
        if (!piece) return null;
        rows.push(piece);
    }
    return rows.length ? combineArcs(rows, 'or') : constantArcs(false);
}

// Map each interval of admissible function values back to angles.
// For an existing half-angle chart only replace its proof if the two
// independently computed periodic sets agree.
function substitutionReduction(node, v, withSteps, original) {
    const data = valueReduction(node, v, withSteps, !!original);
    if (!data) return null;
    const { atom, bounded, name, values, steps } = data;
    const cases = [];
    for (const part of values.parts) {
        const piece = new IntervalSet([part]);
        const angles = trigPreimage(atom, piece, v);
        if (!angles) return null;
        cases.push({ piece, angles });
    }
    const image = cases.length
        ? combineArcs(
              cases.map((c) => c.angles),
              'or',
          )
        : constantArcs(false);
    if (!image) return null;
    const cycle = reduceArcs(image);
    if (original) {
        const diff = arcDifference(original, cycle);
        if (!diff?.lost.set.isEmpty() || !diff.added.set.isEmpty()) return null;
    }
    if (!withSteps) return { cycle, steps: [] };
    steps.push(
        step({
            title: msg('solve.trigIneq.back'),
            rule: 'trig-back',
            tex: eachLanguage((l) => membership(atom, values, l)),
            text: bounded ? msg('solve.trigIneq.intersection', { name }) : msg('solve.trigIneq.returnUnbounded'),
            sub: cases.map(({ piece, angles }) => {
                const answer = arcAnswer(angles, v).tex;
                return step({
                    title: msg('solve.trigIneq.oneRange'),
                    rule: 'trig-arc',
                    tex: eachLanguage((l) => membership(atom, piece, l) + '\\quad\\Rightarrow\\quad ' + answer[l]),
                });
            }),
        }),
    );
    return { cycle, steps };
}

const flip = { '<': '>', '>': '<', '<=': '>=', '>=': '<=', '=': '=', '!=': '!=' };

function deriveBoundary(node, chart, v) {
    if (chart.fixed) return [step({ title: msg('solve.trigIneq.fixed'), tex: chart.fixed, rule: 'trig-constant' })];
    if (chart.name) {
        const isolated = rel(chart.sign < 0 ? flip[node.op] : node.op, chart.atom, simpOr(chart.value));
        const steps = chart.phase ? auxiliarySteps(chart.phase) : [];
        if (!nodeEquals(node, isolated)) {
            steps.push(
                step({
                    title: msg('solve.trigIneq.isolate'),
                    rule: 'isolate-trig',
                    tex: isolated,
                    text: chart.sign < 0 && node.op !== '=' && node.op !== '!=' ? msg('solve.trigIneq.flip') : undefined,
                }),
            );
        }
        if (chart.phase && !chart.cuts.some((cut) => cut.at === 0)) {
            steps.push(step({ title: msg('solve.trigIneq.compareRange'), text: msg('solve.trigIneq.range'), tex: isolated }));
            return steps;
        }
        const key = { sin: 'solve.trigIneq.sine', cos: 'solve.trigIneq.cosine', tan: 'solve.trigIneq.tangent', cot: 'solve.trigIneq.cotangent' }[chart.name];
        steps.push(step({ title: msg('solve.trigIneq.boundary'), tex: rel('=', isolated.lhs, isolated.rhs), text: msg(key) }));
        if (chart.principal) {
            const label = v === 'alpha' ? '\\beta' : '\\alpha';
            const k = v === 'k' ? 'n' : 'k';
            steps.push(
                step({
                    title: msg('solve.trigIneq.principal'),
                    rule: 'inverse-angle',
                    tex: eachLanguage((l) => label + ' = ' + tex(piNode(chart.principal), l)),
                    text: msg('solve.trigIneq.keepExact'),
                }),
            );
            const repeated = chart.name === 'sin' || chart.name === 'cos';
            const family =
                chart.name === 'sin'
                    ? label + ' + 2\\pi ' + k + ',\\quad \\pi - ' + label + ' + 2\\pi ' + k
                    : chart.name === 'cos'
                      ? '\\pm ' + label + ' + 2\\pi ' + k
                      : label + ' + \\pi ' + k;
            steps.push(
                step({
                    title: msg('solve.trigIneq.allBoundaries'),
                    rule: 'inverse-branches',
                    tex: eachLanguage(
                        (l) =>
                            tex(chart.atom.args[0], l) + (chart.name === 'sin' ? '\\in\\{' + family + '\\}' : '=' + family) + ',\\quad ' + k + '\\in\\mathbb Z',
                    ),
                    text: msg(repeated ? 'solve.trigIneq.reflect' : 'solve.trigIneq.oneBranch'),
                }),
            );
        }
        return steps;
    }
    const t = v === 't' ? 'u' : 't';
    const theta = simpOr(add(mul(num(chart.arg.k), sym(v)), piNode(chart.arg.s)));
    const { n, d } = chart.fraction;
    const factor = n.gcd(d);
    const numerator = n.divmod(factor).q.toNode(t),
        denominator = d.divmod(factor).q.toNode(t);
    const difference = numValue(node.rhs)?.isZero() ? node.lhs : add(node.lhs, neg(node.rhs));
    return [
        step({
            title: msg('solve.trigIneq.substitution'),
            rule: 'trig-rational-sign',
            tex: eachLanguage((l) => '\\theta = ' + tex(theta, l) + ',\\quad ' + t + '=\\tan\\frac{\\theta}{2}'),
            text: msg('solve.trigIneq.half', { t }),
            sub: [
                step({
                    title: msg('solve.trigIneq.difference'),
                    tex: rel('=', difference, simpOr(div(numerator, denominator))),
                    text: msg('solve.trigIneq.multiplicity'),
                }),
            ],
        }),
    ];
}

function chartSteps(node, v, chart, data) {
    const { cells, zeros, poles, period, cycle } = data;
    const steps = [];
    const list = (points) => eachLanguage((l) => tex(sym(v), l) + ' \\in ' + intervalTex(IntervalSet.points(points.map(piNode)), l));
    const substitution = !chart.fixed && !chart.name && !poles.length && substitutionReduction(node, v, true, cycle)?.steps;
    const constant = chart.cuts.every((c) => c.after === 0);
    steps.push(
        step({
            title: msg('solve.trigIneq.cycle'),
            rule: 'trig-period',
            tex: eachLanguage((l) => tex(node, l) + ',\\quad T=' + tex(piNode(period), l)),
            text: msg(substitution ? 'solve.trigIneq.valuePeriod' : chart.name || chart.fixed ? 'solve.trigIneq.unit' : 'solve.trigIneq.rational'),
        }),
    );
    steps.push(...(substitution || deriveBoundary(node, chart, v)));
    if (poles.length) steps.push(step({ title: msg('solve.trigIneq.poles'), tex: list(poles), rule: 'trig-poles', text: msg('solve.trigIneq.polesText') }));
    if (zeros.length && !constant)
        steps.push(
            step({
                title: msg('solve.trigIneq.zeros'),
                tex: list(zeros),
                rule: 'trig-zeros',
                text: msg(holds(node.op, 0) ? 'solve.trigIneq.include' : 'solve.trigIneq.exclude'),
            }),
        );
    steps.push(
        step({
            title: msg('solve.trigIneq.signs'),
            rule: 'trig-signs',
            tex: eachLanguage((l) =>
                cells
                    .map(
                        (c) =>
                            '(' +
                            tex(piNode(c.lo), l) +
                            notation(l).intervalTex +
                            tex(piNode(c.hi), l) +
                            ')\\!:\\ ' +
                            (c.sign > 0 ? '+' : c.sign < 0 ? '-' : '0'),
                    )
                    .join(';\\quad '),
            ),
            text: msg(
                constant
                    ? 'solve.trigIneq.zero'
                    : node.op === '!='
                      ? 'solve.trigIneq.nonzero'
                      : node.op === '='
                        ? 'solve.trigIneq.onlyZeros'
                        : node.op.startsWith('>')
                          ? 'solve.trigIneq.positive'
                          : 'solve.trigIneq.negative',
            ),
        }),
    );
    steps.push(
        step({
            title: msg('solve.trigIneq.repeat'),
            rule: 'trig-repeat',
            tex: arcAnswer(cycle, v).tex,
            text: period.eq(cycle.period) ? msg('solve.trigIneq.repeatText') : msg('solve.trigIneq.shorter', { period: texB(piNode(cycle.period)) }),
        }),
    );
    return steps;
}

function directChart(node, v) {
    const chart = trigSignChart(node, v);
    if (chart?.name) return chart;
    const harmonic = harmonicChart(node, v);
    if (!chart) return harmonic;
    if (!harmonic?.phase) return chart;
    // Keep the original sign chart unless the shifted sine agrees everywhere.
    const diff = arcDifference(chartIntervals(chart, node.op).cycle, chartIntervals(harmonic, node.op).cycle);
    return diff?.lost.set.isEmpty() && diff.added.set.isEmpty() ? harmonic : chart;
}

function signPairs(op, quotient) {
    if (op === '!=') return [['!=', '!=']];
    if (op === '=') {
        if (quotient) return [['=', '!=']];
        // Cover the domain of the other factor even when one factor vanishes.
        return [
            ['=', '>='],
            ['=', '<'],
            ['>=', '='],
            ['<', '='],
        ];
    }
    const allowZero = !quotient && op.endsWith('=');
    return [
        [op, allowZero ? '>=' : '>'],
        [flip[op], allowZero ? '<=' : '<'],
    ];
}

// Two different functions need no common substitution when the comparison
// is against zero. Intersect both sign conditions, including their domains,
// before taking the union. The factors must each be solvable independently.
function signCases(node, v, withSteps) {
    if (node.type !== 'rel' || nodeSize(node) > 200) return null;
    const flipped = numValue(node.lhs)?.isZero();
    if (!flipped && !numValue(node.rhs)?.isZero()) return null;
    const op = flipped ? flip[node.op] : node.op;
    const expression = flipped ? node.rhs : node.lhs;
    const quotient = expression.type === 'div';
    if (!quotient && !(expression.type === 'mul' && expression.args.length === 2)) return null;
    const factors = quotient ? [expression.num, expression.den] : expression.args;
    const cases = [];
    for (const pair of signPairs(op, quotient)) {
        const conditions = pair.map((sign, i) => rel(sign, factors[i], num(0)));
        const results = conditions.map((condition) => {
            const chart = directChart(condition, v);
            return chart ? chartIntervals(chart, condition.op).cycle : substitutionReduction(condition, v, false)?.cycle;
        });
        const cycle = combineArcs(results, 'and');
        if (!cycle) return null;
        cases.push({ conditions, results, cycle });
    }
    const union = combineArcs(
        cases.map((p) => p.cycle),
        'or',
    );
    if (!union) return null;
    const steps = withSteps
        ? [
              step({
                  title: msg('solve.trigIneq.splitSigns'),
                  rule: 'trig-sign-cases',
                  tex: node,
                  text: msg(quotient ? 'solve.trigIneq.quotientSigns' : 'solve.trigIneq.productSigns'),
                  sub: cases.map(({ conditions, results, cycle }) =>
                      step({
                          title: msg('solve.inequality.intersect'),
                          rule: 'trig-sign-case',
                          tex: eachLanguage(
                              (l) => conditions.map((c) => tex(c, l)).join(',\\quad ') + '\\quad\\Rightarrow\\quad ' + arcAnswer(cycle, v).tex[l],
                          ),
                          sub: results.map((r, i) =>
                              step({
                                  title: msg('solve.trigIneq.condition'),
                                  tex: eachLanguage((l) => tex(conditions[i], l) + '\\quad\\Rightarrow\\quad ' + arcAnswer(r, v).tex[l]),
                              }),
                          ),
                      }),
                  ),
              }),
          ]
        : [];
    return { cycle: reduceArcs(union), steps };
}

export function periodicInequality(node, v, steps = false) {
    if (node.type === 'chain') {
        const parts = node.ops.map((op, i) => periodicInequality(rel(op, node.items[i], node.items[i + 1]), v, steps));
        if (parts.some((p) => !p)) return null;
        const cycle = combineArcs(
            parts.map((p) => p.cycle),
            'and',
        );
        if (!cycle) return null;
        return {
            cycle: reduceArcs(cycle),
            steps: steps
                ? [
                      step({ title: msg('solve.inequality.double_inequality_is_system_of_two'), tex: node }),
                      ...parts.map((p) => step({ title: msg('solve.trigIneq.condition'), tex: arcAnswer(p.cycle, v).tex, rule: 'chain-part', sub: p.steps })),
                      step({ title: msg('solve.inequality.intersect'), tex: arcAnswer(cycle, v).tex }),
                  ]
                : [],
        };
    }
    if (nodeSome(node, (n) => n.type === 'fn' && n.name === 'abs' && freeVars(n).includes(v))) return absoluteCases(node, v, steps, periodicInequality);
    const chart = directChart(node, v);
    if (!chart) {
        const reduced = substitutionReduction(node, v, steps) ?? signCases(node, v, steps);
        if (reduced && steps)
            reduced.steps.push(
                step({
                    title: msg('solve.trigIneq.repeat'),
                    rule: 'trig-repeat',
                    tex: arcAnswer(reduced.cycle, v).tex,
                    text: msg('solve.trigIneq.repeatText'),
                }),
            );
        return reduced;
    }
    const data = chartIntervals(chart, node.op);
    return { cycle: data.cycle, steps: steps ? chartSteps(node, v, chart, data) : [] };
}

export function solvePeriodicInequality(node, v, range, withSteps) {
    const result = periodicInequality(node, v, withSteps);
    if (!result) return unsupported();
    const { cycle, steps } = result;
    const type = 'trig';
    if (range) {
        const set = selectArcs(cycle, range);
        if (!set) return { reason: msg('solve.trigIneq.rangeLimit'), steps };
        if (withSteps)
            steps.push(
                step({
                    title: msg('solve.trigIneq.restrict'),
                    rule: 'trig-restrict',
                    tex: eachLanguage((l) => tex(sym(v), l) + ' \\in ' + intervalTex(range, l)),
                    text: msg('solve.trigIneq.restrictText'),
                }),
            );
        return { set, type, steps };
    }
    if (fullArcs(cycle) || cycle.set.isEmpty()) return { type, steps, set: cycle.set.isEmpty() ? IntervalSet.empty() : IntervalSet.all() };
    // The public descriptor is in radians. Never pass a single period off
    // as the entire solution or place it in the ordinary IntervalSet field.
    const periodic = { period: piNode(cycle.period), base: radians(cycle.set) };
    return { type, steps, periodic, answer: arcAnswer(cycle, v) };
}
