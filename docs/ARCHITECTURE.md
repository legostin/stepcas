# stepcas architecture

How the engine is built: its layers and the rules between them, what a result and a step are, how languages are
kept out of the code, how recursion works without import cycles, and how everything is tested. The rules on this
page are checked by tests, not by memory. `test/architecture.test.cjs`, `test/i18n.test.cjs` and
`test/contract.test.cjs` fail when code breaks them.

## Principles

- **Exact first.** Numbers are `Q` (BigInt rationals) and expressions are immutable trees. Floating point is used
  in three places only: to check an answer, to locate roots before they are confirmed exactly, and as a numeric
  fallback. A numeric answer is always marked as approximate.
- **Nothing unchecked is shown as exact.** Every solver substitutes, differentiates back or compares with the
  numbers before it answers. When the check fails, the solver refuses.
- **Show the work.** Every answer comes with steps that name what is done and why, the way a teacher writes it on
  the board.
- **No language in the code.** The code names messages by key. The words live in catalogs, one per language, and
  are rendered when someone reads them.
- **One way to do a thing.** One step constructor, one result contract, one home for each helper.
- **Zero runtime dependencies.** Pure ES modules with no DOM. The engine runs in browsers and in Node ≥ 20.

## Layers

A *unit* is a directory of `src/` (`solve`, `numbers/theory`, `calculus/limit`, …) or a top-level file
(`api.js`, `index.js`). Units form layers, lowest first:

| Layer | Units | What they hold |
|---|---|---|
| 0 | `i18n` | messages, catalogs of every language, notation (tg or tan, 2,5 or 2.5) |
| 1 | `core` | `Q`, the AST, parse, print, simplify, expand, fractions, polynomials, equivalence, evaluation, steps |
| 2 | `numbers/theory`, `numbers/numeric` | calculators over integers (BigInt) and floats |
| 3 | `linalg` | matrices over Q, the float toolkit |
| 4 | `algebra` | values of expressions and transformations step by step |
| 5 | `solve` | equations, inequalities, systems, sets of answers |
| 6 | `calculus/display` | what every calculus module shares: constants, `simp`, the display form and TeX |
| 7 | `calculus/derivative` | derivatives with a step tree that mirrors the expression |
| 8 | `calculus/limit` | limits: limit arithmetic, indeterminate forms, Taylor polynomials |
| 9 | `calculus/integral`, `calculus/series`, `calculus/study` | antiderivatives, definite integrals, sums of series and function studies |
| 10 | `calculus/extrema`, `calculus/ode` | greatest and least values, differential equations |
| 11 | `problems`, `generate` | composite school tasks (a parameter, ЕГЭ №18), task generators |
| 12 | `api` | the public contract of the solvers |
| 13 | `index` | the package |

The rules, all checked on the import graph by `test/architecture.test.cjs`:

1. A module imports only its own unit and lower layers. Units of one layer do not import each other.
2. There are no import cycles at all, not even between two files of one unit.
3. A module enters another unit through that unit's `index.js`, when the unit has one.
4. Only the package index imports `api.js`, and nothing imports the package index.
5. A module takes its messages from its own catalog domain: `msg('solve.trig.…')` belongs in `src/solve/`.

A new unit gets a row in the `LAYERS` table of the test. Until then the test fails.

### Recursion without import cycles

Solvers are recursive. An equation method makes smaller equations, an integration method makes smaller
integrals, and resolving an indeterminate form needs more limits. The dispatcher calls the methods, so a method
must not import the dispatcher back. The dispatcher hands itself down through the context it already passes:

| Unit | Dispatcher | A method calls |
|---|---|---|
| `solve` | `solveCore(lhs, rhs, ctx)` | `ctx.solve(lhs, rhs)`, one level deeper |
| `calculus/integral` | `I(f, ctx)` in `engine.js` | `ctx.integrate(g, overrides?)`, e.g. `{v: 't'}` after a substitution |
| `calculus/limit` | `ev(n, C)` in `evaluator.js` | `C.ev(n, C)`, with `C` from `limitContext(v, P)` |

