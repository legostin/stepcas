// Whole student submissions. Expected marks come from the constructions below,
// independently of the solver, the demo catalog and the task generators.
import fs from 'node:fs';
import { checkSolution } from '../src/index.js';

const pass = (text) => ({ text, kind: 'correct' });
const wrong = (text) => ({ text, kind: 'incorrect' });
const pending = (text) => ({ text, kind: 'conditional' });

function submissions(a, lang) {
    const b = a + 2,
        sum = a + b,
        product = a * b,
        A = a * a,
        B = b * b;
    const and = lang === 'ru' ? 'и' : 'and',
        or = lang === 'ru' ? 'или' : 'or',
        letWord = lang === 'ru' ? 'пусть' : 'let';
    const tasks = [];
    function add(topic, expected, problem, ...lines) {
        tasks.push({ topic, expected, problem, lines });
    }
    // A correct final line cannot repair an earlier sign mistake.
    const linear = '2x+' + a + '=' + 3 * a;
    add('Linear equations', 'finished', linear, pass('2x=' + 2 * a), pass('x=' + a));
    add('Linear equations', 'progress', linear, pass('2x=' + 2 * a));
    add('Linear equations', 'incorrect', linear, wrong('2x=' + 4 * a), wrong('x=' + a));
    add('Linear equations', 'invalid', linear, { text: '2x+ =' + a, kind: 'invalid' });
    const productEq = 'x(x-' + a + ')=0';
    add('Zero factors', 'finished', productEq, pass('x=0 ' + or + ' x-' + a + '=0'), pass('2) x=' + a));
    add('Zero factors', 'incorrect', productEq, wrong('x-' + a + '=0'), pass('x=' + a));
    add('Zero factors', 'incorrect', productEq, wrong('t=1/x'));
    const negative = '-2x>' + 2 * a;
    add('Inequalities', 'finished', negative, pass('x<-' + a));
    add('Inequalities', 'incorrect', negative, wrong('x>-' + a));
    add('Inequalities', 'incorrect', negative, wrong('x<=-' + a));
    // The extra solution 1-a is negative since a >= 2.
    const rootEq = 'sqrt(x+' + (A - a) + ')=x';
    const square = pending('x+' + (A - a) + '=x^2');
    add('Squaring', 'conditional', rootEq, square);
    add('Squaring', 'finished', rootEq, square, pass('x=' + a));
    add('Squaring', 'incorrect', rootEq, square, wrong('x=' + (1 - a)));
    const fraction = '(x^2-' + A + ')/(x-' + a + ')=' + 2 * a;
    add('Denominator restrictions', 'finished', fraction, pass('x+' + a + '=' + 2 * a + '; x!=' + a), pass('∅'));
    add('Denominator restrictions', 'incorrect', fraction, wrong('x+' + a + '=' + 2 * a), pass('x=' + a));
    // A and B are positive, distinct and have two real square roots each.
    const quartic = 'x^4-' + (A + B) + 'x^2+' + A * B + '=0';
    const t = pass(letWord + ' t=x^2');
    const quadratic = pass('t^2-' + (A + B) + 't+' + A * B + '=0');
    const alternatives = pass('t=' + A + ' ' + or + ' t=' + B);
    const cases = [t, quadratic, alternatives, pass('t=' + A + ':'), pass('  x=±' + a), pass('t=' + B + ':')];
    add('Substitution in equations', 'finished', quartic, ...cases, pass('  x=±' + b));
    add('Substitution in equations', 'incorrect', quartic, ...cases, wrong('  x=' + b));
    add('Substitution in equations', 'progress', quartic, t, quadratic, alternatives);
    add('Substitution in equations', 'incorrect', quartic, t, wrong('t^2-' + (A + B + 1) + 't+' + A * B + '=0'));
    const range = quartic.replace('=0', '<=0');
    add('Substitution in inequalities', 'finished', range, t, pass('t∈[' + A + ';' + B + ']'), pass('[-' + b + ';-' + a + ']∪[' + a + ';' + b + ']'));
    add('Substitution in inequalities', 'incorrect', range, t, wrong('t∈(' + A + ';' + B + ']'));
    const system = 'x+y=' + sum + ' ' + and + ' xy=' + product;
    const reduce = [pass('1) y=' + sum + '-x'), pass('2) x(' + sum + '-x)=' + product)];
    const first = [...reduce, pass('x=' + a + ':'), pass('  y=' + b)];
    add('Nonlinear cases', 'finished', system, ...first, pass('x=' + b + ':'), pass('  y=' + a));
    add('Nonlinear cases', 'incorrect', system, ...first, pass('x=' + b + ':'), wrong('  y=' + b));
    add('Nonlinear cases', 'conditional', system, ...reduce, pending('x=' + a + ':'), pass('  y=' + b));
    const radicals = 'sqrt(x)+sqrt(y)=' + sum + ' ' + and + ' sqrt(x)-sqrt(y)=-2';
    const letters = [
        pass('u=sqrt(x)'),
        pass('v=sqrt(y)'),
        pass('u+v=' + sum + ' ' + and + ' u-v=-2'),
        pass('1) 2u=' + 2 * a),
        pass('1) u=' + a),
        pass('2) v=' + b),
    ];
    add('Two substitutions', 'progress', radicals, ...letters);
    add('Two substitutions', 'finished', radicals, ...letters, pass('1) x=' + A), pass('2) y=' + B));
    add('Two substitutions', 'incorrect', radicals, ...letters, wrong('1) x=' + a));
    // The old unsupported transition is now an exact mismatch.
    add('Periodic answers', 'incorrect', 'x^2=' + A, wrong('sin(x)=0'));
    const zero = 'sin(' + a + 'x)=0';
    const angle = pass(a + 'x=pi*k');
    add('Periodic answers', 'progress', zero, angle);
    add('Periodic answers', 'finished', zero, angle, pass('x=pi*(n+1)/' + a + ', n∈ℤ'));
    add('Periodic answers', 'incorrect', zero, angle, wrong('x=2pi*k/' + a));
    add('Periodic answers', 'incorrect', zero, wrong('x=0'));
    add('Periodic answers', 'incorrect', zero, wrong('x=pi*k/' + 2 * a));
    const half = 'sin(' + a + 'x)=1/2';
    const firstArc = 'x=pi/' + 6 * a + '+2pi*k/' + a;
    const bothArcs = pass(firstArc + ' ' + or + ' x=5pi/' + 6 * a + '+2pi*k/' + a);
    add('Alternating indices', 'finished', half, bothArcs, pass('x=(-1)^k*pi/' + 6 * a + '+pi*k/' + a));
    add('Alternating indices', 'incorrect', half, wrong(firstArc));
    add('Alternating indices', 'incorrect', half, bothArcs, wrong('x=(-1)^(k+1)*pi/' + 6 * a + '+pi*k/' + a));
    const arc = 'sin(x)=0; x∈(0;' + a + 'pi]';
    const general = pass('x=pi*k');
    const points = Array.from({ length: a }, (_, i) => i + 1 + 'pi');
    add('Interval endpoints', 'finished', arc, general, pass(points.join('; ')));
    add('Interval endpoints', 'incorrect', arc, general, wrong('0; ' + points.join('; ')));
    add('Interval endpoints', 'incorrect', arc, general, wrong(points.slice(0, -1).join('; ')));
    // The height on the unit circle is at least 1/2 on [pi/6,5pi/6].
    const high = '2sin(' + a + 'x)>=1';
    const reduced = pass('sin(' + a + 'x)>=1/2');
    const left = 'pi/' + 6 * a + '+2pi*k/' + a,
        right = '5pi/' + 6 * a + '+2pi*k/' + a;
    const arcLine = 'x∈[' + left + '; ' + right + ']';
    add('Repeating intervals', 'finished', high, reduced, pass(left + '<=x<=' + right), pass(arcLine));
    add('Repeating intervals', 'incorrect', high, reduced, wrong('x∈(' + left + '; ' + right + ']'));
    add('Repeating intervals', 'incorrect', high, wrong('x∈[pi/' + 6 * a + '; 5pi/' + 6 * a + ']'));
    add('Repeating intervals', 'incorrect', '-2sin(' + a + 'x)<=-1', wrong('sin(' + a + 'x)<=1/2'), wrong(arcLine));
    const tangent = 'tan(' + a + 'x)>=1';
    const rising = 'x∈[pi/' + 4 * a + '+pi*m/' + a + '; pi/' + 2 * a + '+pi*m/' + a;
    add('Poles and brackets', 'finished', tangent, pass(rising + ')'));
    add('Poles and brackets', 'incorrect', tangent, wrong(rising + ']'));
    const fractionTrig = 'sin(' + a + 'x)/sin(' + a + 'x)>0';
    add('Poles and brackets', 'finished', fractionTrig, pass('sin(' + a + 'x)!=0'), pass('x∈(pi*n/' + a + '; pi*(n+1)/' + a + ')'));
    add('Poles and brackets', 'incorrect', fractionTrig, wrong('ℝ'));
    const onSegment = 'sin(' + a + 'x)>=0; x∈[0;2pi/' + a + ']';
    const firstPiece = '[0; pi/' + a + ']';
    add('Isolated endpoints', 'finished', onSegment, pass(firstPiece + ' ∪ {2pi/' + a + '}'));
    add('Isolated endpoints', 'incorrect', onSegment, wrong(firstPiece));
    const double = 'sin(' + 2 * a + 'x)';
    const productTrig = 'sin(' + a + 'x)cos(' + a + 'x)';
    add('Trig identities', 'identity', double, pass('2' + productTrig));
    add('Trig identities', 'incorrect', double, wrong(productTrig));
    const cancelled = 'tan(' + a + 'x)cos(' + a + 'x)';
    add('Trig identities', 'identity', cancelled, pass('sin(' + a + 'x); cos(' + a + 'x)!=0'));
    add('Trig identities', 'incorrect', cancelled, wrong('sin(' + a + 'x)'));
    // A non-table height has two distinct preimages on the circle.
    const height = '1/' + b;
    const sine = 'sin(x)=' + height;
    const named = pass(letWord + ' α=arcsin(' + height + ')');
    const alternate = pass('x=(-1)^k*α+pi*k');
    const plus = pass('x=α+2pi*k ' + or + ' x=pi-α+2pi*k');
    add('Inverse equations', 'finished', sine, named, plus, alternate);
    add('Inverse equations', 'incorrect', sine, named, wrong('x=α+2pi*k'));
    add('Inverse equations', 'incorrect', sine, wrong('x=pi/6+2pi*k'));
    add('Inverse equations', 'incorrect', 'x^2=' + A, wrong('sin(x)=1/3'));
    add('Complementary angles', 'finished', sine, pass('x=(-1)^k*(pi/2-acos(' + height + '))+pi*k'));
    add('Complementary angles', 'finished', 'tan(x)=' + a, pass('x=pi/2-atan(1/' + a + ')+pi*n'));
    add('Complementary angles', 'incorrect', 'tan(x)=' + a, wrong('x=atan(1/' + a + ')+pi*n'));
    const above = 'sin(x)>' + height;
    add('Inverse inequalities', 'finished', above, named, pass('α+2pi*n<x<pi-α+2pi*n'), pass('x∈(α;pi-α)+2pi*n'));
    add('Inverse inequalities', 'incorrect', above, named, wrong('x∈[α;pi-α]+2pi*n'));
    add('Inverse inequalities', 'incorrect', above, named, wrong('x∈(α;pi-α)+pi*n'));
    add('Inverse inequalities', 'finished', 'cos(x)>=' + height, pass('x∈[-acos(' + height + ');acos(' + height + ')]+2pi*n'));
    const segment = above + '; x∈[0;pi]';
    add('Inverse bounds', 'finished', segment, named, pass('(α;pi-α)'));
    add('Inverse bounds', 'incorrect', segment, named, wrong('(α;pi-α]'));
    add('Inverse bounds', 'finished', sine + '; x∈(asin(' + height + ');pi]', named, pass('{pi-α}'));
    const squareTrig = B + 'sin(x)^2>=1';
    const sub = pass('t=sin(x); -1<=t<=1');
    const both = '[-1;-' + height + ']∪[' + height + ';1]';
    add('Inverse substitution', 'finished', squareTrig, sub, pass(B + 't^2>=1'), pass('t∈' + both), named, pass('x∈[α;pi-α]+pi*k'));
    add('Inverse substitution', 'incorrect', squareTrig, sub, pass(B + 't^2>=1'), wrong('t∈[' + height + ';1]'));
    // The denominator changes sign at -1/2. Keeping only the positive
    // branch loses a full arc. A common factor still excludes its zeros.
    const numTrig = b + 'sin(x)-1';
    const frac = '(' + numTrig + ')/(2sin(x)+1)>=0';
    const ratio = pass('(' + b + 't-1)/(2t+1)>=0');
    const intervals = pass('t∈[-1;-1/2)∪[' + height + ';1]');
    const bothSigns = pass('x∈[α;pi-α]+2pi*k ∪ (7pi/6;11pi/6)+2pi*k');
    add('Sine fractions', 'finished', frac, sub, ratio, intervals, named, bothSigns);
    add('Sine fractions', 'finished', frac, pass('(' + numTrig + ')(2sin(x)+1)>=0; 2sin(x)+1!=0'), named, bothSigns);
    add('Sine fractions', 'incorrect', frac, sub, ratio, wrong('t∈[-1;-1/2]∪[' + height + ';1]'));
    add('Sine fractions', 'incorrect', frac, wrong(numTrig + '>=0; 2sin(x)+1!=0'));
    const hole = '(' + numTrig + ')^2/(' + numTrig + ')>=0';
    add('Canceled factors', 'finished', hole, sub, pass(b + 't-1>=0; ' + b + 't-1!=0'), pass('t>' + height), named, pass('x∈(α;pi-α)+2pi*k'));
    add('Canceled factors', 'incorrect', hole, sub, wrong(b + 't-1>=0'));
    add('Canceled factors', 'identity', '(' + numTrig + ')/(' + numTrig + ')', pass('1; ' + numTrig + '!=0'));
    add('Canceled factors', 'incorrect', '(' + numTrig + ')/(' + numTrig + ')', wrong('1'));
    const tangentFraction = '(tan(x)-' + a + ')/(tan(x)+' + b + ')<=0';
    const replaceT = pass('t=tan(x)');
    add('Tangent fractions', 'finished', tangentFraction, replaceT, pass('t∈(-' + b + ';' + a + ']'), pass('x∈(-atan(' + b + ');atan(' + a + ')]+pi*k'));
    add('Tangent fractions', 'incorrect', tangentFraction, replaceT, wrong('t∈[-' + b + ';' + a + ']'));
    const mixed = '(' + numTrig + ')/(' + b + 'cos(x)-1)>=0; x∈[0;2pi]';
    const beta = pass('β=acos(' + height + ')');
    const split = pass('(sin(x)>=' + height + ' ' + and + ' cos(x)>' + height + ') ' + or + ' (sin(x)<=' + height + ' ' + and + ' cos(x)<' + height + ')');
    add('Mixed trig signs', 'finished', mixed, split, named, beta, pass('[α;β) ∪ [pi-α;2pi-β)'));
    add('Mixed trig signs', 'incorrect', mixed, split, named, beta, wrong('[α;β] ∪ [pi-α;2pi-β)'));
    add('Mixed trig signs', 'incorrect', mixed, wrong('sin(x)>=' + height + '; cos(x)>' + height));
    add('Mixed trig signs', 'incorrect', mixed, split, named, beta, wrong('[α;β)'));
    // (a²-1, 2a, a²+1) is a right triangle. The sine wave passes
    // through height 2a at zero and at pi-2φ. Its peak is a²+1.
    const u = A - 1,
        v = 2 * a,
        radius = A + 1;
    const wave = u + 'sin(x)+' + v + 'cos(x)';
    const higher = wave + '>' + v;
    const radiusLine = pass('  R=sqrt(' + u + '^2+' + v + '^2)=' + radius);
    const phi = pass('  φ=atan(' + v + '/' + u + ')');
    const complementary = pass('φ=atan(' + u + '/' + v + ')');
    const coordinates = pass('  cos(φ)=' + u + '/R; sin(φ)=' + v + '/R');
    const rotated = pass('R sin(x+φ)>' + v);
    const shiftedArc = pass('x∈(0;pi-2φ)+2pi*k');
    add('Amplitude and phase', 'finished', higher, radiusLine, phi, coordinates, rotated, pass('sin(x+φ)>sin(φ)'), shiftedArc);
    add('Amplitude and phase', 'progress', higher, radiusLine, phi, coordinates);
    add('Amplitude and phase', 'incorrect', higher, wrong('R=sqrt(' + u + '^2+' + (v + 1) + '^2)=' + radius));
    add('Amplitude and phase', 'incorrect', higher, radiusLine, phi, wrong('sin(φ)=' + u + '/R'));
    add('Amplitude and phase', 'incorrect', higher, radiusLine, complementary, wrong('R sin(x+φ)>' + v));
    add('Rotated intervals', 'finished', higher, radiusLine, complementary, pass('R cos(x-φ)>' + v), pass('x∈(0;2φ)+2pi*k'));
    add('Rotated intervals', 'incorrect', higher, radiusLine, phi, rotated, wrong('x∈[0;pi-2φ)+2pi*k'));
    add('Rotated intervals', 'finished', higher + '; x∈[0;2pi]', phi, shiftedArc, pass('(0;pi-2φ)'));
    add('Rotated intervals', 'incorrect', higher + '; x∈[0;2pi]', phi, shiftedArc, wrong('(0;pi-2φ]'));
    const peak = wave + '>=' + radius;
    add('Peaks and roots', 'finished', peak, radiusLine, phi, pass('sin(x+φ)=1'), pass('x=pi/2-φ+2pi*n'));
    add('Peaks and roots', 'incorrect', peak, phi, wrong('x=pi/2-φ+pi*n'));
    add('Peaks and roots', 'finished', wave + '>' + radius, radiusLine, pass('∅'));
    const levelEq = wave + '=' + v;
    add('Peaks and roots', 'finished', levelEq, radiusLine, phi, pass('sin(x+φ)=sin(φ)'), pass('x=2pi*k ' + or + ' x=pi-2φ+2pi*k'));
    add('Peaks and roots', 'incorrect', levelEq, phi, wrong('x=2pi*k'));
    add('Rotation identities', 'identity', wave, radiusLine, phi, pass('R sin(x+φ)'), pass('R cos(x-atan(' + u + '/' + v + '))'));
    add('Rotation identities', 'incorrect', wave, radiusLine, phi, wrong('R sin(x-φ)'));
    const absEq = '|sin(x)|=' + height;
    const splitEq = pass('sin(x)=' + height + ' ' + or + ' sin(x)=-' + height);
    const acute = pass('  α=asin(' + height + ')');
    const bothHeights = pass('x=±α+pi*k');
    add('Absolute sine', 'finished', absEq, splitEq, acute, bothHeights);
    add('Absolute sine', 'progress', absEq, splitEq, acute);
    add('Absolute sine', 'incorrect', absEq, wrong('sin(x)=' + height));
    add('Absolute sine', 'incorrect', absEq, splitEq, acute, wrong('x=±α+2pi*k'));
    add('Absolute sine', 'finished', absEq + '; x∈[0;pi]', acute, bothHeights, pass('{α;pi-α}'));
    const absBand = '|sin(x)|<' + height;
    const splitBand = pass('-' + height + '<sin(x)<' + height);
    add('Absolute bounds', 'finished', absBand, splitBand, acute, pass('x∈(-α;α)+pi*k'));
    add('Absolute bounds', 'incorrect', absBand, splitBand, acute, wrong('x∈[-α;α)+pi*k'));
    add('Absolute bounds', 'incorrect', absBand, wrong('sin(x)<-' + height + ' ' + or + ' sin(x)<' + height));
    const absTan = '|tan(x)|>=' + a;
    const splitTan = pass('tan(x)<=-' + a + ' ' + or + ' tan(x)>=' + a);
    const tanAngle = pass('α=atan(' + a + ')');
    add('Absolute tangent', 'finished', absTan, splitTan, tanAngle, pass('x∈[α;pi/2)+pi*k ∪ (pi/2;pi-α]+pi*k'));
    add('Absolute tangent', 'incorrect', absTan, splitTan, tanAngle, wrong('x∈[α;pi-α]+pi*k'));
    const twoAbs = '|' + a + 'sin(x)|=|cos(x)|';
    const twoAngle = pass('α=atan(1/' + a + ')');
    add('Two absolute values', 'finished', twoAbs, pass(a + 'sin(x)=cos(x) ' + or + ' ' + a + 'sin(x)=-cos(x)'), twoAngle, bothHeights);
    add('Two absolute values', 'incorrect', twoAbs, twoAngle, wrong('x=α+pi*k'));
    powerSubmissions(a, b, and, or, letWord, add);
    parameterSubmissions(a, lang, and, or, add);
    graphSubmissions(a, or, add);
    radicalParameterSubmissions(a, lang, or, add);
    innerParameterSubmissions(a, or, add);
    rootPairSubmissions(a, or, add);
    radicalOrderSubmissions(a, lang, or, and, add);
    baseOrderSubmissions(a, lang, or, and, add);
    coordinateSubmissions(a, lang, or, and, add);
    vietaSubmissions(a, or, and, add);
    quadraticSubmissions(a, or, and, add);
    tripleSubmissions(a, or, and, add);
    cubicSubmissions(a, or, and, add);
    derivativeSubmissions(a, lang, add);
    integralSubmissions(a, lang, add);
    limitSubmissions(a, lang, add);
    studySubmissions(a, lang, add);
    add('Unsupported work', 'unsupported', 'x^2=' + A, { text: 'sin(x)=pi/4', kind: 'unsupported' });
    return tasks;
}

