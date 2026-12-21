# StepCAS student work benchmark

Run `npm run bench:student` to grade the suite. Regenerate this file with `npm run bench:student -- --write`.

The suite uses 28 hand-labelled templates, eight choices of constants per template and both English and Russian input.
These are synthetic submissions. Translations and parameter variations share mathematical structure.
The results measure regression coverage on these examples. They do not estimate accuracy on classroom work.

| Topic | Full matches | Final verdicts | Step verdicts | First errors located |
|---|---:|---:|---:|---:|
| Linear equations | 64/64 | 64/64 | 96/96 | 16/16 |
| Zero factors | 48/48 | 48/48 | 80/80 | 32/32 |
| Inequalities | 48/48 | 48/48 | 48/48 | 32/32 |
| Squaring | 48/48 | 48/48 | 80/80 | 16/16 |
| Denominator restrictions | 32/32 | 32/32 | 64/64 | 16/16 |
| Substitution in equations | 64/64 | 64/64 | 304/304 | 32/32 |
| Substitution in inequalities | 32/32 | 32/32 | 80/80 | 16/16 |
| Nonlinear cases | 48/48 | 48/48 | 256/256 | 16/16 |
| Two substitutions | 48/48 | 48/48 | 336/336 | 16/16 |
| Unsupported work | 16/16 | 16/16 | 16/16 | — |
| **Total** | 448/448 | 448/448 | 1360/1360 | 192/192 |

- A full match requires every step, the final verdict and the first issue line to agree with the labels.
- The final verdict includes validity and whether the solution is complete. A valid intermediate result can still need work.
- Each transition must have the expected verdict and physical line number. The inputs include blank lines, indentation and both LF and CRLF.
- First errors count only submissions with mathematical errors. Pending checks, invalid input and unsupported problems are scored separately from mistakes.
- Labels come from the constructions in [student.mjs](student.mjs). The suite omits feedback wording and does not use the solver to generate labels.
