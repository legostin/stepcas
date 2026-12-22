// calculus/study — exact variation, local extrema and range on the original real domain.
import { asNode } from '../../core/parse.js';
import { nodeSize, substitute, rel, num } from '../../core/ast.js';
import { trySimplify } from '../../core/safe.js';
import { toText, toTex } from '../../core/print.js';
import { step } from '../../core/steps.js';
import { msg, eachLanguage, inLanguage } from '../../i18n/index.js';
import { intervalTex, intervalText, IntervalSet, solveEquation, arcAnswer } from '../../solve/index.js';
import { checkExpr } from '../display.js';
import { derivative } from '../derivative/index.js';
import { studyProfile } from './profile.js';
import { cycleOf } from './waves.js';
export { studyWork } from './work.js';

const tell = (key) => msg(`calculus.study.${key}`);
const tex = (n, l) => toTex(n, { lang: l });
const lines = (list) => list.filter(Boolean).join(' \\\\ ');
const arrows = ['\\searrow', '\\rightarrow', '\\nearrow'];
function format(p, set, l, math = true) {
    if (!p.period) return math ? intervalTex(set, l) : intervalText(set, l);
    const a = arcAnswer(cycleOf(set, p.period), p.v);
    return inLanguage(math ? a.tex : a.text, l).replace(/^[a-z] (?:\\in|∈) /, '');
}
const signs = (p, name, s, l) => lines(['positive', 'negative', 'zero'].map((key, i) => name + ['>', '<', '='][i] + '0\\ :\\ ' + format(p, s[key], l)));
const extrema = (p, l) => lines([p.v.toUpperCase() + '_{\\max}=' + format(p, p.maxima, l), p.v.toUpperCase() + '_{\\min}=' + format(p, p.minima, l)]);

// A simplified derivative may have a larger domain than the original
// function. Only attach an equation derivation if its entire set agrees.
export function stationarySteps(graph, v) {
    if (
        !graph.signs.zero.isFinite() ||
        graph.signs.zero.isEmpty() ||
        graph.patches.length !== 1 ||
        graph.radical ||
        graph.analytic ||
        graph.patches[0].N.degree > 5
    )
        return;
    try {
        const solved = solveEquation(rel('=', graph.patches[0].derivative, num(0)), v, { steps: true });
        if (solved.kind !== 'roots' || solved.numeric || solved.families?.length || solved.roots.some((t) => t.approxOnly)) return;
        const set = IntervalSet.points(solved.roots.map((t) => t.node));
        if (set.minus(graph.signs.zero).isEmpty() && graph.signs.zero.minus(set).isEmpty()) return solved.steps;
    } catch {
        // The exact chart can still stand on its own.
    }
}