// Variation and range are independent claims. The same branch may have
// the correct derivative and a false maximum or an omitted boundary.
function studySubmissions(a, lang, add) {
    const ru = lang === 'ru',
        b = a * a,
        h = 2 * a,
        set = '{-' + a + ';' + a + '}',
        all = 'D(f)=R',
        high = 'max=∅',
        low = 'min=∅',
        whole = 'E(f)=R';
    const inc = ru ? 'возрастает: ' : 'increasing: ',
        dec = ru ? 'убывает: ' : 'decreasing: ',
        bend = ru ? 'перегибы=' : 'inflections=',
        holes = ru ? 'выколоты=' : 'holes=',
        poles = ru ? 'полюсы=' : 'poles=';
    const task = (f) => (ru ? 'исследовать(' : 'study(') + f + ', x)';
    const record = (topic, expected, f, ...rows) => add(topic, expected, task(f), ...rows.map((r) => (typeof r === 'string' ? pass(r) : r)));
    const cubic = 'x^3-' + 3 * b + 'x',
        dy = "f'=3x^2-" + 3 * b,
        outer = '(-inf;-' + a + ') U (' + a + ';inf)',
        inner = '(-' + a + ';' + a + ')';
    // Check each wrong intermediate claim even when followed by a repair.
    const expStudy = (...args) => record('Exponential variation', ...args);
    const product = a + '*x*exp(-x)',
        expSlope = "f'=" + a + '*(1-x)*exp(-x)';
    const peak = ['max=1', low, inc + 'x<1', dec + 'x>1', 'E(f)=(-inf;' + a + '/e]'];
    expStudy('finished', product, all, expSlope, 'max(1)=' + a + '/e', ...peak);
    expStudy('finished', product, all, 'lim(+inf)=0', bend + 2, ...peak);
    expStudy('progress', product, all, expSlope, "f'(x)=0", 'x=1');
    expStudy('incorrect', product, wrong("f'=" + a + '*(1+x)*exp(-x)'), expSlope, ...peak);
    expStudy('incorrect', product, wrong('max(1)=' + a + '/e+1/10^24'), 'max(1)=' + a + '/e');
    expStudy('incorrect', product, all, wrong('lim(-inf)=0'), 'lim(+inf)=0');
    expStudy('incorrect', product, expSlope, wrong(bend + 1), bend + 2);
    expStudy('incorrect', product, all, wrong('E(f)=(0;' + a + '/e]'), peak.at(-1));
    const bell = a + '*exp(-x^2)';
    expStudy('finished', bell, all, inc + 'x<0', dec + 'x>0', 'max=0', low, 'E(f)=(0;' + a + ']');
    expStudy('incorrect', bell, wrong('E(f)=[0;' + a + ']'), 'E(f)=(0;' + a + ']');
    const logistic = a + '/(1+exp(-x))',
        limit = 'lim(+inf)=' + a;
    expStudy('finished', logistic, all, inc + 'R', dec + '∅', low, high, 'lim(-inf)=0', limit, 'E(f)=(0;' + a + ')');
    expStudy('incorrect', logistic, wrong('lim(+inf)=0'), limit);

    const logStudy = (...args) => record('Logarithmic variation', ...args);
    const quotient = a + '*ln(x)/x',
        guard = 'D(f)=x>0',
        logSlope = "f'=" + a + '*(1-ln(x))/x^2';
    const logRows = [inc + '(0;e)', dec + 'x>e', 'max=e', low, 'E(f)=(-inf;' + a + '/e]'];
    logStudy('finished', quotient, guard, logSlope, 'max(e)=' + a + '/e', ...logRows);
    logStudy('finished', quotient, guard, 'lim(0+)=-inf', 'lim(+inf)=0', ...logRows);
    logStudy('progress', quotient, guard, logSlope, "f'(x)=0", 'x=e');
    logStudy('incorrect', quotient, guard, wrong('lim(0-)=-inf'), 'lim(0+)=-inf');
    logStudy('incorrect', quotient, wrong('D(f)=x!=0'), guard);
    logStudy('incorrect', quotient, wrong("f'=" + a + '*(ln(x)-1)/x^2'), logSlope);
    logStudy('incorrect', quotient, guard, logSlope, wrong('max=2.718281828459045'), 'max=e');
    logStudy('incorrect', quotient, guard, wrong('max(e)=' + a + '/e+1/10^20'), 'max(e)=' + a + '/e');
    const times = a + '*x*ln(x)';
    logStudy('finished', times, guard, 'lim(0+)=0', dec + '(0;1/e)', inc + 'x>1/e', high, 'min=1/e', 'E(f)=[-' + a + '/e;inf)');
    logStudy('incorrect', times, guard, wrong('f(0)=0'), 'lim(0+)=0');
    const bowl = 'ln(' + b + '-x^2)';
    logStudy('finished', bowl, 'D(f)=' + inner, poles + set, inc + '(-' + a + ';0)', dec + '(0;' + a + ')', 'max=0', low, 'E(f)=(-inf;ln(' + b + ')]');
    logStudy('incorrect', bowl, wrong('D(f)=[-' + a + ';' + a + ']'), 'D(f)=' + inner);

    const wave = (...args) => record('Periodic variation', ...args);
    const sine = a + '*sin(x)',
        waveSlope = "f'=" + a + '*cos(x)',
        period = ru ? 'период=' : 'period=';
    const sineRows = [inc + '(-pi/2;pi/2)+2pi*k', dec + '(pi/2;3pi/2)+2pi*k', 'max=pi/2+2pi*k', 'min=-pi/2+2pi*k', 'E(f)=[-' + a + ';' + a + ']'];
    wave('finished', sine, all, period + '2pi', waveSlope, ...sineRows);
    wave('finished', sine, all, 'max(pi/2)=' + a, 'min(-pi/2)=-' + a, bend + 'pi*k', ...sineRows);
    wave('progress', sine, 'T=4pi', waveSlope, "f'(x)=0", 'x=pi/2+pi*k');
    wave('incorrect', sine, all, wrong(period + 'pi'), period + '2pi');
    wave('incorrect', sine, 'max(pi/2)=' + a, wrong('max={pi/2}'), sineRows[2]);
    wave('incorrect', sine, wrong('min=pi/2+2pi*k'), sineRows[3]);
    wave('incorrect', sine, wrong(inc + '[-pi/2;pi/2)+2pi*k'), sineRows[0]);
    wave('incorrect', sine, wrong(bend + 'pi+2pi*k'), bend + 'pi*k');
    wave('incorrect', sine, wrong("f'=-" + a + '*cos(x)'), waveSlope);
    const tangent = a + '*tan(x)',
        open = 'D(f)=x!=pi/2+pi*k';
    wave('finished', tangent, open, 'T=pi', inc + '(-pi/2;pi/2)+pi*k', dec + '∅', low, high, whole);
    wave('incorrect', tangent, wrong(all), open);
    wave('incorrect', tangent, open, wrong('f(pi/2)=0'), 'f(0)=0');

    const summary = [inc + outer, dec + inner, 'max=-' + a, 'min=' + a, whole];
    {
        const inverse = (...args) => record('Inverse functions and endpoint slopes', ...args);
        const sineArc = a + '*asin(x)',
            cosineArc = a + '*acos(x)',
            edge = a + '*pi/2';
        const closed = 'D(f)=[-1;1]',
            openArc = "D(f')=(-1;1)",
            arcs = ['min=∅', 'max=∅'],
            height = 'E(f)=[-' + edge + ';' + edge + ']';
        inverse('finished', sineArc, closed, openArc, inc + '(-1;1)', dec + '∅', ...arcs, height);
        inverse('finished', cosineArc, closed, openArc, inc + '∅', dec + '(-1;1)', ...arcs, 'E(f)=[0;' + a + '*pi]');
        inverse('progress', sineArc, closed, "f'=" + a + '/sqrt(1-x^2)', "f''=" + a + '*x/(1-x^2)^(3/2)', bend + 0);
        inverse('incorrect', sineArc, wrong('D(f)=(-1;1)'), closed, openArc);
        inverse('incorrect', sineArc, closed, wrong("D(f')=[-1;1]"), openArc);
        inverse('incorrect', sineArc, 'f(1)=' + edge, wrong("f'(1)=0"), openArc);
        inverse('incorrect', cosineArc, wrong("f'=" + a + '/sqrt(1-x^2)'), "f'=-" + a + '/sqrt(1-x^2)');
        inverse('incorrect', cosineArc, closed, wrong('min=1'), 'min=∅');
        inverse('incorrect', sineArc, closed, wrong('E(f)=(-' + edge + ';' + edge + ')'), height);
        const corner = a + '*acos(1-2x^2)',
            smooth = a + '*acos(1-2x^4)';
        inverse('finished', corner, closed, "D(f')=(-1;0) U (0;1)", inc + '(0;1)', dec + '(-1;0)', high, 'min=0', 'E(f)=[0;' + a + '*pi]');
        inverse('incorrect', corner, 'min(0)=0', wrong("f'(0)=0"), "D(f')=(-1;0) U (0;1)");
        inverse('progress', smooth, closed, openArc, "f'(0)=0", "f''(0)=" + 4 * a);

        const limits = (...args) => record('Jumps and removable gaps', ...args);
        const jump = a + '*atan(1/x)',
            gap = a + '*atan(1/x^2)',
            excluded = 'D(f)=x!=0',
            jumps = ru ? 'скачки=' : 'jumps=';
        const left = 'lim(0-)=-' + edge,
            right = 'lim(0+)=' + edge,
            missing = 'lim(0)=' + (ru ? 'не существует' : 'DNE');
        limits('finished', jump, excluded, left, right, missing, jumps + 0, inc + '∅', dec + 'x!=0', ...arcs, 'E(f)=(-' + edge + ';0) U (0;' + edge + ')');
        limits('finished', gap, excluded, 'lim(0)=' + edge, holes + 0, inc + 'x<0', dec + 'x>0', ...arcs, 'E(f)=(0;' + edge + ')');
        limits('progress', jump, excluded, holes + '∅', poles + '∅', jumps + 0, "f'=-" + a + '/(1+x^2)');
        limits('incorrect', jump, excluded, wrong(poles + 0), jumps + 0);
        limits('incorrect', jump, left, right, wrong('lim(0)=0'), missing);
        limits('incorrect', jump, left, right, wrong(holes + 0), holes + '∅');
        limits('incorrect', jump, wrong('lim(0-)=' + edge), left);
        limits('incorrect', jump, excluded, wrong("f'(0)=-" + a), "D(f')=x!=0");
        limits('incorrect', gap, excluded, wrong(jumps + 0), holes + 0);
        limits('incorrect', gap, excluded, wrong('max(0)=' + edge), high);
        limits('incorrect', gap, excluded, wrong(missing), 'lim(0)=' + edge);
        limits('incorrect', gap, excluded, wrong('E(f)=(0;' + edge + ']'), 'E(f)=(0;' + edge + ')');

        const powers = (...args) => record('Logarithmic differentiation', ...args);
        const power = 'x^(' + a + '*x)',
            root = 'x^(' + a + '/x)',
            lnPower = 'ln(f)=' + a + '*x*ln(x)',
            quot = "f'/f=" + a + '*(ln(x)+1)';
        const powerRows = [inc + 'x>1/e', dec + '(0;1/e)', high, 'min=1/e', 'E(f)=[e^(-' + a + '/e);inf)'];
        powers('finished', power, guard, lnPower, quot, "f'=f*" + a + '*(1+ln(x))', ...powerRows);
        powers('finished', power, guard, 'lim(0+)=1', 'min(1/e)=e^(-' + a + '/e)', ...powerRows);
        powers('finished', root, guard, 'ln(f)=' + a + '*ln(x)/x', inc + '(0;e)', dec + 'x>e', 'max=e', low, 'E(f)=(0;e^(' + a + '/e)]');
        powers('progress', power, guard, lnPower, quot, "f'(x)=0", 'ln(x)=-1', 'x=1/e');
        powers('incorrect', power, wrong('ln(f)=' + a + '*x'), lnPower);
        powers('incorrect', power, lnPower, wrong("f'/f=" + a + '*ln(x)'), quot);
        powers('incorrect', power, lnPower, quot, wrong("f'=" + a + '*(ln(x)+1)'), "f'=f*" + a + '*(1+ln(x))');
        powers('incorrect', power, guard, wrong('lim(0+)=0'), 'lim(0+)=1');
        powers('incorrect', root, guard, wrong('lim(+inf)=0'), 'lim(+inf)=1');
        powers('incorrect', root, guard, wrong('max=1/e'), 'max=e');
        powers('incorrect', root, guard, wrong('max(e)=e^(-' + a + '/e)'), 'max(e)=e^(' + a + '/e)');
        powers('incorrect', root, guard, wrong('E(f)=[0;e^(' + a + '/e)]'), 'E(f)=(0;e^(' + a + '/e)]');

        const mixed = (...args) => record('Mixed functions and substitutions', ...args);
        const asymptote = ru ? 'асимптота: y=' : 'asymptote: y=',
            line = 'exp(x)-' + a + '*x',
            crit = 'ln(' + a + ')';
        mixed(
            'finished',
            line,
            all,
            asymptote + '-' + a + 'x',
            inc + 'x>' + crit,
            dec + 'x<' + crit,
            high,
            'min=' + crit,
            'E(f)=[' + a + '-' + a + '*' + crit + ';inf)',
        );
        mixed('incorrect', line, wrong(asymptote + a + 'x'), asymptote + '-' + a + 'x');
        mixed('incorrect', line, wrong('min=' + a), 'min=' + crit);
        mixed('finished', 'x-' + a + '*ln(x)', guard, inc + 'x>' + a, dec + '(0;' + a + ')', high, 'min=' + a, 'E(f)=[' + a + '-' + a + '*' + crit + ';inf)');
        mixed('incorrect', a + '*ln(abs(x))', wrong(guard), excluded);
        const transformed = 'e^(2x)-' + h + '*e^x',
            block = ["f'(x)=0", '  t=e^x:', '    2t^2-' + h + '*t=0'];
        const exact = [inc + 'x>' + crit, dec + 'x<' + crit, high, 'min=' + crit, 'E(f)=[-' + b + ';inf)'];
        mixed('finished', transformed, all, ...block, '    t=' + a, '  x=' + crit, ...exact);
        mixed('progress', transformed, all, ...block, '    t=' + a, ...exact);
        mixed('incorrect', transformed, ...block, wrong('    t=' + h), '    t=' + a, '  x=' + crit);
        mixed('incorrect', transformed, ...block, wrong('    t=0'), '    t=' + a, '  x=' + crit);
        const testSign = ["f'(x)>0", '  u=ln(x):', '    1-u>0'];
        mixed('finished', quotient, guard, ...testSign, '    u<1', '  0<x<e', ...logRows);
        mixed('incorrect', quotient, ...testSign, wrong('    u>1'), '    u<1', '  0<x<e');
        mixed('incorrect', quotient, ...testSign, '    u<1', wrong('  x>e'), '  0<x<e');
    }

    const turns = (...args) => record('Function variation', ...args);
    turns('finished', cubic, all, dy, "f'(x)=0", 'x^2=' + b, set, ...summary);
    turns('finished', cubic, all, "f'>0: " + outer, "f'<0: " + inner, 'max(-' + a + ')=' + 2 * a * b, 'min(' + a + ')=-' + 2 * a * b, ...summary);
    turns('progress', cubic, all, dy, "f'(x)=0", set);
    turns('incorrect', cubic, all, wrong("f'=3x^2+" + 3 * b), dy, ...summary);
    turns('incorrect', cubic, dy, "f'(x)=0", wrong('x=' + a), set);
    turns('incorrect', cubic, wrong("f'>0: " + inner), inc + outer);
    turns('incorrect', cubic, wrong(inc + inner), dec + inner);
    turns('incorrect', cubic, wrong('min=-' + a), 'min=' + a);
    turns('incorrect', cubic, wrong('max(' + a + ')=-' + 2 * a * b), 'min(' + a + ')=-' + 2 * a * b);
    turns('incorrect', cubic, wrong('max(-' + a + ')=-' + 2 * a * b), 'max(-' + a + ')=' + 2 * a * b);

    const flex = '(x-' + a + ')^3',
        quartic = '(x-' + a + ')^4';
    const curvature = (...args) => record('Inflections', ...args);
    curvature('finished', flex, all, "f'=3(x-" + a + ')^2', "f''=6(x-" + a + ')', bend + a, inc + 'R', dec + '∅', low, high, whole);
    curvature('progress', flex, "f'>0: x!=" + a, inc + 'R', bend + a);
    curvature('incorrect', flex, wrong(inc + 'x!=' + a), inc + 'R');
    curvature('incorrect', flex, wrong("f''=3(x-" + a + ')'), bend + a);
    curvature('incorrect', flex, wrong('min=' + a), low);
    curvature('incorrect', quartic, "f''(x)=0", 'x=' + a, wrong(bend + a), bend + '∅');
    curvature('finished', quartic, all, "f''=12(x-" + a + ')^2', bend + '∅', inc + 'x>' + a, dec + 'x<' + a, 'min=' + a, high, 'E(f)=[0;inf)');
    curvature('incorrect', '1/(x-' + a + ')', wrong(bend + a), bend + '∅');

    const gap = '(x^2-' + b + ')/(x-' + a + ')',
        point = 'D(f)=x!=' + a;
    const breaks = (...args) => record('Function discontinuities', ...args);
    breaks('finished', gap, point, 'f(x)=x+' + a, holes + a, poles + '∅', inc + 'x!=' + a, dec + '∅', high, low, 'E(f)=y!=' + h);
    breaks('incorrect', gap, wrong(all), point);
    breaks('incorrect', gap, wrong('f(' + a + ')=' + h), holes + a);
    breaks('incorrect', gap, point, wrong(whole), 'E(f)=y!=' + h);
    breaks('incorrect', gap, wrong(poles + a), holes + a);
    breaks('incorrect', gap, wrong(inc + 'R'), inc + 'x!=' + a);
    breaks('incorrect', '(x^3-' + a + 'x^2)/(x-' + a + ')', 'f(-' + a + ')=' + b, wrong('E(f)=[0;' + b + ') U (' + b + ';inf)'), 'E(f)=[0;inf)');
    const rational = 'x+' + b + '/x';
    breaks('progress', rational, poles + '0', 'asymptote: y=x', "f''=" + 2 * b + '/x^3');
    breaks('incorrect', rational, wrong('asymptote: y=x+' + a), 'asymptote: y=x');
    breaks('incorrect', rational, wrong('E(f)=(-inf;-' + h + ') U (' + h + ';inf)'), 'E(f)=(-inf;-' + h + '] U [' + h + ';inf)');

    const corners = (...args) => record('Corners and flat intervals', ...args);
    const corner = 'abs(x-' + a + ')',
        left = 'x<' + a + ':',
        right = 'x>' + a + ':',
        plateau = 'abs(x-' + a + ')+abs(x+' + a + ')';
    corners(
        'finished',
        corner,
        all,
        left,
        '    f(x)=' + a + '-x',
        "    f'=-1",
        right,
        '    f(x)=x-' + a,
        "    f'=1",
        inc + 'x>' + a,
        dec + 'x<' + a,
        'min=' + a,
        high,
        'E(f)=[0;inf)',
    );
    corners('incorrect', corner, left, wrong('    f(x)=x-' + a), "    f'=-1", right, "    f'=1");
    corners('incorrect', corner, "D(f')=x!=" + a, wrong("f'(" + a + ')=0'), 'min=' + a);
    corners('incorrect', corner, wrong("D(f')=R"), "D(f')=x!=" + a);
    corners('progress', plateau, all, inc + 'x>' + a, dec + 'x<-' + a, low, high, 'E(f)=[' + h + ';inf)');
    corners('finished', plateau, all, inc + 'x>' + a, dec + 'x<-' + a, 'constant: ' + inner, low, high, 'E(f)=[' + h + ';inf)');
    corners('incorrect', plateau, wrong('min=' + inner), low);
    corners('incorrect', plateau, wrong('constant: [-' + a + ';' + a + ']'), 'constant: ' + inner);
    const root = 'sqrt(' + b + '-x^2)',
        domain = 'D(f)=[-' + a + ';' + a + ']';
    const circle = (...args) => record('Semicircles', ...args);
    circle('finished', root, domain, 'zeros=' + set, "D(f')=" + inner, inc + '(-' + a + ';0)', dec + '(0;' + a + ')', 'max=0', low, 'E(f)=[0;' + a + ']');
    circle('incorrect', root, wrong('D(f)=' + inner), domain);
    circle('incorrect', root, wrong("D(f')=[-" + a + ';' + a + ']'), "D(f')=" + inner);
    circle('incorrect', root, wrong('zeros=' + a), 'zeros=' + set);
    circle('incorrect', root, wrong("f'(" + a + ')=0'), 'f(' + a + ')=0');
    circle('incorrect', root, wrong('E(f)=[0;' + a + ')'), 'E(f)=[0;' + a + ']');
    circle('incorrect', root, wrong('min=' + set), low);
}

