// A consumer of the package in TypeScript: compiles against the generated declarations (npm run types:check).
import {
    solveEquation,
    solveInequality,
    solveSystem3,
    solveWithParameter,
    studyFunction,
    parseIntervalSet,
    integrate,
    derivativeAt,
    limit,
    checkRoot,
    step,
    msg,
    localize,
    parse,
    toTex,
    Q,
    type Step,
    type Node,
    type Result,
} from '../../types/index.js';

const triples = solveSystem3('x+y+z=6; xy+xz+yz=11; xyz=6');
if (triples.ok && triples.kind === 'solutions') {
    const z: Node = triples.solutions[0].z;
    void [z, triples.vars];
}

const r = solveEquation('x^2 = 4');
if (r.ok) {
    const kind: 'roots' | 'none' | 'all' | 'set' = r.kind;
    const first: Node = r.roots[0].node;
    const s: Step = r.steps[0];
    const title: string = s.title.in('en');
    void [kind, first, title, r.answer.tex, r.answer.text];
} else {
    const why: 'invalid' | 'unsupported' = r.kind;
    void [why, r.reason, r.pos];
}

const F: Result<'antiderivative', { result: Node }> = integrate('x e^x');
if (F.ok) void toTex(F.result, { lang: 'en' });

const slope = derivativeAt('x^2', 'x', 3);
if (slope.ok) void [toTex(slope.result), toTex(slope.derivative), toTex(slope.at)];

const L = limit('sin(x)/x', 'x', 0);
if (L.ok && L.kind === 'value') void L.value;

const c = checkRoot('x^2 = 4', 'x', 2);
if (c.ok) void (c.isRoot ? c.why : null);

const own: Step = step({ title: msg('api.unsupported'), tex: parse('x^2'), rule: 'demo', data: { k: 1 } });
void localize(own, 'en');
void Q.of('3/4').add(1).toTex();

import { checkStep, checkSolution, type StepCheck, type SolutionCheck } from '../../types/index.js';
const work: SolutionCheck = checkSolution(['x(x-2)=0', parse('x-2=0'), 'x=2'], { lang: 'en' });
const diagnosis: StepCheck = work.checks[0];
void [diagnosis.feedback.in('en'), diagnosis.lost?.toText(), work.firstIssueLine, work.valid];
const pair = checkStep('x^2=4', 'x=2');
if (pair.ok) void pair.answer.text;
else void pair.reason;

void [diagnosis.part, work.complete, work.hint?.in('ru'), work.vars?.length];

void [diagnosis.lostPairs?.[0].x, diagnosis.addedPairs?.[0].y];

void diagnosis.caseLine;

const parameter = solveWithParameter('(a-1)x^2=0', { want: 'infinite-roots' });
if (parameter.ok) {
    const value: number = parameter.rootCounts[0].count;
    void [value, parameter.rootCounts[0].set.toText('en')];
}
void checkStep('ty^2+4y+1=0', 't=0 or t=4', { param: 't', v: 'y', want: 'one-root' });

const periodic = solveInequality('sin(x)>0');
if (periodic.ok && periodic.kind === 'periodic') {
    const period: Node = periodic.periodic.period;
    const noFiniteSet: null = periodic.set;
    void [period, noFiniteSet, periodic.periodic.base.contains(0)];
}

const exactAngles = parseIntervalSet('[asin(1/3);pi-asin(1/3)]');
void exactAngles.contains('pi/2');

const study = studyFunction('x+1/x','x',{lang:'en'});
if(study.ok) {
    const derivative:Node|null = study.derivative;
    const period:Node|undefined=study.period;
    void [period,study.window?.contains(0),study.limits?.[0]?.side,study.horizontal?.length,study.oblique?.length,study.jumps?.isEmpty()];
    void [derivative, study.increasing.contains(3), study.range.toText('ru'),study.inflections?.isEmpty()];
}
