# stepcas API

Pure ES modules with zero dependencies and no DOM. The engine runs in browsers and in Node ≥ 20. Import it as
`import * as E from 'stepcas'` (or from `./src/index.js`). Every exported name is unique across the package, and
a test checks it. How the engine is built, including its layers, the step model and languages, is described in
[ARCHITECTURE.md](ARCHITECTURE.md). The sections below follow the layers from the bottom up; each heading names
the module under `src/`.

## Conventions for every module

- **Results of the solvers** follow one contract (`api.js`): `{ok, kind, answer: {tex, text} when ok, reason when
  not, steps, …the solver's own fields}`. A failure has `kind` `'invalid'` (the input does not parse; `pos` and
  `len` point into it) or `'unsupported'`. Steps are on by default. The table at the end lists each solver's
  kinds. Calculators (`nt*`, `num*`, `mat*`, …) return a bare value, or `{value, steps}` with `{steps: true}`.
- **Errors** inside the engine are `MathError` (`core/rational.js`). `.msg` is a message, `.message` is its
  English text, `.pos`/`.len` give the position in the parsed string when there is one, and `.code` is one of
  `syntax`, `brackets`, `empty`, `no-arg`, `arity`, `unknown-fn`, `unsupported`, `div0`, `too-big`, `unbound`,
  `nan`, `not-expr`, …. Anything a stranger types ends in a node or a `MathError`, never in another exception.
  The API layer turns it into `{ok: false}`.
- **Nodes are immutable** frozen plain objects (`core/ast.js`). Never mutate them; build new ones.
- **Exact numbers** are `Q` (BigInt rationals). Floats appear only in evaluate/compile/Complex and in the
  numeric calculators.
- **Canonical form** is what `simplify()` returns (see `core/simplify.js`). The `canon*` constructors keep it.
- **Languages.** Texts are messages (see i18n below), rendered in any registered language: `m.ru`, `m.en`,
  `m.in(lang)`, `localize(result, lang)`. Functions that print or read take `lang`, and the default is `'ru'`.
  Russian writes tg, ctg, arctg, arcctg, sh/ch/th, lg, a decimal comma (`2{,}5` in TeX) and `;` between items.
  English writes tan, cot, arctan, sinh, `\log_{10}`, `2.5` and `,`.
- **Steps**: `{title: Msg, tex?: string | {lang: string}, text?: Msg, rule?: string, data?: object, sub?: Step[],
  final?: true}`, built by `step()` (`core/steps.js`). `data` holds a step's facts for programs (a row operation,
  a table).

## i18n — messages and languages

- `msg(key, params?)` → `Msg`, a frozen message rendered on demand: `.ru`, `.en`, `.in(lang)`, `toString()` (the
  default language), and `toJSON()` (every language). Keys are `domain.module.name`, and templates live in
  `src/i18n/<lang>/<domain>.js`. `perLanguage(fn)` makes a message from `fn(lang)`, `verbatim(text)` makes one
  that reads the same in every language, and `joined(list, sep)` joins messages.
- `localize(value, lang)` replaces every message (and `{lang: …}` value) in a result tree with its text.
  `inLanguage(value, lang)` renders one value, `allLanguages(value)` gives `{lang: text}` for all languages,
  `eachLanguage(fn, {compact = true})` gives `{lang: fn(lang)}` (a plain value when all agree), and
  `sameText(a, b)` compares two texts in every language.
- `registerLanguage(code, catalog, {base})` adds or extends a language, and the missing keys come from `base`.
  `LANGUAGES`, `DEFAULT_LANGUAGE` (`'ru'`), `MACHINE` (`'en'`: the notation of machine-readable text),
  `resolveLanguage(lang)`.
- `notation(lang)` is how the language writes mathematics: separators, interval brackets, function names, the
  identity matrix, and the words people type in answers. Related: `decimalIn(s, lang, {tex})`,
  `wordsPattern(notion)`, `lookalikes()`.

## core/rational.js

- `class MathError extends Error` — `new MathError(message, pos?, len?, code?)` or
  `new MathError(message, {pos, len, code})`. The message is a `msg(…)`, a string or a `{lang: text}` object;
  `.msg` keeps it, `.message` is its machine (English) text, `.text(lang)` renders it.
- `class Q` — `new Q(n, d = 1n)` (bigint or integer number; reduced, d > 0; d = 0 → MathError
  `div0`). `Q.of(x)`: Q | bigint | number (integers, finite decimals through the shortest decimal
  string: `0.1` → 1/10) | string (`"3/4"`, `"-2.5"`, `"2,5"`, `"1e-3"`, `"0.(3)"` periodic,
  `"1.5/2"`, spaces and `−` allowed). `Q.ZERO ONE MINUS_ONE TWO HALF`, `Q.max`, `Q.min`.
  Fields `n`, `d`; getters `num`, `den`. Methods (arguments go through `Q.of`): `add sub mul div neg
  inv pow(int) exactRoot(k) cmp eq lt gt le ge isZero isOne isInt isNeg isPos sign abs floor ceil
  trunc round` (half away from zero: 2.5 → 3, −2.5 → −3) `toNumber` (works for huge values)
  `toString` ("3/4") `toJSON isFiniteDecimal toDecimalString(digits = 10, lang = 'en')`
  (rounded, trailing zeros dropped) `toPeriodic(maxDigits)` → `{sign, int, pre, period}`
  `toPeriodicString(lang)` ("0,1(6)") `toTex(lang)` ("\frac{3}{4}", "-\frac{1}{2}", "2").
  `pow` refuses results over ~400 000 bits (MathError `too-big`).
- BigInt helpers: `bigGcd`, `bigLcm`, `bigAbs`, `bigBitLength`, `bigIsqrt(n)` (floor),
  `bigIroot(n, k)` (floor; odd k keeps the sign), `rootExtract(n, k)` → `{out, in}` with
  n = out^k · in, `in` free of k-th powers (trial division to 10⁵ plus an exact perfect-power test of
  the rest — for gigantic n with two big equal primes `in` may keep a square).

## core/ast.js

Node shapes (all frozen):

| type | fields | notes |
|---|---|---|
| `num` | `value: Q`, `raw?` | `raw` = decimal as typed (`'2,5'`, `'0.(3)'`), parser only |
| `sym` | `name`, `var?: true` | `x`, `a_1`, `alpha`, `x_12`; constants `pi e i inf`; `var` marks a constant name declared as a variable |
| `add`, `mul` | `args` | n-ary |
| `div` | `num`, `den` | kept by the parser; canonical form uses negative powers instead |
| `neg` | `arg` | |
| `pow` | `base`, `exp` | |
| `fn` | `name`, `args` | `sin cos tan cot sec csc asin acos atan acot sinh cosh tanh coth asinh acosh atanh ln lg exp sqrt abs sign floor ceil fact` (1 arg), `log` `[base, x]`, `root` `[x, n]` |
| `rel` | `op`, `lhs`, `rhs` | `= < <= > >= !=` |
| `chain` | `items`, `ops` | `a < x <= b` |
| `list` | `items` | systems, root lists |

Constructors: `num(q | number | string, raw?)`, `sym(name, isVar = false)`, `add(...args | [args])`
(one argument returns it, none → 0), `mul(...)` (none → 1), `div(a, b)`, `neg(a)`, `pow(b, e)`,
`fn(name, ...args)` (checks the name and arity), `rel(op, a, b)` (also `≤ ≥ ≠ ==`), `chain(items,
ops)`, `list(...)`. Arguments may be nodes, numbers, Q, or strings (`'x'` → sym, `'3/4'` → num):
`toNode(x)`.

Utilities: `CONSTANT_NAMES` (Set), `FUNCTION_NAMES` (Map name → arity), `isConst(node)`,
`nodeKey(node)` (canonical string, memoised; equal keys ⇔ structurally equal), `nodeEquals(a, b)`
(numbers by value, `raw` ignored), `freeVars(node)` (sorted, constants excluded), `containsVar(node,
name)`, `nodeSome(node, pred)`, `nodeChildren(node)`, `withChildren(node, kids)`, `mapNode(node, f)`
(post-order; `f` returns a replacement or undefined), `substitute(node, {x: 2, y: node})` (variables
only), `nodeSize(node)`, `numValue(node)` (exact Q of a numeric literal: nums with + − · / and integer
powers, else null), `isNumber(node)`, `summands(node)` (the terms of a sum; any other node is its only term).

## core/parse.js

`parse(text, opts?)` → node (throws MathError with a message and `pos`/`len`);
`tryParse(text, opts?)` → `{ok: true, node}` | `{ok: false, error}`;
`asNode(x, opts?)` — what the engine's functions accept as an expression: a node as it is, a string parsed, a
number/bigint/Q as a number node, ±Infinity as ±∞.
Options: `vars: ['i', 'speed', 'x1']` (extra variable names; constants listed here become ordinary
variables), `foldCase: true` (X → x), `lang` (a language whose notation reads a comma before exactly three digits
as a thousands separator — English: `1,000` = 1000), `maxLength` (default 2000 characters). Look-alike letters of
other keyboard layouts come from the notation of every registered language.

What it reads:

- **Numbers:** `12`, `3.5`, `3,5` (a comma between digits with no space is a decimal comma), `.5`,
  `0,(3)` (periodic), `1 000 000` / `12 345,5` / `1,000,000` (thousands). `3, 5`, `3;5` and
  `1,2,3` are lists. Two bare numbers in a row (`2 3`) are an error rather than a guess.
  **No scientific notation in expressions:** `2e3` is 2·e·3 (use `2*10^3`).
- **Operators:** `+ - * / ^ **`, `· × ⋅ ∙ ÷ −`, `:` (division), superscripts `x² x⁻¹ xⁿ`,
  subscripts `x₁`, `√x`, `√(x+1)`, `∛x`, `∜x`, `!` (factorial), `%` (= /100), `°` (= ·π/180),
  `π`, `∞`, `≤ ≥ ≠`, `<= >= != == =< => <>`. Unary `+`/`−` anywhere an operand may start
  (`2++3` = 5, `2*-3`). Brackets `() [] {}` group; `|x|`, `||x|-1|`, `2|x|`, `ln|x|` are moduli.
- **Precedence:** `^` is right-associative and binds tightest (`2^3^2` = 2⁹); a leading minus covers
  the product/power after it (`-x^2` = −(x²), `-2^2` = −4, `-2x` = −(2x)); implicit multiplication
  binds like `*` and `/`, left to right: **`1/2x` = (1/2)·x**, `6/2(1+2)` = 9, `x/2y` = (x/2)·y.
  The exponent takes one factor: `e^2x` = e²·x (write `e^(2x)`).
- **Implicit multiplication:** `2x`, `2(x+1)`, `(x+1)(x-1)`, `x(x+1)` (single letters are never
  functions — `f(x)` reads as f·x), `2sin x`, `x y`, `2π`, `3√2`. Letter runs split into known words
  and single letters: `xy` = x·y, `pix` = π·x, `sinx` = sin x, `arcsinx`; a declared variable (opts.vars)
  wins. A 3+ letter run before `(` that is close to a function name is an error with a suggestion
  (`sqr(x)`, `abc(x)` → "did you mean abs?"); `max min gcd lim sum int det mod …` are "not supported".
  Cyrillic look-alikes (х, у, а, с, е, о, р, к…) are read as Latin letters.
- **Functions** with or without brackets: `sin x`, `sin 2x` = sin(2x) — a bracket-less argument is one
  implicit product and stops at `+ − * /`, a relation, or the next function name: `sin x cos x` =
  sin x·cos x, `sin x/2` = (sin x)/2, `sin x^2` = sin(x²). Powers: `sin^2 x`, `sin^2(x)`, `sin²x` =
  (sin x)²; `sin^-1 x`, `sin^(-1)(x)`, `sin⁻¹x` = arcsin (trig and hyperbolic only). Names: `sin cos
  tg/tan ctg/cot sec cosec/csc arcsin/asin arccos arctg/arctan/atan arcctg/arccot/acot sh/sinh ch/cosh
  th/tanh cth/coth arsh arch arth ln lg log exp sqrt cbrt root abs sign/sgn floor ceil` (+ sine,
  cosine…; `Sin`, `LN` accepted). `log x` and `log(x)` are **log base 10** (like lg); `log_2 x`,
  `log_2(x)`, `log_{10}(x)`, `log_(a+1)(x)`, `log2(x)`, `log10 x`, `log(b, x)` (base first) have a base.
  `root(x, 3)` / `root(x; 3)` (inside root/log brackets a comma separates arguments unless the call
  uses `;`, so `root(2,5; 3)` is the cube root of 2.5).
- **Names:** greek `alpha beta gamma delta epsilon zeta theta iota kappa lambda mu rho sigma tau
  upsilon phi psi omega` (+ capitals, `varphi`…), unicode `α β γ δ ε θ λ μ π φ ψ ω …`; `eta nu xi chi`
  only as unicode or `\eta`. Subscripts `x_1`, `a_{12}`, `x_n`, `x₁` become part of the name (`a_12`).
- **Relations and lists:** `x^2-5x+6=0`, `2x+1 > 3`, `-1 < x <= 2` (chain); `x+y=3; x-y=1`, one item
  per line, `{…}` around a system is fine.
- **A bit of LaTeX:** `\frac{a}{b}`, `\sqrt{x}`, `\sqrt[3]{x}`, `\cdot \times \div \le \ge \ne \pi
  \infty \alpha…`, `\sin…`, `\operatorname{tg}`, `\left( \right)`, `\,`.
- **Kept as typed** (for steps): `div` stays `div`, `neg` stays `neg`, `sqrt` stays `sqrt`, decimals
  remember `raw`.
- **± in answers:** a list item with one `±` (also `∓`, `\pm`, `\mp`, `+/-`) is two items, the sign read
  in place (∓: minus first): `±2` → `2; -2`, `x = 1 ± √2` → `x = 1 + √2; x = 1 - √2`, `(1 ± √5)/2` →
  two fractions, `1 ± 2 + 3` → `1 + 2 + 3; 1 - 2 + 3`. Items are split at separators outside brackets (and
  inside brackets that wrap the whole input: `{1 ± 1; 7}`). Two ± in one item → MathError `unsupported`.
  `+-` is not ± here (it stays `a + (−b)`).

Not read (clear errors): primes `f'(x)`, intervals `[1; 2)` as intervals (brackets must match),
`d/dx`, sums/limits/integrals notation.

`parseFunctionInput(text, opts?)` — a function as people type it for a solver or a plot → `{name, v, body,
vars, lhs, params}`: `f(x) = x^2 - 1` → name `'f'`, v `'x'`; `g(t)=t^3`, `s(t) := 5t^2`, `f(φ) = cos φ`,
`f(speed) = 2 speed` (a word in the brackets is declared as a variable), `f(x, y) = xy` (vars `['x', 'y']`,
v = the first); `y = sin x` → name null, lhs `'y'`; a bare expression → name null. Without brackets v is
the body's letter: `opts.v`, then x, t, y, z, u, v, w, s, n, k, else the first alphabetically (default
`opts.v` or `'x'`); params — the other letters (`f(x) = ax^2 + b` → `['a', 'b']`). Parse errors point into
the whole text; an equation that defines no function (`x^2 + y^2 = 1`, `x = 3`, `y = x + y`), an
inequality or a list → MathError `not-expr`.

## core/print.js

- `toTex(node, {lang = 'ru', mulDot = false, decimals = false, roots = false})` — KaTeX-ready TeX.
  Minimal brackets by precedence; `a + (−b)` and `a + (−2)·b` print as `a - b`, `a - 2b`. Implicit
  multiplication where it reads well (`2x`, `2\sqrt{3}`, `x(x + 1)`, `3\sin x`, `2\pi r`); `\cdot`
  before a factor starting with a digit or a fraction, between numbers, after a bracket-less function
  (`\sin x \cdot y`); negative factors bracketed (`2 \cdot (-3)`). Canonical products with negative
  powers print as one `\frac`; the rational coefficient goes into the fraction when the rest is
  "simple" — letters, their powers, numeric radicals, π (`\frac{3x}{4}`, `\frac{\sqrt{2}}{2}`,
  `\frac{\pi}{6}`) — otherwise it stays in front (`\frac{3}{4}(x + 1)`, `\frac{1}{2}\sin x`,
  `-\frac{1}{2}i`) and takes only the leading positive constants along (radicals, π, e, √(2π)):
  `\frac{\sqrt{3}}{3}\operatorname{arctg} x`, `\frac{2\sqrt{3}}{3}(x + 1)`, `\frac{\pi}{4}\sin x`,
  `\frac{\sqrt{2}}{2}x\sin x`. `x^{1/2}` → `\sqrt{x}`, `x^{1/n}` → `\sqrt[n]{x}`, `x^{-1}` → `\frac{1}{x}`,
  `x^{-1/2}` → `\frac{1}{\sqrt{x}}`; other rational exponents as `x^{\frac{2}{3}}`, or with **`roots: true`**
  the textbook way — the whole part out of the root for a letter or a number, the power under the root
  otherwise: `x^{3/2}` → `x\sqrt{x}`, `x^{5/2}` → `x^{2}\sqrt{x}`, `x^{2/3}` → `\sqrt[3]{x^{2}}`,
  `x^{7/3}` → `x^{2}\sqrt[3]{x}`, `x^{-3/2}` → `\frac{1}{x\sqrt{x}}`, `(x + 1)^{3/2}` → `\sqrt{(x + 1)^{3}}`,
  `(\sin x)^{3/2}` → `\sqrt{\sin^{3} x}` (calcTex prints this way). Parser nodes keep
  their shape (`x^(-1)` prints `x^{-1}`, `1/2x` prints `\frac{1}{2}x`).
  Functions: RU `\operatorname{tg}`, `\operatorname{ctg}`, `\operatorname{arctg}`, `\operatorname{arcctg}`,
  `\operatorname{sh/ch/th/cth}`, `\operatorname{arsh…}`, `\lg`, `\operatorname{cosec}`; EN `\tan \cot
  \arctan \operatorname{arccot} \sinh \cosh \tanh \coth \log_{10} \csc`; `\log_{a}`, `\operatorname{sgn}`,
  `\left|x\right|`, `\lfloor\rfloor`, `n!`, `(n + 1)!`. Bracket-less arguments only for a letter or a
  plain number (`\sin x`, `\ln 2`, `\sin \pi`) and for moduli (`\ln\left|x\right|`); otherwise
  `\sin(2x)`, `\sin\left(\frac{x}{2}\right)`. Powers of functions: `\sin^{2} x`, `\log_{2}^{2} x`.
  Numbers: rationals as `\frac`, `raw` decimals in the language (`2{,}5` / `2.5`), `decimals: true`
  prints finite decimals as decimals. `pi` → `\pi`, `inf` → `\infty`, `epsilon` → `\varepsilon`,
  `phi` → `\varphi`, `x_1` → `x_{1}`, multi-letter names → `\mathrm{…}`. Relations `\le \ge \ne`;
  lists joined by `;\ ` (RU) or `,\ ` (EN).
- `toText(node, {lang = 'ru'})` — plain text that `parse` reads back: `x^2 - 5x + 6`, `3x/4`,
  `sqrt(x)`, `root(x; 3)`, `log_2(x)`, `abs(x)`, `tg(x)` / `tan(x)`, `2,5` / `2.5`, lists `; ` / `, `.
  Guarantees (tested on corpora and fuzz): `parse(toText(n))` equals `n` for parser output, and
  `simplify(parse(toText(s)))` equals `s` for canonical `s`.
- `texNumber(value, lang = 'ru', {digits = 6, group = false, decimal = false})` — for widgets: Q prints
  exactly (`\frac{3}{4}`, or `0{,}75` with `decimal`), JS numbers are rounded to `digits` fractional
  digits with trailing zeros dropped, huge/tiny ones as `1{,}5 \cdot 10^{-7}`; `group` adds `\,`
  thousands; NaN → `\text{—}`, Infinity → `\infty`, −Infinity → `-\infty`.

## core/simplify.js