// Compare each claimed identity, direction and derivative to labels
// derived by hand. The final answer can be right after a wrong step.
function limitSubmissions(a, lang, add) {
    const record = (topic, expected, problem, ...rows) => add(topic, expected, problem, ...rows.map((r) => (typeof r === 'string' ? pass(r) : r)));
    const left = lang === 'ru' ? 'слева' : 'left',
        right = lang === 'ru' ? 'справа' : 'right',
        dne = lang === 'ru' ? 'не существует' : 'does not exist',
        rule = lang === 'ru' ? 'лопиталь' : 'lhopital';
    const sq = a * a,
        hole = 'lim((x^2-' + sq + ')/(x-' + a + '), x, ' + a + ')',
        factor = 'x^2-' + sq + '=(x-' + a + ')*(x+' + a + ')';
    const reduced = '=x+' + a,
        result = 'L=' + 2 * a;
    const removal = 'Limits at removable holes';
    record(removal, 'finished', hole, '[0/0]', factor, reduced, result);
    record(removal, 'progress', hole, '[0/0]', factor, reduced);
    record(removal, 'finished', hole, '=lim(x+' + a + ', x, ' + a + ')=' + a + '+' + a + '=' + 2 * a);
    record(removal, 'incorrect', hole, wrong('=x-' + a), result);
    record(removal, 'incorrect', hole, reduced, wrong('=2x'), result);
    record(removal, 'incorrect', hole, wrong('=lim(x+' + a + ', x, -' + a + ')'), result);
    record(removal, 'incorrect', hole, wrong('[inf/inf]'), result);
    record(removal, 'incorrect', hole, wrong(result + '+1/10^25'));
    const trig = 'lim(sin(' + a + 'x)/x,x,0)',
        eq = 'sin(' + a + 'x) ~ ' + a + 'x',
        eqTopic = 'Asymptotic equivalents';
    record(eqTopic, 'finished', trig, eq, '=lim(' + a + 'x/x,x,0)', '=' + a);
    record(eqTopic, 'progress', trig, eq);
    record(eqTopic, 'incorrect', trig, wrong('sin(' + a + 'x)=' + a + 'x'), '=' + a);
    record(eqTopic, 'incorrect', trig, wrong('sin(' + a + 'x) ~ x'), '=' + a);
    record(eqTopic, 'incorrect', trig, eq, wrong('=lim(x/x,x,0)'), '=' + a);
    const third = 'lim((' + a + 'x-sin(' + a + 'x))/x^3,x,0)';
    record(eqTopic, 'incorrect', third, eq, wrong('=lim(0/x^3,x,0)'), '=' + a ** 3 + '/6');
    record(eqTopic, 'finished', third, a + 'x-sin(' + a + 'x) ~ (' + a + 'x)^3/6', '=' + a ** 3 + '/6');
    const exp = 'lim((e^(' + a + 'x)-1)/x, x, 0)',
        hop = 'L’Hôpital’s rule',
        derivative = rule + '(' + a + '*e^(' + a + 'x)/1)';
    record(hop, 'finished', exp, '[0/0]', derivative, '=' + a);
    record(hop, 'progress', exp, derivative);
    record(hop, 'incorrect', exp, '[0/0]', wrong(rule + '(e^(' + a + 'x)/1)'), '=' + a);
    record(hop, 'incorrect', exp, wrong(rule + '(' + a + '*e^(' + a + 'x)/' + a + ')'), '=' + a);
    record(hop, 'incorrect', 'lim((x+' + a + ')/(x+1), x, 0)', wrong(rule + '(1/1)'), '=' + a);
    const second = 'lim((1-cos(' + a + 'x))/x^2, x, 0)',
        d1 = rule + '(' + a + '*sin(' + a + 'x)/(2x))';
    record(hop, 'finished', second, d1, '[0/0]', rule + '(' + sq + '*cos(' + a + 'x)/2)', '=' + sq + '/2');
    record(hop, 'incorrect', second, d1, wrong(rule + '(' + a + '*cos(' + a + 'x)/2)'), '=' + sq + '/2');
    const side = 'One-sided calculations',
        pole = 'lim(1/(x-' + a + '), x, ' + a + ')';
    record(side, 'progress', pole, left + '=-inf', right + '=inf');
    record(side, 'finished', pole, left + '=-inf', right + '=inf', dne);
    record(side, 'incorrect', pole, wrong(left + '=inf'), right + '=inf', dne);
    record(side, 'incorrect', pole, left + '=-inf', right + '=inf', wrong('L=0'));
    record(side, 'finished', 'lim(1/(x-' + a + '), x, ' + a + '-)', '-∞');
    record(side, 'incorrect', 'lim(1/(x-' + a + '), x, ' + a + '+)', wrong('-∞'));
    record(side, 'finished', 'lim(floor(x), x, ' + a + ')', left + '=' + (a - 1), right + '=' + a, dne);
    const abs = 'lim(' + a + '*abs(x)/x,x,0)',
        A = left + ':',
        B = right + ':';
    record(side, 'finished', abs, A, '   abs(x)=-x', '   L=-' + a, B, '   abs(x)=x', '   L=' + a, dne);
    record(side, 'incorrect', abs, A, wrong('   abs(x)=x'), '   L=-' + a, B, '   L=' + a, dne);
    record(side, 'incorrect', abs, wrong('=lim(' + a + ',x,0+)'), dne);
    const growth = 'Growth and oscillation';
    record(growth, 'finished', 'lim(x^' + a + '*ln(x),x,0+)', '[0*inf]', '=0');
    record(growth, 'incorrect', 'lim(sin(' + a + '/x),x,0)', wrong('L=0'));
    record(growth, 'finished', 'lim(x*sin(' + a + '/x),x,0)', 'L=0');
    record(growth, 'finished', 'lim((1+' + a + '/x)^x,x,inf)', '[1^inf]', '=e^' + a);
    record(growth, 'incorrect', 'lim((1+' + a + '/x)^x,x,inf)', '[1^inf]', wrong('=e^' + a + '+1/10^25'));
    const precision = 'Limits beyond machine precision';
    const tiny = 'lim(' + a + '*sgn(x)/10^25,x,0)',
        hi = 'lim((sin(x)-x+x^3/6-x^5/120)/(' + a + 'x^7), x, 0)';
    record(precision, 'finished', tiny, left + '=-' + a + '/10^25', right + '=' + a + '/10^25', dne);
    record(precision, 'incorrect', tiny, wrong('L=0'));
    record(precision, 'finished', hi, 'sin(x)-x+x^3/6-x^5/120 ~ -x^7/5040', '=-1/' + 5040 * a);
    record(precision, 'incorrect', hi, wrong('sin(x)-x+x^3/6-x^5/120 ~ x^7/5040'), '=-1/' + 5040 * a);
    record(precision, 'finished', 'lim(1/(x-' + a + '-1/10^25), x, ' + a + ')', 'L=-10^25');
}

// Labels here follow the differentiation rules and endpoint arithmetic,
// independently of the generated answer keys.
function integralSubmissions(a, lang, add) {
    const record = (topic, expected, task, ...rows) => add(topic, expected, task, ...rows.map((r) => (typeof r === 'string' ? pass(r) : r)));
    const n = a + 1,
        A = a * a;
    const power = `int(${n}x^${a}, x)`,
        F = `F(x)=x^${n}`,
        key = `I=x^${n}+C`;
    record('Families of primitives', 'finished', power, F, `F'=${n}x^${a}`, key);
    record('Families of primitives', 'finished', power, `I=x^${n}+17-2C`);
    record('Families of primitives', 'progress', power, F);
    record('Families of primitives', 'incorrect', power, wrong(`F(x)=x^${a}`), key);
    record('Families of primitives', 'incorrect', power, wrong(`I=x^${n}+x/10^25+C`));
    record('Families of primitives', 'incorrect', power, wrong(`I=x^${n}+x*C`));
    record('Families of primitives', 'incorrect', power, key, wrong(`=x^${n}`));
    record('Families of primitives', 'incorrect', power, wrong(`I=x^${n}=x^${n}+1=x^${n}+C`));
    const log = `int(1/(x-${a}), x)`;
    record('Domains of primitives', 'finished', log, `I=ln(abs(x-${a}))+C`);
    record('Domains of primitives', 'incorrect', log, wrong(`I=ln(x-${a})+C`));
    record('Domains of primitives', 'incorrect', power, wrong(`I=x^${n + 1}/x+C`));
    const sum = `int(${a}x+cos(x), x)`;
    record('Integral linearity', 'finished', sum, `I=${a}*int(x, x)+int(cos(x), x)`, `=${a}x^2/2+sin(x)+C`);
    record('Integral linearity', 'incorrect', sum, wrong(`I=${a}*int(x, x)-int(cos(x), x)`));
    record('Integral linearity', 'incorrect', `int(x*cos(${a}x), x)`, wrong(`I=x*int(cos(${a}x), x)`));
    const cosine = `∫ ${2 * a}x*cos(${a}x^2) dx`,
        u = `u=${a}x^2`,
        du = `du=${2 * a}x dx`,
        changed = 'I=∫ cos(u) du',
        back = `=sin(${a}x^2)+C`;
    record('Integral substitutions', 'finished', cosine, u, du, changed, '=sin(u)+C', back);
    record('Integral substitutions', 'progress', cosine, u, du, changed, '=sin(u)+C');
    record('Integral substitutions', 'incorrect', cosine, u, wrong(`du=${a}x dx`), changed, back);
    record('Integral substitutions', 'incorrect', cosine, u, du, wrong('I=2*int(cos(u), u)'), `I=sin(${a}x^2)+C`);
    record('Integral substitutions', 'incorrect', cosine, u, du, changed, '=sin(u)+C', wrong('=sin(x^2)+C'));
    const byParts = `int(${a}x*cos(x), x)`,
        rows = [`u=${a}x`, 'dv=cos(x) dx', `du=${a} dx`, 'v=sin(x)'];
    record('Integration by parts', 'finished', byParts, ...rows, 'I=u*v-∫ v du', `=${a}x*sin(x)+${a}cos(x)+C`);
    record('Integration by parts', 'progress', byParts, ...rows, 'I=u*v-∫ v du');
    record('Integration by parts', 'incorrect', byParts, ...rows, wrong('I=u*v+∫ v du'));
    record('Integration by parts', 'incorrect', byParts, ...rows.slice(0, 3), wrong('v=-sin(x)'));
    record('Integration by parts', 'incorrect', byParts, rows[0], wrong('dv=sin(x) dx'));
    const lo = `F(1)=1`,
        hi = `F(${a})=${A}`,
        task = `int(2x, x, 1, ${a})`,
        primitive = 'F(x)=x^2';
    record('Newton–Leibniz', 'finished', task, primitive, lo, hi, `I=F(${a})-F(1)=${A - 1}`);
    record('Newton–Leibniz', 'progress', task, primitive, lo, hi);
    record('Newton–Leibniz', 'finished', `int(2x, x, ${a}, 1)`, `I=[x^2]_${a}^1`, `=1-${A}=${1 - A}`);
    record('Newton–Leibniz', 'incorrect', task, primitive, lo, wrong(`F(${a})=${a}`), `I=${A - 1}`);
    record('Newton–Leibniz', 'incorrect', task, primitive, lo, hi, wrong(`I=F(1)-F(${a})`));
    record('Newton–Leibniz', 'incorrect', task, wrong(`I=${A - 1}+C`));
    record('Newton–Leibniz', 'incorrect', task, wrong(`I=${A - 1}+1/10^25`));
    const bounds = `int(2x*cos(x^2), x, 0, ${a})`,
        steps = ['u=x^2', 'du=2x dx', 'u(0)=0', `u(${a})=${A}`],
        mapped = `I=int(cos(u), u, 0, ${A})`;
    record('Substituted limits', 'finished', bounds, ...steps, mapped, `=[sin(u)]_0^${A}`, `=sin(${A})`);
    record('Substituted limits', 'incorrect', bounds, ...steps, wrong(`I=int(cos(u), u, 0, ${a})`));
    record('Substituted limits', 'incorrect', bounds, ...steps, mapped, wrong(`=[sin(u)]_0^${a}`));
    record('Substituted limits', 'incorrect', bounds, steps[0], wrong(`u(${a})=${a}`));
    const tail = `int(1/x^2, x, ${a}, inf)`,
        pole = `int(1/x, x, -${a}, ${a})`,
        diverges = lang === 'ru' ? 'расходится' : 'diverges';
    record('Improper integrals', 'finished', tail, 'F(x)=-1/x', 'lim(F(x), x, inf)=0', `F(${a})=-1/${a}`, `I=1/${a}`);
    record('Improper integrals', 'incorrect', tail, 'F(x)=-1/x', wrong('lim(F(x), x, inf)=1'));
    record('Improper integrals', 'finished', pole, 'F(x)=ln(abs(x))', diverges);
    record('Improper integrals', 'incorrect', pole, 'F(x)=ln(abs(x))', wrong(`I=F(${a})-F(-${a})=0`));
    record('Improper integrals', 'finished', `int(1/sqrt(x), x, 0, ${A})`, 'F(x)=2sqrt(x)', 'lim(F(x), x, 0+)=0', `I=${2 * a}`);
    record('Improper integrals', 'incorrect', `int(1/sqrt(x), x, 0, ${A})`, 'F(x)=2sqrt(x)', wrong('lim(F(x), x, 0-)=0'));
    record('Improper integrals', 'finished', `int(1/x, x, ${a}, inf)`, diverges);
}