Helpers shared by the methods live in a leaf module of the unit (`solve/common.js`, `integral/common.js`,
`limit/common.js`) that imports no method and not the dispatcher.

## Results

Callers from outside use the solvers through `api.js`, and every solver there returns one shape:

```js
const r = solveEquation('x^2 = 4');
r.ok        // true when there is an answer
r.kind      // what the answer is: 'roots', 'none', 'all', 'set', 'value', 'antiderivative', 'expression', …
            // or 'invalid' (the input does not parse) or 'unsupported' (the solver cannot do it yet)
r.answer    // {tex, text} when ok: messages or {lang: string} values
r.reason    // why there is no answer (a message); r.pos and r.len point into the input for an input error
r.steps     // the explanation, built unless the options say {steps: false}
            // …and the solver's own fields: roots, set, value, result, method, …
```

The API layer never throws on what a person types: a parse error comes back as `{ok: false, kind: 'invalid'}`.
A thrown error is a bug. Inside the engine the modules call each other directly, and there errors are
`MathError`s with a `code` (`syntax`, `brackets`, `empty`, `arity`, `unknown-fn`, `not-expr`, `too-big`, `div0`,
`unsupported`, …) and a message.

Calculators (`ntGcd`, `matDet`, `numIntegrate`, …) keep their own convention. They return a bare value, or
`{value, steps}` when called with `{steps: true}`.

`test/contract.test.cjs` runs the whole benchmark corpus and checks every result against this shape.

### Types

The package is JavaScript and its types are declarations generated from JSDoc (`npm run types` writes `types/`;
`prepare` runs it on install). The contract has hand-written types: `Node` (the AST union, `core/ast.js`), `Text`
(`i18n`), `Step` and `StepInput` (`core/steps.js`), and in `api.js` `Result<K, X> = Solved<K, X> | Failed` with
the signature of every solver. Narrowing on `ok` gives the answer or the reason, and `kind` is the solver's own
union. `test/types/consumer.ts` uses the package the way a TypeScript program would, and it compiles in strict
mode as part of `npm run check`.

## Steps

```
Step = { title: Msg, tex?: string | {lang: string}, text?: Msg, rule?: string, data?: object, sub?: Step[],
         final?: true }
```

- There is one constructor, `step({title, tex, text, rule, data, sub, final})` in `core/steps.js`. It turns a plain
  string or a `{lang: text}` object into a message, and it renders an AST node or a message given as `tex` in
  every language.
- `rule` is a stable code of what the step does (`'chain'`, `'abs-case'`, `'answer'`). The last step of a
  solution has `rule: 'answer'` and `final: true`.
- Every step has a type, `stepType(step)`: its `rule` when it names one, else the key of its title message
  (`'solve.polynomial.compute_discriminant'`). A title glued together from pieces has no key, so such a step
  names a rule. The contract test holds every step of the corpus to this, which lets a program tell steps apart
  without reading their text.
- `data` holds the step's facts for a program rather than a reader. A row operation is
  `{op: 'add', i: 1, j: 0, k: -2, phase, opTex, matrixTex}`, and the Euclid table is `{rows}`.
- `data.evidence: 'numeric'` marks a step whose conclusion rests on numbers rather than on a proof, such as the
  convergence of a series read off its terms. The step's text says so too. Elsewhere, numeric checks only guard
  exact reasoning, and the engine refuses when they disagree with it.
- `sub` nests steps. For example, each node of a derivative has its own step tree.

A step is language-neutral until someone reads it: `step.title.en`, `step.title.in('kk')`, or
`localize(result, 'en')` for a whole result.

## Languages

The code holds no words. It names a message and passes parameters:

```js
msg('solve.polynomial.two_roots')                                   // '$D > 0$ — два корня'
msg('numbers.theory.modular.solutions_modulo', { d, n, M })         // '%{d} %{n|решение|решения|решений} по модулю %{M}'
msg('solve.inequality.check_sign_by_substituting_point_from', {
    p: (lang) => points.map((p) => `$${tex(p, lang)}$`).join(', '), // a parameter that depends on the language
})
```

- **Keys** are `domain.module.name`, where the domain is the unit's top directory: `solve`, `calculus`, `linalg`,
  `numbers`, `algebra`, `problems`, `generate`, `core`, `api`.
- **Catalogs** live in `src/i18n/<lang>/<domain>.js`, one file per domain, plus `notation.js` (how the language
  writes mathematics) and `grammar.js` (helpers its templates need, such as Russian cases of ordinals).
- **Templates** are strings with slots `%{name}` and plural slots `%{n|one|few|many}`, whose forms follow the
  `Intl.PluralRules` categories of the language. When a slot cannot express the grammar, a template is a function
  `(params, lang, say) => string`.
- **Parameters** are strings, numbers, messages, arrays, or functions of the language. A function is computed for
  every language when the message is made, so it sees the values as they are at that moment.
- **Rendering** happens on demand: `m.ru`, `m.in('kk')`, `` `${m}` `` (the default language), and `JSON.stringify(m)`
  (every language). `localize(tree, lang)` renders a whole result.
- **Notation** is a record per language: the decimal separator, list separators, interval brackets, function
  names (`tg`/`tan`, `lg`/`\log_{10}`), the identity matrix (`E`/`I`), and the words people type in answers
  (`нет решений`, `no solutions`). The printer and the parser read it, so `toTex(node, {lang})` and
  `parse(text, {lang})` follow the language. Machine-readable plain text uses the `MACHINE` notation (English).

`test/i18n.test.cjs` checks that every catalog has every key with compatible slots, that every key the code
names exists, that no message is unused, and that the code contains no Russian text, no comparison with a
language code, and no value written per language.

### Adding a language

1. Copy `src/i18n/en/` to `src/i18n/<code>/` and translate. A catalog may leave keys out: the base language fills
   the gaps.
2. Register it with `registerLanguage('kk', catalog, { base: 'ru' })`. Every message gains a `.kk` getter, and
   everything that renders per language (TeX, steps, answers) renders in `kk` too.
3. To ship the language with the package, register it next to `ru` and `en` at the end of `src/i18n/index.js`.
   The i18n test then holds its catalog to the same completeness rules.

No module outside `src/i18n/` changes.

## Adding a solver method

1. Put it in the unit it belongs to, below the dispatcher. It receives the context and calls the dispatcher back
   through it (`ctx.solve`, `ctx.integrate`, `C.ev`), never by import.
2. Build steps with `step()`. Name the rule, and write every word as a message in both built-in catalogs.
3. Check the answer before returning it: substitute, differentiate back, or compare with the numbers.
4. Add unit tests, and tasks to `bench/tasks/`. Run `npm run check` and the snapshot comparison (see below).

## Testing

| Layer | Where | What it guards |
|---|---|---|
| unit tests | `test/<unit>.test.cjs` | each unit's behaviour, with independent checks (numeric derivatives, quadrature, …) |
| architecture | `test/architecture.test.cjs` | layers, no cycles, entries through `index.js`, message domains |
| i18n | `test/i18n.test.cjs` | complete catalogs, used keys, no language in the code, a third language works |
| contract | `test/contract.test.cjs` | the shape of every result and every step over the whole corpus |
| golden record | `bench/snapshot.mjs`, `bench/golden.json` | every corpus answer and step rendered in every language, and the extra API calls, one hash per record; a refactoring must leave them unchanged |
| benchmark | `bench/run.mjs`, `bench/verify.py` | exam, university and generated tasks with independent answer checks via SymPy |
| types | `test/types/consumer.ts` | the generated declarations serve a strict TypeScript consumer |
| style | ESLint, Prettier | `npm run lint`, `npm run format:check` |