`simplify(node, {complex = false, mainVar})` → canonical node. Idempotent (tested on fuzz), never
expands products of sums, has a work budget (runaway input → MathError `too-big`); explicit division
by zero → MathError `div0`. Relations, chains and lists are simplified side by side (nothing is moved
across `=`).

Canonical form:

- `num` values are exact Q (negative allowed, no `raw`); no `div`, `neg`, `sqrt`, `root`, `exp`, `cbrt`:
  a/b → a·b⁻¹, −a → (−1)·a, √x → x^(1/2), `exp x` → e^x, `log_{10}` → `lg`, `log_e` → `ln`.
- `add`/`mul` are flat and n-ary; a `mul` has at most one number, first; like terms and like bases are
  merged (`3x + 2x` → 5x, `x·x` → x², `x²·x⁻¹` → x, `2^x·2^x` → 2^(2x)).
- A number times a single sum is distributed (`2(x+1)` → 2x + 2, so `x+1-(x+1)` → 0); a sum that
  shares a product with other factors, or is raised to an integer power, gives up its numeric content
  and sign: `x(2x+2)` → 2x(x + 1), `(2x+2)²` → 4(x + 1)², `(−x−1)²` → (x + 1)², `1/(6x+3)` → `\frac{1}{3(2x + 1)}`.
- Numeric radicals are `m^(1/q)` with an integer m ≥ 2 free of q-th powers: √12 → 2√3, 2^(2/3) → ∛4,
  4^(1/4) → √2, √8/2 → √2; denominators rationalised (1/√2 → √2/2); √2·√3 → √6, √2·√2 → 2, √2·∜2 → ∜8;
  radicals of positive constants (integers, π, e) with the same exponent ±1/q merge into one:
  √2·√π → √(2π) = `(2π)^(1/2)` (a pow of a product), √π·√e → √(πe), √8π → 2√(2π), 1/√(2π) stays whole
  (a numeric √m joins a √… in the denominator when m divides the coefficient's denominator: √2/(2√π) →
  1/√(2π)), √(2π)·√2 → 2√π;
  (4/9)^(1/2) → 2/3; real odd roots of negatives: (−8)^(1/3) → −2; `x^0` → 1 (also 0⁰), `1^x` → 1,
  0·anything → 0, x/x → 1 (removable points are not tracked). Integer powers of numbers are exact up
  to ~20 000 bits (bigger ones stay as powers: `2^{100000}`).
- `(x^a)^b` → x^(ab) when b is an integer; for rational a, b: `(x²)^(1/2)` → |x|, `(x⁴)^(1/2)` → x²,
  `(x³)^(1/3)` → x, `(√x)²` → x (valid where the left side is defined); symbolic exponents combine
  only over a positive base (`(e^x)^(1/2)` → e^(x/2)). `(ab)^n` distributes for integer n; for
  fractional n only positive factors come out (`(4x)^(1/2)` → 2√x).
- Known values: trig of kπ/n for n ∈ {1, 2, 3, 4, 6} (sin, cos, tan, cot, sec, csc, any multiple:
  sin(13π/6) = 1/2), undefined ones stay (`tg(π/2)`); other multiples of π are reduced into (0, π/2)
  by the reduction formulas (sin(9π/7) → −sin(2π/7)); arguments shifted by a multiple of π/2 too
  (sin(x + 2π) → sin x, cos(π/2 − x) → sin x, sin(π − x) → sin x, tg(x + π) → tg x, cos(x + π/2) → −sin x,
  tg(x + π/2) → −ctg x, sec/cosec alike), other shifts lose whole periods (sin(x + 7π/3) → sin(x + π/3),
  tg(x + 4π/3) → tg(x + π/3)); parity (sin(−x) → −sin x, cos(−x) → cos x);
  sin(arcsin x) → x; arcsin/arccos/arctg/arcctg of 0, 1/2, √2/2, √3/2, 1, √3/3, √3 and negatives
  (arccos(−1/2) → 2π/3); ln 1, ln e, ln(e^x) → x, e^(ln x) → x, e^(k ln x) → x^k, log_a a, log_a(a^k),
  exact rational logs (lg 100 → 2, log_4 8 → 3/2, log_{1/2} 4 → −2), a^(log_a x) → x, and in a sum
  a^(k·log_a y + …) → y^k·a^(…) (2^(log_2 3 + log_2 5) → 15, e^(2 ln x + 1) → e·x²); |−3|, |x²| →
  x², |2x| → 2|x|, |1 − √2| → √2 − 1 (constants by sign), |3+4i| → 5; sign, floor, ceil of numbers and
  real constants (floor(π) → 3); n! up to 1000; sinh/cosh/tanh at 0 and parity; sin²u + cos²u → 1
  (equal coefficients).
- The imaginary unit: i² = −1 always (i³ → −i, 1/i → −i); with `{complex: true}` also √−4 → 2i,
  (1+2i)(3−i) → 5+5i, 1/(1+i) → `\frac{1}{2} - \frac{1}{2}i`, (1+i)⁸ → 16, e^(iπ) → −1 (table angles), square
  roots of Gaussian rationals when they are Gaussian rationals (principal: √(3+4i) → 2+i, √(−2i) → 1−i; √(1+i)
  stays). Real-variable
  rules (|x|² = x², odd roots) are not applied to expressions that contain i.
- Term order (display): by degree in the main variable (`mainVar`, else x, y, z, t, else the first
  name), then total degree, then alphabetical; constants last — rational, radicals, π/e, i terms
  (`x² − 5x + 6`, `ax² + bx + c`, `x² + 2xy + y²`, `3 + 2i`, and `√2 − 1` rather than `−1 + √2`).
  Factor order: number, radicals, π, i, letters (natural order: x_2 before x_10), e^…, functions
  (sin before cos before tan…), sums. `toTex` starts a sum of constants with a positive term (ln 3 − ln 2)
  only for simplify output: a sum with parser shapes or unfolded numbers (a substitution: −x² + 4x − 4 at
  x = 2 prints `-2^{2} + 4 \cdot 2 - 4`) keeps its term order.

Canonical constructors for other modules (arguments must already be canonical):
`canonAdd(terms, opts)`, `canonMul(factors, opts)`, `canonPow(base, exp, opts)`,
`canonFn(name, args, opts)`; `canonContext(opts)` → `{add, mul, pow, fn, simplify}` sharing one work
budget (use it in loops); `splitCoeff(term)` → `{coef: Q, rest: node | null}`;
`compareTerms(a, b, mainVar)` (display order of two terms).

Not done by simplify (on purpose): expanding, factoring, cancelling rational functions (use
`combineFractions`), log rules like ln(xy) = ln x + ln y, trig identities beyond sin² + cos² and the
reduction formulas.

## core/expand.js, core/fractions.js

- `expand(node, {complex})` — simplify, then distribute products over sums and expand positive
  integer powers of sums (binomial formula for two terms, repeated multiplication otherwise),
  collecting like terms as it goes; function arguments are expanded too; negative and fractional
  powers of sums stay atoms (`(x+1)^2/x` → x + 1/x + 2). More than 1000 terms (predicted or produced)
  → MathError `too-big`: `(x+1)^200` is fine (~1 ms), `(x+y+z)^20` (231 terms, ~20 ms) is fine,
  `(x+y+z)^60` (1891 terms) is refused.
- `collectTerms(node, varName = 'x')` → `Map(degree → coefficient node)` in descending degree (degrees
  are numbers; 0.5 for √x, −1 for 1/x; coefficients may contain other letters); a relation is taken
  as lhs − rhs; null when the variable occurs non-polynomially (sin x). E.g. `(x+a)^2 = 2x` →
  {2: 1, 1: 2a − 2, 0: a²}.
- `combineFractions(node, {cancel = true})` (alias `rationalize`; `core/fractions.js`) — one fraction over the common
  denominator as a `div` node (a plain node when the denominator is 1): numerator expanded,
  denominator factored; with one variable and several different denominators the common denominator is the
  least one built from their factors over Q (`1/x + 1/(x²−x) − 2` → over x(x − 1), also with
  `{cancel: false}`); common numeric factors and polynomial factors of the denominator that divide
  the numerator (one variable) are cancelled: `1/x + 1/(x+1)` → (2x + 1)/(x(x + 1)),
  `(x²−1)/(x−1)` → x + 1. Relations/lists side by side.
- `numDen(node)` → `{num, den}` (canonical nodes; den = 1 without a fraction).

## core/poly.js

`class Poly` — univariate, coefficients `c[k]` of x^k (Q), immutable.

- Build: `new Poly([a0, a1, …])`, `Poly.fromCoeffs([a0, a1, …])` (lowest degree first),
  `Poly.fromDescending([an, …, a0])`, `Poly.monomial(c, k)`, `Poly.fromRoots([r…])`,
  `Poly.fromNode(node, varName = 'x')` → Poly | null (null for other letters, π, √2, x⁻¹, sin x…;
  `lhs = rhs` gives lhs − rhs; other relations → null; tries the node, then its expansion).
- Read: `degree` (−1 for 0), `lead`, `coeff(k)`, `descending()`, `isZero()`, `equals(p)`,
  `toNode(varName)` (canonical), `toTex(varName, lang)`, `toString(varName)` (`x^2 - 5x + 6`,
  `(1/2)x + 1/3`), `evalAt(q)` (exact), `evalNumber(x)` (double).
- Arithmetic: `add sub mul neg scale(q) pow(n) derivative() monic() divmod(p)` → `{q, r}`
  (MathError `div0` for the zero divisor), `gcd(p)` (monic), `content()` (with the sign of the
  leading coefficient) / `primitive()` (coprime integers, positive lead).
- Steps data: `longDivision(p)` → `{quotient, remainder, steps: [{dividend, term, product,
  remainder}]}` (деление уголком); `horner(a)` → `{top, row, value, quotient}` (row has the same
  length as top, its last entry is p(a)).
- Roots and factors: `rootCandidates()` (±p/q of the rational root theorem, sorted),
  `rationalRoots()` → `[{root: Q, mult}]` ascending, the array also carries `.candidates` (built lazily,
  on first read); with many candidates (|divisors(a₀)|·|divisors(aₙ)| > 4000: 735134400x⁵ − x − 735134400
  has ~74 000) the real roots are located numerically with rigorous inclusion discs and only the candidates
  inside them are tried — exactly, so nothing is missed (Wilkinson's (x−1)…(x−20) included), ms instead of seconds;
  `squareFree()` (Yun) → `[{poly (monic), mult}]`; `factor()` → `{constant: Q, factors: [{poly,
  mult}]}` over Q with primitive integer factors — linear ones from rational roots, quartics split
  into two quadratics when possible (x⁴ + 4, x⁴ + x² + 1), the rest left whole (irreducible for
  degree ≤ 3; higher-degree leftovers may still factor into cubics etc.); `discriminant()` for degree
  2 and 3 (null otherwise).
- `linearForm(node, vars = ['x'])` → `{coeffs: {x: Q, y: Q, …} (all listed variables, zeros
  included), constant: Q}` with node = Σ coeffs·var + constant (for a relation: of lhs − rhs), or null
  if not linear with rational coefficients (other letters → null).

## core/equiv.js

- `equivalent(a, b, {vars, complex, tol = 1e-9, seed})` — nodes or strings (parsed with the same
  options). 1) exact: `expand(simplify(a − b))` is 0 → true; a nonzero polynomial with rational
  coefficients → false. Canonical simplification may widen domains ((√x)² = x, x/x = 1) and such
  pairs count as equivalent. 2) numeric: 24 seeded non-integer points in several ranges (small,
  negative, medium, up to ±40); where both are finite they must agree to 1e-9 (relative; absolute
  near 0); a point with |x| ≤ 10 where one side is defined and the other is NaN means the domains
  differ on an interval → false (so `√(x²)` ≢ `x`, `ln(x²)` ≢ `2 ln x`), while removable points like
  x = 1 in `(x²−1)/(x−1)` ≡ `x+1` are never hit; ≥ 5 usable points required. 3) too few real points
  (`√(x−100)`, √ of negatives) → the same at complex points with principal branches. Expressions with
  i are compared in complex mode from the start. Equations: equivalent when lhs − rhs are
  proportional (`x+y=3` ≡ `2x+2y=6`, `x = 2` ≡ `2 = x`); inequalities need a positive factor after
  turning > into < (`x > 2` ≡ `-x < -2`); chains compare item-wise with equal operators; lists compare
  in order (use `sameSet` for unordered answers).
- `sameValue(a, b, {tol = 1e-9})` — numbers, Q, strings or nodes: exact when a − b simplifies to a
  number, else numeric (complex when i appears); `sameValue('pi', '3.14159', {tol: 1e-5})` for
  rounded answers.
- `sameSet(listA, listB, {multiset = false})` — arrays of values or list nodes / `"1; 2"` strings,
  order-free, duplicates ignored unless `multiset`; items with variables go through `equivalent`.

## core/evaluate.js, core/complex.js

- `evaluate(node, env = {}, {complex = false})` — env values: numbers, Q, bigint (Complex in complex
  mode). Real mode returns a number and **NaN for anything undefined** (√−1, ln 0, 1/0, 0⁻¹,
  arcsin 2, ctg 0, (−2)^x); `inf` → Infinity; the constant i → NaN. Literal rational exponents keep
  real odd roots (`(−8)^(1/3)` = −2, `root(x, 3)`, `∛x`); `fact` of a non-integer is Γ(x+1).
  Complex mode returns `Complex` with principal branches (there `(−8)^(1/3)` = 1 + 1.732i).
  Relations return booleans (1e-9 tolerance for =), lists arrays. Radians only. A variable missing
  from env → MathError `unbound`. `exactNumber(node)` = `numValue`.
- `compile(node, vars = ['x'])` → `(x) => number` (or `(x, y, …) =>`) — closures, no eval; constant
  subtrees folded; same real semantics; unknown variables → MathError at compile time; relations and
  lists → MathError `not-expr`.
- `class Complex(re, im)` (no signed zeros) — `Complex.of(x)`, `Complex.fromPolar(r, θ)`,
  `Complex.ZERO ONE I`; `add sub mul div neg conj inv abs arg exp log pow sqrt sin cos tan cot sec
  csc sinh cosh tanh coth asin acos atan acot asinh acosh atanh isZero(eps) isReal(eps) isFinite
  isNaN equals(b, eps)`; `toString(lang = 'en', digits = 6)` → `3 + 2i`, `-i`, `2,5 - 1,5i`;
  `toTex(lang = 'ru', digits = 6)` → `2{,}5 + i`.

## core/random.js, core/steps.js, core/safe.js

- `rng(seed)` (number or string) → `{seed, next() ∈ [0, 1), int(a, b) (inclusive), real(a, b),
  pick(arr), shuffle(arr) (a copy), sign(), nonZero(a, b), chance(p), sample(arr, k)}` — mulberry32,
  same seed → same sequence.
- `step({title, tex, text, rule, data, sub, final})` → a step. Titles and texts given as strings or
  `{lang: text}` objects become messages, and `tex` may be a string, `{lang: tex}`, an AST node or a message,
  rendered in every language and collapsed to one string when they agree. An empty `sub` and empty `data` are
  dropped. Related: `texBoth(node, opts)` → string | `{lang: tex}`, and `pickLang(value, lang)`.
- `stepType(step)` → the step's stable type: its `rule`, else the key of its title message. Every step the
  engine makes has one.
- `trySimplify(node)` (the node unchanged when it cannot be simplified), `approx(node, env)` (NaN when there is
  no real value): total versions for solver code.

## Examples

```js
import * as E from 'stepcas';
const n = E.parse('x²−5x+6=0');                  // rel(=, x^2 - 5x + 6, 0)
E.toTex(n);                                       // 'x^{2} - 5x + 6 = 0'
E.Poly.fromNode(n).rationalRoots();               // [{root: 2, mult: 1}, {root: 3, mult: 1}]
E.toTex(E.simplify(E.parse('sqrt(8)/2 + sin(pi/6)')));   // '\frac{1}{2} + \sqrt{2}'
E.toTex(E.expand(E.parse('(2x-3)^2')));           // '4x^{2} - 12x + 9'
E.equivalent('ln(x^2)', '2ln|x|');                // true
E.toTex(E.parse('tg x'), { lang: 'en' });         // '\tan x'
const f = E.compile(E.parse('x^3 - x'));          // f(2) === 6
E.tryParse('sqr(x)').error.msg.ru;                // 'Функция «sqr» здесь не поддерживается'
E.solveEquation('x^2 = 4').answer.text.en;        // '-2, 2'
```

## Known limits of the core

- `f(x)` inside expressions reads as f·x (only `parseFunctionInput` reads a definition `f(x) = …`); ± only
  as two list items; no derivatives/integrals/limits notation, no intervals, no scientific notation in
  expressions (see parse.js).
- simplify is not a normal form for rational functions or trig identities; use `combineFractions`,
  `expand`, `equivalent`.
- `(−8)^(1/3)` is −2 (real root) in simplify and in real evaluation, but the principal value in
  complex evaluation; expressions mixing i with odd roots of negatives follow the real-root rule in
  simplify.
- Factoring over Q finds rational roots, square-free parts and quartic splits; degree ≥ 5 leftovers
  can still hide factors. The rational root theorem needs divisors of the end coefficients: exact up
  to ~10¹², beyond that the candidate list may miss divisors of huge prime-like cofactors.
- `equivalent` is exact for polynomials and probabilistic (24 points, 1e-9) otherwise; functions that
  differ only on tiny sets or beyond |x| = 40 can pass.

## Calculators: numbers/theory, numbers/numeric, linalg

- **Steps:** a function returns its bare value; with `{steps: true}` it returns `{value, steps, …}`.
  Functions whose natural result is already an object (`ntEgcd`, `ntCrt`, `matSolve`, `matEigen`, …)
  just gain a `steps` field. Steps have the shape of `core/steps.js`; every step has a TeX line where there is
  something to show, and the text says what we do and why. Tables and row operations are in `step.data`.
- **Numbers in TeX:** integers from five digits on are grouped with `\,` (`600\,851\,475\,143`);
  in plain text with a narrow no-break space. RU decimals use `{,}` in TeX and `,` in text.
- **Errors:** invalid input throws `MathError` with a message and a `.code`
  (`not-int`, `modulus`, `base`, `digit`, `shape`, `singular`, `no-sign-change`, `domain`, `too-big`, …).
- **Indices:** 0-based in data (`i`, `j`, `index`), 1-based in explanations (R₁, x₁, M₁₂).

## numbers/theory — number theory on BigInt

Inputs: BigInt, integer numbers, digit strings (`'600 851 475 143'`), Q; where a fraction makes
sense also `'1/3'`, `'0,1'`, `'0.(3)'`, numbers like `0.1` (read by their decimal form). Outputs: BigInt.

