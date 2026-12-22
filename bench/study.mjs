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
        const x = j / 3 + 0.11111,
            y = fun(x);
        const where = f + ' at ' + x;
        assert.equal(r.domain.contains(x), Number.isFinite(y), where);
        if (!Number.isFinite(y)) continue;
        probes++;
        assert.ok(r.range.contains(y), 'range of ' + where);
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
console.log({ studies, probes, summaries });