function derivativeSubmissions(a, lang, add) {
    const record = (topic, expected, problem, ...rows) => add(topic, expected, problem, ...rows.map((r) => (typeof r === 'string' ? pass(r) : r)));
    const A = a * a,
        n = a + 2;
    const power = `f(x)=x^${n}`,
        answer = `f'=${n}x^${n - 1}`;
    record('Power rule', 'finished', power, answer);
    record('Power rule', 'incorrect', power, wrong(`f'=x^${n - 1}`), answer);
    record('Power rule', 'incorrect', power, wrong(answer + '+1/10^25'));
    record('Power rule', 'progress', power, "f'=f'");
    const u = `u=${a}x`,
        du = `u'=${a}`,
        phase = `f(x)=sin(${a}x)`;
    record('Chain rule', 'finished', phase, u, du, "f'=cos(u)*u'", `=${a}cos(${a}x)`);
    record('Chain rule', 'progress', phase, u, du);
    record('Chain rule', 'incorrect', phase, u, du, wrong("f'=cos(u)"), `=${a}cos(${a}x)`);
    record('Chain rule', 'incorrect', phase, u, wrong("u'=1"), `f'=${a}cos(u)`);
    record('Chain rule', 'finished', `f(x)=e^(sin(${a}x))`, u, du, 'v=sin(u)', "v'=cos(u)*u'", "f'=e^v*v'");
    record('Chain rule', 'incorrect', `f(x)=(${a}x+1)^3`, u + '+1', du, wrong(`f'=3u^2*u'=${2 * a}u^2=${3 * a}u^2`));
    const product = `f(x)=x^2*e^(${a}x)`,
        terms = ['u=x^2', `v=e^(${a}x)`, "u'=2x", `v'=${a}v`];
    record('Product rule', 'finished', product, ...terms, "f'=u'v+uv'", `=(2x+${a}x^2)*v`);
    record('Product rule', 'progress', product, ...terms.slice(0, 2), "f'=u'v+uv'");
    record('Product rule', 'incorrect', product, ...terms, wrong("f'=u'v"));
    record('Product rule', 'incorrect', product, ...terms, wrong("f'=u'v'"));
    const quotient = `f(x)=(x+${a})/(x-${a})`,
        parts = [`u=x+${a}`, `v=x-${a}`, "u'=1", "v'=1"];
    record('Quotient rule', 'finished', quotient, ...parts, "f'=(u'v-uv')/v^2", `=-${2 * a}/(x-${a})^2`);
    record('Quotient rule', 'incorrect', quotient, ...parts, wrong("f'=(u'v-uv')/v"));
    record('Quotient rule', 'incorrect', quotient, ...parts, wrong("f'=(uv'-u'v)/v^2"));
    const log = `f(x)=ln(x-${a})`,
        root = `f(x)=sqrt(x-${a})`;
    record('Derivative domains', 'finished', log, `D(f)=(${a};+inf)`, `f'=1/(x-${a})`);
    record('Derivative domains', 'incorrect', log, wrong(`D(f)=[${a};+inf)`), `f'=1/(x-${a})`);
    record('Derivative domains', 'finished', root, `D(f)=[${a};+inf)`, `D(f')=(${a};+inf)`, `f'=1/(2sqrt(x-${a}))`);
    record('Derivative domains', 'incorrect', root, wrong(`f'(${a})=0`));
    record('Derivative domains', 'incorrect', `f(x)=(x^2-${A})/(x-${a})`, `f(x)=x+${a}`, "f'=1", wrong(`f'(${a})=1`));
    record('Derivative domains', 'incorrect', `f(x)=x^2+${a}`, wrong("f'=2x^2/x"));
    record('Derivative domains', 'finished', `f(x)=(x-${a})*abs(x-${a})`, `f'=2abs(x-${a})`, `f'(${a})=0`);
    record('Derivative domains', 'incorrect', `f(x)=abs(x-${a})`, wrong(`f'(${a})=0`));
    const higher = power + "; f''(x)";
    record('Higher derivatives', 'progress', higher, answer);
    record('Higher derivatives', 'finished', higher, answer, `f''=${n * (n - 1)}x^${n - 2}`);
    record('Higher derivatives', 'incorrect', higher, answer, wrong(`f''=${n - 1}x^${n - 2}`));
    record('Higher derivatives', 'finished', phase + "; f''(x)", `f'=${a}cos(${a}x)`, `f''=-${A}sin(${a}x)`);
    const partial = `f(x,y)=${a}x^2 y+y^3; df/d`;
    record('Partial derivatives', 'finished', partial + 'y', `u=${a}x^2 y`, 'v=y^3', `du/dy=${a}x^2`, 'dv/dy=3y^2', "df/dy=u'+v'");
    record('Partial derivatives', 'finished', partial + 'x', `df/dx=${2 * a}xy`);
    record('Partial derivatives', 'incorrect', partial + 'x', wrong(`df/dx=${a}x^2+3y^2`));
    record('Partial derivatives', 'incorrect', partial + 'y', wrong(`df/dy=${a}x^2+3y`));
    const point = `f(x)=x^2+1; f'(${a})`,
        value = `f(${a})=${A + 1}`,
        slope = `f'(${a})=${2 * a}`;
    record('Derivative at a point', 'finished', point, "f'=2x", slope);
    record('Derivative at a point', 'progress', point, value, "f'=2x");
    record('Derivative at a point', 'incorrect', point, value, "f'=2x", wrong(`f'(${a})=${A + 1}`));
    const tangent = `f(x)=x^2+1; ${lang === 'ru' ? 'касательная' : 'tangent'}(${a})`,
        k = 'k=' + slope,
        intercept = `b=${A + 1}-k*${a}=${1 - A}`;
    record('Tangent lines', 'finished', tangent, value, "f'=2x", k, intercept, 'y=kx+b', `=${2 * a}x-${A - 1}`);
    record('Tangent lines', 'finished', tangent, value, slope, `y-${A + 1}=${2 * a}(x-${a})`);
    record('Tangent lines', 'progress', tangent, value, k);
    record('Tangent lines', 'incorrect', tangent, value, wrong(`k=${A + 1}`));
    record('Tangent lines', 'incorrect', tangent, value, k, wrong(`b=${A + 1}+k*${a}`), `y=${2 * a}x-${A - 1}`);
    record('Tangent lines', 'incorrect', tangent, value, k, wrong(`y-${A + 1}=${2 * a}(x+${a})`));
}

function powerSubmissions(a, b, and, or, letWord, add) {
    const A = a * a,
        B = b * b,
        product = a * b;
    const fourthSum = 'x^4+y^4=' + (A * A + B * B);
    const independent = fourthSum + ' ' + and + ' x^2*y^2=' + A * B;
    const linked = fourthSum + ' ' + and + ' xy=' + product;
    const squares = [pass(letWord + ' u=x^2; u>=0'), pass('v=y^2; v>=0')];
    const reduced = 'u^2+v^2=' + (A * A + B * B) + ' ' + and + ' uv=' + A * B;
    const branch = (s, p, t, r) => [pass('u=' + s + ':'), pass('  v=' + t), pass('  x=±' + p + ' ' + and + ' y=±' + r)];
    const low = branch(A, a, B, b),
        high = branch(B, b, A, a);
    const splitPower = [pass(reduced), pass('1) (u+v)^2=' + (A + B) ** 2), pass('1) u+v=' + (A + B))];
    add('Two power substitutions', 'finished', independent, ...squares, ...splitPower, ...low, ...high);
    add('Two power substitutions', 'progress', independent, ...squares, pass(reduced));
    add('Two power substitutions', 'incorrect', independent, ...squares, wrong(reduced.replace('uv=' + A * B, 'uv=' + product)));
    add('Two power substitutions', 'incorrect', independent, ...squares, ...splitPower, wrong('1) u=' + A));
    add('Power cases', 'conditional', independent, ...squares, pending(low[0].text), ...low.slice(1));
    add('Power cases', 'incorrect', independent, ...squares, ...low, high[0], high[1], wrong('  x=' + b + ' ' + and + ' y=±' + a));
    const inner = [pass('  x=' + a + ':'), pass('    y=±' + b), pass('  x=-' + a + ':')];
    add('Power cases', 'finished', independent, ...squares, low[0], low[1], ...inner, pass('    y=±' + b), ...high);
    add('Power cases', 'incorrect', independent, ...squares, low[0], low[1], ...inner, wrong('    y=' + b), ...high);
    const linkedPairs = [
        [a, b],
        [b, a],
        [-a, -b],
        [-b, -a],
    ]
        .map((p) => '(' + p.join(',') + ')')
        .join(' ' + or + ' ');
    add('Product sign', 'conditional', linked, ...squares, pending(reduced));
    add('Product sign', 'finished', linked, ...squares, pending(reduced), pass(reduced + ' ' + and + ' xy>=0'), pass(linkedPairs));
    add('Product sign', 'finished', linked, pending('2) x^4*y^4=' + product ** 4), pass(linkedPairs));
    add('Product sign', 'incorrect', linked, ...squares, wrong(reduced + ' ' + and + ' xy<=0'));
    add('Product sign', 'incorrect', linked, pending('2) x^2*y^2=' + A * B), wrong('(' + a + ',' + b + ')'));
    const shifted = '(x-1)^4+(y+1)^4=' + (A * A + B * B) + ' ' + and + ' (x-1)^2*(y+1)^2=' + A * B;
    const shiftU = pass('u=(x-1)^2'),
        shiftV = pass('v=(y+1)^2');
    add('Shifted powers', 'progress', shifted, shiftU, shiftV, pass(reduced));
    add('Shifted powers', 'incorrect', shifted, shiftU, pass('v=(y-1)^2'), wrong(reduced));
    add('Shifted powers', 'incorrect', shifted, shiftU, shiftV, pass(reduced), wrong('x=±' + a + ' ' + and + ' y=±' + b));
}

function parameterSubmissions(k, lang, and, or, add) {
    const square = k * k;
    const question = 'ax^2+' + 2 * k + 'x+1=0; ' + (lang === 'ru' ? 'один корень' : 'one root');
    const linear = [pass('a=0:'), pass('  ' + 2 * k + 'x+1=0'), pass('  x=-1/' + 2 * k), pass('  N=1')];
    const regular = [pass('a!=0:'), pass('  D=' + 4 * square + '-4a'), pass('  D=0'), pass('  a=' + square)];
    const both = pass('a=0 ' + or + ' a=' + square);
    add('Exceptional parameters', 'finished', question, ...linear, ...regular, both);
    add('Exceptional parameters', 'progress', question, ...linear, ...regular);
    add('Exceptional parameters', 'conditional', question, pending('a!=0:'), ...regular.slice(1));
    add('Exceptional parameters', 'incorrect', question, ...linear, ...regular, wrong('a=' + square));
    add('Exceptional parameters', 'incorrect', question, ...linear.slice(0, 2), wrong('  x=1/' + 2 * k), ...regular, both);
    add('Exceptional parameters', 'incorrect', question, linear[0], wrong('  N=2'), ...regular, both);
    const two = 'x^2-2ax+' + square + '=0; ' + (lang === 'ru' ? '2 корня' : '2 roots');
    const D = pass('D=4a^2-' + 4 * square);
    const outside = pass('a<-' + k + ' ' + or + ' a>' + k);
    add('Discriminants', 'finished', two, pass('A=1'), pass('B=-2a'), pass('C=' + square), pass('D=B^2-4AC'), D, pass('D>0'), pass('a^2>' + square), outside);
    add('Discriminants', 'incorrect', two, wrong('B=2a'), D, outside);
    add('Discriminants', 'incorrect', two, wrong('D=4a^2+' + 4 * square), outside);
    add('Discriminants', 'incorrect', two, D, wrong('D>=0'), outside);
    add('Discriminants', 'finished', two, D, pass('D>0:'), pass('  N=2'), pass('D=0:'), pass('  N=1'), pass('D<0:'), pass('  N=0'), outside);
    add('Discriminants', 'incorrect', two, D, pass('D>0:'), pass('  N=2'), pass('D=0:'), wrong('  N=2'), outside);
    const identity = '(a-' + k + ')x^2=0; N=∞';
    const match = pass('a=' + k);
    add(
        'Parameter identities',
        'finished',
        identity,
        pass('a=' + k + ':'),
        pass('  0=0'),
        pass('  N=∞'),
        pass('a!=' + k + ':'),
        pass('  x^2=0'),
        pass('  N=1'),
        match,
    );
    add('Parameter identities', 'incorrect', identity, wrong('x^2=0'), match);
    const repeated = '(x-' + k + 'a)^2=0; N=1';
    add('Parameter identities', 'finished', repeated, pass('x=' + k + 'a'), pass('a∈R'));
    add('Parameter identities', 'incorrect', repeated, wrong('x=-' + k + 'a'), pass('a∈R'));
    const fraction = 'x^2/(a-' + k + ')=1; N=0';
    add('Parameter restrictions', 'finished', fraction, pass('a<' + k));
    add('Parameter restrictions', 'incorrect', fraction, wrong('a<=' + k));
    const punctured = 'ax^2+' + 2 * k + 'x+1=0; N=2';
    add('Parameter restrictions', 'finished', punctured, pass('A!=0 ' + and + ' D>0'), pass('a!=0 ' + and + ' a<' + square));
    add('Parameter restrictions', 'incorrect', punctured, wrong('a<' + square));
}

function graphSubmissions(k, or, add) {
    const s = k * k,
        h = 2 * k * s;
    const cubic = 'x^3-' + 3 * s + 'x=a; N=3';
    const d = pass("f'(x)=3x^2-" + 3 * s);
    const zero = pass("f'(x)=0");
    const both = pass('x=-' + k + ' ' + or + ' x=' + k);
    const up = pass('max(-' + k + ')=' + h),
        down = pass('min(' + k + ')=-' + h);
    const between = '-' + h + '<a<' + h;
    const last = pass(between);
    const cases = [pass('a=-' + h + ':'), pass('  N=2'), pass(between + ':'), pass('  N=3'), pass('a=' + h + ':'), pass('  N=2')];
    add('Cubic graphs', 'finished', cubic, d, zero, both, up, down, ...cases, last);
    add('Cubic graphs', 'progress', cubic, d, zero, both, up, down);
    add('Cubic graphs', 'incorrect', cubic, wrong("f'(x)=3x^2+" + 3 * s), zero, both, up, down, last);
    add('Cubic graphs', 'incorrect', cubic, d, zero, wrong('x=' + k), last);
    add('Cubic graphs', 'incorrect', cubic, d, wrong('max(' + k + ')=-' + h), last);
    add('Cubic graphs', 'incorrect', cubic, d, wrong('f(' + k + ')=' + h), last);
    add('Cubic graphs', 'incorrect', cubic, ...cases.slice(0, -1), wrong('  N=3'), last);
    add('Cubic graphs', 'incorrect', cubic, d, up, down, wrong('-' + h + '<=a<=' + h));
    add('Cubic graphs', 'conditional', cubic.replace('N=3', 'N=2'), d, up, down, pending('a=' + h + ':'), pass('  N=2'));
    const quad = '(x^2-' + s + ')^2=a; N=4';
    const middle = s * s;
    const chart = [
        pass("f'(x)=4x(x^2-" + s + ')=0'),
        pass('x=-' + k + ' ' + or + ' x=0 ' + or + ' x=' + k),
        pass('min(-' + k + ')=0'),
        pass('max(0)=' + middle),
        pass('min(' + k + ')=0'),
    ];
    const four = pass('0<a<' + middle);
    add(
        'Repeated heights',
        'finished',
        quad,
        ...chart,
        pass('a=0:'),
        pass('  N=2'),
        pass('0<a<' + middle + ':'),
        pass('  N=4'),
        pass('a=' + middle + ':'),
        pass('  N=3'),
        four,
    );
    add('Repeated heights', 'incorrect', quad, chart[0], wrong('x=-' + k + ' ' + or + ' x=' + k), four);
    add('Repeated heights', 'incorrect', quad, ...chart, pass('a=0:'), wrong('  N=1'), pass('0<a<' + middle + ':'), pass('  N=4'), four);
    const pole = 'x+' + s + '/x=a; N=0';
    const derivative = pass("f'(x)=1-" + s + '/x^2');
    const none = pass('-' + 2 * k + '<a<' + 2 * k);
    add('Graph domains', 'finished', pole, pass('x!=0'), derivative, zero, both, pass('f(-' + k + ')=-' + 2 * k), pass('f(' + k + ')=' + 2 * k), none);
    add('Graph domains', 'incorrect', pole, derivative, wrong('f(0)=0'), none);
    add('Graph domains', 'incorrect', pole, pass("f'(x)<0"), wrong('-' + k + '<x<' + k), none);
    const corner = 'x^2-' + 2 * k + '|x|=a; N=4';
    const arms = [
        pass('x<0:'),
        pass("  f'(x)=2x+" + 2 * k),
        pass('  f(-' + k + ')=-' + s),
        pass('x>0:'),
        pass("  f'(x)=2x-" + 2 * k),
        pass('  f(' + k + ')=-' + s),
    ];
    const range = pass('-' + s + '<a<0');
    add('Graph corners', 'finished', corner, ...arms, pass('max(0)=0'), range);
    add('Graph corners', 'incorrect', corner, ...arms, wrong("f'(0)=0"), range);
    add('Graph corners', 'incorrect', corner, arms[0], wrong("  f'(x)=2x-" + 2 * k), ...arms.slice(2), range);
}