| Function | Returns (bare) | With `{steps: true}` |
|---|---|---|
| `ntGcd(a, b)` | gcd ≥ 0 | `{value, rows: [{a, b, q, r}], steps}` — the Euclid table |
| `ntLcm(a, b)` | lcm ≥ 0 (0 with a zero) | `{value, steps}` — via gcd, check by factorisation |
| `ntGcdMany(list \| ...args, opts?)`, `ntLcmMany` | BigInt | chained, sub-steps per pair |
| `ntEgcd(a, b)` | `{g, x, y}`, a·x + b·y = g | + `rows`, back-substitution steps |
| `ntDiophantine(a, b, c)` | `{solvable, g, x0, y0, dx, dy}`: x = x0 + dx·k, y = y0 + dy·k (x0 smallest ≥ 0) | + steps |
| `ntIsPrime(n)` | boolean | — |
| `ntMillerRabin(n, {bases?})` | `{prime, certain, witness, d, s, rounds: [{a, seq, pass}]}` | + steps (561 is exposed by a = 2) |
| `ntIsCarmichael(n)` | boolean (Korselt) | — |
| `ntFactor(n)` | `[{p: BigInt, e: number}]` ascending (of \|n\|; 1 → []) | `{value, tex, ladder: [{n, p}], steps}` |
| `ntFactorTex(factors)` | `2^{3} \cdot 3 \cdot 5^{2}` | — |
| `ntDivisors(n)`, `ntTau(n)`, `ntSigma(n, k = 1)`, `ntMobius(n)` | BigInt[] / BigInt / number | — |
| `ntPhi(n)` | φ(n) | formula, multiplicativity, listing for n ≤ 100 |
| `ntPrimesUpTo(n)` | number[] (n ≤ 10⁸) | — |
| `ntSieve(n)` | `{primes, isPrime: Uint8Array, spf: Int32Array}` (n ≤ 2·10⁷) | — |
| `ntPrimePi(n)` | number (Lucy_Hedgehog; 10¹⁰ in ~30 ms, n ≤ 10¹¹) | — |
| `ntNextPrime(n)`, `ntPrevPrime(n)` | BigInt / null | — |
| `ntIsPerfectSquare(n)`, `ntDigitSum(n, base = 10)` | boolean / BigInt | — |
| `ntModPow(a, e, m)` | a^e mod m in [0, m); e < 0 via the inverse (null if none) | `{value, rows: [{k, power, value, bit}], steps}` — square-and-multiply table + a Fermat/Euler check |
| `ntModInv(a, m)` | inverse in [0, m) or null | via extended Euclid |
| `ntSolveCongruence(a, b, m)` | `{solvable, d, x0, m0, solutions}` (x ≡ x0 mod m0; `solutions` mod m when d ≤ 1000) | + steps |
| `ntCrt(residues, moduli)` | `{solvable: true, x, m}` (m = lcm) or `{solvable: false, conflict: i}`; non-coprime moduli handled | + substitution steps (small moduli solved by trying values) |
| `ntOrder(a, m)`, `ntPrimitiveRoot(m)` | BigInt / null | — |
| `ntRsaKey(p, q, {e?})` | `{n, phi, e, d}` (e = 65537 or the smallest valid odd e) | + steps |
| `ntToBase(x, base)` | string: `'-ABC'`, `'0.0(0011)'` (period in brackets, `…` when cut at `maxDigits`, 60) | `{value, int, pre, period, truncated, negative, tex: {lang: tex}, steps}` |
| `ntFromBase(str, base)` | BigInt, or Q for fractions (`'1A.8'`, `'0.(3)'`, comma allowed) | place-value sum, Horner, period rule |
| `ntContinuedFraction(x)` | `{terms: BigInt[], exact, tex}`; `{sqrt: n}` → `+ {a0, period, periodic}`; a double → terms of its exact binary value until the convergent reproduces it (`exact: false`) | Euclid-style steps (rationals), √n steps |
| `ntConvergents(terms \| cf, {count?})` | `[{p, q}]` (count unrolls a period) | — |
| `ntBestApprox(x, maxDen)` | `{p, q}` (semiconvergents included: π, 1000 → 355/113) | — |
| `ntEgyptian(x)` | BigInt[] denominators, greedy, 0 < x ≤ 1 | + steps |
| `ntDivisibilityRule(n, d)` | `{divides, remainder, steps}` for d ∈ {2, 3, 4, 5, 8, 9, 10, 11, 25} and 6, 12, 15, 18, 20, 36, 45, 75, 100 | (always) |

Limits: primality is deterministic below 3.3·10²⁴ (bases 2…41), probabilistic above (24 extra
bases, error < 4⁻³⁷ — stated in the steps). Factoring: trial division to 10⁴, then Pollard–Brent ρ
with a budget of ~4·10⁶ iterations (≈1 s): numbers whose second-largest prime factor is below
~10¹² factor quickly (two 13-digit primes: ~0.3 s); harder ones throw `MathError` code `too-big`
(2¹²⁸ + 1 does).

## numbers/numeric — floating-point methods

- Roots: `numBisect(f, a, b, {tol = 1e-12, maxIter, trace})` → `{root, iterations, converged,
  trace?: [{a, b, m, fa, fb, fm}]}` (throws `no-sign-change`); `numBrent(f, a, b, {tol})`;
  `numNewton(f, df | null, x0, {tol, maxIter, trace})` → `+ reason: 'flat' | 'domain' | 'diverged' |
  'max-iter'`; `numFindRoots(f, a, b, {samples = 1000})` → `[{x, kind: 'cross' | 'touch',
  multiplicity}]` (sign changes refined by Brent, poles and jumps rejected; touching roots from
  near-zero minima of |f|; multiplicity is an estimate with the right parity; a stretch where f is
  exactly 0 comes as `{x, kind: 'interval', from, to}`).
- Optimisation: `numGoldenMin(f, a, b, {tol, trace})` → `{x, fx, iterations}`; `numExtrema(f, a, b,
  {samples = 400})` → `[{x, y, kind: 'min' | 'max'}]` (interior, kinks included).
- Calculus: `numDerivative(f, x, {order = 1..4, h, info})` (central differences + Ridders–Richardson;
  shrinks the step near a domain edge); `numIntegrate(f, a, b, {tol = 1e-10, maxIntervals, info})`
  — adaptive Gauss–Kronrod 7–15; a singular end (`1/√x`, `ln x`, `x^−0.9` on [0, 1]) goes to
  tanh-sinh first; ±Infinity limits by substitution; `info` → `{value, error, method, evaluations,
  intervals}`. Accuracy near a singular end is limited by how f is written: `1/√(1 − x²)` near ±1
  loses ~1e-8 because `1 − x·x` cancels. **The bare number is never checked for divergence**
  (∫₁^∞ dx/x gives ≈ 37): use `numIntegrateInfo(f, a, b, opts)` (= `numIntegrate` with `{info: true,
  check: true}`) → `{value, error, ok, divergent, reason, msg (a message), at?, estimate, method, evaluations,
  intervals}`. `reason` (null when ok): `'tail'` (an infinite limit and f decays too slowly or oscillates
  without decaying: ∫₁^∞ dx/x, ∫₀^∞ sin x dx), `'pole'` (non-integrable blow-up at `at`: ∫₀² dx/(x² − 1),
  ∫₀¹ dx/x, tg on [0, 3]), `'domain'` (f undefined on part of the interval: √(1 − x) on [0, 2]),
  `'oscillating'` (a tail that may converge only conditionally: ∫₀^∞ sin x/x — the number is unreliable),
  `'inaccurate'` (the error estimate is over max(1000·tol, 1e-6·|value|)), `'nan'`. For divergent integrals
  `value` is ±Infinity when the sign is clear, else NaN; `estimate` keeps the raw quadrature number. An
  integrable singularity inside (1/√|x − 1| on [0, 2]) is split off and integrated from both sides. How:
  |f| (after the substitution for infinite limits) is scanned on 1024 points, peaks are located, and the
  growth |f(c ± δ)| ~ δ^(−p) is measured for δ = 10⁻⁴…10⁻¹² of the interval (p ≥ 1 is not integrable; an
  oscillating envelope needs p ≥ 2 at a mapped infinite end); ~3000 extra evaluations. `numRiemann(f, a, b, n, 'left' | 'right' | 'mid' |
  'trapezoid' | 'simpson')` → `{value, n, method, pieces: [{x0, x1, h, …}]}` (trapezoids add y0, y1;
  Simpson pieces add xm, y0, ym, y1; odd n is raised by one for Simpson).
- ODEs (y a number or an array): `numEuler(f, t0, y0, h, n)`, `numRk4(f, t0, y0, h, n)` →
  `{t: [], y: []}`; `numOdeAdaptive(f, t0, y0, t1, {rtol = 1e-6, atol = 1e-9, h, hMax, maxSteps,
  samples})` — Dormand–Prince 5(4), either direction; `samples` → evenly spaced output (cubic
  Hermite) → `{t, y, steps, rejected, ok}`. Model right-hand sides: `odeSir(β, γ)` ([S, I, R]
  fractions), `odeLotkaVolterra(α, β, δ, γ)`, `odePendulum(g = 9.81, L = 1, damping = 0)` ([θ, ω]),
  `odeLorenz(σ = 10, ρ = 28, β = 8/3)`.
- Plots: `sampleFunction(f, x0, x1, {n = 400, yRange, maxDepth = 8, tol = 1e-3, maxPoints})` →
  array of polylines `[[x, y], …]`, refined where the curve bends, split at jumps (bisection probe:
  a jump survives refinement, a steep continuous piece does not), poles, domain edges (walked to
  ~1e-12) and NaN/±∞/exceptions. With `yRange` the y values are clamped to two view heights
  around the view and invisible pieces are not refined.
- Signals: `numDft(re, im?, {inverse})` (O(N²), exact length), `numFft(re, im?, {inverse})`
  (radix 2, zero-padded), `numIfft(re, im)` → `{re, im}` Float64Arrays;
  `numFourierCoefficients(f, N, period = 2π, {from = −T/2, samples})` → `{a: [a0…aN], b: [0, b1…bN],
  period, mean}` with f ≈ a0/2 + Σ(aₖcos kωx + bₖ sin kωx); `numFourierEval(coefs, x, n?)`.
- Statistics: `statMean, statMedian, statMode` (all modes ascending; `[]` when every value is
  equally frequent), `statVariance(xs, 'population' | 'sample')` (population ÷ n by default; also
  `{sample: true}`), `statStd`, `statQuantile(xs, p)` (R type 7 / Excel PERCENTILE.INC),
  `statCorrelation(xs, ys)`, `statLinearRegression(points)` → `{a, b, r, r2, slope, intercept}` for
  y = a·x + b, `statPolyFit(points, degree)` → `{coefs (ascending), r2}` (QR on scaled x). Points:
  `[[x, y]]` or `[{x, y}]`.
- Probability: `probErf, probErfc` (series / continued fraction, ~1e-16, accurate tails),
  `probNormalPdf, probNormalCdf(x, μ = 0, σ = 1), probNormalInv(p, μ, σ)` (Acklam + 2 Halley steps),
  `probChoose(n, k), probFactorial(n), probArrangements(n, k)` (exact BigInt),
  `probBinomialPmf(k, n, p), probBinomialCdf` (exact for n ≤ 60, Loader's saddle point above;
  CDF by summation to n = 1000, incomplete beta above), `probPoissonPmf, probPoissonCdf`,
  `probGeometricPmf(k, p), probGeometricCdf` (k = number of the trial with the first success, k ≥ 1),
  `probStudentTCdf(t, df), probStudentTInv(p, df)` (critical values for confidence intervals),
  `probChiSquareCdf(x, k)`, `probBetaRegularized(x, a, b)`, `probGammaRegularized(a, x)`,
  `numGamma(x)`, `numLogGamma(x)`.
- Interpolation and polynomials: `numLinspace(a, b, n)`, `numLagrange(points)` → `{fn, coefs}`
  (barycentric evaluation, monomial coefficients ascending), `numPolyRoots(coefs ascending)` →
  `[{re, im}]` (Aberth–Ehrlich, multiple roots polished as clusters, sorted by re then im).

## linalg — exact matrices over Q (+ a float toolkit)

`class Matrix` (entries are Q): `Matrix.from([[1, 2], ['1/2', 3]])` (numbers, strings, BigInt, Q;
a flat array is a column), `Matrix.identity(n)`, `Matrix.zeros(r, c)`, `Matrix.fromColumns(cols)`,
`Matrix.diag(values)`; fields `rows, cols`; `get(i, j)`, `set(i, j, v)` (returns a new matrix — all
methods are immutable), `row(i)`, `col(j)`, `add, sub, mul` (matrix, vector → Q[], or scalar),
`scale, neg, transpose, equals, isSquare, isZero, isSymmetric, trace, pow(n ≥ 0), augment(B), minor(i, j),
toArray()` (Q[][]), `toNumbers(), toStrings(), toString(),
toTex({augmented: k, env: 'pmatrix' | 'vmatrix' | 'bmatrix', boxed: [[i, j]]})` — `augmented`
draws `\left(\begin{array}{cc|c} … \end{array}\right)`.

- `matRref(A, {steps, augmented: k})` → `{matrix, pivots, rank, ops: [{op, i, j, k, phase}], steps?}`.
  One step per elementary operation: `tex: '\xrightarrow{R_{2} - 3\,R_{1}} …'`, a text («Обнуляем элемент под
  ведущим: из второй строки вычитаем первую, умноженную на 3») and `data: {op: 'swap' | 'scale' | 'add', i, j,
  k (Q), phase: 'forward' | 'backward', opTex: 'R_{2} \to R_{2} - 3\,R_{1}', matrixTex (after)}`. Pivot strategy: 1, then −1, then an entry that divides its
  whole row, else the smallest |entry|; ties keep the current row. Pivots are made 1, then
  forward elimination, then backward.
- `matRank(A)`, `matNullspace(A, {integer = true})` → Q[][] (primitive integer vectors).
- `matDet(A, {steps, method: 'gauss' | 'cofactor' | 'sarrus'})` — default: 2×2 formula, 3×3 Sarrus,
  4×4+ Gauss (swaps flip the sign); cofactor expansion along the line with most zeros, minors as
  sub-steps (up to 6×6).
- `matInverse(A, {steps})` → Matrix or null (Gauss–Jordan on [A | E]; the 2×2 formula shown too;
  singular → explained, rank < n).
- `matSolve(A, b, {steps, vars})` → `{kind: 'unique' | 'none' | 'infinite', x, params: [{name, index}],
  basis, rank, rankAug, tex, vectorTex?}`; every solution is x + Σ paramₖ·basisₖ (parameters t, s, u…).
  `matSolveCramer(A, b, {steps})` (n ≤ 3 with steps) → `{kind: 'unique' | 'singular', x, dets}`.
- `matCharPoly(A, {steps})` → Poly of det(A − λE) (RU convention; −λ³ + … for 3×3). Steps write out
  the determinant for 2×2 and 3×3 (first-row expansion), Faddeev–LeVerrier beyond; `{steps}` also
  returns `coefs` (Q[], ascending) and `tex`.
- `matEigen(A, {steps})` → `{charPoly, coefs, values}`; each value has `re, im, multiplicity, tex,
  approx` and `kind`: `'rational'` (`value: Q, vectors` — exact eigenspace basis, `geometric`),
  `'quadratic'` (`exact: {p, q, s, sign}` = p ± q√s, s < 0 complex; `tex` like
  `\frac{1 + \sqrt{5}}{2}`, `1 - \sqrt{2}\,i`; `vectorsApprox` for real simple ones) — quadratic
  factors of higher-degree remainders are found over Z — or `'approx'` (numeric roots of an
  irreducible factor of degree ≥ 3, `tex` = `{ru: '\approx 1{,}259921', en: '\approx 1.259921'}`).
- `matDiagonalize(A, {steps})` → `{diagonalizable: true, P, D, Pinv}` or `{diagonalizable: false,
  reason: 'defective' | 'irrational', overReals?, overComplex?}` (exact over Q only).
- `matPower(A, n)` (square-and-multiply; n < 0 via the inverse; `A.pow(n)` for n ≥ 0), `matGramSchmidt(vectors, {steps})`
  → `{orthogonal (exact, unnormalised), normalized (floats), dropped}`, `matProjection(v, u | [u…])`
  → Q[], `matLeastSquares(A, b, {steps})` → normal equations AᵀA·x = Aᵀb solved exactly, + `residual`.
- Float toolkit (number[][]): `fmatMul(A, B | v)`, `fmatTranspose`, `fmatSolve(A, b)` (null if
  singular), `fmatInv`, `fmatEigSym(S)` → `{values (descending), vectors}` (Jacobi),
  `fmatSvd(A)` → `{U, S, V}` thin (one-sided Jacobi; 200×200 ≈ 0.2 s), `fmatSvdTruncated(A, k,
  {oversample = 10, powerIters = 2, seed})` (randomised; top-20 of 200×200 ≈ 15 ms — for image
  compression), `fmatLowRank(svd, k)` → U·diag(S)·Vᵀ, `fmatQr(A)` → `{Q, R}` thin Householder.

## solve — equations, inequalities, systems

Everything returns school-style steps; the last step is the answer (`rule: 'answer'`, `final: true`).
`opts.steps: false` returns `steps: []`. Input is text (read by `parse`) or a node. The fields below come on
top of the contract (`ok`, `kind`, `answer`, `reason`, `steps`).

**`solveEquation(input, v = 'x', {steps, domain: 'real' | 'complex', interval, lang})`** — an
expression means `= 0`; if `v` is absent and there is exactly one letter, that letter is used.
Result `{ok, kind, roots, steps, check, answer: {tex, text}, type, odz?, extraneous?, v, …}`:

- `kind`: `'roots'` · `'none'` · `'all'` (identity; `set` = where it holds, ОДЗ applied) · `'set'`
  (whole intervals, e.g. `|x−1| + |x+2| = 3` → `[−2; 1]`); a failure is `ok: false` with a `reason`.
- `roots: [{node, approx, mult, approxOnly?, family?}]` ascending, distinct; `approx` is a number
  (or `{re, im}` in the complex domain); `approxOnly` marks numeric roots (TeX `x \approx 1{,}1673`); their
  `node` is a short decimal (`num` with `raw`, prints `2{,}09455`), and checks substitute 4-decimal values
  (`(2{,}0946)^{3} - 2 \cdot 2{,}0946 - 5 \approx 0\ \checkmark`), never 16-digit fractions.
- `check: [{root, ok, reason, tex, text}]` — every candidate is substituted into the *original*
  equation (exactly when simplify/expand can, else to 1e-8 relative to the size of the terms, plus the
  rounding spread of the sides near the root — tg(arctg 10¹⁰) passes) and tested against the ОДЗ.
  `extraneous: [{node, approx, reason: 'odz' | 'undefined' | 'mismatch' | 'sign' | 'pole'}]` lists
  what was dropped (`sign`: e.g. √f = g with g < 0; `pole`: a zero of a denominator).
- `odz: {tex, text, set, conditions}` — from denominators, even roots, logarithms (argument > 0,
  base > 0, ≠ 1), tg/ctg (cos/sin ≠ 0), arcsin/arccos, powers with a variable exponent; `set` is an
  IntervalSet when all conditions are rational, `null` otherwise.
- `type`: `linear` · `quadratic` · `polynomial` · `rational` · `product` · `abs` · `radical` ·
  `exponential` · `logarithmic` · `trig` · `identity` · `numeric`.
- Real domain: `complexRoots` holds the non-real roots of polynomial equations as an aside
  (quadratics exact: `-1 \pm 2i`); `domain: 'complex'` makes them roots. Complex coefficients (with i) are
  solved in the complex domain for linear and quadratic equations: (1+i)z = 3−i → 1 − 2i, z² = 3+4i →
  ±(2 + i) (√D exactly when it is a Gaussian rational); in the real domain such a linear root is reported
  in `complexRoots` with `kind: 'none'`.
- Numeric fallback: `numeric: true, range: [a, b], rangeTex` ([−10; 10], widened to [−100; 100]
  when nothing is found; [−2π; 2π] for trigonometric ones); if no root is found the result is
  `unsupported` (never a false "no roots").

Classes and methods (steps say what we do and why):
- linear: clear fractions (LCD shown), expand, move terms, divide; `0·x = b` cases;
- quadratic: coefficients, D = b² − 4ac written out, simplified surds (`(3 ± √13)/2`, √D reduced,
  fraction cancelled), incomplete forms without D, Vieta check for rational roots, complex aside;
- degree ≥ 3: xᵏ out of brackets, xⁿ = c, trinomials t = xᵐ (biquadratic), reciprocal quartics
  (t = x + 1/x), grouping, rational root theorem (candidate list) + Horner tables, factoring into
  quadratics, and multiplicities. For a remaining cubic over the rationals in the real domain,
  the shift `x=t+s` gives `t^3+p*t+q=0`. The sign of `D=-4p^3-27q^2` selects Cardano's
  real cube roots for one real root or the cosine of a triple angle for three distinct
  real roots. Repeated roots are handled by factoring. The rules are `cubic-reduce`,
  `cubic-discriminant`, `cubic-cardano` or `cubic-cosine` and `cubic-phases`, then
  `cubic-restore`. Complex-domain requests with a nonreal conjugate pair and factors
  beyond the exact methods can still give `numeric: true`. A numeric approximation
  alone cannot certify a step.
