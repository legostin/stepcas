# StepCAS student work benchmark

Run `npm run bench:student` to grade the suite. Regenerate this file with `npm run bench:student -- --write`.

The suite uses 780 hand-labelled templates, eight choices of constants per template and both English and Russian input.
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
| Periodic answers | 96/96 | 96/96 | 128/128 | 64/64 |
| Alternating indices | 48/48 | 48/48 | 80/80 | 32/32 |
| Interval endpoints | 48/48 | 48/48 | 96/96 | 32/32 |
| Repeating intervals | 64/64 | 64/64 | 128/128 | 48/48 |
| Poles and brackets | 64/64 | 64/64 | 80/80 | 32/32 |
| Isolated endpoints | 32/32 | 32/32 | 32/32 | 16/16 |
| Trig identities | 64/64 | 64/64 | 64/64 | 32/32 |
| Inverse equations | 64/64 | 64/64 | 112/112 | 48/48 |
| Complementary angles | 48/48 | 48/48 | 48/48 | 16/16 |
| Inverse inequalities | 64/64 | 64/64 | 128/128 | 32/32 |
| Inverse bounds | 48/48 | 48/48 | 96/96 | 16/16 |
| Inverse substitution | 32/32 | 32/32 | 128/128 | 16/16 |
| Sine fractions | 64/64 | 64/64 | 192/192 | 32/32 |
| Canceled factors | 64/64 | 64/64 | 144/144 | 32/32 |
| Tangent fractions | 32/32 | 32/32 | 80/80 | 16/16 |
| Mixed trig signs | 64/64 | 64/64 | 208/208 | 48/48 |
| Amplitude and phase | 80/80 | 80/80 | 256/256 | 48/48 |
| Rotated intervals | 64/64 | 64/64 | 224/224 | 32/32 |
| Peaks and roots | 80/80 | 80/80 | 224/224 | 32/32 |
| Rotation identities | 32/32 | 32/32 | 112/112 | 16/16 |
| Absolute sine | 80/80 | 80/80 | 192/192 | 32/32 |
| Absolute bounds | 48/48 | 48/48 | 112/112 | 32/32 |
| Absolute tangent | 32/32 | 32/32 | 96/96 | 16/16 |
| Two absolute values | 32/32 | 32/32 | 80/80 | 16/16 |
| Two power substitutions | 64/64 | 64/64 | 368/368 | 32/32 |
| Power cases | 64/64 | 64/64 | 560/560 | 32/32 |
| Product sign | 80/80 | 80/80 | 240/240 | 32/32 |
| Shifted powers | 48/48 | 48/48 | 160/160 | 32/32 |
| Exceptional parameters | 96/96 | 96/96 | 720/720 | 48/48 |
| Discriminants | 96/96 | 96/96 | 480/480 | 64/64 |
| Parameter identities | 64/64 | 64/64 | 208/208 | 32/32 |
| Parameter restrictions | 64/64 | 64/64 | 80/80 | 32/32 |
| Cubic graphs | 144/144 | 144/144 | 784/784 | 96/96 |
| Repeated heights | 48/48 | 48/48 | 400/400 | 32/32 |
| Graph domains | 48/48 | 48/48 | 208/208 | 32/32 |
| Graph corners | 48/48 | 48/48 | 368/368 | 32/32 |
| Radical substitutions | 112/112 | 112/112 | 720/720 | 64/64 |
| Guarded squaring | 96/96 | 96/96 | 448/448 | 48/48 |
| Extraneous parameter roots | 64/64 | 64/64 | 464/464 | 32/32 |
| Semicircle levels | 64/64 | 64/64 | 256/256 | 48/48 |
| Inside the radical | 144/144 | 144/144 | 816/816 | 80/80 |
| Fixed parameter roots | 96/96 | 96/96 | 704/704 | 64/64 |
| Nested inverse substitution | 144/144 | 144/144 | 2016/2016 | 96/96 |
| Two successive squares | 224/224 | 224/224 | 1392/1392 | 96/96 |
| Two radical graphs | 96/96 | 96/96 | 768/768 | 64/64 |
| Signs before squaring | 160/160 | 160/160 | 528/528 | 80/80 |
| Variable radical factors | 80/80 | 80/80 | 624/624 | 48/48 |
| Compare two radicals | 96/96 | 96/96 | 272/272 | 32/32 |
| Radical denominator | 64/64 | 64/64 | 320/320 | 48/48 |
| Nested radical inequalities | 64/64 | 64/64 | 304/304 | 48/48 |
| Logarithm base below one | 128/128 | 128/128 | 624/624 | 64/64 |
| Different logarithm bases | 96/96 | 96/96 | 304/304 | 64/64 |
| Reciprocal logarithms | 112/112 | 112/112 | 544/544 | 64/64 |
| Variable power base | 128/128 | 128/128 | 752/752 | 64/64 |
| Logarithmic exponents | 96/96 | 96/96 | 544/544 | 64/64 |
| Exponential systems | 144/144 | 144/144 | 864/864 | 80/80 |
| Logarithmic systems | 128/128 | 128/128 | 512/512 | 80/80 |
| Exponential and logarithmic systems | 112/112 | 112/112 | 416/416 | 80/80 |
| Viète’s formulas | 240/240 | 240/240 | 1632/1632 | 160/160 |
| Difference of cubes | 80/80 | 80/80 | 384/384 | 48/48 |
| Simple and repeated preimages | 96/96 | 96/96 | 256/256 | 48/48 |
| One coordinate with three partners | 64/64 | 64/64 | 480/480 | 32/32 |
| Negative discriminant in a branch | 96/96 | 96/96 | 864/864 | 64/64 |
| Quadratic coefficients and discriminants | 176/176 | 176/176 | 416/416 | 96/96 |
| Root formulas and Viète checks | 192/192 | 192/192 | 496/496 | 96/96 |
| Repeated roots and negative discriminants | 112/112 | 112/112 | 224/224 | 48/48 |
| Zeros used for interval selection | 112/112 | 112/112 | 416/416 | 48/48 |
| Indexed roots before back-substitution | 96/96 | 96/96 | 736/736 | 32/32 |
| Reciprocal equations with local discriminants | 64/64 | 64/64 | 880/880 | 48/48 |
| A cubic for three unknowns | 224/224 | 224/224 | 704/704 | 144/144 |
| Nested cases for ordered triples | 128/128 | 128/128 | 1840/1840 | 48/48 |
| Signs and pairwise products | 144/144 | 144/144 | 528/528 | 64/64 |
| Three independent signs | 96/96 | 96/96 | 320/320 | 48/48 |
| Three spheres | 48/48 | 48/48 | 144/144 | 32/32 |
| Denominators in three variables | 64/64 | 64/64 | 128/128 | 48/48 |
| Newton sums through degree eight | 256/256 | 256/256 | 1328/1328 | 160/160 |
| Symmetric polynomials and reciprocals | 128/128 | 128/128 | 352/352 | 64/64 |
| Cases for the cubic coefficients | 96/96 | 96/96 | 336/336 | 48/48 |
| Three coupled products | 112/112 | 112/112 | 752/752 | 48/48 |
| Orders of three squares | 96/96 | 96/96 | 464/464 | 64/64 |
| Cubic triple angles | 288/288 | 288/288 | 2064/2064 | 224/224 |
| Cardano and real cube roots | 176/176 | 176/176 | 1488/1488 | 112/112 |
| Cubic boundaries | 64/64 | 64/64 | 752/752 | 32/32 |
| Irrational triples | 80/80 | 80/80 | 896/896 | 48/48 |
| Power rule | 64/64 | 64/64 | 80/80 | 32/32 |
| Chain rule | 96/96 | 96/96 | 336/336 | 48/48 |
| Product rule | 64/64 | 64/64 | 304/304 | 32/32 |
| Quotient rule | 48/48 | 48/48 | 256/256 | 32/32 |
| Derivative domains | 128/128 | 128/128 | 240/240 | 80/80 |
| Higher derivatives | 64/64 | 64/64 | 112/112 | 16/16 |
| Partial derivatives | 64/64 | 64/64 | 128/128 | 32/32 |
| Derivative at a point | 48/48 | 48/48 | 112/112 | 16/16 |
| Tangent lines | 96/96 | 96/96 | 320/320 | 48/48 |
| Families of primitives | 128/128 | 128/128 | 192/192 | 80/80 |
| Domains of primitives | 48/48 | 48/48 | 48/48 | 32/32 |
| Integral linearity | 48/48 | 48/48 | 64/64 | 32/32 |
| Integral substitutions | 80/80 | 80/80 | 352/352 | 48/48 |
| Integration by parts | 80/80 | 80/80 | 352/352 | 48/48 |
| Newton–Leibniz | 112/112 | 112/112 | 304/304 | 64/64 |
| Substituted limits | 64/64 | 64/64 | 320/320 | 48/48 |
| Improper integrals | 112/112 | 112/112 | 256/256 | 48/48 |
| Limits at removable holes | 128/128 | 128/128 | 288/288 | 80/80 |
| Asymptotic equivalents | 112/112 | 112/112 | 256/256 | 64/64 |
| L’Hôpital’s rule | 112/112 | 112/112 | 288/288 | 64/64 |
| One-sided calculations | 160/160 | 160/160 | 496/496 | 80/80 |
| Growth and oscillation | 80/80 | 80/80 | 128/128 | 32/32 |
| Limits beyond machine precision | 80/80 | 80/80 | 144/144 | 32/32 |
| Exponential variation | 192/192 | 192/192 | 896/896 | 112/112 |
| Logarithmic variation | 192/192 | 192/192 | 848/848 | 112/112 |
| Periodic variation | 192/192 | 192/192 | 752/752 | 128/128 |
| Inverse functions and endpoint slopes | 192/192 | 192/192 | 784/784 | 112/112 |
| Jumps and removable gaps | 192/192 | 192/192 | 816/816 | 144/144 |
| Logarithmic differentiation | 192/192 | 192/192 | 864/864 | 128/128 |
| Mixed functions and substitutions | 192/192 | 192/192 | 1200/1200 | 112/112 |
| Function variation | 160/160 | 160/160 | 736/736 | 112/112 |
| Inflections | 128/128 | 128/128 | 512/512 | 80/80 |
| Function discontinuities | 160/160 | 160/160 | 480/480 | 128/128 |
| Corners and flat intervals | 128/128 | 128/128 | 624/624 | 80/80 |
| Semicircles | 112/112 | 112/112 | 320/320 | 96/96 |
| Unsupported work | 16/16 | 16/16 | 16/16 | — |
| **Total** | 12480/12480 | 12480/12480 | 56256/56256 | 7168/7168 |

- A full match requires every step, the final verdict and the first issue line to agree with the labels.
- The final verdict includes validity and whether the solution is complete. A valid intermediate result can still need work.
- A standalone identity has no final solution set. Its expected completion flag is null.
- Each transition must have the expected verdict and physical line number. The inputs include blank lines, indentation and both LF and CRLF.
- First errors count only submissions with mathematical errors. Pending checks, invalid input and unsupported problems are scored separately from mistakes.
- Labels come from the constructions in [student.mjs](student.mjs). The suite omits feedback wording and does not use the solver to generate labels.