function radicalParameterSubmissions(k, lang, or, add) {
    // sqrt(x+k)=x+a becomes a=k+t-t^2 on t>=0.
    const m = 4 * k + 1;
    const q = 'sqrt(x+' + k + ')=x+a; N=2';
    const end = pass(k + '<=a<' + m + '/4');
    const guard = pass('x+a>=0');
    const square = 'x+' + k + '=(x+a)^2';
    const poly = pass('x^2+(2a-1)x+a^2-' + k + '=0');
    const D = pass('D=' + m + '-4a');
    const positive = pass('D>0');
    const intro = pass((lang === 'ru' ? 'пусть ' : 'let ') + 't=sqrt(x+' + k + ')');
    const range = pass('t>=0'),
        back = pass('x=t^2-' + k),
        changed = pass('t^2-t+a-' + k + '=0');
    add('Radical substitutions', 'finished', q, intro, range, back, changed, D, positive, pass('S=1'), pass('P=a-' + k), pass('P>=0'), end);
    add('Radical substitutions', 'progress', q, intro, range, back, changed, D, positive);
    add('Radical substitutions', 'incorrect', q, intro, wrong('t>0'), back, changed, end);
    add('Radical substitutions', 'incorrect', q, intro, range, wrong('x=t^2+' + k), changed, end);
    add('Radical substitutions', 'incorrect', q, intro, range, back, wrong('t^2+t+a-' + k + '=0'), end);
    add('Radical substitutions', 'incorrect', q, intro, range, back, changed, wrong('D=' + m + '+4a'), end);
    add(
        'Radical substitutions',
        'finished',
        q,
        intro,
        back,
        pass('f(t)=-t^2+t+' + k),
        pass("f'(t)=1-2t"),
        pass("f'(t)=0"),
        pass('t=1/2'),
        pass('max(1/2)=' + m + '/4'),
        end,
    );
    add('Guarded squaring', 'finished', q, guard, pass(square), poly, D, positive, end);
    add('Guarded squaring', 'finished', q, pending(square), poly, guard, D, positive, end);
    add('Guarded squaring', 'conditional', q, pending(square), poly, D, positive, end);
    add('Guarded squaring', 'incorrect', q, wrong('x+a<=0'), pending(square), end);
    add('Guarded squaring', 'incorrect', q, guard, wrong('x+' + k + '=x^2+a^2'), end);
    add('Guarded squaring', 'incorrect', q, guard, pass(square), poly, D, wrong(k + '<=a<=' + m + '/4'));
    // At a=k-2 the squared equation has t=2 or -1, so only x=4-k works.
    const c = k - 2;
    const section = pass('a=' + c + ':');
    const cand = pending('  x+' + k + '=(x+' + c + ')^2');
    const list = pass('  x=' + (1 - k) + ' ' + or + ' x=' + (4 - k));
    const keep = pass('  x=' + (4 - k));
    const levels = [pass(k + '<=a<' + m + '/4:'), pass('  N=2'), end];
    add('Extraneous parameter roots', 'finished', q, section, cand, list, keep, pass('  N=1'), ...levels);
    add('Extraneous parameter roots', 'conditional', q, section, cand, list, pass('  N=1'), ...levels);
    add('Extraneous parameter roots', 'incorrect', q, section, cand, list, wrong('  x=' + (1 - k)), ...levels);
    add('Extraneous parameter roots', 'incorrect', q, section, cand, list, wrong('  N=2'), ...levels);
    const arc = 'sqrt(' + k * k + '-x^2)=x+a; N=2';
    const interval = pass('-' + k + '<=x<=' + k);
    const point = pass('f(-' + k + ')=' + k),
        height = pass('max(-' + k + 'sqrt(2)/2)=' + k + 'sqrt(2)');
    const answer = pass(k + '<=a<' + k + 'sqrt(2)');
    add('Semicircle levels', 'finished', arc, interval, point, height, answer);
    add('Semicircle levels', 'incorrect', arc, wrong('-' + k + '<x<' + k), point, height, answer);
    add('Semicircle levels', 'incorrect', arc, interval, point, wrong("f'(-" + k + ')=0'), answer);
    add('Semicircle levels', 'incorrect', arc, interval, point, height, wrong(k + '<a<' + k + 'sqrt(2)'));
}

function innerParameterSubmissions(k, or, add) {
    // x²-kx-a=0 with x>=0. A double root occurs at -k²/4 and
    // the smaller root crosses 0 at a=0.
    const q = 'sqrt(a+' + k + 'x)=x; N=2';
    const domain = pass('a+' + k + 'x>=0'),
        guard = pass('x>=0');
    const square = 'x^2-' + k + 'x-a=0';
    const D = pass('D=' + k * k + '+4a');
    const answer = pass('-' + k * k + '/4<a<=0');
    const tests = [pass('D>0'), pass('a>-' + k * k + '/4'), pass('S=' + k), pass('P=-a'), pass('P>=0'), pass('a<=0')];
    add('Inside the radical', 'finished', q, domain, guard, pass(square), D, ...tests, answer);
    add('Inside the radical', 'finished', q, pending(square), guard, D, ...tests, answer);
    add('Inside the radical', 'conditional', q, domain, pending(square), D, answer);
    add('Inside the radical', 'progress', q, guard, pass(square), D, ...tests);
    add('Inside the radical', 'incorrect', q, wrong('a+' + k + 'x<0'), guard, pass(square), answer);
    add('Inside the radical', 'incorrect', q, wrong('x>0'), answer);
    add('Inside the radical', 'incorrect', q, guard, wrong('x^2+' + k + 'x-a=0'), answer);
    add('Inside the radical', 'incorrect', q, guard, pass(square), wrong('D=' + k * k + '-4a'), answer);
    add('Inside the radical', 'incorrect', q, guard, pass(square), D, wrong('-' + k * k + '/4<=a<=0'));
    // x=0 is always a solution. The other value a-2k must be at
    // least -k and must differ from zero.
    const shared = 'sqrt(ax+' + k * k + ')=x+' + k + '; N=2';
    const start = [pass('x>=-' + k), pass('ax+' + k * k + '=(x+' + k + ')^2'), pass('x(x+' + 2 * k + '-a)=0')];
    const fixed = pass('x=0'),
        second = pass('x=a-' + 2 * k);
    const end = pass(k + '<=a<' + 2 * k + ' ' + or + ' a>' + 2 * k);
    const cases = [pass(end.text + ':'), pass('  N=2'), pass('a=' + 2 * k + ':'), pass('  x=0')];
    add('Fixed parameter roots', 'finished', shared, ...start, fixed, second, ...cases, pass('  N=1'), end);
    add('Fixed parameter roots', 'finished', shared, ...start, pass('x=0 ' + or + ' x=a-' + 2 * k), end);
    add('Fixed parameter roots', 'incorrect', shared, ...start, wrong(second.text), end);
    add('Fixed parameter roots', 'incorrect', shared, ...start, fixed, wrong('x=a+' + 2 * k), end);
    add('Fixed parameter roots', 'incorrect', shared, ...start, fixed, second, ...cases, wrong('  N=2'), end);
    add('Fixed parameter roots', 'incorrect', shared, ...start, fixed, second, wrong('a>=' + k));
    // At a=-k, t=x²-k gives t=0 or t=1. Each value gives two signs of x.
    const fourth = 'sqrt(a+x^2)=x^2-' + k + '; N=4';
    const sub = [pass('t=x^2-' + k), pass('t>=0'), pass('x^2=t+' + k), pass('t^2-t-a-' + k + '=0')];
    const low = '-' + (4 * k + 1) + '/4';
    const middle = [pass(low + '<a<-' + k + ':'), pass('  N(t)=2'), pass('  N(x)=4')];
    const edge = [pass('a=-' + k + ':'), pass('  t^2-t=0'), pass('  t=0 ' + or + ' t=1')];
    const zero = [pass('  t=0:'), pass('    x^2=' + k), pass('    x=±sqrt(' + k + ')')];
    const one = [pass('  t=1:'), pass('    x^2=' + (k + 1)), pass('    x=±sqrt(' + (k + 1) + ')')];
    const final = pass(low + '<a<=-' + k);
    const header = [...sub, ...middle, ...edge];
    add('Nested inverse substitution', 'finished', fourth, ...header, ...zero, ...one, pass('  N(t)=2'), pass('  N(x)=4'), final);
    add('Nested inverse substitution', 'conditional', fourth, ...header, pending(zero[0].text), ...zero.slice(1), final);
    add('Nested inverse substitution', 'conditional', fourth, ...header, pending(one[0].text), ...one.slice(1), final);
    add('Nested inverse substitution', 'incorrect', fourth, ...header, zero[0], zero[1], wrong('    x=sqrt(' + k + ')'), ...one, final);
    add('Nested inverse substitution', 'incorrect', fourth, ...header, ...zero, one[0], wrong('    x^2=' + k), one[2], final);
    add('Nested inverse substitution', 'incorrect', fourth, ...header, ...zero, ...one, wrong('  N(t)=4'), final);
    add('Nested inverse substitution', 'incorrect', fourth, ...header, ...zero, ...one, wrong('  N(x)=2'), final);
    add('Nested inverse substitution', 'incorrect', fourth, sub[0], sub[1], wrong('x^2=t-' + k), final);
    add('Nested inverse substitution', 'incorrect', fourth, ...sub, wrong(low + '<a<-' + k));
}

function rootPairSubmissions(k, or, add) {
    const w = k * k;
    const f = 'sqrt(x)+sqrt(' + w + '-x)',
        task = f + '=a; N=2';
    const domain = pass('0<=x<=' + w);
    const first = pass('a>=0'),
        second = pass('a^2>=' + w);
    const product = 'sqrt(x(' + w + '-x))';
    const once = '2' + product + '=a^2-' + w;
    const twice = '4x(' + w + '-x)=(a^2-' + w + ')^2';
    const D = pass('D=' + 16 * w * w + '-16(a^2-' + w + ')^2');
    const answer = pass(k + '<=a<' + k + 'sqrt(2)');
    const route = [domain, first, pass(once), second, pass(twice)];
    const squares = 'Two successive squares';
    add(squares, 'finished', task, ...route, D, pass('D>0'), answer);
    add(squares, 'finished', task, domain, pending(once), pending(twice), second, first, answer);
    add(squares, 'finished', task, pass('x>=0'), pass('x<=' + w), pass('a>=' + k), pass(once), pass(twice), answer);
    add(
        squares,
        'finished',
        task,
        domain,
        pass('u=sqrt(x)'),
        pass('v=sqrt(' + w + '-x)'),
        pass('u>=0'),
        pass('v>=0'),
        pass('u+v=a'),
        pass('u^2+v^2=' + w),
        pass('2uv=a^2-' + w),
        pass('S=a'),
        pass('P=(a^2-' + w + ')/2'),
        pass('D=' + 2 * w + '-a^2'),
        pass('S>=0'),
        pass('P>=0'),
        pass('D>0'),
        answer,
    );
    add(squares, 'progress', task, ...route, D);
    add(squares, 'conditional', task, domain, pending(once), second, pass(twice), answer);
    add(squares, 'conditional', task, domain, first, pass(once), pending(twice), answer);
    add(squares, 'conditional', task, pass('x>=0'), first, pending(once), second, pass(twice), answer);
    add(squares, 'incorrect', task, wrong('0<x<' + w), answer);
    add(squares, 'incorrect', task, domain, first, wrong('-' + once), answer);
    add(squares, 'incorrect', task, domain, first, wrong(product + '=a^2-' + w), answer);
    add(squares, 'incorrect', task, domain, first, pass(once), second, wrong(twice.replace('4x', '2x')), answer);
    add(squares, 'incorrect', task, ...route, wrong('D=' + 16 * w * w + '+16(a^2-' + w + ')^2'), answer);
    add(squares, 'incorrect', task, ...route, D, wrong(answer.text.replace('a<', 'a<=')));
    const graph = 'Two radical graphs';
    const start = [domain, pass('f(x)=' + f)];
    const derivative = "f'(x)=1/(2sqrt(x))-1/(2sqrt(" + w + '-x))';
    const vertex = [pass(derivative), pass("f'(x)=0"), pass(w + '-x=x'), pass('x=' + w + '/2'), pass('max(' + w + '/2)=' + k + 'sqrt(2)')];
    const ends = [pass('a=' + k + ':'), pass('  x=0 ' + or + ' x=' + w), pass('  N=2'), pass(k + '<a<' + k + 'sqrt(2):'), pass('  N=2')];
    add(graph, 'finished', task, ...start, ...vertex, ...ends, answer);
    add(graph, 'incorrect', task, ...start, wrong(derivative.replace('-1/', '+1/')), answer);
    add(graph, 'incorrect', task, ...start, ...vertex, ...ends, pass('a=' + k + 'sqrt(2):'), wrong('  N=2'), answer);
    add(graph, 'incorrect', task, ...start, pass('a=' + k + ':'), wrong('  x=0'), ...ends.slice(3), answer);
    const diff = 'sqrt(x)-sqrt(' + w + '-x)=a; N=1';
    const guard = pass('a(2x-' + w + ')>=0');
    const chain = [pass('-' + once), pass('a^2<=' + w), pass(twice), pass('-' + k + '<=a<=' + k)];
    add(graph, 'finished', diff, domain, guard, ...chain);
    add(graph, 'incorrect', diff, domain, wrong('a(2x-' + w + ')<=0'), ...chain.slice(-1));
}

function radicalOrderSubmissions(k, lang, or, and, add) {
    const domain = lang === 'ru' ? 'ОДЗ: ' : 'Domain: ';
    const order = 'Signs before squaring';
    const c = k * (k - 1),
        root = 'sqrt(x+' + c + ')';
    const q = root + '>x',
        limit = pass(domain + 'x>=-' + c);
    const left = pass('x<0:'),
        right = pass('x>=0:');
    const negative = pass('  -' + c + '<=x<0'),
        positive = pass('  0<=x<' + k);
    const square = 'x+' + c + '>x^2',
        answer = pass('-' + c + '<=x<' + k);
    add(order, 'finished', q, limit, left, negative, right, pass('  ' + square), positive, answer);
    add(order, 'progress', q, limit);
    add(order, 'conditional', q, limit, pending(right.text), pass('  ' + square), positive, answer);
    add(order, 'incorrect', q, wrong(domain + 'x>-' + c), answer);
    // Restoring a lost interval by simply writing the correct final answer
    // also changes the set on that transition. Both lines are marked.
    add(order, 'incorrect', q, wrong(square), wrong(answer.text));
    add(order, 'incorrect', q, limit, left, negative, right, wrong('  x+' + c + '<x^2'), wrong(answer.text));
    add(order, 'incorrect', q, limit, wrong('[-' + c + ';' + k + ']'));
    const less = root + '<=x',
        unsafe = pending('x+' + c + '<=x^2');
    const candidates = pass('x<=' + (1 - k) + ' ' + or + ' x>=' + k);
    add(order, 'conditional', less, unsafe, candidates);
    add(order, 'finished', less, unsafe, candidates, pass('x>=' + k));
    add(order, 'incorrect', less, unsafe, candidates, wrong('x>' + k));

    const weighted = 'Variable radical factors';
    const w = 'x*sqrt(x+' + c + ')>=' + k + 'x';
    const minus = [left, pass('  ' + root + '<=' + k), negative];
    const plus = [pass('x>0:'), pass('  ' + root + '>=' + k), pass('  x>=' + k)];
    const zero = [pass('x=0:'), pass('  x=0')];
    const whole = pass('-' + c + '<=x<=0 ' + or + ' x>=' + k);
    add(weighted, 'finished', w, limit, ...minus, ...zero, ...plus, whole);
    add(weighted, 'incorrect', w, limit, left, wrong('  ' + root + '>=' + k), ...zero, ...plus);
    add(weighted, 'conditional', w, limit, ...minus, pending('x>0:'), ...plus.slice(1), whole);
    add(weighted, 'incorrect', w, limit, wrong(root + '>=' + k), wrong(whole.text));
    add(weighted, 'incorrect', w, limit, ...minus, ...zero, ...plus, wrong('-' + c + '<=x<0 ' + or + ' x>=' + k));

    const pair = 'Compare two radicals';
    const p = 'sqrt(x)<sqrt(' + 2 * k + '-x)',
        bounds = pass(domain + '0<=x<=' + 2 * k);
    const compare = 'x<' + 2 * k + '-x',
        end = pass('0<=x<' + k);
    add(pair, 'finished', p, bounds, pass(compare), pass('x<' + k), end);
    add(pair, 'progress', p, bounds, pass(compare), pass('x<' + k));
    add(pair, 'conditional', p, pending(compare), pass('x<' + k));
    add(pair, 'finished', p, pending(compare), end);
    add(pair, 'incorrect', p, bounds, wrong('x>' + 2 * k + '-x'), wrong(end.text));
    add(pair, 'incorrect', p, bounds, pass(compare), wrong('[-1;' + k + ')'));

    const fraction = 'Radical denominator';
    const f = '(sqrt(x)-1)/(sqrt(x)-' + k + ')<=0';
    const d = pass(domain + 'x>=0 ' + and + ' x!=' + k * k);
    const first = [pass('x<' + k * k + ':'), pass('  sqrt(x)>=1'), pass('  1<=x<' + k * k)];
    const last = [pass('x>' + k * k + ':'), pass('  sqrt(x)<=1'), pass('  ∅')];
    add(fraction, 'finished', f, d, ...first, ...last, pass('[1;' + k * k + ')'));
    add(fraction, 'incorrect', f, wrong(domain + 'x>=0'));
    add(fraction, 'incorrect', f, d, first[0], wrong('  sqrt(x)<=1'));
    add(fraction, 'incorrect', f, d, ...first, ...last, wrong('[1;' + k * k + ']'));

    const nested = 'Nested radical inequalities';
    const n = 'sqrt(x-' + 2 * k + 'sqrt(x))<=sqrt(' + (2 * k + 1) + ')';
    const lower = 4 * k * k,
        upper = (2 * k + 1) ** 2;
    const substitution = [
        pass(domain + 'x=0 ' + or + ' x>=' + lower),
        pass('t=sqrt(x)'),
        pass('sqrt(t^2-' + 2 * k + 't)<=sqrt(' + (2 * k + 1) + ')'),
        pass('t^2-' + 2 * k + 't<=' + (2 * k + 1)),
    ];
    const range = pass('0<=t<=' + (2 * k + 1)),
        back = pass('{0} U [' + lower + ';' + upper + ']');
    add(nested, 'finished', n, ...substitution, range, back);
    add(nested, 'incorrect', n, ...substitution, wrong('0<t<=' + (2 * k + 1)), wrong(back.text));
    add(nested, 'incorrect', n, ...substitution, range, wrong('[' + lower + ';' + upper + ']'));
    add(nested, 'incorrect', n, wrong(domain + 'x>=' + lower));
}