`npm run check` runs lint, formatting, the tests, the type check and the golden record, and CI (`.github/workflows/ci.yml`) runs
it on Node 20, 22 and 24, followed by the benchmark in strict mode (no wrong answers, errors or timeouts).

A refactoring is done when the golden record does not move. `npm run snapshot:verify` names the records that
changed. For the details, write two full records and compare them:

```sh
node bench/snapshot.mjs --out bench/out/before.json      # on the old code
node bench/snapshot.mjs --out bench/out/after.json       # on the new code
node bench/snapshot.mjs --compare bench/out/before.json bench/out/after.json
```

When the output changes on purpose, update the fingerprints with `npm run snapshot:update` and commit them
together with the change. Floats in the record are rounded to 12 significant digits, so the fingerprints are the
same on every platform.

## Tools for changing the structure

The refactoring tools in `scripts/` work on the syntax tree (acorn), so imports stay right:

- `move-modules.mjs` moves files and rewrites every import of them.
- `split-module.mjs` splits a module by line ranges. It works out the imports and exports of each part and
  refuses to drop a line.
- `move-symbols.mjs` moves declarations between modules and warns when the move would create a cycle.
- `dedupe.mjs` replaces the private copies of a helper with its one shared version.
- `prune-imports.mjs` and `add-imports.mjs` clean up after a move. They remove unused names, merge declarations,
  and import undefined names from their homes.
- `i18n-extract.mjs` moved the texts into the catalogs. `snapshot-lang.mjs` compares two golden records in one
  language.

## Known debts