- for real equations and inequalities of the form `a*x^4+b*x^3+c*x^2+k*b*x+a*k^2` compared with zero,
  the solver can use `t=x+k/x` for nonzero `a`, `b` and `k`. This includes fractional and negative
  `k`. Dividing by `x^2` gives `a*t^2+b*t+c-2*a*k=0` for the zeros. For each real `t`, the inverse
  equation is `x^2-t*x+k=0`. A negative discriminant rules out just that branch. The same method
  applies to the corresponding Laurent expression with powers from −2 to 2. In that form zero
  remains excluded. The inequality solver tracks root multiplicities and the order of the pole.
  The exact path requires certified signs and ordering in the supported square-root expressions.
- for real polynomials of even degree 4 through 12, a rational shift and rescaling can turn an expanded
  polynomial into a quadratic in a power. For example, `(x^2+2x)^2-5(x^2+2x)+2=0` with `z=x+1` becomes
  `z^4-7z^2+8=0`. The solver checks the coefficients exactly, solves in `z` and returns to `x`.
- product = 0: each factor, the rest checked against the ОДЗ;
- rational: common denominator (true LCD, factored), numerator = 0, pole roots dropped;
- absolute value: |f| = c, |f| = g(x) (g ≥ 0 and f = ±g), |f| = |g|, several moduli by intervals;
- radical: isolate, raise to the power (condition g ≥ 0 for even roots, explained), repeat for two
  radicals, odd roots are equivalent; every root checked;
- exponential: a^f = a^g, a^f = b (exact power or log_a b), common base (4ˣ = 8 ⇒ 2^{2x} = 2³),
  aᶠ·bᶠ = (ab)ᶠ, substitution t = aᵐˣ (t > 0) for polynomials in aˣ, a^f = b^g by logarithms, a common
  exponential factor divided out (x²·2ˣ = 4·2ˣ ⇒ 2ˣ(x² − 4) = 0, 2ˣ > 0);
- logarithmic: log_a f = b, log_a f = log_a g, sums/differences/multiples combined (bases a^k
  converted), t = log_a u for polynomials in log, variable base log_f g = c; ОДЗ check; the unknown in both
  the base and the exponent: take the logarithm of both sides (x^(lg x) = 100x ⇒ lg²x = lg x + 2 ⇒ 1/10, 100;
  lg by default, ln / log_a when the equation uses them);
- trigonometric (`solveTrig` = the same, trig only): arguments shifted by a multiple of π/2 are reduced
  first, in a step of their own (`rule: 'reduction'`: `\sin\left(x + \frac{\pi}{2}\right) = \cos x`);
  sin/cos/tg/ctg of kx + b = a (table values
  exact, arcsin/arccos/arctg/arcctg otherwise, |a| > 1 → none, special cases 0, ±1), polynomial in
  one function (|t| ≤ 1 filter), sin² ↔ 1 − cos², homogeneous of degree 1–2 (÷ cosᵈ, common factors
  first), a·sin + b·cos = c (auxiliary angle), tg/ctg mixes, trig denominators (× cosᵏ), double
  angles (u and 2u), sum-to-product for sin a ± sin b, cos a ± cos b, equal functions of different
  arguments (tg A = ±tg B ⇒ A = ±B + πn; sin A = ±cos B ⇒ A = π/2 ∓ B + 2πn or …; tg A = ctg B ⇒
  A = π/2 − B + πn: tg 3x = tg x → πn after the ОДЗ, sin 3x = cos x → π/8 + πn/2, π/4 + πn), fractions with
  trig in the denominator (sin x/(1 − cos x) = 0: numerator = 0, the ОДЗ drops the rest → π + 2πn); a
  table-angle guess for arctg a etc. is kept only if F of it really is a (arctg 10¹⁰ is not π/2).
  Three equally spaced sine or cosine terms with equal outer coefficients can be factored by pairing
  the outside terms (`pair-outer-angles`). For some remaining equations with related frequencies,
  `tangent-half-angle` reduces the problem to a rational polynomial in tan(θ/2), counts its distinct
  real roots and checks θ = π separately. For example, try `solveTrig('sin(3x)=2sin(x)')`.
  Roots are families
  `{base, period, param: 'n'}` in `families`, `roots[k].family`; `answer.tex` RU:
  `x = (-1)^{n}\frac{\pi}{6} + \pi n,\ n \in \mathbb{Z}`, `x = \pm\frac{3\pi}{4} + 2\pi n`;
  EN: `x = \frac{\pi}{6} + 2\pi n,\quad x = \frac{5\pi}{6} + 2\pi n`. Families are merged (πn and
  π/2 + πn → πn/2), checked for n = −2…2 and filtered by the ОДЗ (split into sub-series when needed).
  `interval: '[0; 2pi]' | [a, b] | IntervalSet` → `inInterval` (exact roots in it, ЕГЭ part 2 style).

For a reduction of `a sin(u) + b cos(u)` to a shifted sine, the steps
`trig-amplitude`, `trig-phase` and `auxiliary-angle` give the positive amplitude R,
both coordinates of the shift φ and the resulting identity. The sign of b fixes
the sign of φ when starting from `acos(a/R)`.

For trigonometric absolute values, StepCAS compares the signs on a full period.
`solveTrig('|sin(x)|=1/3')` gives two families of period π. With `interval: '[0;2pi]'`
there are four roots in `inInterval`. A sum such as `|sin(x)|+|cos(x)|=1` has a
single family of period π/2. Here the original signs and poles are checked by the
periodic sets themselves. The numeric spot-check list `check` stays empty.
Some equalities have entire intervals of roots. For example, `|sin(x)|=sin(x)`
on [0, 2π] gives `kind: 'set'` with `[0;pi]∪{2pi}`. Without a bounded interval the
equation API currently reports `unsupported` for this repeating interval answer.

**`solveInequality(input, v = 'x', {steps, interval})`** returns
`{ok, kind: 'set', set: IntervalSet, steps, signChart, answer, type, odz?, approx?}` for ordinary sets,
including the empty set and the whole real line. A chain `a < f ≤ b` is split and intersected, `f ≠ g` is the
complement of the roots. Linear (sign flip when dividing by a negative), quadratic (parabola
reasoning), polynomial and rational by the method of intervals (factored; multiplicities — the sign
does not change at even ones; poles always excluded; isolated points: `(x−1)²(x+2) ≤ 0` →
`(-\infty;\,-2] \cup \{1\}`), |f| ≶ c and several moduli by intervals, a^f ≶ b / t = aˣ (base < 1
flips), log_a f ≶ c and log_a f ≶ log_a g with the ОДЗ, √f ≶ c. Denominators that cancel still
exclude their zeros. Irrational numeric bounds are decimals with `approx: true`.
`signChart = {points: [{x, tex, kind: 'zero' | 'pole', included, mult, approx}], signs: ['+', '-', …]}`
(signs.length = points.length + 1) — what the «метод интервалов» widget draws.

**Variable bases.** For a positive base `b(x)` the real-valued methods in
`solveEquation` and `solveInequality` compare powers with the same base,
compare logarithms with the same base, or switch to natural logarithms.
The original domain in `odz.set` excludes one for a logarithm. A base of
one can satisfy an equality of powers even with unequal exponents.
Results use the existing `logarithmic` and `exponential` types.

- `base-domain` records `data.domain` before simplification. Each
  `base-restriction` contains a `condition` and its `set`.
- `base-cases` separates `base-decreasing`, `base-one` and `base-increasing`.
  The nonempty regions each store `{test, region, condition, set}`.
- `base-product` rewrites `log_b(c b)` as `1+log_b(c)` when the quotient
  of the argument and the base is a positive rational constant. The solver
  keeps any restrictions from canceled factors. For `log_x(2x)>=6`, solving
  in `t=log_2(x)` avoids factoring a fifth-degree polynomial.
- `base-log-rewrite` and `base-factorization` expose the common fraction.
  The `base-signs` step gives a rational `condition` with the same truth
  value on the domain. Its children pair each logarithmic `form` with a
  `result` of equal sign. These replacements apply to whole factors.
- For `log_x(2)+log_2(x)>=3`, `base-substitution` introduces `t=log_2(x)`.
  The `base-coordinate` step contains `{condition, values}` in that variable.
  The inverse in `base-inverse` maps the endpoints to powers of 2. The last
  `base-intersection` retains the original domain.

The sign reduction supports rational base and argument expressions, products,
quotients and some homogeneous polynomials in two logarithms. The exact inverse
substitution requires an increasing affine argument and a constant base greater
than one. Size and degree limits apply. General transcendental comparisons
such as `x^x>3` are outside this method. Equations may fall back to numerical
search, which cannot certify a student's answer.

For radical inequalities such as `x*sqrt(x+1)>=2x`, the sign method returns
`type: 'radical'`, `approx: false` and the original real domain in `odz.set`. The
`radical-domain` step exposes `data.domain`. A `radical-compare` step stores the transformed
`comparison` and its `region` in `data`. Under it, `radical-sign-case` marks a region
with a known order using `{scope, keep}`. The steps `radical-square-positive` (including
zero) and `radical-square-negative` record `{scope, condition, set}`. The latter reverses
the order. A `radical-quotient` splits by the sign of the denominator. With a nonempty
domain, `radical-union` gives the final `data.set`.

This method accepts up to three distinct square roots over rational expressions, including
nested roots. Constant radicals and absolute values count towards the limit. The polynomial
sign test handles degrees up to 16 when the factors it finds are linear, quadratic or
biquadratic after translation. Size and recursion limits also apply. Other methods can
still handle some inputs outside these limits.

For a repeating answer the result has `kind: 'periodic'`, `set: null` and
`periodic: {period: Node, base: IntervalSet}`. The period T and the endpoints are in radians.
Translate every piece of the base set on [0, T) by kT for all integers k. A connected interval
across zero can appear as two pieces in `base`. The displayed answer joins them.
The optional `interval` accepts one bounded interval as text, a closed pair or an `IntervalSet`.
The result on that interval has `kind: 'set'`. A periodic selection accepts rational radians,
rational multiples of π and supported inverse angles, with at most 400 candidate pieces.

A linear combination of sine and cosine at a common frequency can use the same
auxiliary angle as an equation. For example, `solveInequality('3sin(x)+4cos(x)>=5')`
returns one point per turn. Changing the comparison to `>5` gives the empty set.
This reduction requires affine arguments, exact real coefficients and a supported
shift and boundary angle. A divisor containing the variable needs a separate domain check.

For `|f| < g`, intersect `f < g` and `f > -g`. For `|f| >= g`, take the union of
`f >= g` and `f <= -g`. This also works with a variable bound such as `|sin(x)|<cos(x)`.
Comparisons and sums of up to two distinct, non-nested absolute values can use separate
sign cases if every resulting condition has a certified periodic solution. Poles stay
excluded even for `|tan(x)|>=0`. An absolute value around an affine combination of sine
and cosine can use the auxiliary-angle reduction in each branch.

A rational expression in a single sine, cosine, tangent or cotangent can use a sign chart
in the function value. For example, `(3sin(x)-1)/(2sin(x)+1)>=0` accepts values in
`[-1;-1/2) ∪ [1/3;1]`. The value −1/2 stays excluded even when a common factor cancels.
For a product of two functions or a quotient compared with zero, StepCAS can also solve
both sign conditions separately. Each must have a supported periodic solution. For example,
`(3sin(x)-1)/(4cos(2x)-1)<0` needs opposite signs at two frequencies.

```js
const r = solveInequality('sin(x)>=1/2');
if (r.ok && r.kind === 'periodic') {
    toText(r.periodic.period); // 2pi
    r.periodic.base.equals('[pi/6;5pi/6]'); // true
}
const s = solveInequality('sin(x)>=0', 'x', { interval: '[0;2pi]' });
if (s.ok && s.kind === 'set') s.set.equals('[0;pi] U {2pi}'); // true
```

**Sets.** `class IntervalSet` — a union of intervals with open/closed ends, ±∞ and isolated points;
parts `{lo, hi, loC, hiC}` with ends `{node, x, q}` (exact node, double, Q or null) or null for ∞.
`IntervalSet.empty() / all() / interval(a, b, loClosed, hiClosed) / point(a) / points([…]) /
below(a, closed) / above(a, closed)`; `union, intersect, complement, minus, contains(x), equals,
isEmpty, isAll, isFinite, pointList, toTex(lang), toText(lang), toJSON()`.
`intervalTex(set, lang)` → `(-\infty;\,2] \cup (3;\,+\infty)` (RU `;`), `(-\infty,\ 2] \cup …` (EN),
`\{1;\,2\}`, `\varnothing`. `intervalText(set, lang)` → `(-∞; 2] ∪ (3; +∞)`.
`parseIntervalSet(text, lang = 'ru', v = 'x')` reads answers: `(-∞; 2] ∪ (3; +∞)`, `(-inf; 2] U …`,
`[1, 3)` (EN comma), `(1,5; 3]` (RU decimal comma), `{1; 2}`, `x < 2`, `-1 < x <= 3`,
`x < 2 или x > 3`, `x ≠ 1`, `∅`, `нет решений`, `R`, TeX with `\infty`, `\cup`; throws
`MathError('interval')`. `intervalEquals(a, b, lang)` compares sets or texts (false on bad input).

**`checkRoot(rel, v, value, {complex})`** → `{ok: true, kind: 'root' | 'not-root', isRoot, why, defined, exact,
lhs, rhs, lhsApprox, rhsApprox, answer, steps}` (`why`: `'mismatch'`, `'odz'`, …); works for inequalities too
(`isRoot` = holds). TeX:
`\sqrt{-1 + 2} = 1 \,\ne\, -1`, `2^{2} = 4\ \checkmark`.

**Systems.** `solveLinearSystem(rels, vars?, {steps, method: 'substitution' | 'addition' |
'cramer' | 'gauss'})` — rels: array of texts/nodes or one text with `;`; vars default to the letters
(x, y, z, t, u, v, w first). Default: 2×2 → substitution when a coefficient is ±1, else addition;
otherwise Gauss via `matSolve` (every row operation also shows the system as equations). Cramer via
`matSolveCramer` (≤ 3×3; Δ = 0 → Gauss). → `{ok, kind: 'unique' | 'none' | 'infinite',
solution?: {x: node}, general?: {x: node in params}, params?: ['t'] (2×2: the free unknown itself),
method, vars, steps, check, answer}`; answers `\left(x;\ y\right) = \left(2;\ 1\right)` (one unknown: `x = 2`);
`answer.text` is always `{lang: text}`.
`solveSystem2(rels, vars?, opts?)` returns `{ok, kind: 'solutions' | 'none', solutions: [{x, y}], steps, check, answer}`
with pairs sorted by the given variables. The solver substitutes from a linear equation when available.
For two polynomial equations it can also eliminate variables, solve the resulting equations and
test the candidate pairs against both originals using exact arithmetic. If a coefficient might vanish,
the solver keeps those candidates for checking. For example, `xy=0; x^2+y^2=9` gives four points.
For an isolated square root or absolute value the solver retains a sign condition when squaring.
For example, `x^2=4; y=-sqrt(x+2)` yields `(-2,0)` and `(2,-2)`. The condition `y<=0` rules out `(2,2)`.
The solver can also substitute from a relation such as `x+y=sqrt(10)` into `xy=2` and solve the
resulting quadratic with exact radical coefficients.
For two equations linear in the same pair of square roots or absolute values, the solver can eliminate
one repeated expression at a time using rational coefficients. For example, `sqrt(x)+sqrt(y)=5; sqrt(x)-sqrt(y)=1`
yields `(9,4)`. If one equation is linear in `y^2` and the other is quadratic in `y^2`, the solver
can eliminate the square and recover both signs. This also works with the coordinates exchanged.
For higher powers, `(x-1)^4+(y+2)^4=17; (x-1)^2*(y+2)^2=4` reduces to
`u^2+v^2=17; uv=4` with `u=(x-1)^2` and `v=(y+2)^2`. The step with rule `system-powers`
records the definitions in `data.definitions`. The reduced solution appears under
`system-power-reduction` in `sub`. Each `system-power-back` shows the candidate coordinates
for one reduced pair. The original restrictions apply to the recovered pairs.
For sums of powers such as `x^3+y^3=35; xy=6`, `system-symmetric` introduces `u=x+y` and
`v=xy`. The signed variant uses `u=x-y`. The steps include `system-power-sums` and a
`system-symmetric-reduction` with the reduced solution in `sub`. For each candidate,
`system-vieta` or `system-vieta-excluded` gives `data.polynomial`, `data.discriminant`,
`data.direction` (−1, 0 or 1), `data.roots` and the ordered pairs in `data.kept` before
the original domain filters. A `system-orientation` step signals that the second order may
violate the original equations. For example, `(x+y)^3=125; x^2+y=7` gives only
`(-1,6)` and `(2,3)`.
For exponential or logarithmic coordinates, `2^x+2^y=10; 2^(x+y)=16` reduces to
`u+v=10; uv=16` with `u>0` and `v>0`. Logarithmic coordinates use a positive affine
argument and have unrestricted real values. An axis can also stay unchanged.
`coordinate-substitution` exposes `data.definitions` and `data.conditions`.
`coordinate-system` holds `data.equations` and shows intermediate identities in `sub`. Each `coordinate-inverse` stores the reduced
`data.point` and its original `data.pair`. The solver can return exact symbolic coordinates
such as `log_2(3)` or `e^2`. Comparisons that cannot be certified may return `unsupported`.