function baseOrderSubmissions(k, lang, or, and, add) {
    const d = lang === 'ru' ? 'ОДЗ: ' : 'Domain: ';
    const domain = pass(d + 'x>0 ' + and + ' x!=1');
    const log = 'Logarithm base below one',
        L = 'log_x(' + k * k + ')<=2';
    const below = [pass('0<x<1:'), pass('  ' + k * k + '>=x^2'), pass('  0<x<1')];
    const above = [pass('x>1:'), pass('  ' + k * k + '<=x^2'), pass('  x>=' + k)];
    const end = pass('(0;1) U [' + k + ';+inf)');
    add(log, 'finished', L, domain, ...below, ...above, end);
    add(log, 'finished', L, domain, pass('(x-1)(' + k * k + '-x^2)<=0'), end);
    add(log, 'progress', L, domain);
    add(log, 'incorrect', L, wrong(d + 'x>0'), end);
    add(log, 'incorrect', L, domain, below[0], wrong('  ' + k * k + '<=x^2'), ...above);
    add(log, 'incorrect', L, domain, ...below, above[0], wrong('  ' + k * k + '>=x^2'));
    add(log, 'conditional', L, domain, pending('x>1:'), ...above.slice(1), end);
    add(log, 'incorrect', L, domain, ...below, ...above, wrong('(0;1] U [' + k + ';+inf)'));

    const compare = 'Different logarithm bases',
        C = 'log_x(' + k + ')>log_(x-1)(' + k + ')';
    const both = pass(d + 'x>1 ' + and + ' x!=2');
    const common = pass('ln(' + k + ')/ln(x)>ln(' + k + ')/ln(x-1)');
    const diff = pass('(ln(x-1)-ln(x))/(ln(x)ln(x-1))>0');
    const interval = pass('1<x<2');
    add(compare, 'finished', C, both, common, diff, pass('(x-1)(x-2)<0'), interval);
    add(compare, 'progress', C, both, common);
    add(compare, 'incorrect', C, wrong(d + 'x>1'));
    add(compare, 'incorrect', C, both, common, wrong('(ln(x)-ln(x-1))/(ln(x)ln(x-1))>0'));
    add(compare, 'incorrect', C, both, common, diff, wrong('(x-1)(x-2)>0'));
    add(compare, 'incorrect', C, both, common, diff, wrong('[1;2)'));

    const inv = 'Reciprocal logarithms',
        I = 'log_x(' + k + ')+log_' + k + '(x)>=2';
    const sub = pass('t=log_' + k + '(x)'),
        rewrite = pass('1/t+t>=2');
    const square = pass('(t-1)^2/t>=0'),
        positive = pass('t>0'),
        answer = pass('x>1');
    add(inv, 'finished', I, domain, sub, rewrite, square, positive, answer);
    add(inv, 'finished', I, domain, sub, rewrite, pass('t(t-1)^2>=0'), positive, answer);
    add(inv, 'progress', I, domain, sub, rewrite, square);
    add(inv, 'incorrect', I, domain, sub, wrong('2t>=2'));
    add(inv, 'incorrect', I, domain, sub, rewrite, wrong('t^2+1>=2t'));
    add(inv, 'incorrect', I, domain, sub, rewrite, square, wrong('t=1'));
    add(inv, 'incorrect', I, domain, sub, rewrite, square, positive, wrong('(0;1)'));

    const powers = 'Variable power base',
        P = 'x^(x-' + k + ')>=1',
        dp = pass(d + 'x>0');
    const left = [below[0], pass('  x-' + k + '<=0'), below[2]],
        one = [pass('x=1:'), pass('  x=1')];
    const right = [above[0], pass('  x-' + k + '>=0'), above[2]];
    const union = pass('(0;1] U [' + k + ';+inf)');
    add(powers, 'finished', P, dp, ...left, ...one, ...right, union);
    add(powers, 'finished', P, dp, pass('(x-1)(x-' + k + ')>=0'), union);
    add(powers, 'incorrect', P, wrong(domain.text));
    add(powers, 'conditional', P, dp, ...left, pending('x>1:'), ...right.slice(1), union);
    add(powers, 'incorrect', P, dp, left[0], wrong('  x-' + k + '>=0'), ...one, ...right);
    add(powers, 'incorrect', P, dp, ...left, ...one, ...right, wrong(end.text));
    const eq = 'x^x=x^' + k,
        eqEnd = pass('x=1 ' + or + ' x=' + k);
    add(powers, 'finished', eq, dp, pass('(x-' + k + ')ln(x)=0'), pass('(x-' + k + ')(x-1)=0'), eqEnd);
    add(powers, 'incorrect', eq, dp, wrong('x=' + k), wrong(eqEnd.text));

    const logPower = 'Logarithmic exponents',
        A = 'x^log_' + k + '(x)>=' + k * k + 'x';
    const start = [dp, sub, pass('t^2>=2+t'), pass('(t-2)(t+1)>=0')];
    const roots = pass('t<=-1 ' + or + ' t>=2'),
        rays = pass('x<=1/' + k + ' ' + or + ' x>=' + k * k);
    const result = pass('(0;1/' + k + '] U [' + k * k + ';+inf)');
    add(logPower, 'finished', A, ...start, roots, rays, result);
    add(logPower, 'progress', A, ...start, roots, rays);
    add(logPower, 'incorrect', A, dp, sub, wrong('t^2>=2t'));
    add(logPower, 'incorrect', A, ...start, wrong('-1<=t<=2'));
    add(logPower, 'incorrect', A, ...start, roots, wrong('x<=' + k + ' ' + or + ' x>=' + k * k));
    add(logPower, 'incorrect', A, ...start, roots, rays, wrong('[0;1/' + k + '] U [' + k * k + ';+inf)'));
}

// These labels use monotone inverse maps on two independently chosen
// coordinates. The test harness inserts blank lines and alternates LF/CRLF.
function coordinateSubmissions(k, lang, or, and, add) {
    const domain = lang === 'ru' ? 'ОДЗ: ' : 'Domain: ';
    const both = (a, b) => a + ' ' + and + ' ' + b;
    const tuple = (a, b) => '(' + a + ';' + b + ')';
    const U = 2 ** k,
        S = 2 + U,
        P = 2 * U;
    const exp = 'Exponential systems';
    const E = both('2^x+2^y=' + S, '2^(x+y)=' + P);
    const vars = pass(both('u=2^x>0', 'v=2^y>0'));
    const rows = pass(both('u+v=' + S, 'uv=' + P));
    const polynomial = [pass('1) v=' + S + '-u'), pass('2) u(' + S + '-u)=' + P), pass('2) u=2 ' + or + ' u=' + U)];
    const first = [pass('u=2:'), pass('  v=' + U), pass('  x=1:'), pass('    2^y=' + U), pass('    y=' + k)];
    const second = [pass('u=' + U + ':'), pass('  v=2'), pass('  x=' + k + ':'), pass('    y=1')];
    const answer = pass(tuple(1, k) + ' ' + or + ' ' + tuple(k, 1));
    add(exp, 'finished', E, vars, rows, ...polynomial, ...first, ...second);
    add(exp, 'finished', E, pass('2) x+y=' + (k + 1)), answer);
    add(exp, 'progress', E, vars, rows, ...polynomial);
    add(exp, 'incorrect', E, vars, wrong(both('u+v=' + S, 'uv=' + (P + 1))), wrong(rows.text), answer);
    add(exp, 'incorrect', E, vars, rows, pass('1) v=' + S + '-u'), wrong('2) u(' + S + '+u)=' + P));
    add(exp, 'incorrect', E, vars, rows, ...polynomial, ...first, ...second.slice(0, -1), wrong('    y=0'));
    add(exp, 'incorrect', E, wrong('u=2^x; u>2'));
    add(exp, 'incorrect', E, vars, rows, wrong(tuple(1, k)));
    add(exp, 'conditional', E, vars, rows, pending(first[0].text), ...first.slice(1));
    const logs = 'Logarithmic systems';
    const x = 'log_2(x-' + k + ')',
        y = 'log_2(y+' + k + ')';
    const L = both(x + '+' + y + '=3', x + '*' + y + '=2');
    const d = pass(domain + both('x>' + k, 'y>-' + k));
    const names = pass(both('u=' + x, 'v=' + y));
    const pair = pass(both('u+v=3', 'uv=2'));
    const a = tuple(k + 2, 4 - k),
        b = tuple(k + 4, 2 - k);
    const end = pass(a + ' ' + or + ' ' + b);
    add(logs, 'finished', L, d, names, pair, pass('u=1:'), pass('  v=2'), pass('  ' + a), pass('u=2:'), pass('  v=1'), pass('  ' + b));
    add(logs, 'finished', L, pass(domain + both('y+' + k + '>0', 'x-' + k + '>0')), names, pair, end);
    add(logs, 'progress', L, d, names, pair);
    add(logs, 'incorrect', L, wrong(domain + both('x>=' + k, 'y>-' + k)), names, pair, end);
    add(logs, 'incorrect', L, wrong(domain + 'x>' + k));
    add(logs, 'incorrect', L, d, names, wrong(both('u+v=3', 'u+v^2=2')));
    add(logs, 'incorrect', L, d, names, pair, wrong(a));
    add(logs, 'incorrect', L, d, names, pair, wrong(tuple(k + 2, 2 - k) + ' ' + or + ' ' + tuple(k + 4, 4 - k)));
    const mixed = 'Exponential and logarithmic systems';
    const M = both('2^x+log_3(y)=' + (U - 1), '2^x*log_3(y)=' + -U);
    const def = pass(both('u=2^x', 'v=log_3(y)'));
    const r = pass(both('u+v=' + (U - 1), 'uv=' + -U));
    const candidate = pass(both('u=' + U, 'v=-1'));
    const done = pass(both('x=' + k, 'y=1/3'));
    add(mixed, 'finished', M, pass(domain + 'y>0'), def, r, candidate, done);
    add(mixed, 'progress', M, def, r, candidate);
    add(mixed, 'incorrect', M, wrong(domain + both('x>0', 'y>0')), def, r, candidate, done);
    add(mixed, 'incorrect', M, pass('u=2^x'), wrong('v=log_3(y); v>0'));
    add(mixed, 'incorrect', M, def, r, wrong(both('u=-1', 'v=' + U)));
    add(mixed, 'incorrect', M, def, r, candidate, wrong(both('x=' + k, 'y=-3')));
    add(mixed, 'incorrect', M, def, r, candidate, wrong(both('x=' + k, 'y=3')));
}

// Build the two roots first. The same values also define the cubic
// system because a^3+b^3 and (ab)^3 determine the individual cubes.
function vietaSubmissions(k, or, and, add) {
    const pair = (a, b) => '(' + a + ';' + b + ')';
    const both = (a, b) => a + ' ' + and + ' ' + b;
    const either = (a, b) => a + ' ' + or + ' ' + b;
    const a = k,
        b = k + 2,
        s = a + b,
        p = a * b,
        c = a ** 3 + b ** 3,
        d = a ** 3 - b ** 3;
    const problem = both('x^3+y^3=' + c, 'xy=' + p);
    const names = pass(both('u=x+y', 'v=xy'));
    const rows = pass(both('u^3-3uv=' + c, 'v=' + p));
    const start = [names, rows, pass('1) u^3-' + 3 * p + 'u-' + c + '=0'), pass('1) u=' + s)];
    const q = pass('t^2-' + s + 't+' + p + '=0');
    const factor = pass('(t-' + a + ')(t-' + b + ')=0');
    const D = pass('D=' + s + '^2-4*' + p + '=4>0');
    const roots = pass(either('t=' + a, 't=' + b));
    const first = pass('t_1=(' + s + '-sqrt(D))/2=' + a);
    const second = pass('t_2=(' + s + '+sqrt(D))/2=' + b);
    const answer = pass(either(pair(a, b), pair(b, a)));
    const topic = 'Viète’s formulas';
    add(topic, 'finished', problem, ...start, q, D, first, second, answer);
    add(topic, 'finished', problem, ...start, pass('t^2-ut+v=0'), factor, roots, answer);
    add(topic, 'finished', problem, ...start, q, D, pass('t=(' + s + '±sqrt(D))/2'), answer);
    add(topic, 'progress', problem, ...start, q, D, first);
    add(topic, 'progress', problem, ...start, q, factor, roots);
    add(topic, 'incorrect', problem, ...start, wrong('t^2+' + s + 't+' + p + '=0'), answer);
    add(topic, 'incorrect', problem, ...start, wrong('t^2-' + s + 't-' + p + '=0'));
    add(topic, 'incorrect', problem, ...start, q, wrong('D=' + s + '^2-4*' + (p + 1) + '=4'), answer);
    add(topic, 'incorrect', problem, ...start, q, wrong('D=4<0'));
    add(topic, 'incorrect', problem, ...start, q, D, wrong('t_1=(' + s + '+sqrt(D))/2=' + a), second, answer);
    add(topic, 'incorrect', problem, ...start, q, D, first, wrong('t_2=' + a));
    add(topic, 'incorrect', problem, ...start, q, wrong('t=' + a));
    add(topic, 'incorrect', problem, ...start, q, factor, wrong(either('t=' + a, 't=' + (b + 1))));
    add(topic, 'incorrect', problem, ...start, q, roots, wrong(pair(a, b)));
    add(topic, 'incorrect', problem, names, wrong(both('u^3-2uv=' + c, 'v=' + p)));
    const diff = 'Difference of cubes';
    const other = both('x^3-y^3=' + d, 'xy=' + p);
    const diffStart = [pass(both('u=x-y', 'v=xy')), pass(both('u^3+3uv=' + d, 'v=' + p)), pass('1) u=-2')];
    const diffQ = pass('t^2+2t-' + p + '=0');
    const right = pass(either(pair(a, b), pair(-b, -a)));
    add(diff, 'finished', other, ...diffStart, diffQ, pass(either('t=' + a, 't=' + -b)), right);
    add(diff, 'progress', other, ...diffStart, diffQ);
    add(diff, 'incorrect', other, ...diffStart, wrong('t^2+2t+' + p + '=0'));
    add(diff, 'incorrect', other, ...diffStart, diffQ, wrong(either(pair(a, b), pair(b, a))));
    add(diff, 'incorrect', other, ...diffStart, diffQ, wrong(either('t=' + a, 't=' + b)));
    const mixed = 'Simple and repeated preimages';
    const line = both('x^3+y^3=' + d, 'x^3-y^3=' + c);
    const def = pass(both('u=x^3', 'v=y^3'));
    const inv = pass(both('u=' + a ** 3, 'v=' + -(b ** 3)));
    add(mixed, 'finished', line, def, pass(both('u+v=' + d, 'u-v=' + c)), inv, pass(pair(a, -b)));
    add(mixed, 'incorrect', line, def, inv, wrong(pair(a, b)));
    const repeated = both('x^3+y^3=' + 2 * a ** 3, 'xy=' + a * a);
    const double = pass('t^2-' + 2 * a + 't+' + a * a + '=0');
    add(mixed, 'finished', repeated, double, pass('D=0'), pass('t=' + a), pass(pair(a, a)));
    add(mixed, 'incorrect', repeated, double, wrong('D=1'));
    const blocked = both('x^3+y^3=' + c, '(xy-' + p + ')/(x-' + a + ')=0');
    add(mixed, 'finished', blocked, pass(both('x^3+y^3=' + c, 'xy=' + p) + ' ' + and + ' x!=' + a), pass(pair(b, a)));
    add(mixed, 'incorrect', blocked, wrong('2) xy=' + p));
    const many = 'One coordinate with three partners';
    const F = both('x^3+y^3-' + b * b + '(x+y)=' + (a ** 3 - b * b * a), '(x-' + a + ')(y-' + a + ')=0');
    const ys = pass('  y=' + -b + ' ' + or + ' y=0 ' + or + ' y=' + b);
    const tail = [pass('x=0:'), pass('  y=' + a), pass('x=' + b + ':'), pass('  y=' + a), pass('x=' + -b + ':'), pass('  y=' + a)];
    const head = pass('x=' + a + ':');
    const branch = pass('  y^3-' + b * b + 'y=0');
    add(many, 'finished', F, head, branch, ys, ...tail);
    add(many, 'incorrect', F, head, branch, wrong('  y=±' + b), ...tail);
    add(many, 'conditional', F, pending(head.text), branch, ys);
    add(many, 'incorrect', F, head, branch, ys, ...tail.slice(0, -1), wrong('  y=' + -a));
    const reject = 'Negative discriminant in a branch';
    const P = both('x^3+y^3=' + 35 * k ** 3, 'x^2+y^2=' + 13 * k ** 2);
    const neg = pass('u=' + -7 * k + ':');
    const V = pass('  v=' + 18 * k ** 2);
    const T = pass('  t^2+' + 7 * k + 't+' + 18 * k ** 2 + '=0');
    const negative = pass('  D=' + 49 * k ** 2 + '-' + 72 * k ** 2 + '=' + -23 * k ** 2 + '<0');
    const none = pass('  ∅');
    const R = k + 'sqrt(22)/2',
        x = k + '-' + R,
        y = k + '+' + R;
    const others = [
        pass('u=' + 2 * k + ':'),
        pass('  ' + either(pair(x, y), pair(y, x))),
        pass('u=' + 5 * k + ':'),
        pass('  ' + either(pair(2 * k, 3 * k), pair(3 * k, 2 * k))),
    ];
    add(reject, 'finished', P, names, neg, V, T, negative, none, ...others);
    add(reject, 'finished', P, names, ...others);
    add(reject, 'incorrect', P, names, neg, wrong('  v=' + 17 * k ** 2), T, negative, none, ...others);
    add(reject, 'incorrect', P, names, neg, V, wrong('  t^2-' + 7 * k + 't+' + 18 * k ** 2 + '=0'), none, ...others);
    add(reject, 'incorrect', P, names, neg, V, T, wrong(negative.text.replace('<0', '>0')), none, ...others);
    add(reject, 'incorrect', P, names, neg, V, T, wrong('  D=' + 49 * k ** 2 + '-' + 71 * k ** 2 + '=' + -23 * k ** 2), none, ...others);
}