- The solvers still record many intermediate expressions only as TeX. The student checker reads each
  part in `solve/student.js`. `solve/blocks.js` groups indented work and checks case coverage while
  preserving source positions. `solve/bindings.js` checks the domain of each new name and keeps its
  expanded expression in the current block. `solve/student.js` preserves the written tree for display,
  evaluates relations in the original variable and takes the inverse image of any named interval set.
  `solve/branches.js` carries unchanged parts forward. `solve/systemcheck.js`
  compares exact row reductions or finite solution sets. `solve/systemdomain.js` saves restrictions before
  clearing denominators or squaring square roots and absolute values. `solve/radicalsystem.js` records
  root domains before expansion, then collects coefficients of up to two repeated expressions per
  equation. Each squaring retains its sign condition. The solver can also eliminate repeated expressions
  directly when both equations are linear in them. The domain checker applies all restrictions and
  verifies the remaining pairs in the original radical equations. `solve/verify.js` remembers the original pairs separately for each case
  until the student has ruled out every extra pair. `solve/pairs.js` eliminates variables in polynomial systems
  and checks each pair against both equations. When that fails, `solve/powerpairs.js` proposes
  rational centers from leading coefficients and re-expands the translated polynomials. It tries
  even powers, unshifted cubes and higher unshifted odd powers with rational inverses. It sends the reduced equations through the same direct
  elimination once. A single equation may require an even power to remove a signed factor.
  The inverse substitution enumerates all real signs, verifies the original polynomial equations
  and hands the surviving pairs back to the domain checker. Independently, `bench/verify.py`
  uses a resultant and a polynomial gcd for the generated power systems. It certifies the
  completeness of each rational root list with a real root count on the square-free polynomial.
  `solve/symmetric.js` tries the sum or difference and product. For sign `s=±1` it
  computes `P[k]=x^k+(s*y)^k` by `P[k]=u P[k-1]-s v P[k-2]` with `u=x+s*y` and `v=xy`.
  If one equation breaks symmetry, its product with its reflection generates candidates.
  For a higher-degree projection, the solver can exclude a residual factor by a Sturm chain
  with equal sign variations at both infinities. The discriminant of `t²-ut+s v` determines
  how many orders to test. Both input equations select the surviving orders.
  `solve/triples.js` reduces three equations to a cubic, three linked product constraints,
  a linear system in powers, or complete two-variable subproblems. Special forms use
  rational coefficients and at most 64 monomials per row of total degree up to eight.
  The input budget is 192 nodes per row. Candidate lists above 48 entries or an uncertain
  sign, residual or branch stop the reduction. Original denominator restrictions survive
  clearing and every retained triple satisfies the input equations.
  `solve/symmetric3.js` tests the two adjacent transpositions of the exponent triples.
  For a leading term with exponents `a ≥ b ≥ c` it subtracts a multiple of
  `S^(a-b) P^(b-c) Q^c`. Its leading coefficient is one and the remaining terms are
  lexicographically smaller. Only expansions of the bounded basis are cached.
  The reduced system uses linear elimination, powers or a reduction to two coordinates.
  Each coefficient tuple is checked before recovering orders from the cubic. The
  original domain filters the orders within each case. Discarded auxiliary cubics
  remain available for checking a student's discriminant and empty branch.
  `solve/triplesteps.js` renders the same reduction with nested linear, cubic or pair
  solutions. `solve/triplework.js` checks auxiliary calculations without replacing the
  original solution set. Case blocks fix coordinates and restore them when comparing
  the union of the branches. The checker reports differences as full tuples.
  `solve/reciprocal.js` recognises scaled reciprocal quartics by setting `k=d/b` and
  checking `e=a*k^2` for coefficients in descending order. It solves a quadratic in
  `t=x+k/x` and one inverse quadratic per real value of `t`. Exact signs certify the
  discriminants, residuals and root ordering. Multiplicities multiply through the
  substitution. The sign chart uses them together with the leading sign and pole order.
  `solve/quadraticwork.js` reads coefficients from the written relation before normalisation.
  Its local calculations reuse the real quadratic solver. Assigning a root label preserves
  the active equation, inequality or set of pairs and any outstanding domain checks. Labels
  are resolved in case headings and answers, with a fresh scope for each branch.
  `solve/vietawork.js` checks the auxiliary quadratic and indexed roots without changing the
  active set of pairs. A certified negative discriminant supplies the values for checking
  an excluded case. Comparing empty sets alone would mask mistakes inside that branch.
  `solve/coordinates.js` selects a common exponential or logarithmic coordinate for
  each active variable. It validates the original syntax before rewriting arguments or
  exponents. A power coordinate has positive range. A log coordinate has a positive
  argument and ranges over all real numbers. The algebraic pass solves the reduced
  rows once, including denominators and range constraints. Each surviving point has
  a unique inverse. The checker expands local names before applying the same analysis
  and compares pairs in the original variables. For isolated logarithms of products
  or quotients, direct inversion preserves negative factors. A product can only be split
  into logs when the individual arguments have already been proved positive.
  `solve/cubic.js` removes the quadratic term, computes the monic discriminant and
  constructs real expressions by Cardano or the triple-angle identity. It checks the
  residual and the order of the three real roots exactly. If direct evaluation suffers
  cancellation, the derivative and a rational sign test locate the requested root
  among the finite floating-point values. The sign chart uses multiplicities at
  roots and poles, so even an interval narrower than one floating-point step has a sign.
  `solve/cubicwork.js` tracks the checked shift, auxiliary parameters and root indices
  separately from the original equation, inequality or system.
  `solve/surd.js` uses nested real quadratic and cubic extensions. Each level has
  coefficients in earlier levels. `solve/cubicfield.js` reduces products using
  `r³=mr+d`. For a real cube root, `m=0` and a norm with a separate equal-term
  check gives the sign. Cardano terms share a generator when their radicands
  differ by a rational cube factor. The rational parts suggest the factor,
  then an exact comparison checks the entire radicand, including its sign.
  For a triple angle, the largest root of `r³-3r-d` lies
  in `(1,2)` for `|d|<2`. A signed remainder sequence for the cubic and its
  derivative times the value being tested gives the sign at that root. The other
  two branches share the same generator and one square root. Undefined or
  over-budget comparisons give no verdict. `solve/elimination.js` explains each branch of the substitution and
  displays the rejected candidates. The system solver and checker share this exact analysis.
  `solve/logorder.js` records restrictions on bases, arguments and denominators
  before cancellation. Both real equation and inequality solvers use it. For
  matching bases it compares with one and partitions the original domain. For
  other comparisons it uses symbols for natural logarithms of positive quantities.
  A homogeneous polynomial in two logarithms can be factored over the rationals
  without dividing by either logarithm. Each linear form has the sign of a
  difference of products. On the original domain the sign of a quotient is
  the sign of the product of its numerator and denominator. If a quadratic
  factor has irrational roots, the inverse of an increasing logarithm can
  map the entire set back to the original variable. The student checker uses
  the same domains and reports a missing unit base separately from a reversal.
  `solve/radicalorder.js` records each radicand and denominator before any cancellation.
  It introduces symbols for square roots from the inside out. For the last symbol it
  reduces the numerator to A + B√F, then compares B√F with −A. Opposite signs settle
  the order immediately. Where both sides are nonnegative or both are negative, it
  compares B²F with A² recursively, reversing the order for the negative case. The
  comparison now involves one fewer root. `solve/blocks.js` keeps the original domain
  and each case hypothesis separate from the solution set being checked.
  `solve/signs.js` provides the same polynomial sign test to the inequality and
  parameter solvers. A quartic symmetric about h reduces to a quadratic in (x−h)².
  A root at the center has even multiplicity.
  `solve/paramroots.js` collects the coefficients of the unknown and restricts the parameter
  to the domain of the original equation. It classifies linear and constant cases separately.
  For polynomials that split into rational linear and quadratic factors, it starts with the
  sign at positive infinity and switches it at each root of odd multiplicity. Other coefficients
  require explicit sets from the one-variable solvers. `problems/parameter.js` explains the
  resulting root counts. `solve/parameterwork.js` checks the same counts within indented cases.
  Comparing equations also requires matching the roots via their sum and product or their
  single value. For a parameter entering linearly, `solve/graphprofile.js` records holes
  before reduction and counts roots shared by all levels separately. It splits absolute
  values into polynomial pieces, compares one-sided slopes at joins and finds the open
  images of strictly monotone intervals. Each image raises the count by one on just that
  set. Each included dividing point adds a singleton, even if other points have the same
  height. Flat intervals contribute infinitely many roots at one level.
  `solve/radicalgraph.js` keeps the zeros of a square root's radicand separate from
  the open intervals on which the derivative exists. It compares squares only when
  the terms in the derivative have opposite signs and rationalizes limits when leading
  terms cancel. `solve/radicalwork.js` checks the sign guard, the polynomial obtained
  by squaring and, for linear radicands, the bijection with a nonnegative variable.
  For `a=c+k√R+m√T`, `solve/rootpair.js` intersects the two domains. On the open
  pieces it multiplies the derivative by `2√R√T` and compares squared magnitudes
  only when the terms have opposite signs. To verify an identity, it reduces the
  numerator in the basis `1, √R, √T, √(RT)`. Vanishing coefficients prove equality.
  A nonzero norm disproves it. A zero norm alone is inconclusive for dependent radicals.
  For algebraic work let `U=k²R`, `V=m²T`, `z=a-c` and `y=z²-U-V`. The first
  sign test is `kz≥0` for equal signs or `kz(U−V)≥0` for opposite signs.
  The second requires `kmy≥0`. Together with the domain they make `4UV=y²`
  equivalent to the original equation. `solve/rootpairwork.js` records the
  earliest line needing each check. Each branch inherits established restrictions
  and maintains its own pending checks.
  For `sqrt(P+a Q)=H` the engine restricts the graph of `(H²-P)/Q` to `H≥0`.
  A zero of `Q` contributes a fixed root precisely when `H²=P` and `H≥0`.
  The sign condition can leave isolated points. The engine counts them separately
  from the open intervals. If `t=H(x)` is a quadratic substitution with constant
  `Q` and `P` affine in `H`, each admissible value of `t` has two preimages except
  possibly at the vertex. Thus `N(t)=ceil(N(x)/2)`. At a fixed parameter the checker
  can also solve for each `t` and compare its inverse images directly.
  Each parameter case gets its own record of outstanding checks.
  `solve/graphwork.js` verifies formulas, derivatives, their signs and strict extrema
  against this partition. The independent verifier in `bench/verify.py` instead partitions
  the parameter axis at degree drops and zeros of resultants with the derivative and
  denominator, then counts distinct real roots using Sturm sequences. For square roots
  it also cuts at resultants with each domain and sign condition and filters candidates exactly.
  `solve/trigexact.js` converts related angles to a rational polynomial using the tangent of
  half the angle. It removes repeated and forbidden factors, counts real roots with a Sturm sequence,
  and matches factors against sine grids. Floating point only proposes rational cuts for those grids.
  Exact signs between every pair of cuts certify the order of the roots. The omitted angle π gets a
  separate check. `solve/turns.js` represents each supported inverse angle by a rational multiple
  of π and a signed acute angle atan(√r), where r is the squared tangent or its reciprocal.
  Complementary angles share the same acute term. Equal terms cancel exactly. To order the rest,
  the engine encloses each square root with integer arithmetic, halves the angle and bounds
  the alternating arctangent series with outward rounding. It uses the same method for π.
  Working precision increases from 96 to 768 bits. Overlap at the limit gives an unsupported
  result. `solve/periods.js` compares offsets modulo a common rational period and selects
  interval roots by exact integer bounds. `solve/trigwork.js` reads integer indices, splits alternating
  signs by parity and produces witnesses for incorrect families.
  `solve/trigphase.js` collects sine and cosine terms at one frequency from the original
  relation. Only certified real constants can scale a term. A divisor must also be nonzero.
  `solve/trigexact.js` expands supported differences of phases into exact coordinates.
  The rotation uses both coefficients to choose a quadrant. If a half-angle chart also
  exists, its periodic set must agree with the rotated chart before the rotation is used.
  `solve/bindings.js` checks amplitude equalities and coordinates of named angles while
  preserving the current problem. The subsequent equation or inequality still needs an
  independent comparison of solution sets.
  `solve/trigabs.js` splits absolute-value comparisons into unions of intersections.
  An isolated absolute value uses the two bounds directly. Sums keep the sign of each
  argument as a separate restriction, with up to four branches. This operates on the
  original expression before cancellation. The solver and checker share these periodic
  sets. For a finite set per period, `solve/abs.js` converts the exact points to root
  families. A floating-point sample can coincide with a pole even when the exact point
  lies beside it, so these families skip the ordinary numeric filter. A bounded window
  can also select intervals of equality.
  For inequalities, `solve/trigineq.js` uses a unit circle or the sign of the half-angle fraction.
  If a quadratic substitution in sine or cosine yields two distinct real roots, the worked solution
  shows the allowed function values and each corresponding set of angles. Where the original
  sign chart exists, the union must match it exactly. For non-table roots, `solve/trigvalues.js`
  constructs an uncancelled polynomial fraction in a single function value. It factors the
  numerator and denominator, checks residual real-root counts with Sturm's theorem and compares
  roots by exact radical signs. Odd total multiplicities reverse the sign. Every original
  denominator contributes exclusions, including nested reciprocals. Those extra exclusions
  do not change signs a second time. Sine and cosine values are clipped to [−1, 1]. A full
  range for tangent or cotangent still has to omit the function's poles. A product or quotient
  with two different functions can instead use intersections of periodic sign conditions.
  `solve/arcs.js` stores intervals on one half-open turn in units of π.
  It compares sets over a common period and clips them to a requested interval by integer bounds.
  `solve/arcwork.js` reads indexed intervals and checks the domains of trigonometric identities
  before comparing values. A wrong identity can have a witness inside an arc of disagreement.
  The generator constructs keys from an angular grid or a right triangle independently of the solver. The SymPy check in
  `bench/verify.py` finds the domain and roots, then checks the endpoints and one point per open
  interval where the sign is constant.
  For generated auxiliary-angle tasks the verifier counts the two simple intersections
  of a line with the unit circle. It substitutes the proposed boundaries into the original
  wave and uses the derivative at each crossing to determine the sign to its right.
  For generated absolute-value tasks it independently reduces the squared comparison
  to a rational function of sin²(kx), checks one crossing per quadrant and tests
  both sides of every cut with the original domain restrictions.
  `solve/verify.js` compares adjacent states. `solve/coach.js` reads the submitted form to recognise explicit
  answers and suggest the next move. Parsed nodes live in `step.data`, independently of the solver’s TeX.
  The API passes `calculus/derivative/work.js` into the verifier so the lower solving layer
  can share the reporting logic without importing calculus. `notation.js` reads function names,
  derivative references, points and the target. It retains the original spelling of references
  for display while substituting their meaning for checks. `proof.js` intersects the source
  and derivative domains before comparing formulas. It uses exact simplification, rational
  functions and supported trigonometric identities. An exact counterexample can disprove a claim.
  Agreement at a finite collection of points never establishes an identity. The checker tracks
  verified definitions separately from the target so an unevaluated rule can still need work.
  Function studies use the same exact branch partition in `solve/graphprofile.js`
  as horizontal parameter intersections. `calculus/study/profile.js` joins adjacent
  monotone pieces through included points and unions their images with the attained
  boundary heights. `calculus/study/work.js` checks each global or local claim against
  this original partition. The demo uses exact counts and range membership with
  numerical coordinates only for the drawing.
  `calculus/study/elementary.js` reduces signs to polynomial charts by an invertible
  change of variable or a positive factor. It keeps original exclusions before
  cancelling. `fractions.js` shares the rational chart operations with
  `mixed.js`, which handles polynomial offsets and inverse functions.
  For a derivative with sign A + B√D it compares A² and B²D only where
  the summands have opposite signs. A nonnegative square factor can expose
  a continuous derivative through a fourth-order contact. `composition.js`
  transports variation through a monotone outer function, including exp
  of the logarithm of a positive variable power.
  `order.js` uses outward-rounded bounds for elementary heights when
  exact simplification alone cannot separate them. `waves.js` clips periodic
  charts to [0,T). `branches.js` combines monotone images with attained points
  and compares the slopes across the seam. `claims.js` compares periodic answers
  over a common period and checks limits and point values on the original domain.
  In a substitution block, `work.js` solves the inverse image of every
  claimed interval or point under the student's expression. It compares the
  result with the original sign query on its domain. Only a line in the
  original variable can close that query.
  For limits, `calculus/limit/expansion.js` takes each real direction separately.
  It uses a positive parameter h with distance h⁶ or reciprocal distance h⁶ at
  infinity. Integer powers of h can then represent square and cube roots.
  Truncated series retain the first unknown order. If all known terms disappear,
  this only proves a bound on the remainder. `local.js` combines those results
  with growth and squeeze rules. `claims.js` distinguishes identities from
  equivalent functions, changes inside an explicit limit and applications of
  L’Hôpital’s rule. `work.js` isolates the two directions in separate blocks.
  The solver can fall back on the numerical table. The checker cannot.
  For integration, `calculus/integral/notation.js` separates ordinary expressions,
  an arbitrary constant and linear combinations of unevaluated integrals. `claims.js`
  checks original domains, applies the chain rule to transformed integrals and verifies
  primitives by symbolic differentiation. Endpoint evaluation uses oriented limits for
  improper integrals. `work.js` commits auxiliary definitions only after the entire line
  passes. A later correct value cannot erase an earlier invalid substitution.
  `calculus/derivative/identity.js` compares all coefficients after clearing denominators
  with algebraic coefficients and can use a common trigonometric phase. It returns
  an unknown result when the degree or arithmetic budget is exhausted.
  Matching a student's method to a specific solver trace would require richer data in those traces.