The method requires constant positive rational bases other than one or the base `e`,
compatible powers on each axis and a supported finite reduced system. For example,
`2^x+3^x=5; 2^y=4` is outside this reduction. An isolated logarithm or exponential
can also be inverted directly by `invert-system-rows`. For example, `log_2(xy)=3; log_2(x/y)=1`
keeps both `(4,2)` and `(-4,-2)`. Equality of two same-base logarithms retains both
positive-argument restrictions.
For fractions, the solver records nonzero denominators before cancellation and clears the equations.
For example, `x^2/x=y; x+y=0` has no solution because the only candidate makes the original denominator zero.
`solveLinearSystem` declines variable denominators even if they cancel. Use `solveSystem2`, `solveSystem3` or automatic mode.
`{steps: false}` omits the explanation. See the polynomial limits under [Checking student work](#checking-student-work).

`solveSystem3(rels, vars?, opts?)` takes three equalities in three real variables. Pass a list
of equations or a single string such as `'xy=2; xz=3; yz=6'`. The result has `kind: 'solutions'`
or `'none'`, with `vars`, `solutions`, `answer`, `steps` and `check`. Each solution is a record of
expression nodes keyed by variable name. The example gives `(-1, -2, -3)` and `(1, 2, 3)` in
the default order. Pass an explicit array of names to choose the coordinate order.
Use `{steps: false}` as the third argument to omit the explanation.

A nonlinear result identifies its reduction in `method`.

- `symmetric` uses the sum, pairwise sum and product as coefficients of a monic cubic.
  The extended reduction recognises polynomials invariant under every permutation of
  the three unknowns. It rewrites them in these three coefficients. When all exponents
  are even it can apply the same reduction to the squares. Each supported coefficient
  tuple gives a separate cubic. A negative discriminant rules out that tuple. The solver
  counts repeated roots and all distinct orders. For squares, a negative root rules out
  the entire order and a zero root gives only one sign.
  The extended reduction accepts at most 64 monomials per input row of total degree up to
  eight. It requires at most eight rational coefficient tuples, certified roots for
  each real cubic and at most 48 distinct triples before domain filtering.
- `products` derives a square from the three nonzero pairwise products. The other signs
  then follow from the first coordinate. Exactly one zero product gives a contradiction.
  If the equations are linear combinations of the products, the solver first uses
  Gaussian elimination to find them. A singular system with free products can be unsupported.
- `powers` solves a linear system in powers of the coordinates, including squares with
  consistent shifts. It inverts each substitution over the reals and combines the results.
- `isolate` expresses one unknown using a constant nonzero coefficient, sometimes after
  subtracting multiples of two equations. `split` enumerates the roots of a one-variable
  equation. Both require a complete solution of each resulting two-variable system.

The solver retains nonzero denominators and checks candidate triples in the input equations.
It returns `unsupported` if the reductions cannot establish a complete exact finite set,
including reductions beyond the exact comparison budget. Use `solveLinearSystem` for a
parametric linear answer. The demo selects the three-variable solver in automatic mode.

**Refusals** (`ok: false`, `kind: 'unsupported'` with a reason): letters besides the unknown (parameters),
inequalities passed to `solveEquation` and vice versa, systems passed to `solveEquation`,
trigonometric equations with unrelated arguments or other structures (cubic in sin with mixed terms,
sin 3x + sin x + cos x = 0) and mixed algebraic–transcendental equations (they go to the
numeric fallback), trigonometric inequalities without a certified sign chart or substitution (such as `sin(x)>pi/4`),
radical inequalities requiring unsupported polynomial factors and nonlinear systems with no supported exact elimination or substitution.

### Checking student work

`checkStep(before, after, options?)` checks one transition. `checkSolution(lines, options?)` takes a multiline
string or an array of strings and AST nodes. The first nonblank line is the problem. Blank lines are ignored
but count toward the one-based line numbers. Options include `v` (otherwise inferred), `lang` for parsing and
`steps: false` to omit the display steps. Use `localize(result, lang)` to render messages.

<a id="checking-function-studies"></a>
**Checking a function study** uses `study(expression, x)` or `исследовать(expression, x)`.
The default variable is x. The first step stores the original `{q, v}` in `data.study`.
See [worked examples](../README.md#checking-a-function-study).

| Claim | English | Russian |
|---|---|---|
| Domain | `D(f) = x!=1` | `ОДЗ: x!=1` |
| Derivative domain | `D(f') = x!=0` | `D(f') = x!=0` |
| Zeros | `zeros = {-2;2}` | `нули = {-2;2}` |
| Derivative sign | `f'>0: x<-1 or x>1` | `f'>0: x<-1 или x>1` |
| Stationary points | `stationary = {0}` | `стационарные точки = {0}` |
| Critical points | `critical = {-1;0;1}` | `критические точки = {-1;0;1}` |
| Variation | `increasing: x>0`, `decreasing: x<0` | `возрастает: x>0`, `убывает: x<0` |
| Flat intervals | `constant: (-1;1)` | `постоянна: (-1;1)` |
| Strict extrema | `max = ∅`, `min = {0}` | `максимум = ∅`, `минимум = {0}` |
| Inflections | `inflections = {0}` | `перегибы = {0}` |
| Breaks | `holes = {1}`, `poles = {2}` | `выколоты = {1}`, `полюсы = {2}` |
| Finite jump | `jumps=0` | `скачки=0` |
| Different one-sided limits | `lim(0)=DNE` | `lim(0)=не существует` |
| Logarithmic differentiation | `ln(f)=x*ln(x)`, `f'/f=1+ln(x)` | `ln(f)=x*ln(x)`, `f'/f=1+ln(x)` |
| Period | `period=2pi` or `T=2pi` | `период=2pi` or `T=2pi` |
| Repeated intervals | `increasing: (-pi/2,pi/2)+2pi*k` | `возрастает: (-pi/2;pi/2)+2pi*k` |
| Repeated points | `max=pi/2+2pi*k` | `максимум=pi/2+2pi*k` |
| One-sided limits | `lim(0+)=-inf`, `lim(+inf)=0` | `lim(0+)=-inf`, `lim(+inf)=0` |
| Horizontal or oblique asymptote | `asymptote: y=x+1` | `асимптота: y=x+1` |
| Range | `E(f) = [0, 1)` | `E(f) = [0; 1)` |

These rows are separate examples. Write one claim per line. The checker accepts
`f(x)`, `f'(x)`, `f''(x)` or their shorter names for formulas, and `f(1)=2`,
`f'(1)=0`, `max(1)=2` or `min(1)=2` for point values. A header like `x<0:`
limits the indented formulas below it to that branch. A branch alone cannot
satisfy any global completion requirement.

Use `f'(x)=0` on its own to start a sign query. Follow with equations,
inequalities or a set, one per line. Each must have the requested solution set.
The shorter `f'=0` asserts that the derivative is identically zero.
Signs of f and f″ use the same syntax. Ordinary interval mismatches include `lost` and `added` sets when comparable. Periodic mismatches instead report missing or extra families and endpoints. If the exact chart is unavailable the claim is unsupported.

In a nonperiodic sign query, use an indented substitution block to solve an
auxiliary problem. For example, the inverse image of `t=1` under `t=x^2` is
the two-point set {−1, 1}.

```text
study(x^3-3x)
f'(x)=0
    t=x^2:
        3t-3=0
        t=1
    x=1 or x=-1
```

The new name must be a single free letter distinct from the original variable
and from e, i and f. Its defining expression must exist on the whole query
domain. The checker takes the inverse image of each submitted set, restricted
to that domain. It can accept different substitutions when the equations or
inequalities defining the inverse images can be solved exactly. Values the
auxiliary variable cannot reach do not affect that comparison. Submit a line
in the original variable outside the block to finish the query. The last line
above completes the query. The function study still needs its summary.
For powers such as `x^x`, write `ln(f)=x*ln(x)`, then `f'/f=ln(x)+1`, then
`f'=f(x)*(ln(x)+1)`. The positive-base convention applies throughout.

For periodic studies you may give any supported positive period. The period line
is optional. Give intervals and point sets on the entire real line, with integer
index `k`. For tangent, `D(f)=x!=pi/2+pi*k` excludes all its poles.
Point evaluations such as `max(5pi/2)=1` check a single representative.
The claim `lim(0+)` refers to the original function. The checker handles
the boundaries returned in `limits`. When the two recorded limits disagree,
use `lim(0)=DNE`. Give each horizontal or oblique asymptote on its own line.

Completion requires D(f), increasing and decreasing intervals, constant intervals
if present, the sets of both kinds of extrema, and E(f). The order is free.
The arrows ↗, ↘ and → also work. Use maximal open intervals and strict extrema
at interior points. An isolated zero of f′ or a corner with no change of direction
does not split an interval of increase or decrease. All submitted extra claims
are checked, including claims after an incorrect line.

<a id="checking-limits"></a>
**Checking limits** uses the same `checkSolution` and `checkStep` interface.
See the [bilingual examples](../README.md#checking-limits).

- Start with `lim(f, x, a)` or `lim(x→a) f`. The point can be a real constant,
  `inf` or `-inf`. Append `-` or `+` to a finite point for a direction.
  For example, `lim(1/x, x, 0-)` has answer `-inf`. With no suffix, the checker
  considers all sides that are present in the real domain. If a requested
  direction is absent, the result is `unsupported` with code `lim-absent`.
- Write `[0/0]`, `[inf/inf]`, `[inf-inf]`, `[0*inf]`, `[1^inf]`, `[0^0]` or
  `[inf^0]` to identify the current form. These leave `complete: false`.
  For a quotient of type 0/0 or ∞/∞ write `lhopital(u'/v')` or `лопиталь(u'/v')`
  with the actual derivative expressions. Include a denominator of 1 explicitly.
  Wrong derivatives yield `lim-numerator` or `lim-denominator`.
- Use `f=g` for a supporting identity, `=g` to simplify the current expression
  near the point, and `f ~ g` for a ratio tending to one. An explicit
  `=lim(g, x, a)` can change the function while preserving the limit on every
  required side. The checker distinguishes `lim-identityError`, `lim-equivalentError`
  and `lim-rewriteError`. A later correct value does not erase an earlier error.
- Write `left=-1` and `right=1` or indent calculations under `left:` and
  `right:` (Russian `слева:` and `справа:`). A check inside a block includes
  `caseLine`. End each block with its value. Give the overall answer on an
  unindented line as a constant, signed infinity or `dne`. The spellings
  `does not exist` and `не существует` also work. A leading `L=` is optional.
- The supported class consists of single-variable real expressions with an
  exact local expansion or a recognised growth or oscillation rule. The checker
  can return `unsupported` for high-order cancellations, nested oscillations,
  parameters or unproved identities. Matching numerical samples never earn credit.

<a id="checking-integrals"></a>
**Checking integrals** accepts text input to `checkSolution` and `checkStep`.
The [examples](../README.md#checking-integrals) use the same notation as the demo.

- Start with `int(f, x)`, `int(f, x, a, b)`, `∫ f dx` or `∫[a;b] f dx`. A leading
  `I=` is optional. Use a single lower-case variable. Type `inf` or `-inf` for an infinite limit.
- Write `I=...`, continue with `=...`, or give a bare answer. For a primitive use
  `F(x)=...` and optionally `F'(x)=...`. In an indefinite task, a primitive alone
  gives `int-constant` and `complete: false`. Finish with `I=F(x)+C` or an explicit
  expression in the original variable plus a free additive constant. Nonzero rational
  multiples of `C` also represent the whole family.
- For substitution use `u=x^2`, `du=2x dx` and `I=int(cos(u), u)`. The checker
  pulls back the integrand and differential together. For parts use separate lines
  for `u`, `dv`, `du`, `v` and the expression `I=u*v-∫ v du`.
  Coefficients outside unevaluated integrals must be constant. A rewrite with
  unevaluated integrals is progress.
- For finite bounds write `F(0)=...`, `F(2)=...`, `I=F(2)-F(0)=...` or
  `I=[x^2]_0^2` followed by `=4`. A substitution can show the new limits on
  separate lines such as `u(2)=4`. A bracket in the new variable is checked
  against the transformed integral. If you define `F(x)=x^2+C`, keep the same `C` in
  `F(2)=4+C` and `F(0)=C`. It cancels in `F(2)-F(0)`. A result with a remaining
  `+C` gives `int-extraC`.
- For an improper endpoint write a primitive first and use e.g. `lim(F(x), x, 0+)=0`
  or `lim(F(x), x, inf)=0`. The side is determined by the interval. A real pole of
  the reduced rational function or insufficient decay at infinity can establish
  divergence. Write `diverges` or `расходится`. Principal values are outside this check.
- The checker supports one-variable real integrals with verified domains. It may
  return `unsupported` for parameters, unresolved interior singularities, numerical
  quadrature, or identities and limits without a symbolic result. The demo offers
  a practice link only when the displayed answer can be checked.

<a id="checking-derivatives"></a>
**Checking derivatives** uses the same result structure. Pass a string or an array of text lines.
See [worked examples](../README.md#checking-derivatives-and-tangents).

- Start with `f(x)=...`, `g(t)=...`, `h(x)=...` or `d/dx(...)`. The shorthand `y=...`
  requires a subsequent `y'` or `dy/dx` to distinguish it from an algebra problem.
- Use `f(x)=...; f''(x)` through `f''''(x)` for higher orders. A first derivative alone
  keeps `complete` false for a higher-order task. Unicode primes are accepted.
- For a first partial derivative, list two to four variables in `f(x,y)=...; df/dy`.
  Use `df/dy` or `∂f/∂y`. Other declared variables remain constant. The checker handles
  multivariable polynomials and supported entire compositions such as `xy*e^(2z)`.
- Use `f(x)=...; f'(3)` for a slope. Use `tangent(3)` or `касательная(3)` after
  the separator for the tangent. Intermediate `f(3)`, `k`, and `b` values are checked.
  Finish with `y=...` or `y-9=...`. Point tasks require a first derivative.
- Name parts using `u=...` and `v=...`. Check them with `u'` and `v'`, apply rules
  like `f'=u'v+uv'`, then continue with `=...`. Every equality must hold.
  A rule containing unresolved derivatives can be valid with `complete: false`.
  A bad intermediate step keeps its original line number after a later correction.
- Domain statements such as `D(f)=[0;+inf)` and `D(f')=(0;+inf)` must match
  the corresponding domains. The formula must hold at every required point.
  The checker retains exclusions from the original function even after cancellation.
  It checks ordinary two-sided derivatives. Piecewise functions, arbitrary periodic
  domains and mixed partial derivatives are outside its current scope.
  Unresolved identities return `unsupported`. A domain error in the task itself
  is distinguished from an incorrect substitution in the student's work.

For **variable bases**, a domain line can precede the calculation in an equation
or inequality. For example, write `Domain: x>0 and x!=1` or `ОДЗ: x>0 и x!=1` for
`log_x(4)<=2`. The cases `0<x<1:` and `x>1:` each scope their indented steps.
`base-direction` reports the interval where the comparison went the wrong way.
For `x^x=x^2`, leaving out just the solution at base one gives `lost-base-one`.
See the [two cases in full](../README.md#when-the-base-depends-on-x).

For **radical inequalities**, an optional top-level line such as `Domain: x>=0 and x!=4`
or `ОДЗ: x>=0 и x!=4` is checked against the domain of the original problem. A match
(`stated-domain`) allows subsequent steps to use that restriction. A mismatch
(`wrong-domain`) reports `lost` and `added`. Each case header, such as `x<0:`, `x=0:`
or `x>0:`, limits its indented steps to that part of the domain. Cases can nest.
A missing part of the solution gives `missing-cases`. See the
[worked example](../README.md#when-division-can-change-the-order).

Squaring that loses solutions gives `incorrect` with code `unsafe-square`. Adding only
extra candidates gives `conditional` with code `squared` until a later check removes
exactly those candidates (`verified`). Under a stated domain, a line such as `x<1`
can be correct yet have `complete: false` if it relies on that domain. Write the full
intersection in the final answer. A proposed interval extending outside the original
domain can trigger `outside-domain`.

For a **parameter problem** use a first line such as `ax^2+2x+1=0; N=1`.
The suffix counts distinct real roots in `x`. It also accepts `N=0`, `N=2`, `N=3`, `N=4`, `N>=1`, `N=∞`,
`one root`, `2 roots`, `один корень` and `2 корня`. Use `N(y)=1` for another unknown.
Alternatively pass the same `want` as `solveWithParameter`, e.g.
`checkStep('ty^2+4y+1=0', 't=0 or t=4', {v:'y', param:'t', want:1})`.
The resulting `v` is the parameter being solved for. The first step's
`data.parameter` records the original `task`, `v`, `param` and `want`.

- Write `A=a, B=2, C=1` together or on separate lines. Each equality must hold throughout
  the current case. `D=B^2-4AC=4-4a` checks every equality. An incorrect computation gives
  `wrong-coefficient` or `wrong-discriminant`. Use `D=0` to select the double-root case.
- Indent work after headings such as `a=0:`, `A!=0:` or `D>0:`. At a single parameter
  value you can solve for the unknown line by line. A statement such as `N=1` inside a case
  must hold throughout that case. A failure gives `wrong-root-count`. An omitted case
  containing wanted values gives `missing-cases` with the remaining parameter set in `lost`.
- Finish with a single unindented parameter answer, for example `a=0 or a=1` or `a∈{0;1}`.
  The checks report `parameter-exception` when a change of degree affects the answer
  and `parameter-domain` for forbidden values. A final answer cannot clear an earlier error.
- Use one lowercase letter for the unknown and another for the parameter. For equations
  of degree at most two in the unknown, coefficient steps are available where the relevant
  parameter sets can be computed exactly.
- For **graph steps** isolate the parameter, as in `a=x^3-3x`, or define `f(x)=x^3-3x`.
  Use `f'(x)=3x^2-3` to give the derivative, then `f'(x)=0` to start finding its zeros.
  You can combine them as `f'(x)=3x^2-3=0`. A line of the form `f'(x)>0` asks where the
  derivative is positive. Each following condition in `x` must give the full set in that
  case, e.g. `x<-1 or x>1`. Weak inequalities are supported. A wrong sign set gives
  `wrong-derivative-set` with `lost` and `added` in the unknown.
- Write `f(-1)=(-1)^3-3(-1)=2`, `f'(1)=0`, `max(-1)=2` or `min(1)=-2`. The last two
  specify strict local extrema. A stationary point need not be an extremum. A corner
  can be one even though the derivative there is undefined. For absolute values use
  headings like `x<0:` and `x>0:` with indented formulas for the corresponding pieces.
  Parameter headings like `a=2:` still refer to the original equation. Use `N=2`
  inside such a case to check the number of intersections, including any fixed roots.
- For **square roots** the exact graph can have the form `a=h(x)+k sqrt(R(x))` with affine
  `h`, nonzero constant `k` and linear or quadratic `R`, all with rational coefficients.
  Here the radicand is independent of the parameter. Count its zeros as possible endpoints.
  The derivative is checked only where `R(x)>0`.
- For **two square roots** write `a=c+k sqrt(R(x))+m sqrt(T(x))`, with rational constants
  and distinct linear or quadratic radicands independent of the parameter. Exact sign
  analysis and exact comparison of the critical heights must succeed. Graph steps use
  the common domain. A horizontal segment gives infinitely many roots at its own height.
  Three distinct radicals and general nested radicals are outside this method.
- For `sqrt(x)+sqrt(4-x)=a; N=2`, write `0<=x<=4`, `a>=0`, `2sqrt(x(4-x))=a^2-4`,
  `a^2>=4` and `4x(4-x)=(a^2-4)^2` on separate lines. The two squares have separate
  sign checks. Either can be supplied later. The checker reports the earliest unresolved
  line and keeps track of each case separately. A missing restriction gives `squared`,
  a wrong cross term gives `wrong-first-square` and an incorrect polynomial gives
  `wrong-second-square`. Finish with `2<=a<2sqrt(2)`.
- For two terms of the same sign whose squared magnitudes are complementary affine
  functions, you can name each magnitude. In the example above, enter `u=sqrt(x)`,
  `v=sqrt(4-x)`, `u+v=a`, `u^2+v^2=4`, `2uv=a^2-4`. Here `S=a`, `P=(a^2-4)/2`
  and `D=8-a^2` refer to the two nonnegative values. After an explicit quadratic
  in `x`, the coefficients and discriminant refer to that quadratic instead.
- For a difference, the first sign can depend on the variable. In
  `sqrt(x)-sqrt(4-x)=a` the signs are `a(2x-4)>=0` and `4-a^2>=0` on `0<=x<=4`.
- In `sqrt(x+3)=x+a; N=2`, write `x>=-3` for the domain and `x+a>=0` for the sign.
  Squaring without the sign check gives `conditional` with code `squared`. Supply the
  condition on the same line with `and` or `и`, or on a separate line. A later sign
  check gives `verified`. A reversed or strict condition gives `wrong-radical-guard`.
  Inside `a=1:`, the candidates `x=-2 or x=1` from squaring can be followed by `x=1`.
  Checks are local to their case. A correct final parameter set alone cannot settle an
  outstanding sign check.
- For a linear radicand you can use `let t=sqrt(x+3)`, `t>=0`, `x=t^2-3`, `t=x+a`,
  `t^2-t+a-3=0`. A combined line such as `пусть t=sqrt(x+3)≥0` also works.
  The last quadratic defines the coefficients `A,B,C` and discriminant `D`. In the
  substitution variable, `S=-B/A` and `P=C/A` give the sum and product of the roots.
  A necessary condition such as `D>0` can be correct with `complete:false`.
  Finish with `3<=a<13/4`. Graph steps using `f(t)` are restricted to nonnegative `t`.
- For a **parameter under a square root**, the checker also accepts
  `sqrt(P(x)+a Q(x))=H(x)` with rational polynomials, where `Q` is nonzero. A nonzero
  rational factor multiplying the radical is allowed. The degrees of `P,Q` are at most
  16 and that of `H` is at most 8. Exact sign analysis of the necessary polynomials
  must succeed, including the derivative numerator after cancellation.
  In `sqrt(x+a)=x`, the line `x+a>=0` records the domain. The separate sign condition
  `x>=0` rules out extraneous solutions of `x+a=x^2`.
- In `sqrt(ax)=x; N=2`, record `x>=0`, `ax=x^2` and `x=0` before `a=x`.
  A division that drops a fixed root gives `lost-fixed-root` with the roots in `lost`.
  You can also use `x=0:` with an indented identity, then `x>0:` with `a=x`.
  A count inside the latter branch covers only the remaining roots.
- For constant `Q` and quadratic `H`, when `P` is affine in `H`, the substitution
  `t=H(x)` keeps the nonnegative part of its range. For example in
  `sqrt(a+x^2)=1-x^2`, write `t=1-x^2`, `0<=t<=1`, `x^2=1-t`, `a=t^2+t-1`.
  Inside a case such as `a=1:` the checker distinguishes `N(t)` from `N(x)`.
  The vertex gives one preimage, other admissible values give two.
  A bare `N` counts original roots. When you set `t=H(x)`, give its nonnegative
  range explicitly before or after squaring. When you set `t` equal to the square
  root itself, nonnegativity follows from that definition.
- Inside a case fixing the parameter you can indent a heading for each value of
  the substitution, e.g. `t=1:`. Indent the inverse substitution and roots again.
  An impossible value gives `wrong-substitution-case`. A wrong inverse solution
  gives `wrong-preimage` with `lost` and `added` in the original variable.
  Omitting a branch gives `missing-cases` with `lost` in the substitution variable.
- Graph grading requires an equation affine in the parameter after expansion or guarded squaring, with
  compatible domain restrictions. It handles rational functions and polynomial pieces
  from absolute values when all required cuts can be obtained exactly. In particular,
  sign analysis is limited to degree 16 and factors the engine can reduce to degree
  one or two. Unsupported graph methods, including transcendental functions, may still
  have a worked solution in `solveWithParameter`.

- Equations and inequalities are compared by their real solution sets. You can finish with `x=±2`,
  `x=-2; x=2`, `{-2; 2}`, `∅`, `R`, an interval or a union. After a relation a bare constant or list
  of constants is a set of candidate values. Separate equations on one line denote alternatives.
- For a trigonometric equation, give all the families of roots. For instance,
  `checkStep('sin(x)=1/2', 'x=(-1)^k*pi/6+pi*k, k∈ℤ')` accepts the same set as
  `x=pi/6+2pi*n or x=5pi/6+2pi*n`. The letters `k`, `n` and `m` can stand for an integer without
  a suffix. Declare other index letters explicitly, e.g. `j in Z`. A change of index, a reversed
  progression and splitting into even and odd terms are allowed. Use one integer index per family.
  Each side of an indexed equation must be affine in its own variable once the parity is fixed.
  An intermediate form like `2x=pi/3+pi*n` still needs to be solved for x. For a comparison
  between two families, start with an isolated variable, e.g. `checkStep('x=pi*k', 'x=-pi*n')`.
  A substitution can include a range such as `t=sin(x); -1<=t<=1`. The checker tests the range on
  the original roots and can report which family an incorrect restriction would remove.
- To select roots, put a single bounded interval on the **problem line**, for example
  `sin(x)=0; x∈[0;2pi)`. This interval applies to every periodic step. Finish with `0; pi` or
  `{0; pi}`. Writing `x=pi*k` is valid progress. Including `2pi` in the final list is an error.
  An endpoint can contain a rational number of radians, a rational multiple of π or a supported
  inverse angle. For example, `sin(x)=1/3; x∈(asin(1/3);pi]` has just the root `pi-asin(1/3)`.
- Use `asin`, `acos`, `atan` or `acot` for exact inverse angles. Long names such as `arcsin` also work.
  The principal ranges are [−π/2, π/2], [0, π], (−π/2, π/2) and (0, π), respectively.
  In addition to table values, the checker supports rational inputs and many real square roots
  with rational square. The period must be a rational multiple of π. An equivalent angle can be
  recognised through a complementary function, a sign change or the same right triangle.
  For example, `asin(3/5)`, `acos(4/5)` and `atan(3/4)` agree exactly.
- A fresh `α`, `β`, `γ`, `θ`, `φ`, `a` or `b` can name a supported angle such as `pi/4` or `asin(1/3)` inside a periodic
  derivation. The Greek name can also be typed as `alpha` or `beta`, etc. A name belongs to its
  current block. The definition alone leaves work to do. A name for a constant angle may remain
  in the final answer, unlike a substitution for a variable such as `t=sin(x)`.

  ```text
  cos(2x)=1/3
  α=arccos(1/3)
  2x=±α+2pi*k
  x=±α/2+pi*k
  ```
- For a sum of sine and cosine you can write `R=sqrt(3^2+4^2)=5` using uppercase R.
  The checker verifies every equality against the amplitude of the preceding expression.
  A definition such as `φ=atan(4/3)` names an angle. The checker verifies the coordinates
  when you state them and checks the shift when you use it. An incorrect equality in R
  gives `wrong-amplitude`. An incorrect coordinate gives `wrong-coordinate`.
  The same angle can appear on both sides of a later comparison.

  ```text
  2sin(3x)+cos(3x)>1
    R=sqrt(5)
    φ=atan(1/2)
    cos(φ)=2/R; sin(φ)=1/R

  R sin(3x+φ)>1
  sin(3x+φ)>sin(φ)
  x∈(0;(pi-2φ)/3)+2pi*k/3
  ```
- The periodic checker supports isolated sin, cos, tan and cot with exact table values including multiples
  of π/12, π/8 and π/10, known angles such as `cos(x)=cos(pi/7)` and some rational expressions in these functions. The polynomial route requires arguments
  of the form mθ + jπ/2 with integers m and j, |m| ≤ 16 and θ = ax + bπ for rational a and b.
  It removes poles, including those of cancelled factors. It requires all real roots to be accounted
  for on certified angle grids. A separate substitution in one function works for rational
  coefficients and integer powers through absolute exponent 12. The value chart handles
  polynomials up to degree 12, subject to coefficient limits. Every real root must be
  accounted for by linear or quadratic factors and every required inverse angle must be
  supported. For example, `27sin(x)^3>=1` works while `sin(x)^3>=1/3` remains unsupported.
  Some angle sums, such as `atan(1/2)+atan(1/3)`,
  can remain unproved. When exact cancellation and rational bounds cannot decide an ordering
  the checker returns `unsupported`. Limits include degree 48, 4096 terms expanded per
  common-period comparison and 400 candidates per interval selection. Sampled agreement cannot pass a step.
- For `|sin(x)|=cos(x)`, the line `sin(x)=cos(x); sin(x)=-cos(x); cos(x)>=0`
  applies the nonnegative sign condition to both alternatives. Omitting it gives extra
  solutions. The final answer is `x=±pi/4+2pi*k`. For an inequality you can write
  both cases explicitly, including the original exclusions.

  ```text
  |tan(x)|>=1
  tan(x)<=-1 or tan(x)>=1

  x∈[pi/4;pi/2)+pi*k ∪ (pi/2;3pi/4]+pi*k
  ```
- For trigonometric inequalities, `pi/6+2pi*k<=x<=5pi/6+2pi*k`,
  `x∈[pi/6+2pi*k;5pi/6+2pi*k]` and `x∈[pi/6;5pi/6]+2pi*k` describe the same set.
  The index must be an integer and both endpoints must move by the same amount. Append
  `, j∈ℤ` for an index other than k, n or m. Use `∪` for several pieces.
  A substitution such as `t=sin(x)` can lead to `t∈[-1;-1/2]∪[1/2;1]`. The checker takes the
  inverse image of each piece. You can also write the function directly, for example
  `sin(x)∈[-1;-1/2]∪[1/2;1]`. This step still needs a final set of angles.
  A common period can contain up to 1024 pieces per operand
  and at most 65536 pairs of pieces. A bounded problem such as `sin(x)>=0; x∈[0;2pi]` still
  requires the final selection `[0;pi]∪{2pi}` after a valid periodic intermediate result.
- After cancellation, append any necessary restrictions on the same line. For example,
  `3t-1>=0; 3t-1!=0` keeps the denominator zero out of the answer. A semicolon after
  leading equations restricts all their alternatives. For two sign cases, combine the
  conditions inside each branch with `and` or `и`, then join the branches with `or` or `или`.

  ```text
  (3sin(x)-1)/(2sin(x)+1)>=0
  t=sin(x); -1<=t<=1
    (3t-1)/(2t+1)>=0
    (3t>=1 and 2t+1>0) or (3t<=1 and 2t+1<0)
    t∈[-1;-1/2)∪[1/3;1]

  α=asin(1/3)
  x∈[α;pi-α]+2pi*k ∪ (7pi/6;11pi/6)+2pi*k
  ```
- For an identity the checker compares the original domains before testing equality.
  For example, `tan(x)cos(x)` and `sin(x); cos(x)!=0` agree. A missing restriction gives
  `domain-changed`. A wrong identity can return a counterexample in `check.witness`.
  Correct expression-only work has `complete: null` since there is no solution set to find.
- Expressions must agree in both value and domain. Append inequality restrictions after a semicolon, e.g.
  `x+1; x!=1`. Restrictions only apply to that line. Repeat them wherever still needed. On a relation
  restrictions narrow its solution set, e.g. `x+6=x^2; x>=0`.
- Squaring both sides can introduce extra candidates. The checker records a conditional step and tracks
  the required set through subsequent lines. Removing all extra candidates without losing any original
  solutions resolves the condition. Use the whole chain for this, since `checkStep` has no earlier context.
- Write cases with `or`, `или` or `∨`. Write simultaneous conditions with `and`, `и` or `∧`. Use spaces
  around the words. For one real variable, cases give a union and simultaneous
  conditions give an intersection. A semicolon between equations still denotes alternatives.
- For a quadratic in one real variable, show the signed coefficients on a line such as
  `a=1, b=-5, c=6`. These are the coefficients of the current left side minus the right side.
  Uppercase `A`, `B`, `C` work too. You can use `D`, `Δ`, `Delta` or `D/4`, and check chains such
  as `D=b^2-4ac=25-24=1>0`. Each comparison must hold. On a mismatch, `checks[i].feedback`
  can show the failing comparison and the values of both sides. For a proposed root with no
  fixed index order, it can show the nonzero value obtained by substitution. Use `S` and `P` or `x_1+x_2` and
  `x_1*x_2` to check Viète’s formulas. A shorthand cannot override a variable in the original task.
- Give the roots in either order, for example `x_1=(-b-sqrt(D))/(2a)=2` and `x₂=3` on separate
  lines, or `x_{1,2}=(5±sqrt(D))/2` on one line. An ordinary equation requires all distinct
  real roots. For a negative discriminant, write `∅` explicitly. An inequality can include
  the corresponding boundary equation, followed by its roots and the answer `[x_1;x_2]`.
  Finding zeros alone leaves interval selection open. After squaring, any outstanding check
  against the original equation still applies.
- When a numbered system equation becomes quadratic in one variable, use the same arithmetic
  and start a case such as `x=x_1:` for each value. For a substitution use `t_1`, `t_2` and
  headings such as `t=t_1:`. In each branch, the next quadratic has its own coefficients,
  discriminant and root labels. Finish in the original variables. Integer and rational values
  and supported nested square roots are compared exactly.
- After a relation in one real variable or a system with a nonempty finite set of real pairs, define a
  fresh Latin letter on its own line, e.g. `let t=x^2`, `пусть t=x^2` or `t=x^2`. A declaration is a
  `substitution` check. A result of `substitution-domain` identifies the values or pairs lost by the
  expression or a restriction on the same line, e.g. `t=x^2; t>0` when zero is a solution. In systems, two fresh names may share
  a line, as in `u=2^x>0 and v=2^y>0` or `u=log_2(x); v=log_2(y)`.
  Later definitions can refer to earlier ones. A definition inside an indented
  block is local to that block. A declaration ending in a colon scopes the name to its indented body.
- In a system with rational expressions, `Domain: x!=2` or `ОДЗ: x≠2` can record a denominator
  restriction. A correct declaration constrains intermediate systems after clearing denominators.
  The checker still reports an explicit answer containing a forbidden pair. It compares independent
  one-variable domains by intersection and excluded affine lines such as `x+y!=5` up to scaling.
- Given one pair of roots in both orders or one double root, an auxiliary quadratic in a fresh letter
  can be followed by `D=25-24=1>0`, `t=2 or t=3` or separate assignments to `t_1` and `t_2`.
  For the signed form the roots are `x` and `-y`. Each equality is checked, including intermediate
  arithmetic. A new quadratic resets the discriminant. The calculation does not complete the system
  until the original coordinates are given, e.g. `(t_1;t_2) or (t_2;t_1)`.
  Errors include `vieta-coefficients`, `vieta-discriminant`, `vieta-index`, `vieta-root` and `vieta-missing`.
  An indented branch for a unique negative-discriminant candidate of the original symmetric reduction
  may end with `∅`. The checker verifies the values and signs in the branch even though it contributes no pairs.
- For logarithmic systems with independent argument conditions and no extra restrictions,
  `Domain: x>1 and y>-2` (Russian `ОДЗ: x>1 и y>-2`) checks the full domain of the
  original equations. Each condition must describe a single axis. A missing condition,
  a non-strict endpoint or a narrower interval gives `wrong-domain`.
- Subsequent lines are checked in the original variables. After `t=x^2`, both `t=1 or t=4` and
  `t∈{1;4}` represent four real solutions. `t∈[1;4]` represents `[-2;-1]∪[1;2]`. Bare sets refer to
  the original variable. A temporary value with no real preimage contributes no solutions. The checker
  can flag this as `unreachable`. Equivalence concerns the original solutions, so it does not prove an
  identity for arbitrary independent values of the new letters. Give explicit answers in the original
  variables for `complete` to become true. Use `checkSolution` to keep definitions across steps.
- For example, after `sqrt(x)+sqrt(y)=5 and x+y=13`, enter `u=sqrt(x)` and `v=sqrt(y)` on separate
  lines, then `u+v=5 and u^2+v^2=13`. A heading such as `u=2:` can select pairs for a case.
  Up to eight names may be active. Expanded definitions are limited to 256 tree nodes and expanded
  expressions to 1024. Verification still requires a supported exact problem after substitution.
- A line beginning with `2)` replaces only part 2 of the previous line. Parts are numbered left to right
  from 1. All other parts stay in place. A line without a number replaces the full line. A numbered case
  is compared to its own previous solution set, so a sibling case cannot hide an error. A case may
  split into multiple answers, as in `1) x=-2 or x=2`. Those answers stay together in part 1. When
  squaring inside a numbered case, include any necessary sign guard on that line, e.g. `1) x+6=x^2; x>=0`.
- Leading spaces and tabs are optional for ordinary steps. Blank and whitespace-only lines can appear
  anywhere, including inside a block. A tab counts as four spaces. An equation ending in a colon opens
  a case. Indent its steps by any positive amount. A return to the same or a shallower level closes it.
  Put sibling headings at the same level. Cases can nest.
- In a system, `x=2:` selects the previous solution pairs with that coordinate. Under it, `y=5-2` and
  `y=3` both keep `x=2` in effect. The next sibling `x=3:` starts from the common parent. A polynomial
  condition like `x+y=sqrt(10):` can select several pairs from `x^2+y^2=6 and xy=2`. In a
  single-variable derivation, `2x-4=0:` can likewise introduce one branch of a factored equation.
  Every case must be valid on its own, and together they must cover the parent solutions. An incomplete
  group has `kind: 'conditional'` and a `missing-cases` check. An impossible coordinate gives `empty-case`.
- A number on its own line, e.g. `1)`, selects that part for all indented steps. For example, after
  `x+y=5 and x-y=1`, write `1)`, then indent `2x=6` and `x=3`. Start `2)` at the level of `1)`.
  The same numbering works for simultaneous inequalities and alternatives. A missing body after a number
  gives error code `indent`. The editor inserts two spaces after a heading. Use Tab or Shift+Tab to shift
  selected lines. Escape followed by Tab moves focus out of the editor.
- For several variables, start with simultaneous equations, e.g. `x+y=5 and x-y=1`.
  Leave `v` unset. `vars` gives the inferred variable names. A numbered edit may use the other equations
  as long as it preserves the common solution set. Thus `1) 2x=6` works here. Writing only `2x=6`
  would lose an independent equation. Row equivalence uses exact rational arithmetic.
- For a supported three-variable system, use a heading such as `x=1:` and indent the
  calculations for that case. A local `y+z=5 and yz=6` gives two equations numbered
  `1)` and `2)`. You can finish with `(2, 3) or (3, 2)`, or indent a separate calculation
  of `z` under each of `y=2:` and `y=3:`. Fixed coordinates carry through nested cases.
  Blank lines do not end a case. Dedent to start its sibling. The fields `lostPairs`
  and `addedPairs` can contain triples. A line like `x=±1 and y=±2 and z=±3` represents
  all eight combinations. Check whether the equations actually allow independent signs.
- For symmetric systems you can write `S=x+y+z=6`, `P=xy+xz+yz=11`, `Q=xyz=6` and
  `t^3-S*t^2+P*t-Q=0` on separate lines. The checker tests each equality, including
  arithmetic in chains, and compares the monic cubic after expansion. It accepts
  `t_1=1, t_2=2, t_3=3` and enforces root multiplicities. The auxiliary roots alone
  leave the work unfinished. Use e.g. `x=t_1:` and give every allowed order.
  For systems reducible by powers or products, intermediate steps such as
  `x^2=2*3/6=1` preserve the original equations. Give both roots as `x=±1`, `x=1 or x=-1`
  or indexed assignments. In a case like `x=-1:` the checker can use the fixed coordinate
  in a chain such as `y=2/x=2/(-1)=-2`. A `Domain:` or `ОДЗ:` line can record
  restrictions before clearing denominators.
- For two polynomial equations in two variables the checker compares finite sets of real pairs. After
  `x+y=5 and xy=6`, the edit `2) x=2 or x=3` keeps the first equation in force. An equivalent full line is
  `x+y=5 and (x=2 or x=3)`. Finish with `(x=2 and y=3) or (x=3 and y=2)`. In a line of complete cases
  `1)` now replaces the entire first case. Each case must preserve its own solutions.
- For a cubic with a single unknown, write `s` for the shift, `x=t+s`, then the reduced
  equation in `t`. Give `p` and `q` for the linear and constant terms after making it monic.
  `D` or `Δ` refers to the monic discriminant. `D_0` refers to the original polynomial as written.
  `R=-D/108` is Cardano's radicand. For `R>0`, use `t=u+v`, `u*v=-p/3` and `u^3+v^3=-q`.
  Either cube root can be assigned first. For `R<0`, write `h=sqrt(-p/3)`, `t=2h*cos(phi)`,
  `k=cos(3phi)=-q/(2h^3)`, `theta=acos(k)/3`. The angle is the principal one.
  For distinct roots use `t_1`, `t_2`, `t_3`, then `x_1`, `x_2`, `x_3` after adding the shift.
  Assigning every original root can finish the equation. In an inequality the interval
  answer is still required. In an auxiliary cubic in `t` use `r` for the shifted variable.
- In a symmetric system, `p_1` through `p_8` denote power sums of the cubic roots.
  In the square reduction, for example, `p_3=x^6+y^6+z^6`. A calculated equality such as
  `p_4=S*p_3-P*p_2+Q*p_1` is checked at the admissible values of the coefficients.
  It keeps the original system active. To distinguish the different coefficient
  candidates, use `Q=6 or Q=-174` or solve `Q^2+168Q-1044=0`, show `D=32400`,
  and write `Q_1=-174`, `Q_2=6`. Start a block with `Q=Q_1:` or `Q=-174:`.
  After you write a monic cubic in a case, `D` or `Δ` refers to that cubic.
  The checker accepts `D=-874796<0` and `∅` in the rejected case. The other case must
  still account for all six permutations. Choosing `p` itself as the cubic variable
  makes `p_1`, `p_2`, `p_3` root indices, so use `t` when you need both notations.
- For coupled products in `x,y,z`, the worked solution uses `u=xy`, `v=xz`, `w=yz`.
  You can show calculations such as `xy=(8+5-9)/2=2` and `x^2=u*v/w=1` on separate lines.
- After the variables have been established, `(2, 3) or (3, 2)` and `(2; 3) или (3; 2)` are equivalent
  shorthand. Copied answers such as `(2, 3), (3, 2)`, `(2; 3); (3; 2)` and `{(2, 3), (3, 2)}` also work.
  Use semicolons between coordinates with decimal commas. `x=±4 and y=±3` gives all four sign combinations.
  List pairs separately to link signs. A linear system also accepts a single tuple of any matching length.
  Coordinate order follows `vars`, shared with the system solver by default. The names `x, y, z, t, u, v, w`
  come first in that order, then the remaining names in natural sort order.
- A linear family can end with an affine tuple over the rationals and distinct single-letter parameters
  ranging over the reals, e.g. `(1-t-s, t, s), t, s ∈ R`. You can type `in R` for `∈ R`.
  The checker eliminates the parameters by exact
  row reduction and compares the entire solution space. A smaller dimension gives `missing-parameters`.
  Nonlinear maps and restricted parameter domains are outside this check.
- Direct elimination supports cubic projections and polynomials of degree at most four that split into linear or quadratic factors
  over the rationals, and biquadratics via the substitution `t=x^2`. A single projection can suffice
  when substitution leaves a linear or quadratic equation for each value. For example, after
  `x^2+y^2=1 and y=x^2`, use `1) y+y^2=1` or `1) x^4+x^2=1`. Each candidate is checked against
  both equations. An unsupported elimination or infinite nonlinear family gives `unsupported`.
- When direct elimination fails, the solver tries substitutions of the form `u=(x-h)^d` and
  `v=(y-k)^e` on one or both axes. The centers are rational and the powers can be 2, 4 or 8.
  An unshifted axis also permits powers 3, 5 and 7 when all its exponents are multiples of the power
  and the reduced values have exact rational roots. Degree three also admits certified real cube roots.
  The search accepts at most 256 syntax nodes, total degree 16 and 64 monomials per polynomial,
  with at most 16 pairs in the reduced system. These are search limits. The reduced equations
  must still admit an exact solution. Negative values of even powers are discarded, zero gives
  one coordinate and a positive value gives two. Every combination is checked in both equations.
- The sum and product reduction considers at most 256 nodes and 64 monomials per equation,
  total degree at most 12, exponent difference at most 8 and at most 16 reduced pairs.
  A single asymmetric equation of degree at most 4 may be multiplied by its reflection.
  A higher-degree projection after linear substitution can use rational factorization through
  degree 8. Every remaining factor needs an exact solution or proof of no real zeros.
  Failure to certify all cases gives `unsupported`.
- For `x^4+y^4=17 and xy=2`, the edit `2) x^2*y^2=4` introduces four pairs with `xy=-2`.
  Raising both sides of one polynomial equation to power 2, 4 or 8 with the companion unchanged
  gives a conditional `squared` when the only new pairs violate the original sign condition.
  Keep `xy>=0` or check the pairs to resolve the condition. An unfinished group of cases has
  code `missing-cases` and reports missing coordinates in `lostPairs` for finite systems.
- Exact coordinate comparison handles rational arithmetic, nested square roots and equivalent
  representations such as `sqrt(sqrt(2))`, `2^(1/4)`, `root(2;4)` and `∜2`. Multiple root signs are
  independent unless linked by an equation. With `x^2=2 and y^2=x`, only the positive value of `x`
  survives. Omitting either value of `y` gives `lost-pairs`. Negative real radicands, zero divisors and
  expressions beyond the exact comparison budget can produce `unsupported`. The solver does not
  handle general quartics by radicals in this system check.
- For an isolated square root `G=sqrt(F)`, the equivalent conditions are `G^2=F` and `G>=0`. For
  `G=abs(F)` use `G^2=F^2` and the same sign condition. Either side can contain the isolated function.
  A leading minus reverses the sign condition. Here `F` and `G` are polynomials and the squared system
  must admit the finite-pair check. The solver and checker also accept two such equations together.
- The checker can isolate terms in `A R + B S = C`, where each of `R` and `S` is a square root or
  absolute value with polynomial argument. Coefficients may depend on the variables. For `A R = U`
  the squared equation needs `A U >= 0` and the original root domains. The case `A=0` stays in the
  system. For example, dividing `x sqrt(y)=x` by `x` in the presence of `x+y=3` loses `(0,3)`.
  A product of two roots is supported as a single term. `sqrt(x)sqrt(y)` requires both `x>=0` and
  `y>=0`, including when `xy` is positive. Higher powers, nested variable radicals, variable denominators
  inside a root and systems beyond the exact elimination limits may return `unsupported`.
- In a full line of work append restrictions with `and` or `и`, for example
  `x^2+y^2=8 and y^2=x^2 and y>=0`. Numbered edits keep the other equations and restrictions in force.
  If squaring a single isolated function leaves its companion unchanged but adds candidates, the check
  has code `squared` and kind `conditional`. Removing some extra pairs gives `filtered`. Removing all
  of them gives `verified`. Every step must retain every original pair. Each indented case tracks its own
  pending check. Repeated squaring retains the original solutions until all candidates have been
  checked. A condition such as `1-sqrt(y)>=0` can be kept on a full line. Explicitly adding a wrong
  pair to an answer gives `extra-pairs`.
- Fractions with polynomial denominators and negative integer powers are supported if the cleared
  equations admit the same finite-pair check. Denominators containing other variable denominators are
  unsupported. Original nonzero conditions survive cancellation, including `x/x` and `0/x`. After
  `x+y=1 and y=0/x`, the edit `2) xy=0` adds the forbidden pair `(0, 1)`. Keep the restriction by writing
  `x+y=1 and xy=0 and x!=0`. The extra conditions in a full line of student work may be polynomial
  disequalities such as `x!=1` or inequalities with `<`, `<=`, `>` or `>=`. The solver itself takes exactly two equalities.
- The checker cannot assess an assigned method, a justification in prose or a numeric root search. Expression sampling only
  provides counterexamples. Agreement at a few sample points cannot earn a positive verdict.

`complete` is true for a correct derivation ending in an explicit answer such as a set, isolated variable,
or values for all variables in every case of a system. It is false for unfinished, incorrect or conditional work.
It is `null` when completion is undetermined, including standalone expressions, underdetermined linear
systems without an explicit parametric answer and invalid or unsupported input. `hint` is a localisable suggestion or `null`. A lone problem still
has code `input` because there is no transition to check, but it can already have a hint.

Each entry of `checks` describes one transition with `fromLine`, `line`, `kind`, a stable `code` and a
`feedback` message. Depending on the diagnosis it can include `lost` and `added` as IntervalSets, a
counterexample `witness` as a node, or zero-based `pos` and `len` within the affected line. The codes
`lost-pairs`, `extra-pairs` and `pairs-changed` carry `lostPairs` and `addedPairs`, arrays of objects
mapping variable names to exact AST nodes. The codes `lost-series`, `extra-series` and `changed-series`
carry `lostSeries` and `addedSeries`. Each entry is `{base, period}` with two rational `Q` values
in units of π, so an entry represents (base + period · n)π for integer n. An empty array indicates no change in that direction. After a syntax
error, the next transition is uncheckable. Later pairs are still compared. Each display step represents
one written line, with its number and verdict in `data`, the AST in `data.node` when parsed as an expression
or relation, and the applicable `data.domain` or `data.set` where available. Multi-part steps expose
`data.join` and `data.branches`. A numbered edit has `part` in both the check and the step data.
`data.header` and `data.depth` describe the block structure. `caseLine` identifies the enclosing case
on a check and in the display data. Sibling headings have the same `fromLine`. Syntax offsets include
the indentation on the original physical line.

The first incorrect, unreadable or unsupported step determines the overall failure and `firstIssueLine`.
Otherwise that field points to an outstanding conditional step or is `null`. A resolved squaring keeps its
local `conditional` record and the resolving transition has code `verified`.

| Overall `kind` | `ok` | `valid` | Meaning |
|---|---|---|---|
| `correct` | true | true | All written transitions pass |
| `incorrect` | true | false | A mathematical error was found |
| `conditional` | true | null | Extra candidates need checking or cases remain uncovered |
| `invalid` | false | null | Input is incomplete or cannot be parsed |
| `unsupported` | false | null | The engine cannot verify the change |

## calculus — derivatives, integrals, limits

The tests check 173 derivatives against central differences, differentiate 205 antiderivatives back
numerically, and cover 29 definite integrals, 153 limits, Taylor coefficients and the shape of every step.
Inputs are nodes or strings (parsed); results are display nodes (print them with `calcTex` from
`calculus/display.js`), answers carry `tex` (string or `{lang: tex}`), and the final step has `rule: 'answer'` and
`final: true`. Every result is checked numerically before it is returned; nothing unchecked is ever shown as
exact.

### calculus/derivative — derivatives

- **`derivative(f, v = 'x', {steps, simplify = true, partial})`** → `{ok, kind: 'derivative', answer, result, steps, verified, tex}`
  (`tex` = `f'(x) = …`). Rules: constant, variable, sum/difference, constant factor, n-ary product,
  quotient (and `c/v` → `−c·v′/v²`, `c/xᵏ` rewritten as `c·x⁻ᵏ`), power `xⁿ` for any rational or
  symbolic n, roots (`√`, `ⁿ√` as powers), `aᵘ`, `eᵘ`, `uᵛ` (logarithmic differentiation), ln, lg,
  logₐ (a variable base → change of base), sin … arcctg, sh/ch/th/cth and their inverses, sec/cosec,
  `|u|` (`u/|u|·u′`, u ≠ 0), sgn/floor/ceil (0 away from the jumps), other letters are constants.
  The chain rule names the inner function (`u = 3x + 1`). The step tree mirrors the expression as it
  was typed: every node shows `(…)' = rule form = assembled = clean`. `simplify: false` returns the
  assembled derivative. Relations/lists (`not-expr`) and `x!` are refused.
- **Clean form** (`niceForm(node, v, {fnFractions})`, also used for integrals and limits): canonical
  simplification plus candidates — expanded, one fraction (numerator expanded / common factor out /
  collected by functions / factored), rational function reduced by `Poly.gcd`, inner fractions
  combined (`arctg((1+x)/(1−x))′ = 1/(x²+1)`), polynomial factors absorbed into radicals
  (`(2−2x²)/√(1−x²) = 2√(1−x²)`), `x²/|x| = |x|`, the minus moved into a bracket, sin/cos → tg/ctg,
  logarithms of numbers merged (`½ln2 + ½ln3 − ½ln4 = ½ln(3/2)`); the shortest TeX wins and each
  candidate is checked at sample points. `prettyForm` is the display layer: `1 − x²` not `−x² + 1`,
  `x√x`, `∛(x²)`, `√((x²+1)³)`, `(x + 1)ln(x + 1)`, `ln|x|`, `(x+1)/2` in function arguments,
  `√3/3·arctg …`. `calcTex(node, lang)` / `calcTexBoth(node)` print through it with `toTex(…, {roots:
  true})`. The radical shapes and `\frac{\sqrt{3}}{3}\operatorname{arctg}` are now print.js's own (any
  canonical node prints them); prettyForm still builds them as nodes because its output also feeds the
  plain-text step lines (`toText`: `x*sqrt(x)`, `(2sqrt(3)/3)*arctg(x)`).
- `quickDerivative(node, v)` — canonical derivative without steps (fast; used for checks, L'Hôpital,
  Taylor). `ratFunctionOf(node, v)` → `{num: Poly, den: Poly}` reduced, or null.
- `partialDerivative(f, v)` (∂ notation), `derivativeN(f, v, n)` → `{result, list, steps, tex}`
  (`f'''(x)`, `f^{(4)}(x)`), `gradientOf(f, vars?)` → `{result: list, components, tex}`.
- `derivativeAt(f, v, a, opts?)` returns `{kind: 'derivative', result, at, derivative, steps, tex, …}`.
  The result is the slope and `derivative` is the symbolic formula. The point may be a number,
  expression string or node. For example, `derivativeAt('sin(x)', 'x', 'pi')` gives −1.
- `tangentLine(f, v, a, opts?)` returns `{kind: 'line', k, b, point, line, tex, steps, …}`.
  Both point solvers check the original function before substitution. A missing point can give
  `{ok: false, code: 'undefined'}`, a corner or endpoint `{ok: false, code: 'no-derivative'}`.

### calculus/integral — integrals

- **`integrate(f, v = 'x', {steps})`** → `{ok, kind: 'antiderivative', answer, result, method, steps, verified,
  tex}` (`tex` and `answer.text` end with `+ C`). The cascade on the canonical form, every step saying why it applies:
  constant → table (xⁿ, 1/x, aˣ, trig, 1/cos², sh/ch, 1/(1+x²), 1/√(1−x²), 1/√(x²±1), |x|, sec…) →
  linearity (constants out, sums split) → linear substitution `∫f(kx+b)dx = F(kx+b)/k` →
  `c·h′·hᵏ` (derivative of the denominator on top: `ln|h|`) → rational functions (division, factoring
  over Q, partial fractions by undetermined coefficients, linear and repeated linear factors,
  irreducible quadratics → ln + arctg with the square completed, `1/(x²−2)` over the reals,
  `(Bx+C)/(q)ᵏ` by the reduction formula) → cyclic parts `eᵃˣ·sin/cos bx` → trigonometric forms
  (odd power → t = cos/sin, even powers → double angle, non-positive even sum → t = tg, product to
  sum) → expand → u-substitution (candidates: function arguments, bases, exponents, denominators,
  roots; the ratio f/u′ must be a function of u, with back-substitution for u = a·xᵏ + b) →
  quadratics under a root (arcsin, «long logarithm», √(a²−x²), √(x²±a²)) → Pₙ(x)/√Q by undetermined
  coefficients (`∫Pₙ/√Q = Rₙ₋₁√Q + λ∫dx/√Q`) → t = ⁿ√(ax+b) → P(x)·eᵏˣ, P(x)·sin/cos kx of degree ≥ 3
  by parts n times (tabular) → by parts (LIATE: ln, inverse trig, then a polynomial next to eˣ,
  sin, cos, 1/cos²; repeated) → x = a·sin t / x = a·tg t for other functions of √(a² ∓ x²) (back
  through sin(k·arcsin u), …) → universal substitution t = tg(x/2).
  `method` names the method of the top step (`table`, `linear-substitution`, `substitution`,
  `parts`, `parts-cyclic`, `rational`, `trig-power`, `trig-substitution`, `trig-product`,
  `quadratic-root`, `radical-polynomial`, `trig-root-substitution`, `rationalizing`,
  `universal-substitution`, `linearity`, `constant`).
  Every candidate is verified: `F′ − f` expanded to exactly 0, or `F′ = f` at sample points of the
  domain; either way F must be defined where f is (`ln x` for `1/x` is rejected). The answer is
  tidied (`arctg(tg u) → u`, constant terms go to C, `ln|u|` only where u can be negative). Refusals: `ok: false` with a `reason` — a named
  non-elementary integral (`e^{±x²}` → erf, sin x/x → Si, cos x/x → Ci, eˣ/x → Ei, 1/ln x → li,
  sin x²/cos x² → Fresnel, xˣ) or «не удалось».
- **`integrateDefinite(f, v, a, b, {steps})`** (a, b: numbers, strings, nodes, `inf`, ±Infinity) →
  `{ok, kind: 'value' | 'approx' | 'diverges', answer, value: node | 'inf' | '-inf' | null, numeric, exact, approx,
  converges, improper, antiderivative, method, steps, tex}`. Newton–Leibniz with the interval split at points where f blows up (zeros of
  denominators and log arguments, poles of tg…) or where the antiderivative jumps (after t = tg(x/2));
  infinite and singular ends are one-sided limits of F (`limit`); an infinite limit → «расходится»
  (`∫₋₁¹ dx/x` and `∫₋₁¹ dx/x²` diverge). Exact values are cross-checked with `numIntegrate`.
  Otherwise a numeric value with `approx: true` and `≈` in `tex`; an improper integral is given
  numerically only if its partial integrals settle, else it is refused. Letters other than v → `unbound`.
- **`areaBetween(f, g, v, a?, b?, {steps})`** → `{value, numeric, exact, approx, points, pieces,
  steps, tex}`: ∫|f − g| split at the crossings (exact roots via Poly when possible); without bounds
  the outermost intersections are used.

### calculus/limit — limits and Taylor polynomials

- **`limit(f, v, a, {steps, side: 'both' | 'left' | 'right'})`**, a: node/number/string, `'inf'`,
  `'-inf'`, ±Infinity → `{ok, kind: 'value' | 'infinite' | 'dne' | 'approx', answer, value: node | 'inf' | '-inf' |
  'dne' | null, method, steps, table:
  [{x, fx, side}], verified, approx?, sides?: {left, right}, tex}`. Direct substitution when f is
  defined and continuous at a (0⁰, ln 0, poles of tg are not «defined»); otherwise limit arithmetic
  with ±∞ and a bounded factor (sin x/x → 0 at ∞), c/0 with the sign of the side, and for the
  indeterminate forms (steps name the form): 0/0 — factor and cancel (rational), equivalent
  infinitesimals (sin, tg, arcsin, arctg, sh, th ~ u; 1 − cos u ~ u²/2; eᵘ − 1 ~ u; aᵘ − 1 ~ u ln a;
  ln(1+u) ~ u; (1+u)ᵃ − 1 ~ au; only for factors of a product/quotient), conjugate (square and cube
  roots), L'Hôpital (≤ 5 rounds; a ratio of derivatives without a limit proves nothing and is not
  used); ∞/∞ — degree comparison, leading terms of algebraic expressions (x → −∞ handled by
  x = −t), divide by the dominant term, term-by-term; ∞ − ∞ — common denominator, conjugate,
  dominant term out; 0·∞ → a quotient; 1^∞ — second remarkable limit `e^{lim (u−1)·v}`; 0⁰, ∞⁰ —
  `e^{lim v ln u}`. |u| and sgn u at u = 0 are unfolded by side. A two-sided limit whose sides differ
  is computed side by side (`sides`) → `'dne'`. The table has 6 points per side (x = a ± 10⁻ᵏ or
  ±10ᵏ). On supported inputs, an exact local calculation takes precedence over
  the table. The method `local-expansion` shows the leading terms on the required
  sides when rounding or cancellation defeats the other methods. A point with no
  real approach from the requested side gives `no-approach`. Numerical fallback
  can return `value: null`, `approx: number` and `tex` with `≈`.
- **`taylorPolynomial(f, v, a, n ≤ 20, {steps})`** → `{poly (ascending powers of v − a), coeffs
  (exact nodes f⁽ᵏ⁾(a)/k!, limits at removable points: sin x/x), terms, polyCanonical, tex, steps}`.
  **`taylorRemainderBound(f, v, a, n, x)`** → `{bound, M, tex}` (Lagrange form, M sampled on [a, x]).

### Known limits of the calculus modules

- Integrals: no Euler substitutions, no x = a/cos t for √(x² − a²)·R(x), no partial fractions with
  factors irreducible over Q of degree ≥ 3 except positive even quartics. The latter use
  two positive quadratic factors for the even part and a squared variable for the odd part.
  There is no general decomposition with
  symbolic coefficients, no reduction for (Bx+C)/qᵏ when q has real irrational roots, no hyperbolic
  power reduction; sh/ch only through the table and parts; x·tg x, √(sin x) and the like are refused.
  Answers are valid on each interval of the domain (C may differ between intervals, e.g. after
  t = tg(x/2) or for ln|x|).
- The general derivative formulas for floor/ceil/sgn hold away from jumps. The point checker
  rejects these functions. It can compare one-sided derivatives at zeros of an absolute
  value for supported smooth compositions.
- Limits: equivalents are applied to factors only (never inside sums); sequences are handled as
  functions of a real variable (lim over n → ∞ of (1 + 1/n)ⁿ works; n!, (−1)ⁿ do not); oscillating
  functions without a factor tending to 0 give 'dne'; limits with parameters work symbolically but
  are not cross-checked numerically (`verified: false`).
- Definite integrals need numeric bounds and no other letters; numeric fallbacks are approximate.

## School solutions: values, extrema, algebra

### algebra/values.js — `evaluateSteps(input, {maxSteps = 40, lang})`

The value of a numeric expression the way a school solution goes (ЕГЭ task 7): one named rule per step,
«before = after» with the reason → `{value, approx, exact, steps}`. Rules: logs of one base added or
subtracted, change of base, `a^(log_a b) = b` (also for a power of the base), `log_a(a^k)`, powers brought to
one base or to primes, a power of a power, rational powers, roots (products, squares, factors out, denesting
√(a ± k√b)), the difference of squares both ways, the square of a sum, reduction formulas with the chain shown
(degrees stay degrees), co-functions, the double angle, lowering the power; arithmetic one layer at a time. A
step that would change the value is never taken; the value is always the engine's exact one.

### calculus/study

`studyFunction(f, v = 'x', {steps, lang})` returns `kind: 'study'` for a supported real
function in one variable. The result has the following fields.

- `domain`, `range`, `increasing`, `decreasing`, `constant`, `maxima`, `minima`,
  `holes`, `poles`, `slopeDomain`, `stationary` and `critical` are exact `IntervalSet` values.
  Critical points here include stationary points and domain points without
  a finite two-sided derivative. Strict local extrema exclude endpoints.
- `signs`, `derivativeSigns` and `secondSigns` have `negative`, `zero` and `positive` sets.
  `inflections` requires a change of concavity at a point with finite derivative.
  Optional charts and inflections are `null` if unavailable. The steps flag missing charts.
- `derivative` and `secondDerivative` are nodes when a single formula is available.
  For piecewise formulas see the steps. `asymptote` is the polynomial quotient for
  a rational function with a nonzero remainder and a quotient of degree at most one,
  or the single horizontal or oblique asymptote in an elementary study. Otherwise it is
  `null`. This field does not cover separate asymptotes of radical branches.
- `pieces` hold `region`, `image`, `slope` (−1, 0 or 1) and `flat`.
  `points` hold `at`, `value`, `image` and `extremum`. Each `rootCounts` entry
  assigns a count to a set of horizontal levels, including infinity on flat pieces.

- For a periodic study, `period` is a proven positive period T. It may be a multiple
  of the least period. `window` is the half-open interval [0,T). Every x-set,
  point, piece and intersection count refers to that window. The range is global.
  The rendered answer gives all integer translates. For example, for `sin(x)`
  the field `maxima` contains π/2, and the answer shows π/2 + 2πk.
- For nonperiodic studies using the elementary methods, `limits` lists
  `{at, side, value}` at branch boundaries, including endpoints where a
  finite derivative is missing.
  Each endpoint and height is a node or `'inf'` or `'-inf'`. The approach
  `side` is `'left'` or `'right'`. The array `horizontal` lists distinct finite
  limiting heights at infinity. It contains 0 and 1 for `1/(1+exp(-x))`.
  Optional `oblique` gives the distinct oblique lines as expression nodes.
  For `x-atan(x)` it contains x−π/2 and x+π/2. Optional `jumps` is an
  `IntervalSet` of excluded points with unequal finite one-sided limits.
  A common finite limit at an interior gap gives a point in `holes`.

Supported expressions include rational functions with rational coefficients,
polynomial absolute-value branches and certain sums of an affine expression and
a square root of a linear or quadratic polynomial, or two such roots with constant
coefficients. The exact chart method requires supported real factors and comparable
endpoint values. It can refuse even a low-degree polynomial. There is no numeric
fallback for grading. The demo samples only the optional drawing.

Further supported forms include rational functions of an exponential or a
logarithm of an affine argument, some products such as `x*exp(-x)` and
`ln(x)/x`, logarithms of positive rational expressions and selected polynomial
combinations of sin and cos at affine angles. Tangent and cotangent require
certified poles. The period method requires commensurate frequencies and
an exact sign chart for the derivative. Mixed expressions like `ln(x)+sin(x)`
and nonlinear angles like `sin(x^2)` are outside these methods.

The mixed methods cover selected sums of a polynomial and a multiple of
`asin(R)`, `acos(R)`, `atan(R)`, `acot(R)`, `ln(R)` or `ln(abs(R))` for rational R,
and an affine function plus a scaled exponential of an affine argument.
They preserve exclusions in R. A fourth-order contact with the end of the
arccosine domain can give a differentiable minimum, as in `acos(1-2x^4)`.
Other contacts can require a separate proof. The supported compositions include
`atan(ln(x))`, `atan(exp(x))` and selected positive variable powers whose logarithm
admits a study, including `x^x`, `x^ln(x)` and `x^(1/x)`. The method can decline
a chart or an entire study when sign or endpoint comparisons are inconclusive.

### calculus/extrema.js

- `extremeOnSegment(f, v, a, b, {kind})` → `{kind, value, at, max, min, candidates, steps, tex}` — the greatest
  or least value on [a; b]: the derivative, critical points (corners of |u| too), the table of values.
- `extremePoints(f, v)` → `{max, min, critical, steps, derivative}` — points of extremum by the sign of f′.
  Without a search window, supported studies use exact adjacent signs and expose the full `criticalSet`, including flat intervals.
  Other inputs retain the earlier search methods. Supported segment studies check exclusions before simplification.
- `exactGuess(x)` — a float back to p/q, pπ/q, √n/q, e^(p/q), ln n/d when it is one.

### algebra/transform.js — polynomials in one variable

- `factorSteps(input)` → `{result, steps, factors, constant}`: the common factor, the difference of squares
  (x⁴ − 16 too), the sum/difference of cubes, a perfect square, a quadratic through its roots (a fractional
  root goes into its bracket: 2x − 1), a rational root divided out (Horner). Checked by multiplying back.
- `expandSteps(input)` → `{result, steps}`: the square/cube of a sum, the difference of squares, distribution,
  then like terms.
- `simplifySteps(input)` → `{result, steps, restrictions}`: a fraction of polynomials factored and reduced,
  with the excluded values and integer coefficients on both floors; a polynomial is expanded.

## Equations beyond one unknown

### problems/parameter.js — `solveWithParameter(input, {param = 'a', v = 'x', want})`

`want` accepts `'two-roots'`, `'one-root'`, `'no-roots'`, `'has-roots'`, `'infinite-roots'` or
a number. Pass a string or `{task, param, want}`. Successful results have
`{ok, kind: 'set', set: IntervalSet, method, rootCounts, steps, answer, text}`.
`rootCounts` contains `{set: IntervalSet, count: number}` for each nonempty class.
An identity has `count === Infinity`. Undefined parameter values are outside all classes
in the linear and quadratic methods. The discriminant applies only where the leading
coefficient is nonzero. For other supported equations linear in the parameter,
the graphical method counts intersections with the graph of `a = f(x)`.
For a parameter outside a square root, `parameter-radical` gives `data.radicand` and `data.domain`.
An empty domain ends the analysis. Otherwise `parameter-square` gives `data.squared`
and the expression `data.rhs` that must be nonnegative. A linear radicand adds a
substitution and, for a quadratic in the new variable, Vieta's formulas in substeps.
For two square roots, `parameter-two-domain` gives the two radicands in `data.left`
and `data.right` and their common domain in `data.domain`. The `parameter-two-squares`
step supplies the equations `data.once` and `data.twice` and the two expressions
`data.sign1` and `data.sign2` that must be nonnegative. A finite height at an
unbounded end is recorded in `parameter-two-limit`.
For a parameter inside a square root, `parameter-guard` records `data.guard`, the set
where the isolated right side is nonnegative. When the coefficient of the parameter
vanishes, `parameter-before-division` separates its zeros (`data.skip`) into
`data.fixed` and `data.excluded`. The `parameter-quadratic-change` substep gives
`data.pair.range`, `data.pair.vertex` and the inverse relation `data.pair.back`.
The exact graph method gives `parameter-function`, plus `parameter-derivative` and
`parameter-images` when the domain contains intervals. `parameter-heights` lists the dividing points, when present. Each image substep has
`data.region`, `data.image`, `data.slope` (−1, 0 or 1) and `data.flat`. Roots shared by all
levels are counted separately. Other graphs can use a fallback that samples monotonicity
and computes limits. The step checker never grades work using this fallback.

### calculus/ode.js — `solveOde("y' + y = x; y(0) = 1")`

→ `{ok, kind: 'solution' | 'general', answer, expr, general, type, steps, tex, text}`. First order:
y′ = f(x), separable, linear (integrating factor), homogeneous (y = ux). Second order a·y″ + b·y′ + c·y = f with
constant coefficients: the characteristic equation; f = P(x)e^(αx)cos/sin βx by undetermined coefficients
(resonance adds xˢ), anything else by variation of parameters. Initial conditions after «;» fix the constants;
every particular answer is substituted back.

### calculus/series.js — `sumSeries("sum(1/(k(k + 1)), k, 1, inf)")`

→ `{ok, kind: 'value' | 'diverges' | 'approx', answer, value, approx, type, steps, text}`. Finite:
arithmetic progressions, power sums (Faulhaber to k³), geometric, term by term. Infinite: geometric,
arithmetico-geometric (P(k)qᵏ, deg ≤ 2), telescoping (partial fractions, S_n shown), a table of classic sums
up to a factor and the start; divergence by the necessary condition, the harmonic comparison, p ≤ 1. A numeric
estimate only with a convergence argument (Leibniz, or |t| ≤ c/kᵖ with p > 1).

### More in solve

- `domainSet(input, v)` — the domain of a function as an IntervalSet (null when it cannot be found exactly).
- Inequalities also go through: a sum of logs with one base as one log, a polynomial in one log (t = log f),
  and the generalised method of intervals as the last resort (zeros from `solveEquation`, the sign checked at
  five points per interval; any disagreement refuses).
- Equations: a fraction with a non-polynomial denominator is zero when its numerator is.

## generate/tasks.js — task generators

- `generateTask('quadratic-system', {level, seed})` builds equations from known pairs. Level 1 varies
  the signs independently, level 2 links them by a product, and level 3 intersects two translated circles.
  Each task has `op: 'system'` and an array of coordinate pairs in `answer.solutions`.
- `generateTask('nested-system', {level, seed})` starts with fourth roots at level 1, then intersects
  a parabola with a circle at two points (level 2) or four points (level 3).
- `generateTask('radical-system', {level, seed})` uses an absolute value at level 1, a circle and a
  square root at level 2, and two square roots at level 3.
- `generateTask('combined-root-system', {level, seed})` asks students to isolate a square root, eliminate
  a repeated root or find both possible orders of two coordinates from a sum of square roots.
- `vieta-cube-system`, `vieta-odd-system` and `vieta-sign-system` practise power sums,
  products and discriminants. `vieta-domain-system` adds denominator conditions.
  `vieta-cases-system` gives six or eight pairs with three or four values at one coordinate.
  `vieta-independent-system` uses odd powers, sometimes with an even power on the other axis.
- `coord-exp-system` and `coord-scale-system` cover sums of exponentials, shifted exponents,
  common bases and positivity. `coord-log-system` and `coord-log-square-system` cover
  shifted arguments, negative logarithms, squares and changes of base. `coord-mixed-system`
  combines the two inverse maps. Each family has three levels.
- `generateTask('absolute-system', {level, seed})` starts with a shifted absolute value, then uses two
  absolute values giving four sign choices, then a circle with eight intersections.
- `cubic-cardano-eq`, `cubic-angle-eq`, `cubic-ineq`, `cubic-system` and `triple-cubic-system`
  cover one and three real roots, sign charts, line intersections and all six orders of three roots.
- `quad-work-eq`, `quad-surd-eq` and `quad-work-ineq` provide practice with discriminants, roots with
  radicals and interval selection. `quad-reciprocal-eq` and `quad-reciprocal-ineq` use fourth-degree
  polynomials with the substitution `t=x+k/x`. `quad-inverse-ineq` includes the pole at zero.
  All six support `generateTask(kind, {level, seed})` with levels 1 through 3.
- `generateTask('shifted-power-eq', {level, seed})` covers biquadratics, shifted squares with one
  inadmissible value and four roots with nested radicals. `generateTask('function-substitution-eq', {level, seed})`
  covers quadratics in a square root, an exponential and a logarithm.
- `generateTask('trig-series-eq', {level, seed})` gives a sine or cosine equation at level 1,
  a double-angle equation at level 2 and three equally spaced angles at level 3.
  Each `answer.families` entry contains two strings for the offset and period in radians.
  The construction allows overlapping families. Use `trig-eq-interval` for a finite selection.
- `generateTask('trig-ineq', {level, seed})` gives sine or cosine at level 1, tangent or cotangent at
  level 2 and squared sine or cosine on a closed interval at level 3. The first two levels return
  `answer.base` and `answer.period` as strings. The third gives `interval: [lo, hi]` and `answer.set`.
- `inverse-trig-eq` and `inverse-trig-ineq` practise non-table sine or cosine values at level 1,
  tangent or cotangent at level 2 and squared sine or cosine on [0, π] at level 3.
  Equations have `answer.families` or `answer.roots`. Inequalities have `answer.base` and
  `answer.period` or a bounded `answer.set`. Each answer key uses exact angles in radians.
- `fraction-trig-ineq` practises two levels of sine or cosine at level 1 and tangent or
  cotangent with an excluded pole at level 2. Both use `answer.base` and `answer.period`.
  Level 3 mixes sine and cosine on [0, 2π] and returns `answer.set`.
- `phase-trig-eq` and `phase-trig-ineq` use a sum of sine and cosine. Level 1 compares
  it with zero. Level 2 uses a multiple of x and a crossing at x = 0. Level 3 uses
  signed coefficients from a Pythagorean triple and a closed interval [0, 2π].
  The first two levels return `answer.families` for equations or `answer.base` and
  `answer.period` for inequalities. Level 3 returns `answer.roots` or `answer.set`.
- `abs-trig-eq` and `abs-trig-ineq` use absolute sine or cosine at level 1, tangent or
  cotangent with poles at level 2, and two absolute values on [0, 2π] at level 3.
  The answer fields follow the same convention as the auxiliary-angle tasks above.
- `power-system` uses sums and differences of fourth powers at level 1, independent signs at
  level 2 and sums of fourth and eighth powers at level 3. `shifted-power-system` moves the
  centers on both axes and links the signs by a product at levels 1 and 3. Both return
  `answer.solutions` as an array of coordinate pairs.
- `param-leading` uses a linear exception, a punctured interval and an identity at levels 1–3.
  `param-threshold` covers no roots, linear equations and the endpoints where two roots coincide.
  Both supply `param`, `want` and `answer.set`.
- `param-cubic`, `param-quartic` and `param-pole` use shifted graphs. Their answer keys
  come from the known turning heights. `want` can be the number `3` or `4`.
- `param-sqrt-line`, `param-sqrt-arc` and `param-sqrt-gap` each have three levels.
  They cover a nonnegative substitution, the upper semicircle, separated branches
  and a finite limit that the graph never reaches.
- `param-sqrt-inside`, `param-sqrt-factor` and `param-sqrt-quartic` put the parameter
  under a square root. Their nine levels include tangencies, a root shared by all
  parameter values, poles, bounded substitutions and four distinct real roots.
- `param-pair-sum`, `param-pair-difference` and `param-pair-ray` use two affine
  radicands. Their nine levels include quarter circles, asymmetric endpoints,
  a reflected graph, a finite limit and a minimum on a half-line.
- `root-ineq-sign`, `root-ineq-pair`, `root-ineq-product`, `root-ineq-fraction` and
  `root-ineq-nested` each provide three levels of radical inequalities. They cover
  sign changes, two roots, variable factors, poles and nested domains.
- `base-log`, `base-compare`, `base-inverse`, `base-power`, `base-exponent`
  and `base-surd` provide three levels each of logarithmic or exponential
  inequalities. `base-equation` covers equality of powers and logarithmic substitutions.
- `diff-product`, `diff-quotient`, `diff-chain`, `diff-higher`, `diff-partial`,
  `diff-slope` and `diff-tangent` extend `derivative`. Each uses `op: 'diff'` and
  `answer.expr`. Optional `order`, `v`, `kind` and `at` specify the goal.
- `int-sub`, `int-parts`, `int-rational`, `int-trig`, `int-bounds` and `int-improper`
  extend `antiderivative` and `definite-integral`. The tasks use `op: 'integrate'` with
  `answer.expr` (a single primitive) or `op: 'integral'` with `bounds` and `answer.value`.
- `lim-cancel`, `lim-root`, `lim-infinity`, `lim-equiv`, `lim-power`, `lim-hopital`,
  `lim-sides`, `lim-squeeze`, `lim-growth` and `lim-series` extend `limit`. Each uses
  `op: 'limit'`, `at`, an optional `side` and `answer.value`.
- `TASK_KINDS` includes 145 families of tasks covering linear/quadratic/exponential/logarithmic/radical/rational/abs equations, linear inequalities,
  trigonometric equations with integer-indexed answers or roots on a segment, quadratic/rational/log/exp inequalities, values (logs,
  powers, trigonometry), extrema, definite integrals, antiderivatives, linear systems, sum and product systems, pairs of quadratics, nested square roots, systems with roots or absolute values, exponential and logarithmic systems,
  fourteen families of three-variable systems (Viète, Newton sums, powers, products, spheres, plane sections,
  denominator restrictions, higher power sums, polynomial identities, coupled products, mixed symmetric equations,
  coefficient signs, symmetric squares and three irrational cubic roots), factoring,
  reducing fractions, ODEs, geometric series, parameters, limits, derivatives and fifteen families of function studies.
  These include `study-inverse`, `study-contact`, `study-log-line`, `study-exp-line`
  and `study-variable-power`.
- `generateTask(kind, {seed, level})` → `{family, level, seed, op, task, prompt (a message), answer, …}` — built
  backwards from the answer (roots → equation), never through the solver; the same seed gives the same task.
  Level 1: small integers; 2: wider ranges and the usual traps; 3: fractions.
- `generateSet(kind, {count, seed, level})` — a reproducible batch without duplicates.

## api — the contract, solver by solver

| Solver | `kind` when ok | `answer` |
|---|---|---|
| `solveEquation`, `solveTrig` | `roots`, `none`, `all`, `set` | the roots (families for trigonometry) |
| `solveInequality` | `set`, `periodic` | an interval set or a base set with its period |
| `solveLinearSystem` | `unique`, `none`, `infinite` | `(x; y) = (…)` or the general solution |
| `solveSystem2` | `solutions`, `none` | the pairs |
| `solveSystem3` | `solutions`, `none` | the triples |
| `checkStep`, `checkSolution` | `correct`, `incorrect`, `conditional` | verdict, `valid`, `complete`, `hint`, `checks`, `firstIssueLine` |
| `checkRoot` | `root`, `not-root` | the substitution; `isRoot`, `why` |
| `solveWithParameter` | `set` | the values of the parameter |
| `derivative`, `partialDerivative`, `derivativeN` | `derivative` | f′ |
| `gradientOf` | `gradient` | the components |
| `tangentLine` | `line` | y = kx + b |
| `integrate` | `antiderivative` | F + C |
| `integrateDefinite`, `areaBetween` | `value`, `approx`, `diverges` | the number |
| `limit` | `value`, `infinite`, `dne`, `approx` | the limit |
| `taylorPolynomial` | `polynomial` | the polynomial |
| `extremeOnSegment` | `value` (the kind asked for is in `extremum`) | the value |
| `studyFunction` | `study` | domain, variation, strict extrema and range |
| `extremePoints` | `points` | x_max, x_min |
| `solveOde` | `solution`, `general` | y = … |
| `sumSeries` | `value`, `diverges`, `approx` | the sum |
| `evaluateSteps` | `value` | the value |
| `factorSteps`, `expandSteps`, `simplifySteps` | `expression` | the result |

A failure of any of them is `{ok: false, kind: 'invalid' | 'unsupported', reason, steps}`: the steps show how far
the solver got and are often empty; an input error adds `pos`, `len` and `code`.
