// Additional function studies independent of the classroom task generators.
// Numerical probes are a falsification test only. They never grade student claims.
import assert from 'node:assert/strict';
import { studyFunction, parse, compile, checkSolution, localize } from '../src/index.js';

let studies = 0,
    probes = 0,
    summaries = 0;
function check(f) {
    const r = studyFunction(f, 'x', { steps: false });
    assert.ok(r.ok, f);
    studies++;
    for (const lang of ['ru', 'en']) {
        const source = 'study(' + f + ',x)\n' + localize(r.answer.text, lang);
        const c = checkSolution(source, { steps: false, lang });
        assert.equal(c.complete, true, source);
        summaries++;
    }
    // Avoid integer breakpoints and use wider dead bands for higher
    // differences. A sign test cannot certify zeros or exact boundaries.
    const fun = compile(parse(f), ['x']);
    for (let j = -24; j <= 24; j++) {
        const x = r.period ? ((j + 24.12345) * r.window.parts[0].hi.x) / 49 : j / 3 + 0.11111,
            y = fun(x);
        const where = f + ' at ' + x;
        assert.equal(r.domain.contains(x), Number.isFinite(y), where);
        if (!Number.isFinite(y)) continue;
        probes++;
        // A double can round a tail onto an open horizontal asymptote.
        const tail = r.limits?.some((t) => typeof t.value !== 'string' && Math.abs(compile(t.value, [])() - y) < 1e-11);
        assert.ok(r.range.contains(y) || tail, 'range of ' + where);
        const slope = (fun(x + 1e-5) - fun(x - 1e-5)) / 2e-5;
        const d2 = (fun(x + 0.0001) + fun(x - 0.0001) - 2 * y) / 1e-8;
        for (const [key, v, tol] of [
            ['signs', y, 1e-7],
            ['derivativeSigns', slope, 1e-6],
            ['secondSigns', d2, 0.002],
        ])
            if (r[key] && Math.abs(v) > tol) assert.ok(r[key][v > 0 ? 'positive' : 'negative'].contains(x), key + ' of ' + where);
    }
}

for (let k = -3; k <= 3; k++)
    for (const a of [-2, -1, 1, 2])
        for (let b = -2; b <= 2; b++) {
            const u = '(x-(' + k + '))',
                p = '(' + u + '^2+' + a + '*' + u + '+(' + b + '))',
                q = '(' + u + '^2+' + b + '*' + u + '+(' + a + '))';
            for (const f of [
                p + '/' + q,
                u + '*abs(' + p + ')',
                u + '+sqrt(' + p + ')',
                a + '*sqrt(' + q + ')+' + b + '*' + u,
                'abs(' + p + ')-abs(' + q + ')',
                p + '^2/(' + u + ')',
                p + '^3',
                u + '*' + p + '/' + u,
                '(' + u + '^2+' + a + ')/(' + u + '^2+' + b + ')',
            ])
                check(f);
        }
for (let a = 1; a <= 5; a++)
    for (let b = -2; b <= 2; b++)
        for (const k of [-1, 1]) {
            const u = '(' + a + '*x+(' + b + '))',
                q = '(' + k + '*' + u + ')';
            for (const f of [
                u + '*exp(' + k + '*x)',
                '1/(1+exp' + q + ')',
                'exp(-' + q + '^2)',
                '(' + u + '+1)*exp(' + k + '*x)',
                'ln' + q + '/' + q,
                q + '*ln' + q,
                'ln(' + a + '+' + q + '^2)',
                'ln' + q + '^2',
                '1/ln' + q,
                'log(1/2,' + q + ')',
                k + '*sin(' + a + '*x+' + b + '*pi/3)',
                k + '*cos(' + a + '*x+' + b + '*pi/4)',
                k + '*sin(' + a + '*x)^2+(' + b + ')',
                k + '*tan(' + a + '*x+' + b + '*pi/4)',
            ])
                check(f);
        }
// New coefficients independent of the teaching templates. Include a
// corner and a smooth contact at exactly the same inner argument.
for (let a = 1; a <= 4; a++)
    for (let b = -2; b <= 2; b++)
        for (const k of [-1, 1]) {
            const u = '(x-(' + b + '))',
                q = '(' + a + '*' + u + ')',
                m = k * a + '*';
            for (const f of [
                k + '*asin' + q,
                k + '*acos' + q,
                m + 'atan' + u,
                m + 'acot' + u,
                m + 'acos(1-2*' + u + '^2)',
                m + 'acos(1-2*' + u + '^4)',
                m + 'atan(1/' + u + ')',
                m + 'atan(1/' + u + '^2)',
                m + 'atan' + u + '-' + u,
                m + 'ln(abs' + u + ')+' + u,
                'exp' + u + '-' + m + u,
                u + '^(' + m + u + ')',
                u + '^(' + m + 'ln' + u + ')',
                'atan(ln(' + k + '*' + q + '))',
                'atan(exp(' + k + '*' + q + '))',
            ])
                check(f);
        }
console.log({ studies, probes, summaries });
