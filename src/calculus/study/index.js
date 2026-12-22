// calculus/study — exact variation, local extrema and range on the original real domain.
import { asNode } from '../../core/parse.js';
import { nodeSize, substitute, rel, num } from '../../core/ast.js';
import { trySimplify } from '../../core/safe.js';
import { toTex } from '../../core/print.js';
import { step } from '../../core/steps.js';
import { msg, eachLanguage } from '../../i18n/index.js';
import { intervalTex, intervalText, IntervalSet, solveEquation } from '../../solve/index.js';
import { checkExpr } from '../display.js';
import { derivative } from '../derivative/index.js';
import { studyProfile } from './profile.js';
export { studyWork } from './work.js';

const tell = (key) => msg(`calculus.study.${key}`);
const tex = (n, l) => toTex(n, { lang: l });
const lines = (list) => list.filter(Boolean).join(' \\\\ ');
const arrows = ['\\searrow', '\\rightarrow', '\\nearrow'];
const signs = (name, s, l) => lines(['positive', 'negative', 'zero'].map((key, i) => name + ['>', '<', '='][i] + '0\\ :\\ ' + intervalTex(s[key], l)));
const extrema = (p, l) => lines([p.v.toUpperCase() + '_{\\max}=' + intervalTex(p.maxima, l), p.v.toUpperCase() + '_{\\min}=' + intervalTex(p.minima, l)]);

// A simplified derivative may have a larger domain than the original
// function. Only attach an equation derivation if its entire set agrees.
export function stationarySteps(graph, v) {
    if (!graph.signs.zero.isFinite() || graph.signs.zero.isEmpty() || graph.patches.length !== 1 || graph.radical || graph.patches[0].N.degree > 5) return;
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
    push('domain', (l) => lines([f + '=' + tex(node, l), 'D(f)=' + intervalTex(p.domain, l)]), 'restrict');
    if (!p.holes.isEmpty())
        push(
            'holes',
            (l) =>
                lines(
                    p.holes.pointList.map(
                        ({ node: t }) => '\\lim_{' + v + '\\to ' + tex(t, l) + '}' + f + '=' + tex(trySimplify(substitute(p.expr, { [v]: t })), l),
                    ),
                ),
            'cancel',
        );
    if (!p.poles.isEmpty()) push('poles', (l) => v + '\\in ' + intervalTex(p.poles, l), 'denominator');
    if (p.asymptote) push('asymptote', (l) => 'y=' + tex(p.asymptote, l), 'division');
    if (p.signs) push('values', (l) => signs(f, p.signs, l), 'zeros');
    else push('noValues', null, 'limited');
    const formulas = (name, expressions, l) =>
        lines(
            expressions.map((n, i) => name + '=' + tex(n, l) + (expressions.length > 1 ? '\\quad ' + v + '\\in ' + intervalTex(g.patches[i].domain, l) : '')),
        );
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
                "D(f')=" + intervalTex(p.slopeDomain, l),
            ]),
        onBranches ? 'join' : 'inside',
        sub,
    );
    push('slopeSigns', (l) => signs("f'", p.derivativeSigns, l), 'chart', stationarySteps(g, v));
    push(
        'variation',
        (l) =>
            lines([
                '\\nearrow\\ ' + intervalTex(p.increasing, l),
                '\\searrow\\ ' + intervalTex(p.decreasing, l),
                !p.constant.isEmpty() && '\\rightarrow\\ ' + intervalTex(p.constant, l),
            ]),
        'open',
    );
    const heights = p.points.map((t) =>
        step({ title: tell(t.extremum ?? 'other'), tex: eachLanguage((l) => 'f(' + tex(t.at, l) + ')=' + tex(t.value, l)), data: t }),
    );
    push('extrema', (l) => extrema(p, l), 'strict', heights);
    if (second && !p.slopeDomain.isEmpty()) {
        push('curvature', (l) => lines([formulas("f''(" + v + ')', second.expressions, l), signs("f''", p.secondSigns, l)]), 'second');
        push('inflections', (l) => v.toUpperCase() + '_{\\mathrm{infl}}=' + intervalTex(p.inflections, l), 'change');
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
                'D(f)=' + intervalTex(p.domain, l),
                '\\nearrow\\ ' + intervalTex(p.increasing, l),
                '\\searrow\\ ' + intervalTex(p.decreasing, l),
                !p.constant.isEmpty() && '\\rightarrow\\ ' + intervalTex(p.constant, l),
                extrema(p, l),
                'E(f)=' + intervalTex(p.range, l),
            ]),
        ),
        text: eachLanguage((l) =>
            [
                'D(f)=' + intervalText(p.domain, l),
                '↗ ' + intervalText(p.increasing, l),
                '↘ ' + intervalText(p.decreasing, l),
                !p.constant.isEmpty() && '→ ' + intervalText(p.constant, l),
                v + '_max=' + intervalText(p.maxima, l),
                v + '_min=' + intervalText(p.minima, l),
                'E(f)=' + intervalText(p.range, l),
            ]
                .filter(Boolean)
                .join('\n'),
        ),
    };
    return { ...p, answer, steps: opts.steps === false ? [] : explain(node, profile, answer) };
}