function quadraticSubmissions(a, or, and, add) {
    const b = a + 2,
        S = a + b,
        P = a * b;
    const problem = 'x^2-' + S + 'x+' + P + '=0',
        first = 'x_1=' + a,
        second = 'x_2=' + b;
    const direct = 'x=' + a + ' ' + or + ' x=' + b;
    const coefficients = 'a=1, b=-' + S + ', c=' + P;
    const D = 'D=b^2-4ac=' + S * S + '-' + 4 * P + '=4>0';
    const d = 'D=4',
        lo = 'x_1=(-b-sqrt(D))/(2a)=' + a,
        hi = 'x_2=(-b+sqrt(D))/(2a)=' + b;
    const marks = (...steps) => steps.map(pass);
    const record = (topic, kind, task, ...steps) => add(topic, kind, task, ...steps.map((s) => (typeof s === 'string' ? pass(s) : s)));
    const label = 'Quadratic coefficients and discriminants';
    record(label, 'progress', problem, coefficients);
    record(label, 'progress', problem, D);
    record(label, 'incorrect', problem, wrong(coefficients.replace('b=-', 'b=')), direct);
    record(label, 'incorrect', problem, wrong('a=1, b=-' + S + ', c=' + (P + 1)), direct);
    record(label, 'incorrect', problem, coefficients, wrong('D=b^2+4ac=4'), direct);
    record(label, 'incorrect', problem, wrong('D=' + S * S + '-' + (4 * P - 1) + '=4'), direct);
    record(label, 'incorrect', problem, wrong('Δ=4<0'), direct);
    record(label, 'finished', problem, 'D/4=' + (S / 2) ** 2 + '-' + P + '=1', first, second);
    const twice = '2x^2-' + 2 * S + 'x+' + 2 * P + '=0';
    record(label, 'finished', twice, 'D=16', first, second);
    record(label, 'incorrect', twice, wrong(d), direct);
    record(label, 'finished', twice, 'D=16', problem, d, first, second);
    const indexes = 'Root formulas and Viète checks';
    record(indexes, 'finished', problem, coefficients, D, lo, hi);
    record(indexes, 'progress', problem, d, lo);
    record(indexes, 'finished', problem, 'x₂=' + a + ', x₁=' + b);
    record(indexes, 'finished', problem, first + ' ' + and + ' ' + second);
    record(indexes, 'finished', problem, 'x_1+x_2=-b/a=' + S, 'x_1*x_2=c/a=' + P, first, second);
    record(indexes, 'finished', problem, 'S=' + S, 'P=' + P, first, second);
    record(indexes, 'incorrect', problem, wrong('S=-' + S), direct);
    record(indexes, 'incorrect', problem, wrong('x_1x_2=-' + P), direct);
    record(indexes, 'incorrect', problem, d, wrong(lo.replace('-sqrt', '+sqrt')), hi);
    record(indexes, 'incorrect', problem, d, lo, wrong('x_2=' + a));
    record(indexes, 'incorrect', problem, first, wrong('x_1=' + b));
    record(indexes, 'incorrect', problem, d, wrong('x_1=' + a + '+1=' + a), direct);
    const special = 'Repeated roots and negative discriminants';
    const twiceRoot = 'x^2-' + 2 * a + 'x+' + a * a + '=0';
    record(special, 'finished', twiceRoot, 'D=0', 'x_1=x_2=' + a);
    record(special, 'finished', twiceRoot, 'D=0', 'x_1=-b/(2a)=' + a);
    record(special, 'incorrect', twiceRoot, 'D=0', wrong('x_1=x_2=' + b));
    const none = 'x^2-' + 2 * a + 'x+' + (a * a + 1) + '=0';
    record(special, 'finished', none, 'D=-4<0', '∅');
    record(special, 'progress', none, 'D=-4', 'D<0');
    record(special, 'incorrect', none, 'D=-4', wrong(first));
    record(special, 'incorrect', none, wrong('D=4'), '∅');
    const bounds = 'Zeros used for interval selection';
    const inequality = problem.replace('=0', '<=0');
    record(bounds, 'progress', inequality, problem, d, first, second);
    record(bounds, 'finished', inequality, problem, d, first, second, '[x_1;x_2]');
    record(bounds, 'finished', inequality, problem, d, direct, '[' + a + ';' + b + ']');
    record(bounds, 'incorrect', inequality, problem, wrong('x=' + a));
    record(bounds, 'incorrect', inequality, problem, first, second, wrong('(x_1;x_2)'));
    record(bounds, 'incorrect', inequality, problem, first, wrong('x_2=' + a));
    record(bounds, 'finished', problem.replace('=0', '>0'), d, first, second, '(-inf;x_1) U (x_2;+inf)');
    const sub = 'Indexed roots before back-substitution';
    const fourth = 'x^4-' + (a * a + b * b) + 'x^2+' + P * P + '=0';
    const initial = marks('t=x^2', 't^2-' + (a * a + b * b) + 't+' + P * P + '=0', 'D=' + (a * a - b * b) ** 2, 't_1=' + a * a, 't_2=' + b * b);
    record(sub, 'progress', fourth, ...initial);
    record(sub, 'finished', fourth, ...initial, 't=t_1:', '  x=±' + a, 't=t_2:', '  x=±' + b);
    record(sub, 'incorrect', fourth, ...initial, 't=t_1:', '  x=±' + a, 't=t_2:', wrong('  x=' + b));
    const system = 'x+y=' + S + ' ' + and + ' xy=' + P;
    const prefix = marks('1) y=' + S + '-x', '2) ' + problem, d, first, second);
    record(sub, 'progress', system, ...prefix);
    record(sub, 'finished', system, ...prefix, 'x=x_1:', '  y=' + b, 'x=x_2:', '  y=' + a);
    record(sub, 'incorrect', system, ...prefix, 'x=x_1:', '  y=' + b, 'x=x_2:', wrong('  y=' + b));
    // t=1 has no real preimage since a*b>1. The other root is a+b.
    const k = P,
        change = 't=x+' + k + '/x';
    const initialQ = marks(change, 't^2-' + (S + 1) + 't+' + S + '=0', 'D=' + (S - 1) ** 2, 't_1=1', 't_2=' + S);
    const q = 'x^4-' + (S + 1) + 'x^3+' + (2 * k + S) + 'x^2-' + (S + 1) * k + 'x+' + k * k + '=0';
    const rejected = marks('t=t_1:', '  x^2-x+' + k + '=0', '  D=1-' + 4 * k + '<0', '  ∅');
    const valid = marks('t=t_2:', '  ' + problem, '  ' + d, '  ' + lo, '  ' + hi);
    const reciprocal = 'Reciprocal equations with local discriminants';
    record(reciprocal, 'finished', q, ...initialQ, ...rejected, ...valid);
    record(reciprocal, 'incorrect', q, ...initialQ, ...rejected.slice(0, 2), wrong('  D=1-' + (4 * k + 1) + '<0'), '  ∅', ...valid);
    record(reciprocal, 'incorrect', q, ...initialQ, ...rejected, ...valid.slice(0, 2), wrong('  D=' + (S - 1) ** 2), '  ' + direct);
    record(reciprocal, 'incorrect', q, ...initialQ, ...rejected, ...valid.slice(0, -1), wrong('  x_2=' + a));
}

// Shift the two irreducible cubics t³-3t=1 and t³-3t=4. Every
// coefficient, angle and sign below follows from those fixed identities.
function cubicSubmissions(a, or, and, add) {
    const record = (topic, kind, problem, ...rows) => add(topic, kind, problem, ...rows.map((n) => (typeof n === 'string' ? pass(n) : n)));
    const translate = a ** 3 - 3 * a;
    const lhs = 'x^3-' + 3 * a + 'x^2+' + (3 * a * a - 3) + 'x';
    const one = lhs + '=' + (translate + 4);
    const three = lhs + '=' + (translate + 1);
    const shift = 's=' + a;
    const p = 'p=' + (3 * a * a - 3) + '-3s^2=-3';
    const q = 'q=-1';
    const D = 'D=-4p^3-27q^2=81>0';
    const common = [shift, p, q, D, 'R=-D/108=-3/4', 'h=sqrt(-p/3)=1', 'k=-q/(2h^3)=1/2'];
    const theta = 'theta=acos(k)/3=pi/9';
    const roots = ['x_1=s+2h*cos(theta+2pi/3)', 'x_2=s+2h*cos(theta-2pi/3)', 'x_3=s+2h*cos(theta)'];
    const angle = 'Cubic triple angles';
    record(angle, 'finished', three, ...common, theta, ...roots);
    record(angle, 'finished', three, ...common, 'θ=pi/9', roots[2], roots[0], roots[1]);
    record(angle, 'progress', three, ...common, theta, ...roots.slice(0, 2));
    record(angle, 'incorrect', three, wrong('s=' + -a));
    record(angle, 'incorrect', three, shift, wrong(p.replace('3s', '2s')));
    record(angle, 'incorrect', three, shift, p, wrong('q=1'));
    record(angle, 'incorrect', three, shift, p, q, wrong(D.replace('81', '82')));
    record(angle, 'incorrect', three, ...common.slice(0, 4), wrong('R=3/4'));
    record(angle, 'incorrect', three, ...common.slice(0, 6), wrong('k=q/(2h^3)=-1/2'));
    record(angle, 'incorrect', three, ...common, wrong('theta=acos(k)/3=pi/8'));
    record(angle, 'incorrect', three, ...common, theta, roots[0], wrong(roots[1].replace('-2pi', '+2pi')));
    record(angle, 'incorrect', three, ...common, theta, roots[0], roots[1], wrong(roots[2] + '+1/10^25'));
    const cardano = 'Cardano and real cube roots';
    const terms = [shift, p, 'q=-4', 'D=-324<0', 'R=(q/2)^2+(p/3)^3=3'];
    const u = 'u=cbrt(-q/2+sqrt(R))=cbrt(2+sqrt(3))';
    const v = 'v=cbrt(-q/2-sqrt(R))=cbrt(2-sqrt(3))';
    record(cardano, 'progress', one, ...terms, u, v);
    record(cardano, 'finished', one, ...terms, u, v, 'x=s+u+v');
    record(cardano, 'finished', one, ...terms, v.replace('v=', 'u='), u.replace('u=', 'v='), 'x_1=s+u+v');
    record(cardano, 'incorrect', one, ...terms, wrong(u.replace('sqrt(3)', 'sqrt(2)')));
    record(cardano, 'incorrect', one, ...terms, u, wrong(v.replaceAll('-sqrt', '+sqrt')));
    record(cardano, 'incorrect', one, ...terms, u, v, wrong('x=u+v'));
    record(cardano, 'incorrect', one, ...terms, u, v, wrong('x_1=s+u+v+1/10^25'));
    const rotated = [shift, 'x=t+s', 't^3-3t-1=0', p, q, D, 'h=1', 't=2h*cos(phi)', '2h^3(4cos(phi)^3-3cos(phi))=-q', 'k=cos(3phi)=-q/(2h^3)=1/2'];
    record(angle, 'finished', three, ...rotated, theta, ...roots);
    record(angle, 'incorrect', three, shift, wrong('x=t-s'));
    record(angle, 'incorrect', three, ...rotated.slice(0, 2), wrong('t^3+3t-1=0'));
    record(angle, 'incorrect', three, ...rotated.slice(0, 7), wrong('t=h*cos(phi)'));
    record(angle, 'incorrect', three, ...rotated.slice(0, 8), wrong('2h^3(3cos(phi)^3-3cos(phi))=-q'));
    record(angle, 'incorrect', three, ...rotated.slice(0, 9), wrong('k=cos(2phi)=1/2'));
    const pair = [...terms, 't=u+v', 'u*v=-p/3', 'u^3+v^3=-q', 'u^3*v^3=(-p/3)^3', 'u^3=2+sqrt(3)', 'v^3=2-sqrt(3)'];
    record(cardano, 'finished', one, ...pair, u, v, 'x=s+u+v');
    record(cardano, 'incorrect', one, ...terms, 't=u+v', wrong('u*v=p/3'));
    record(cardano, 'incorrect', one, ...pair.slice(0, -1), wrong('v^3=2+sqrt(3)'));
    record(cardano, 'incorrect', one, ...pair.slice(0, -3), wrong('u^3*v^3=-1'));
    const sign = 'Cubic boundaries';
    const test = three.replace('=', '>=');
    record(sign, 'progress', test, ...common, theta, ...roots);
    record(sign, 'finished', test, ...common, theta, ...roots, '[x_1;x_2] U [x_3;+inf)');
    record(sign, 'incorrect', test, ...common, theta, ...roots, wrong('[x_1;x_2) U [x_3;+inf)'));
    record(sign, 'incorrect', test, ...common, theta, ...roots, wrong('[x_1;x_2]'));
    const task = ['x+y+z=' + 3 * a, 'xy+xz+yz=' + (3 * a * a - 3), 'xyz=' + (translate + 1)].join(' ' + and + ' ');
    const poly = three.replaceAll('x', 't');
    const prefix = [poly, ...common, theta, ...roots.map((r) => 't' + r.slice(1))];
    const tuples = ['123', '132', '213', '231', '312', '321'].map((word) => '(' + [...word].map((i) => 't_' + i).join('; ') + ')');
    const join = ' ' + or + ' ';
    const group = 'Irrational triples';
    record(group, 'finished', task, ...prefix, tuples.join(join));
    record(group, 'progress', task, ...prefix);
    record(group, 'incorrect', task, ...prefix, wrong(tuples.slice(1).join(join)));
    record(group, 'incorrect', task, ...prefix, wrong([...tuples, '(t_1;t_1;t_3)'].join(join)));
    record(group, 'incorrect', task, poly, shift, p, q, wrong('D=80'));
}