function explain(node, { features: p, graph: g, second }, answer) {
    const result = [];
    const v = p.v,
        f = 'f(' + v + ')';
    function push(key, formula, why, sub) {
        result.push(step({ title: tell(key), rule: 'study-' + key, tex: formula && eachLanguage(formula), text: why && tell(why), sub }));
    }
    if (p.period) push('period', (l) => lines(['T=' + tex(p.period, l), f + '=f(' + v + '+T)', v + '\\in ' + intervalTex(p.window, l)]), 'repeat');
    push('domain', (l) => lines([f + '=' + tex(node, l), 'D(f)=' + format(p, p.domain, l)]), g.analytic ? 'original' : 'restrict');
    if (!p.holes.isEmpty())
        push(
            'holes',
            (l) =>
                lines(
                    p.holes.pointList.map(
                        ({ node: t }) =>
                            '\\lim_{' +
                            v +
                            '\\to ' +
                            tex(t, l) +
                            '}' +
                            f +
                            '=' +
                            tex(
                                p.limits?.find((u) => typeof u.at !== 'string' && IntervalSet.point(u.at).contains(t))?.value ??
                                    trySimplify(substitute(p.expr, { [v]: t })),
                                l,
                            ),
                    ),
                ),
            g.analytic?.inverse ? 'commonLimit' : 'cancel',
        );
    if (p.limits?.length) {
        const bound = (n, l) => (typeof n === 'string' ? (n === 'inf' ? '+' : '-') + '\\infty' : tex(n, l));
        push(
            'limits',
            (l) =>
                lines(
                    p.limits.map(
                        (t) =>
                            '\\lim_{' +
                            v +
                            '\\to ' +
                            bound(t.at, l) +
                            (typeof t.at === 'string' ? '' : t.side === 'left' ? '^{-}' : '^{+}') +
                            '}' +
                            f +
                            '=' +
                            bound(t.value, l),
                    ),
                ),
            g.analytic.inverse ? 'principalEnds' : 'endpoint',
        );
    }
    if (p.jumps && !p.jumps.isEmpty()) push('jumps', (l) => v + '\\in ' + format(p, p.jumps, l), 'unequal');
    if (!p.poles.isEmpty()) push('poles', (l) => v + '\\in ' + format(p, p.poles, l), g.analytic ? 'diverges' : 'denominator');
    if (p.horizontal?.length) push('asymptote', (l) => lines(p.horizontal.map((n) => 'y=' + tex(n, l))), 'horizontal');
    else if (p.oblique?.length) push('oblique', (l) => lines(p.oblique.map((n) => 'y=' + tex(n, l))), 'lineLimit');
    else if (p.asymptote) push('asymptote', (l) => 'y=' + tex(p.asymptote, l), 'division');
    if (p.signs) push('values', (l) => signs(p, f, p.signs, l), 'zeros');
    else push('noValues', null, 'limited');
    const formulas = (name, expressions, l) =>
        lines(
            expressions.map((n, i) => name + '=' + tex(n, l) + (expressions.length > 1 ? '\\quad ' + v + '\\in ' + intervalTex(g.patches[i].domain, l) : '')),
        );
    const extension = g.analytic?.extended;
    if (extension)
        push('extend', (l) => '\\sqrt{' + tex(extension.radicand, l) + '}=' + tex(extension.factor, l) + '\\cdot ' + tex(extension.root, l), 'meanValue');
    const onBranches = g.patches.length > 1;
    const sub = onBranches || p.slopeDomain.isEmpty() ? undefined : derivative(node, v, { steps: true }).steps;
    push(
        'slope',
        (l) =>
            lines([
                !p.slopeDomain.isEmpty() &&
                    formulas(
                        "f'(" + v + ')',
                        g.patches.map((b) => b.derivative),
                        l,
                    ),
                "D(f')=" + format(p, p.slopeDomain, l),
            ]),
        onBranches ? 'join' : 'inside',
        sub,
    );
    const a = g.analytic;
    if (a?.reason)
        push(
            'reduction',
            (l) =>
                lines([
                    a.inner && (a.logOf ? '\\ln f=' : 'u=') + tex(a.inner, l),
                    a.level && "f'=0\\iff e^{" + tex(a.level.arg, l) + '}=' + tex(a.level.target, l),
                    a.coordinate && a.coordinateName + '=' + tex(a.coordinate, l),
                    "\\operatorname{sgn} f'=\\operatorname{sgn}\\left(" +
                        (a.orientation < 0 ? '-\\left(' + tex(a.proof, l) + '\\right)' : tex(a.proof, l)) +
                        '\\right)',
                ]),
            a.reason,
        );
    push('slopeSigns', (l) => signs(p, "f'", p.derivativeSigns, l), 'chart', stationarySteps(g, v));
    push(
        'variation',
        (l) =>
            lines([
                '\\nearrow\\ ' + format(p, p.increasing, l),
                '\\searrow\\ ' + format(p, p.decreasing, l),
                !p.constant.isEmpty() && '\\rightarrow\\ ' + format(p, p.constant, l),
            ]),
        'open',
    );
    const heights = p.points.map((t) =>
        step({ title: tell(t.extremum ?? 'other'), tex: eachLanguage((l) => 'f(' + tex(t.at, l) + ')=' + tex(t.value, l)), data: t }),
    );
    push('extrema', (l) => extrema(p, l), 'strict', heights);
    if (second && !p.slopeDomain.isEmpty()) {
        push('curvature', (l) => lines([formulas("f''(" + v + ')', second.expressions, l), signs(p, "f''", p.secondSigns, l)]), 'second');
        push('inflections', (l) => v.toUpperCase() + '_{\\mathrm{infl}}=' + format(p, p.inflections, l), 'change');
    } else if (!second) push('noCurvature', null, 'limited');
    const images = p.pieces.map((t) =>
        step({
            title: tell('image'),
            tex: eachLanguage(
                (l) => v + '\\in ' + intervalTex(t.region, l) + '\\quad ' + arrows[t.slope + 1] + '\\quad ' + f + '\\in ' + intervalTex(t.image, l),
            ),
            data: t,
        }),
    );
    push('range', (l) => 'E(f)=' + intervalTex(p.range, l), 'combine', images);
    result.push(step({ title: tell('answer'), tex: answer.tex, rule: 'answer', final: true }));
    return result;
}

export function studyFunction(input, v = 'x', opts = {}) {
    const node = asNode(input, { lang: opts.lang });
    checkExpr(node);
    const profile = /^[a-z]$/.test(v) && !['e', 'i', 'f'].includes(v) && nodeSize(node) <= 600 && studyProfile(node, v);
    if (!profile) return { kind: 'unsupported', reason: tell('unsupported'), steps: [] };
    const p = profile.features;
    const answer = {
        tex: eachLanguage((l) =>
            lines([
                p.period && 'T=' + tex(p.period, l),
                'D(f)=' + format(p, p.domain, l),
                '\\nearrow\\ ' + format(p, p.increasing, l),
                '\\searrow\\ ' + format(p, p.decreasing, l),
                !p.constant.isEmpty() && '\\rightarrow\\ ' + format(p, p.constant, l),
                extrema(p, l),
                'E(f)=' + intervalTex(p.range, l),
            ]),
        ),
        text: eachLanguage((l) =>
            [
                p.period && 'T=' + toText(p.period, { lang: l }),
                'D(f)=' + format(p, p.domain, l, false),
                '↗ ' + format(p, p.increasing, l, false),
                '↘ ' + format(p, p.decreasing, l, false),
                !p.constant.isEmpty() && '→ ' + format(p, p.constant, l, false),
                v + '_max=' + format(p, p.maxima, l, false),
                v + '_min=' + format(p, p.minima, l, false),
                'E(f)=' + intervalText(p.range, l),
            ]
                .filter(Boolean)
                .join('\n'),
        ),
    };
    return { ...p, answer, steps: opts.steps === false ? [] : explain(node, profile, answer) };
}
