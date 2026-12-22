// Compare checkers on the same cubic problems beyond the committed corpus.
// Run with an optional path to a previous checkout. Always generate here.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { generateSet } from '../src/index.js';

const file = process.argv[2] ? pathToFileURL(path.resolve(process.argv[2], 'src/index.js')) : new URL('../src/index.js', import.meta.url);
const { checkSolution } = await import(file.href);
const corpus = JSON.parse(fs.readFileSync(new URL('gen/generated.json', import.meta.url), 'utf8'));
const seen = new Set(corpus.map((t) => t.task));
const families = ['cubic-cardano-eq', 'cubic-angle-eq', 'cubic-ineq', 'cubic-system', 'triple-cubic-system'];
const counts = { tasks: 0, accepted: 0, errorsLocated: 0, unsupported: 0 };
const failures = [];

// Perturb the first coordinate or root. In an inequality change only the
// inclusion of one finite endpoint, leaving the expression itself intact.
function format(key, ru, change) {
    const perturb = (x) => (change ? '(' + x + ')+1/10^25' : x);
    if (key.solutions) {
        return key.solutions
            .map((p, i) => {
                const tuple = i ? p : [perturb(p[0]), ...p.slice(1)];
                return '(' + tuple.join(ru ? '; ' : ', ') + ')';
            })
            .join(ru ? ' или ' : ' or ');
    }
    if (key.roots) return 'x=' + [perturb(key.roots[0]), ...key.roots.slice(1)].join('; ');
    const set = key.set;
    if (!change) return set;
    if (set.startsWith('(-inf')) return set.replace(/[)\]](?= U |$)/, (x) => (x === ')' ? ']' : ')'));
    return (set[0] === '(' ? '[' : '(') + set.slice(1);
}

function grade(t, lang, change) {
    const ru = lang === 'ru';
    const problem = t.task.replaceAll('; ', ru ? ' и ' : ' and ');
    const input = '\r\n\t' + problem + '\r\n  \r\n\t' + format(t.answer, ru, change);
    const result = checkSolution(input, { lang });
    if (result.kind === 'unsupported') counts.unsupported++;
    if (!change && result.kind === 'correct' && result.complete) counts.accepted++;
    else if (change && result.kind === 'incorrect' && result.firstIssueLine === 4) counts.errorsLocated++;
    else if (failures.length < 5)
        failures.push({ family: t.family, level: t.level, seed: t.seed, lang, change, kind: result.kind, line: result.firstIssueLine });
}

for (const family of families) {
    for (const level of [1, 2, 3]) {
        const items = generateSet(family, { seed: 979000 + 3000 * level, level, count: 50 });
        for (const t of items.filter((item) => !seen.has(item.task)).slice(0, 30)) {
            seen.add(t.task);
            counts.tasks++;
            for (const lang of ['en', 'ru']) {
                grade(t, lang, false);
                grade(t, lang, true);
            }
        }
    }
}
console.log(JSON.stringify(counts));
if (!counts.tasks || (!process.argv[2] && failures.length)) {
    console.error(failures);
    process.exitCode = 1;
}