// Independent labels for finite triples. In particular, a cubic does not
// finish a system and one value of x may require two separate y branches.
function tripleSubmissions(a, or, and, add) {
    const b = a + 1,
        c = a + 2,
        S = a + b + c,
        P = a * b + a * c + b * c,
        Q = a * b * c;
    const sep = ' ' + and + ' ',
        alt = ' ' + or + ' ';
    const record = (topic, kind, task, ...steps) => add(topic, kind, task, ...steps.map((s) => (typeof s === 'string' ? pass(s) : s)));
    const tuple = (...p) => '(' + p.join('; ') + ')';
    const sets = [
        [a, b, c],
        [a, c, b],
        [b, a, c],
        [b, c, a],
        [c, a, b],
        [c, b, a],
    ].map((row) => tuple(...row));
    const all = sets.join(alt);
    const sym = ['x+y+z=' + S, 'xy+xz+yz=' + P, 'xyz=' + Q].join(sep);
    const sum2 = a * a + b * b + c * c,
        sum3 = a ** 3 + b ** 3 + c ** 3;
    const power = ['x+y+z=' + S, 'x^2+y^2+z^2=' + sum2, 'x^3+y^3+z^3=' + sum3].join(sep);
    const cubic = 't^3-' + S + 't^2+' + P + 't-' + Q + '=0';
    const factors = '(t-' + a + ')(t-' + b + ')(t-' + c + ')=0';
    const roots = [a, b, c].map((v, i) => 't_' + (i + 1) + '=' + v);
    const totals = ['S=x+y+z=' + S, 'P=(S^2-' + sum2 + ')/2=' + P, 'Q=(' + sum3 + '-S^3+3SP)/3=' + Q];
    const vieta = 'A cubic for three unknowns';
    record(vieta, 'progress', sym, cubic, factors, ...roots);
    record(vieta, 'finished', sym, cubic, factors, ...roots, all);
    record(vieta, 'finished', sym, cubic, roots.join(sep), all);
    record(vieta, 'finished', power, ...totals, 't^3-S*t^2+P*t-Q=0', factors, [a, b, c].map((x) => 't=' + x).join(alt), all);
    record(vieta, 'incorrect', power, totals[0], wrong(totals[1].replace('S^2-', 'S^2+')));
    record(vieta, 'incorrect', power, ...totals.slice(0, 2), wrong(totals[2].replace('3SP', '2SP')));
    record(vieta, 'incorrect', sym, wrong(cubic.replace('+' + P, '-' + P)), all);
    record(vieta, 'incorrect', sym, cubic, wrong(factors.replace('(t-' + a + ')', '(t-' + b + ')')));
    record(vieta, 'incorrect', sym, cubic, roots[0], wrong('t_2=' + a));
    record(vieta, 'incorrect', sym, cubic, wrong('t=' + a + alt + 't=' + c));
    record(vieta, 'incorrect', sym, cubic, wrong('t_1=' + a + '=' + (a + 1)));
    record(vieta, 'incorrect', sym, wrong(sets.slice(1).join(alt)));
    const double = ['x+y+z=' + (2 * a + b), 'xy+xz+yz=' + (a * a + 2 * a * b), 'xyz=' + a * a * b].join(sep);
    const twice = '(t-' + a + ')^2(t-' + b + ')=0';
    record(vieta, 'finished', double, twice, 't_1=t_2=' + a, 't_3=' + b, [tuple(a, a, b), tuple(a, b, a), tuple(b, a, a)].join(alt));
    record(vieta, 'incorrect', double, twice, wrong('t_1=t_2=' + b));
    const nested = 'Nested cases for ordered triples';
    const group = (x, y, z) => ['x=' + x + ':', '  y+z=' + (y + z) + sep + 'yz=' + y * z, '  y=' + y + ':', '    z=' + z, '  y=' + z + ':', '    z=' + y];
    const first = group(a, b, c),
        second = group(b, a, c),
        third = group(c, a, b);
    const pair = (x, y, z) => ['x=' + x + ':', '  ' + tuple(y, z) + alt + tuple(z, y)];
    record(nested, 'finished', sym, ...first, ...second, ...third);
    record(nested, 'finished', sym, ...pair(a, b, c), ...pair(b, a, c), ...pair(c, a, b));
    record(nested, 'conditional', sym, ...first, pending(second[0]), ...second.slice(1));
    record(nested, 'conditional', sym, ...first, ...second, ...third.slice(0, 2), pending(third[2]), third[3]);
    record(nested, 'incorrect', sym, ...first, ...second, ...third.slice(0, -1), wrong('    z=' + b));
    const prefix = [first[0], first[1], '  1) z=' + (b + c) + '-y', '  2) y^2-' + (b + c) + 'y+' + b * c + '=0'];
    record(nested, 'finished', sym, ...prefix, '  D=1', '  y_1=' + b, '  y_2=' + c, '  y=y_1:', first[3], '  y=y_2:', first[5], ...second, ...third);
    record(nested, 'incorrect', sym, ...prefix, wrong('  D=4'), ...first.slice(2), ...second, ...third);
    record(nested, 'incorrect', sym, wrong('x=' + (a + 3) + ':'));
    const products = 'Signs and pairwise products';
    const prod = ['xy=' + a * b, 'xz=' + a * c, 'yz=' + b * c].join(sep);
    const yes = tuple(a, b, c) + alt + tuple(-a, -b, -c);
    const find = 'x^2=' + a * b + '*' + a * c + '/' + b * c + '=' + a * a;
    const plus = ['x=' + a + ':', '  y=' + b, '  z=' + c],
        minus = ['x=-' + a + ':', '  y=-' + b, '  z=-' + c];
    record(products, 'finished', prod, find, ...plus, ...minus);
    record(products, 'finished', prod, '1) y=' + a * b + '/x', '2) z=' + a * c + '/x', '3) ' + a * a * b * c + '/x^2=' + b * c, '3) x^2=' + a * a, yes);
    record(products, 'progress', prod, ...plus.slice(0, 2), ...minus.slice(0, 2));
    record(products, 'conditional', prod, pending(plus[0]), ...plus.slice(1));
    record(products, 'incorrect', prod, wrong('x=±' + a + sep + 'y=±' + b + sep + 'z=±' + c));
    record(products, 'incorrect', prod, find, ...plus, ...minus.slice(0, 2), wrong('  z=' + c));
    record(products, 'incorrect', prod, wrong('x^2=' + a * b + '*' + a * c + '/' + (b * c + 1) + '=' + a * a), yes);
    const impossible = prod.replace('yz=', 'yz=-');
    record(products, 'finished', impossible, 'x^2=-' + a * a + '<0', '∅');
    record(products, 'incorrect', impossible, wrong('x^2=-' + (a * a + 1) + '<0'), '∅');
    const squares = 'Three independent signs';
    const [m, n, p] = [a * a + b * b, b * b + c * c, a * a + c * c];
    const sq = ['x^2+y^2=' + m, 'y^2+z^2=' + n, 'x^2+z^2=' + p].join(sep);
    const calc = ['x^2=(' + m + '+' + p + '-' + n + ')/2=' + a * a, 'y^2=' + m + '-' + a * a + '=' + b * b, 'z^2=' + n + '-' + b * b + '=' + c * c];
    const every = ['x=±' + a, 'y=±' + b, 'z=±' + c].join(sep);
    record(squares, 'finished', sq, ...calc, every);
    record(squares, 'progress', sq, ...calc);
    record(
        squares,
        'finished',
        sq,
        'u=x^2',
        'v=y^2',
        'w=z^2',
        'u+v=' + m + sep + 'v+w=' + n + sep + 'u+w=' + p,
        'u=' + a * a + sep + 'v=' + b * b + sep + 'w=' + c * c,
        every,
    );
    record(squares, 'incorrect', sq, wrong(calc[0].replace('-' + n, '+' + n)), every);
    record(squares, 'incorrect', sq, ...calc, wrong(every.replace('z=±', 'z=')));
    record(squares, 'incorrect', sq, wrong(yes));
    const spheres = 'Three spheres';
    const ball = ['x^2+y^2+z^2=' + sum2, '(x-' + 2 * a + ')^2+y^2+z^2=' + sum2, 'x^2+(y-' + 2 * b + ')^2+z^2=' + sum2].join(sep);
    const rows = ['2) x=' + a, '3) y=' + b, '1) z^2=' + c * c];
    record(spheres, 'finished', ball, ...rows, '1) z=±' + c);
    record(spheres, 'incorrect', ball, ...rows, wrong('1) z=' + c));
    record(spheres, 'incorrect', ball, wrong('2) x=-' + a));
    const domain = 'Denominators in three variables';
    const guarded = sym.replace('x+y+z=' + S, '(x+y+z-' + S + ')/(x-' + a + ')=0');
    const restriction = (and === 'и' ? 'ОДЗ: ' : 'Domain: ') + 'x!=' + a;
    record(domain, 'finished', guarded, restriction, '1) x+y+z=' + S, sets.slice(2).join(alt));
    record(domain, 'incorrect', guarded, wrong('1) x+y+z=' + S));
    record(domain, 'incorrect', guarded, wrong(restriction.replace('=' + a, '=' + b)));
    record(domain, 'incorrect', guarded, restriction, '1) x+y+z=' + S, wrong(all));
    // The six permutations of consecutive positive integers give Δ=4.
    // With S and P fixed, Newton's sixth sum has two possible products.
    const high = 'Newton sums through degree eight';
    const powersOf = (n) => 'x^' + n + '+y^' + n + '+z^' + n + '=' + (a ** n + b ** n + c ** n);
    const powered = (n) => ['x+y+z=' + S, powersOf(2), powersOf(n)].join(sep);
    const sixth = powered(6);
    const negative = -2 * S * sum2 - Q;
    const delta = (q) => S * S * P * P - 4 * P ** 3 - 4 * S ** 3 * q - 27 * q * q + 18 * S * P * q;
    const disc = delta(negative);
    const candidates = 'Q=' + Q + alt + 'Q=' + negative;
    const reject = ['Q=' + negative + ':', '  t^3-' + S + 't^2+' + P + 't+' + -negative + '=0', '  D=' + disc + '<0', '  ∅'];
    const keep = ['Q=' + Q + ':', '  ' + cubic, '  Δ=4>0', '  ' + factors, '  ' + all];
    const sequence = [
        'p_1=S=' + S,
        'p_2=S^2-2P=' + sum2,
        'p_3=S*p_2-P*p_1+3Q',
        'p_4=S*p_3-P*p_2+Q*S',
        'p_5=S*p_4-P*p_3+Q*p_2',
        'p_6=S*p_5-P*p_4+Q*p_3=' + (a ** 6 + b ** 6 + c ** 6),
    ];
    record(high, 'finished', sixth, ...sequence, candidates, ...reject, ...keep);
    record(high, 'finished', sixth, totals[0], totals[1], candidates, ...keep, ...reject);
    record(high, 'progress', sixth, ...sequence, candidates);
    record(high, 'conditional', sixth, candidates, pending(reject[0]), ...reject.slice(1));
    record(high, 'incorrect', sixth, candidates, ...keep, reject[0], reject[1], wrong('  D=' + (disc - 1) + '<0'));
    record(high, 'incorrect', sixth, candidates, keep[0], keep[1], wrong('  D=-4<0'));
    record(high, 'incorrect', sixth, wrong('Q=' + Q + alt + 'Q=' + -negative));
    record(high, 'incorrect', sixth, wrong('Q=' + (Q + 1) + ':'));
    record(high, 'incorrect', sixth, wrong(sequence[2].replace('3Q', '2Q')), all);
    record(high, 'incorrect', sixth, wrong(sequence[4].replace('-P', '+P')));
    record(high, 'finished', powered(8), 'p_7=' + (a ** 7 + b ** 7 + c ** 7), 'p_8=S*p_7-P*p_6+Q*p_5=' + (a ** 8 + b ** 8 + c ** 8), cubic, all);
    record(high, 'incorrect', powered(8), wrong('p_8=S*p_7-P*p_6-Q*p_5'));
    const aux = 'Q^2+' + (-negative - Q) + 'Q-' + -negative * Q + '=0';
    const auxD = 'D=' + (negative - Q) ** 2;
    const q1 = 'Q_1=' + negative,
        q2 = 'Q_2=' + Q;
    record(high, 'finished', sixth, aux, auxD, q1, q2, 'Q=Q_1:', ...reject.slice(1), 'Q=Q_2:', ...keep.slice(1));
    record(high, 'incorrect', sixth, aux, wrong('D=' + disc));
    record(high, 'incorrect', sixth, aux, auxD, q1, wrong('Q_2=' + negative));
    record(high, 'incorrect', sixth, wrong('(Q-' + Q + ')(Q+' + (1 - negative) + ')=0'));
    const relations = 'Symmetric polynomials and reciprocals';
    const identity = (text) => ['x+y+z=' + S, 'xy+xz+yz=' + P, text].join(sep);
    const shifts = identity('(x+y)(x+z)(y+z)=' + (a + b) * (a + c) * (b + c));
    const pairSquares = identity('(xy)^2+(xz)^2+(yz)^2=' + ((a * b) ** 2 + (a * c) ** 2 + (b * c) ** 2));
    const inverse = identity('1/x+1/y+1/z=' + P + '/' + Q);
    record(relations, 'finished', shifts, 'S*P-Q=' + (S * P - Q), cubic, all);
    record(relations, 'incorrect', shifts, wrong('S*P+Q=' + (S * P - Q)));
    record(relations, 'finished', pairSquares, 'P^2-2S*Q=' + (P ** 2 - 2 * S * Q), factors, all);
    record(relations, 'incorrect', pairSquares, wrong('P^2-S*Q=' + (P ** 2 - 2 * S * Q)));
    record(relations, 'finished', inverse, 'P/Q=' + P + '/' + Q, 'Q=' + Q, cubic, all);
    record(relations, 'incorrect', inverse, wrong('P/Q=' + (P + 1) + '/' + Q));
    const mixed = ['x+y+z+xy+xz+yz=' + (S + P), 'xy+xz+yz+xyz=' + (P + Q), 'x+y+z+xyz=' + (S + Q)].join(sep);
    record(relations, 'finished', mixed, 'S+P=' + (S + P), 'P+Q=' + (P + Q), 'S+Q=' + (S + Q), 'S=' + S, 'P=' + P, 'Q=' + Q, cubic, all);
    record(relations, 'incorrect', mixed, wrong('P-Q=' + (P + Q)));
    const signs = 'Cases for the cubic coefficients';
    const opposite = ['(x+y+z)^2=' + S * S, 'xy+xz+yz=' + P, '(xyz)^2=' + Q * Q].join(sep);
    const negatives = sets.map((s) => s.replace(/\d+/g, (m) => '-' + m)).join(alt);
    const sign1 = ['S=' + S + ':', '  Q=' + Q, '  ' + all],
        sign2 = ['S=-' + S + ':', '  Q=-' + Q, '  ' + negatives];
    record(signs, 'finished', opposite, 'S=±' + S, 'P=' + P, 'Q=±' + Q, ...sign1, ...sign2);
    record(signs, 'finished', opposite, all + alt + negatives);
    record(signs, 'conditional', opposite, pending(sign2[0]), ...sign2.slice(1));
    record(signs, 'incorrect', opposite, wrong('S=' + S));
    record(signs, 'incorrect', opposite, wrong('Q=±' + (Q + 1)));
    record(signs, 'incorrect', opposite, sign1[0], wrong('  Q=-' + Q), sign1[2], ...sign2);
    const combinations = 'Three coupled products';
    const combined = ['x(y+z)=' + a * (b + c), 'y(x+z)=' + b * (a + c), 'z(x+y)=' + c * (a + b)].join(sep);
    const linear = ['u=xy', 'v=xz', 'w=yz', 'u+v=' + a * (b + c), 'u+w=' + b * (a + c), 'v+w=' + c * (a + b)];
    const reduced = ['xy=' + a * b, 'xz=' + a * c, 'yz=' + b * c, 'x^2=u*v/w=' + a * a, 'x=±' + a];
    record(combinations, 'finished', combined, ...linear, ...reduced, ...plus, ...minus);
    record(combinations, 'finished', combined, ...reduced, yes);
    record(combinations, 'progress', combined, ...linear);
    record(combinations, 'incorrect', combined, wrong('xy=' + (a * b + 1)), yes);
    record(combinations, 'incorrect', combined, wrong('v+w=' + c * (a + b + 1)));
    record(combinations, 'incorrect', combined, ...linear, wrong('x^2=u*v/w=' + (a * a + 1)));
    record(combinations, 'conditional', combined, ...reduced, pending(plus[0]), ...plus.slice(1));
    const even = 'Orders of three squares';
    const equal = [2, 4, 6].map((n) => 'x^' + n + '+y^' + n + '+z^' + n + '=' + 3 * a ** n).join(sep);
    const sameSquare = ['S=' + 3 * a * a, 'P=' + 3 * a ** 4, 'Q=' + a ** 6, '(t-' + a * a + ')^3=0', 't_1=t_2=t_3=' + a * a];
    const choices = ['x', 'y', 'z'].map((v) => v + '=±' + a).join(sep);
    record(even, 'finished', equal, ...sameSquare, choices);
    record(even, 'progress', equal, ...sameSquare);
    record(even, 'incorrect', equal, ...sameSquare, wrong(choices.replace('±', '')));
    record(even, 'incorrect', equal, wrong('Q=' + (a ** 6 - 1)));
    record(even, 'incorrect', equal, ...sameSquare.slice(0, 4), wrong('t_1=' + a));
    record(even, 'incorrect', equal, ...sameSquare, wrong(tuple(a, a, a)));
}

const outcomes = {
    finished: ['correct', true, true],
    identity: ['correct', true, null],
    progress: ['correct', true, false],
    incorrect: ['incorrect', false, false],
    conditional: ['conditional', null, false],
    invalid: ['invalid', null, null],
    unsupported: ['unsupported', null, null],
};

function evaluate({ problem, lines, expected }, a, lang) {
    const input = [problem];
    const marks = lines.map(({ text, kind }, i) => {
        if ((a + i) % 3 === 0) input.push('  ');
        input.push(text);
        return { kind, line: input.length };
    });
    const source = input.join(a % 2 ? '\r\n' : '\n');
    const [kind, valid, complete] = outcomes[expected];
    const first = marks.find((m) => m.kind === kind)?.line;
    const issue = kind === 'correct' ? null : first;
    const r = checkSolution(source, { lang, steps: false });
    const actual = r.checks.map(({ kind, line }) => ({ kind, line }));
    const matched = marks.filter((m, i) => m.kind === actual[i]?.kind && m.line === actual[i]?.line).length;
    const verdict = r.kind === kind && r.valid === valid && r.complete === complete;
    const located = r.firstIssueLine === issue;
    const exact = verdict && located && matched === marks.length && actual.length === marks.length;
    return { source, marks, actual, matched, verdict, located, exact, issue, received: r.firstIssueLine, kind: r.kind, complete: r.complete };
}

const groups = new Map();
const failures = [];
for (const lang of ['en', 'ru'])
    for (let a = 2; a <= 9; a++) {
        for (const [i, t] of submissions(a, lang).entries()) {
            const result = evaluate(t, a, lang);
            if (!result.exact) failures.push({ id: [lang, a, i + 1].join('-'), topic: t.topic, expected: t.expected, ...result });
            for (const key of [t.topic, 'Total']) {
                if (!groups.has(key)) groups.set(key, { count: 0, exact: 0, lines: 0, matched: 0, verdict: 0, issues: 0, located: 0 });
                const g = groups.get(key);
                g.count++;
                g.exact += Number(result.exact);
                g.verdict += Number(result.verdict);
                g.lines += result.marks.length;
                g.matched += result.matched;
                if (t.expected === 'incorrect') {
                    g.issues++;
                    g.located += Number(result.located && result.kind === 'incorrect');
                }
            }
        }
    }

const total = groups.get('Total');
console.log(
    'Student work: ' +
        total.exact +
        '/' +
        total.count +
        ' submissions, ' +
        total.matched +
        '/' +
        total.lines +
        ' transitions, ' +
        total.located +
        '/' +
        total.issues +
        ' first errors located.',
);
if (failures.length) {
    fs.mkdirSync(new URL('./out/', import.meta.url), { recursive: true });
    fs.writeFileSync(new URL('./out/student-failures.json', import.meta.url), JSON.stringify(failures, null, 2) + '\n');
    console.error('First mismatch', failures[0]);
    process.exitCode = 1;
}

function tableRow(topic, g) {
    const rate = (n, total) => (total ? n + '/' + total : '—');
    return '| ' + [topic, rate(g.exact, g.count), rate(g.verdict, g.count), rate(g.matched, g.lines), rate(g.located, g.issues)].join(' | ') + ' |';
}

const report = [
    '# StepCAS student work benchmark',
    '',
    'Run `npm run bench:student` to grade the suite. Regenerate this file with `npm run bench:student -- --write`.',
    '',
    'The suite uses ' + submissions(2, 'en').length + ' hand-labelled templates, eight choices of constants per template and both English and Russian input.',
    'These are synthetic submissions. Translations and parameter variations share mathematical structure.',
    'The results measure regression coverage on these examples. They do not estimate accuracy on classroom work.',
    '',
    '| Topic | Full matches | Final verdicts | Step verdicts | First errors located |',
    '|---|---:|---:|---:|---:|',
    ...[...groups].filter(([k]) => k !== 'Total').map(([k, g]) => tableRow(k, g)),
    tableRow('**Total**', total),
    '',
    '- A full match requires every step, the final verdict and the first issue line to agree with the labels.',
    '- The final verdict includes validity and whether the solution is complete. A valid intermediate result can still need work.',
    '- A standalone identity has no final solution set. Its expected completion flag is null.',
    '- Each transition must have the expected verdict and physical line number. The inputs include blank lines, indentation and both LF and CRLF.',
    '- First errors count only submissions with mathematical errors. Pending checks, invalid input and unsupported problems are scored separately from mistakes.',
    '- Labels come from the constructions in [student.mjs](student.mjs). The suite omits feedback wording and does not use the solver to generate labels.',
    '',
].join('\n');
const target = new URL('./STUDENT.md', import.meta.url);
if (process.argv.includes('--write')) fs.writeFileSync(target, report);
if (process.argv.includes('--check') && fs.readFileSync(target, 'utf8') !== report) {
    console.error('Student report changed. Inspect the failures or regenerate the report after reviewing changes to the suite.');
    process.exitCode = 1;
}
