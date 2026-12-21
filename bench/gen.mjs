// Build the generated part of the corpus: bench/gen/generated.json from fixed seeds (so it is reproducible).
//   node bench/gen.mjs [--per 12] [--check]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { TASK_KINDS, generateSet } from '../src/generate/tasks.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const per = argv.includes('--per') ? Number(argv[argv.indexOf('--per') + 1]) : 12;
if (!Number.isSafeInteger(per) || per <= 0) throw new Error('--per requires a positive integer');
const out = [];
for (const kind of TASK_KINDS) {
    for (const level of [1, 2, 3]) {
        const set = generateSet(kind, { count: per, seed: 1000 * (TASK_KINDS.indexOf(kind) + 1) + 100 * level, level });
        set.forEach((t, i) => {
            const { family: k, level: lv, seed, prompt: _prompt, ...rest } = t;
            out.push({ id: `gen-${k}-${lv}-${String(i + 1).padStart(2, '0')}`, source: 'generated', topic: k, level: lv, seed, ...rest });
        });
    }
}
const file = path.join(here, 'gen', 'generated.json');
const content = JSON.stringify(out, null, 1);
if (argv.includes('--check')) {
    if (fs.readFileSync(file, 'utf8') !== content) {
        console.error('Generated tasks have changed. Run node bench/gen.mjs and review the task and answer changes.');
        process.exitCode = 1;
    }
} else {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content);
}
console.log(`${out.length} tasks from ${TASK_KINDS.length} kinds`);
