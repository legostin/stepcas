# stepcas

A computer algebra system that shows its work. Exact answers with school-style step-by-step solutions in
Russian and English, in plain JavaScript with no dependencies. Runs in the browser and in Node.

**[Try it in the browser](https://legostin.github.io/stepcas/)** with 17 modes and 1586 examples. Solve a task
or open **Check steps** to check your own derivation line by line.

```js
import { solveEquation, localize } from 'stepcas';

const r = localize(solveEquation('x^2 - 5x + 6 = 0'), 'en');
r.answer.text;                    // "2, 3"
r.steps.map((s) => s.title);      // "A quadratic equation: read off the coefficients", "Compute the discriminant",
                                  // "$D > 0$: two roots", "Compute each root", "Check with Vieta’s formulas",
                                  // "Check by substitution", "Answer"
r.steps[1].tex;                   // "D = b^2 - 4ac = (-5)^{2} - 4 \cdot 1 \cdot 6 = 25 - 24 = 1"
```

It is the maths engine behind the course «Математика — царица наук» and the canvas calculator on
[legost.in](https://legost.in/utilities/math). Use it to build solvers, homework checkers, trainers and
generated tests that explain the answer as a teacher would on the board.

- [Install](#install)
- [Quick start](#quick-start)
- [Checking student work](#checking-student-work)
- [Showing the solution](#showing-the-solution)
- [Languages](#languages)
- [What it can solve](#what-it-can-solve)
- [Calculators](#calculators)
- [Building blocks](#building-blocks)
- [Task generators](#task-generators)
- [What you can type](#what-you-can-type)
- [The bench](#the-bench)
- [How it compares](#how-it-compares)
- [Development](#development)

## Install

The package is not on npm yet. Install it from GitHub:

```sh
npm install github:legostin/stepcas
```

It is a set of ES modules (Node ≥ 20, any modern browser), with TypeScript types built on install.

In a page without a bundler, import it straight from a CDN:

```html
<script type="module">
  import { integrate, localize } from 'https://cdn.jsdelivr.net/gh/legostin/stepcas@main/src/index.js';
  console.log(localize(integrate('x cos x'), 'en').answer.text); // "x*sin(x) + cos(x) + C"
</script>
```

## Quick start

Every solver takes the task as text and returns a result of the same shape:

```js
import { solveInequality, localize } from 'stepcas';

const r = solveInequality('(x - 1)(x + 3)/(x - 5) >= 0');
r.ok;     // true
r.kind;   // "set": what sort of answer this is
r.type;   // "rational": which method solved it
r.set;    // IntervalSet, the answer as an object
r.answer; // {tex, text}: the answer to show and the answer as plain text
r.steps;  // the solution

localize(r, 'en').answer.text; // "[-3, 1] ∪ (5, +∞)"
localize(r, 'en').answer.tex;  // "x \in [-3,\ 1] \cup (5,\ +\infty)"
localize(r, 'ru').answer.tex;  // "x \in [-3;\,1] \cup (5;\,+\infty)"
```

Texts in a result are messages in every language at once. `localize(r, lang)` turns the whole result into
plain strings in one language. That is the easiest way to read it.

**When there is no answer**, `ok` is `false`. A solver never throws on what a person types:

```js
const bad = localize(solveEquation('2x + = 3'), 'en');
// {ok: false, kind: 'invalid', reason: 'An expression is missing before "="', pos: 5, len: 1, code: 'syntax', …}
```

`kind` is `'invalid'` when the input does not parse (`pos` and `len` point at the mistake, so you can underline
it) and `'unsupported'` when the engine cannot solve the task. The engine prefers refusing to guessing. When an
answer is only numeric, it says so: the answer text starts with `≈`.

Steps are on by default. Pass `{steps: false}` in the options when you only need the answer.

## Checking student work

Give the problem first, then one line per step. Different solution paths are welcome. The checker compares
adjacent lines and reports the first problem even when the final answer is right.

```js
import { checkStep, checkSolution, localize } from 'stepcas';

const r = localize(checkSolution(['x(x-2)=0', 'x-2=0', 'x=2']), 'en');
r.valid;                      // false
r.firstIssueLine;             // 2
r.checks[0].code;             // 'division-by-zero'
r.checks[0].feedback;         // 'You lost the root $x = 0$. The divisor is zero there. Keep both cases on the same line, separated by “or”.'
r.checks[1].kind;             // 'correct' for this transition alone

checkStep('-2x > 4', 'x < -2').valid;                    // true
checkStep('(x^2-1)/(x-1)', 'x+1').valid;                 // false, missing restriction
checkStep('(x^2-1)/(x-1)', 'x+1; x!=1').valid;           // true
checkStep('sqrt(x+6)=x', 'x+6=x^2').kind;                // 'conditional'
checkSolution('sqrt(x+6)=x\nx+6=x^2\nx=3').valid;       // true after dropping the extra root
```

Use `valid` to grade the transitions. A `null` means a check is pending, a line cannot be read or the engine
cannot verify it. A correct sequence can still be unfinished. `complete` recognises an explicit answer and
`hint` can suggest the next move. The [practice view](https://legostin.github.io/stepcas/#m=check) lets a
student choose from 376 topics. For example, practise [intersecting two circles](https://legostin.github.io/stepcas/#m=check&topic=quadratic-system-3&q=x%5E2%2By%5E2%3D25%20and%20%28x-6%29%5E2%2By%5E2%3D25%0A).
Choose **New problem** for another task on that topic. **Hint** suggests one move.
**Show worked solution** solves just the original problem and leaves the student's draft in place.
From a supported equation, inequality, system, derivative, integral, limit or function study, **Try this problem in Check steps** opens a fresh attempt
in a separate tab.

Open **Examples** to search the library in English or Russian. Try `Eight intersections`,
`Восемь точек` or `|x|+|y|=7`. A search covers all sections, with the current section first.
In **Check steps**, select **Correct**, **Mistakes** or **Check candidates** to search just that
type of student work. Searching and filtering leave the draft untouched. Selecting an example loads it
into the corresponding editor.

Try [three sines in English](https://legostin.github.io/stepcas/#m=check&lang=en&topic=trig-series-eq-3&q=sin%283x%29%2Bsin%282x%29%2Bsin%28x%29%3D0%0Asin%282x%29%282cos%28x%29%2B1%29%3D0%0Asin%282x%29%3D0%20or%20cos%28x%29%3D-1%2F2%0A%0A1%29%20x%3Dpi%2Ak%2F2%0A2%29%20x%3D%C2%B12pi%2F3%2B2pi%2Ak)
or [двойной угол с разбором по случаям](https://legostin.github.io/stepcas/#m=check&lang=ru&topic=trig-series-eq-2&q=sin%282x%29%3Dcos%28x%29%0A2sin%28x%29cos%28x%29%3Dcos%28x%29%0Acos%28x%29%282sin%28x%29-1%29%3D0%0A%0Acos%28x%29%3D0%3A%0A%20%20x%3Dpi%2F2%2Bpi%2An%0A%0Asin%28x%29%3D1%2F2%3A%0A%20%20x%3D%28-1%29%5En%2Api%2F6%2Bpi%2An).
Separate the cases with `or` or put each case under its own heading. A single integer index
can represent two alternating families.

```text
sin(2x)=cos(x)
2sin(x)cos(x)=cos(x)
cos(x)(2sin(x)-1)=0

cos(x)=0:
  x=pi/2+pi*n

sin(x)=1/2:
  x=(-1)^n*pi/6+pi*n
```

For a [bounded problem](https://legostin.github.io/stepcas/#m=check&lang=en&topic=trig-eq-interval&q=sin%28x%29%3D1%2F2%3B%20x%E2%88%88%5B0%3B2pi%5D%0Ax%3D%28-1%29%5En%2Api%2F6%2Bpi%2An%0A%7Bpi%2F6%3B5pi%2F6%7D),
write the interval on the first line. An integer-indexed answer is an intermediate step.
Finish with the roots inside the interval. Try [including an excluded endpoint](https://legostin.github.io/stepcas/#m=check&lang=ru&topic=trig-eq-interval&q=sin%28x%29%3D0%3B%20x%E2%88%88%5B0%3B2pi%29%0Ax%3Dpi%2Ak%0A0%3Bpi%3B2pi) to see which step fails.

```text
sin(x)=0; x∈[0;2pi)
x=pi*k
0; pi
```

The checker compares whole families over a common period. It can name a missing family even
if the proposed answer contains infinitely many valid roots. For an angle outside the usual
table, keep the inverse function exact. You can name it once and use the name in the final answer.

```text
3sin(x)>1
sin(x)>1/3

α=arcsin(1/3)
  α+2pi*k<x<pi-α+2pi*k

x∈(α;pi-α)+2pi*k
```

Try [неравенство с арксинусом](https://legostin.github.io/stepcas/#m=check&lang=ru&topic=inverse-trig-ineq-1&q=3sin%28x%29%3E1%0Asin%28x%29%3E1%2F3%0A%0A%CE%B1%3Darcsin%281%2F3%29%0A%20%20%CE%B1%2B2pi%2Ak%3Cx%3Cpi-%CE%B1%2B2pi%2Ak%0A%0Ax%E2%88%88%28%CE%B1%3Bpi-%CE%B1%29%2B2pi%2Ak),
[две границы решения](https://legostin.github.io/stepcas/#m=check&lang=ru&topic=inverse-trig-ineq-1&q=1%2F3%3C%3Dsin%28x%29%3C2%2F3%0A%0A%CE%B1%3Darcsin%281%2F3%29%0A%CE%B2%3Darcsin%282%2F3%29%0A%0Ax%E2%88%88%5B%CE%B1%3B%CE%B2%29%2B2pi%2Ak%20%E2%88%AA%20%28pi-%CE%B2%3Bpi-%CE%B1%5D%2B2pi%2Ak) or
[an equation with arccosine](https://legostin.github.io/stepcas/#m=check&lang=en&topic=inverse-trig-eq-1&q=cos%282x%29%3D1%2F3%0A%CE%B1%3Darccos%281%2F3%29%0A2x%3D%C2%B1%CE%B1%2B2pi%2Ak%0Ax%3D%C2%B1%CE%B1%2F2%2Bpi%2Ak).
Even `0.33983690945412194` changes the exact endpoint in the first problem.
See the [supported angles and limits](docs/API.md#checking-student-work).

For a [trigonometric inequality](https://legostin.github.io/stepcas/#m=check&lang=en&topic=trig-ineq-1&q=2sin%28x%29%3E%3D1%0Asin%28x%29%3E%3D1%2F2%0Api%2F6%2B2pi%2Ak%3C%3Dx%3C%3D5pi%2F6%2B2pi%2Ak%0Ax%E2%88%88%5Bpi%2F6%3B5pi%2F6%5D%2B2pi%2Ak), shift both ends of an interval by the same multiple
of the period. Use blank lines to separate the cases. In this example the right endpoint survives
the intersection with the next turn. Try [отбор на отрезке](https://legostin.github.io/stepcas/#m=check&lang=ru&topic=trig-ineq-3&q=sin%28x%29%3E%3D0%3B%20x%E2%88%88%5B0%3B2pi%5D%0Ax%E2%88%88%5B2pi%2Ak%3Bpi%2B2pi%2Ak%5D%0A%5B0%3Bpi%5D%E2%88%AA%7B2pi%7D) or
[две ветви решения](https://legostin.github.io/stepcas/#m=check&lang=ru&topic=trig-ineq-3&q=sin%28x%29%5E2%3E%3D1%2F4%0Asin%28x%29%3C%3D-1%2F2%20%D0%B8%D0%BB%D0%B8%20sin%28x%29%3E%3D1%2F2%0A%0Asin%28x%29%3C%3D-1%2F2%3A%0A%20%20x%E2%88%88%5B7pi%2F6%3B11pi%2F6%5D%2B2pi%2Ak%0A%0Asin%28x%29%3E%3D1%2F2%3A%0A%20%20x%E2%88%88%5Bpi%2F6%3B5pi%2F6%5D%2B2pi%2Ak%0A%0Ax%E2%88%88%5Bpi%2F6%2Bpi%2Ak%3B5pi%2F6%2Bpi%2Ak%5D) in Russian.

```text
sin(x)>=0; x∈[0;2pi]

  x∈[2pi*k;pi+2pi*k]

[0;pi]∪{2pi}
```

For an inequality quadratic in sine or cosine, first solve for the function value.
Intersect the result with `[-1;1]` and find the angles for each remaining interval.
Try [замена и два промежутка](https://legostin.github.io/stepcas/#m=check&lang=ru&topic=trig-ineq-3&q=sin%28x%29%5E2%3E%3D1%2F4%0A%0At%3Dsin%28x%29%3B%20-1%3C%3Dt%3C%3D1%0A%20%20t%5E2%3E%3D1%2F4%0A%20%20t%E2%88%88%28-%E2%88%9E%3B-1%2F2%5D%E2%88%AA%5B1%2F2%3B%2B%E2%88%9E%29%0A%0Asin%28x%29%E2%88%88%5B-1%3B-1%2F2%5D%E2%88%AA%5B1%2F2%3B1%5D%0Ax%E2%88%88%5Bpi%2F6%3B5pi%2F6%5D%2Bpi%2Ak) or
[a cosine inequality on a closed interval](https://legostin.github.io/stepcas/#m=check&lang=en&topic=trig-ineq-3&q=4cos%282x%29%5E2%3C3%3B%20x%E2%88%88%5B0%3Bpi%5D%0A%0At%3Dcos%282x%29%3B%20-1%3C%3Dt%3C%3D1%0A%20%204t%5E2%3C3%0A%20%20t%E2%88%88%28-sqrt%283%29%2F2%3Bsqrt%283%29%2F2%29%0A%0Acos%282x%29%E2%88%88%28-sqrt%283%29%2F2%3Bsqrt%283%29%2F2%29%0Ax%E2%88%88%28pi%2F12%3B5pi%2F12%29%2Bpi%2Ak%2F2%0A%0A%28pi%2F12%3B5pi%2F12%29%E2%88%AA%287pi%2F12%3B11pi%2F12%29).

To turn a sum of sine and cosine into one shifted sine, find the amplitude and choose a
shift. Expanding `R sin(x+φ)` gives the coefficient `R cos(φ)` for sine and `R sin(φ)`
for cosine. Both signs matter. You can check those calculations on their own lines.

```text
3sin(x)+4cos(x)>3

  R=sqrt(3^2+4^2)=5
  φ=atan(4/3)
  cos(φ)=3/R; sin(φ)=4/R

R sin(x+φ)>3
sin(x+φ)>3/5

α=asin(3/5)
x∈(α-φ;pi-α-φ)+2pi*k
```

Try [вспомогательный угол](https://legostin.github.io/stepcas/#m=check&lang=ru&topic=phase-trig-ineq-2&q=3sin%28x%29%2B4cos%28x%29%3E3%0A%0A%20%20R%3Dsqrt%283%5E2%2B4%5E2%29%3D5%0A%20%20%CF%86%3Datan%284%2F3%29%0A%20%20cos%28%CF%86%29%3D3%2FR%3B%20sin%28%CF%86%29%3D4%2FR%0A%0AR%20sin%28x%2B%CF%86%29%3E3%0Asin%28x%2B%CF%86%29%3E3%2F5%0A%0A%CE%B1%3Dasin%283%2F5%29%0Ax%E2%88%88%28%CE%B1-%CF%86%3Bpi-%CE%B1-%CF%86%29%2B2pi%2Ak),
[the same problem using cosine](https://legostin.github.io/stepcas/#m=check&lang=en&topic=phase-trig-ineq-2&q=3sin%28x%29%2B4cos%28x%29%3E3%0A%CF%86%3Datan%283%2F4%29%0A5cos%28x-%CF%86%29%3E3%0Ax%E2%88%88%28%CF%86-acos%283%2F5%29%3B%CF%86%2Bacos%283%2F5%29%29%2B2pi%2Ak)
or [find the sign error on line 5](https://legostin.github.io/stepcas/#m=check&lang=en&topic=phase-trig-ineq-2&q=3sin%28x%29%2B4cos%28x%29%3E3%0A%0A%20%20R%3Dsqrt%283%5E2%2B4%5E2%29%3D5%0A%20%20%CF%86%3D-atan%284%2F3%29%0A%20%20cos%28%CF%86%29%3D3%2FR%3B%20sin%28%CF%86%29%3D4%2FR).
The checker tests each equality in the amplitude calculation. Naming an angle leaves the
problem open until you use it to give all the solutions.

An absolute value can give two signs and a shorter period. For example, `|tan(x)|=1`
has two roots in each interval of length π with one end excluded. You can solve the
branches on separate lines and then combine them.

```text
|tan(x)|=1
tan(x)=1 or tan(x)=-1

1) x=pi/4+pi*k
2) x=-pi/4+pi*k

x=pi/4+pi*k/2
```

Try [оба знака синуса](https://legostin.github.io/stepcas/#m=check&lang=ru&topic=abs-trig-eq-1&q=%7Csin%28x%29%7C%3D1%2F3%0Asin%28x%29%3D1%2F3%20%D0%B8%D0%BB%D0%B8%20sin%28x%29%3D-1%2F3%0A%0A%20%20%CE%B1%3Dasin%281%2F3%29%0A%20%20x%3D%C2%B1%CE%B1%2Bpi%2Ak),
[a sum of absolute values](https://legostin.github.io/stepcas/#m=check&lang=en&topic=abs-trig-eq-3&q=%7Csin%28x%29%7C%2B%7Ccos%28x%29%7C%3D1%0Asin%28x%29cos%28x%29%3D0%0Asin%282x%29%3D0%0Ax%3Dpi%2Ak%2F2)
or [пропущенный разрыв тангенса](https://legostin.github.io/stepcas/#m=check&lang=ru&topic=abs-trig-ineq-2&q=%7Ctan%28x%29%7C%3E%3D1%0A%0Atan%28x%29%3C%3D-1%20%D0%B8%D0%BB%D0%B8%20tan%28x%29%3E%3D1%0A%20%20x%E2%88%88%5Bpi%2F4%3B3pi%2F4%5D%2Bpi%2Ak).
If the other side can change sign, keep its sign condition. Squaring `|sin(x)|=cos(x)`
alone would add roots with negative cosine.

For a trigonometric fraction, the denominator can be positive or negative. Both cases
contribute angles here. The numerator can vanish, so the left end of each interval is
included. Each right end makes the denominator zero.

```text
(3sin(x)-1)/(3cos(x)-1)>=0; x∈[0;2pi]

(3sin(x)>=1 and 3cos(x)>1) or (3sin(x)<=1 and 3cos(x)<1)

α=asin(1/3)
β=acos(1/3)

[α;β) ∪ [pi-α;2pi-β)
```

Try [оба знака знаменателя](https://legostin.github.io/stepcas/#m=check&lang=ru&topic=fraction-trig-ineq-3&q=%283sin%28x%29-1%29%2F%283cos%28x%29-1%29%3E%3D0%3B%20x%E2%88%88%5B0%3B2pi%5D%0A%0A%283sin%28x%29%3E%3D1%20%D0%B8%203cos%28x%29%3E1%29%20%D0%B8%D0%BB%D0%B8%20%283sin%28x%29%3C%3D1%20%D0%B8%203cos%28x%29%3C1%29%0A%0A%CE%B1%3Dasin%281%2F3%29%0A%CE%B2%3Dacos%281%2F3%29%0A%0A%5B%CE%B1%3B%CE%B2%29%20%E2%88%AA%20%5Bpi-%CE%B1%3B2pi-%CE%B2%29) or
[find the missing branch](https://legostin.github.io/stepcas/#m=check&lang=en&topic=fraction-trig-ineq-1&q=%283sin%28x%29-1%29%2F%282sin%28x%29%2B1%29%3E%3D0%0A%0A%20%203sin%28x%29-1%3E%3D0%3B2sin%28x%29%2B1!%3D0).
When cancelling a factor, keep its zeros excluded. For example, after `t=sin(x)`,
`(3t-1)^2/(3t-1)>=0` becomes `3t-1>=0; 3t-1!=0`, so `t>1/3`.
Compare [сокращение с ограничением](https://legostin.github.io/stepcas/#m=check&lang=ru&topic=fraction-trig-ineq-1&q=%283sin%28x%29-1%29%5E2%2F%283sin%28x%29-1%29%3E%3D0%0At%3Dsin%28x%29%0A%20%203t-1%3E%3D0%3B%203t-1!%3D0%0A%20%20t%3E1%2F3%0A%0A%CE%B1%3Dasin%281%2F3%29%0Ax%E2%88%88%28%CE%B1%3Bpi-%CE%B1%29%2B2pi%2Ak)
and [лишняя точка после сокращения](https://legostin.github.io/stepcas/#m=check&lang=ru&topic=fraction-trig-ineq-1&q=%283sin%28x%29-1%29%5E2%2F%283sin%28x%29-1%29%3E%3D0%0At%3Dsin%28x%29%0A%0A%20%20%20%203t-1%3E%3D0).

The checker also verifies identities. For example, `tan(x)cos(x)` simplifies to
`sin(x); cos(x)!=0`. Dropping that restriction introduces values where the original expression
was undefined. See [потеря ограничения](https://legostin.github.io/stepcas/#m=check&lang=ru&q=tan%28x%29cos%28x%29%0Asin%28x%29) and
[a counterexample to a wrong double-angle formula](https://legostin.github.io/stepcas/#m=check&lang=en&q=sin%282x%29%0Asin%28x%29cos%28x%29).

**Three unknowns, one case at a time.** Start with all three equations on one line. After
`x=1:` only `y` and `z` are still free. You can show the algebra for this case, then use
shorter answers for the other values of `x`. A pair under a heading lists the remaining
coordinates in order. The checker restores the fixed coordinate.

```text
x+y+z=6 and xy+xz+yz=11 and xyz=6

x=1:
  y+z=5 and yz=6
  1) z=5-y
  2) y^2-5y+6=0
  D=25-24=1
  y_1=2
  y_2=3
  y=y_1:
    z=5-2
    z=3
  y=y_2:
    z=5-3
    z=2

x=2:
  y+z=4 and yz=3
  (1, 3) or (3, 1)

x=3:
  y+z=3 and yz=2
  y=1:
    z=2
  y=2:
    z=1
```

This gives six ordered triples. Omitting the last case loses `(3, 2, 1)`. Changing
`z=5-2` to `z=5-1` makes line 11 incorrect even if the next line says `z=3`.
Try [the complete work](https://legostin.github.io/stepcas/#m=check&lang=en&topic=triple-vieta-system-1&q=x%2By%2Bz%3D6%20and%20xy%2Bxz%2Byz%3D11%20and%20xyz%3D6%0A%0Ax%3D1%3A%0A%20%20y%2Bz%3D5%20and%20yz%3D6%0A%20%201%29%20z%3D5-y%0A%20%202%29%20y%5E2-5y%2B6%3D0%0A%20%20D%3D25-24%3D1%0A%20%20y_1%3D2%0A%20%20y_2%3D3%0A%20%20y%3Dy_1%3A%0A%20%20%20%20z%3D5-2%0A%20%20%20%20z%3D3%0A%20%20y%3Dy_2%3A%0A%20%20%20%20z%3D5-3%0A%20%20%20%20z%3D2%0A%0Ax%3D2%3A%0A%20%20y%2Bz%3D4%20and%20yz%3D3%0A%20%20%281%2C%203%29%20or%20%283%2C%201%29%0A%0Ax%3D3%3A%0A%20%20y%2Bz%3D3%20and%20yz%3D2%0A%20%20y%3D1%3A%0A%20%20%20%20z%3D2%0A%20%20y%3D2%3A%0A%20%20%20%20z%3D1),
[an error inside a case](https://legostin.github.io/stepcas/#m=check&lang=en&topic=triple-vieta-system-1&q=x%2By%2Bz%3D6%20and%20xy%2Bxz%2Byz%3D11%20and%20xyz%3D6%0A%0Ax%3D1%3A%0A%20%20y%2Bz%3D5%20and%20yz%3D6%0A%20%201%29%20z%3D5-y%0A%20%202%29%20y%5E2-5y%2B6%3D0%0A%20%20D%3D25-24%3D1%0A%20%20y_1%3D2%0A%20%20y_2%3D3%0A%20%20y%3Dy_1%3A%0A%20%20%20%20z%3D5-1%0A%20%20%20%20z%3D3%0A%20%20y%3Dy_2%3A%0A%20%20%20%20z%3D5-3%0A%20%20%20%20z%3D2%0A%0Ax%3D2%3A%0A%20%20y%2Bz%3D4%20and%20yz%3D3%0A%20%20%281%2C%203%29%20or%20%283%2C%201%29%0A%0Ax%3D3%3A%0A%20%20y%2Bz%3D3%20and%20yz%3D2%0A%20%20y%3D1%3A%0A%20%20%20%20z%3D2%0A%20%20y%3D2%3A%0A%20%20%20%20z%3D1),
[все шесть троек](https://legostin.github.io/stepcas/#m=check&lang=ru&topic=triple-vieta-system-1&q=x%2By%2Bz%3D6%20%D0%B8%20xy%2Bxz%2Byz%3D11%20%D0%B8%20xyz%3D6%0A%0Ax%3D1%3A%0A%20%20y%2Bz%3D5%20%D0%B8%20yz%3D6%0A%20%201%29%20z%3D5-y%0A%20%202%29%20y%5E2-5y%2B6%3D0%0A%20%20D%3D25-24%3D1%0A%20%20y_1%3D2%0A%20%20y_2%3D3%0A%20%20y%3Dy_1%3A%0A%20%20%20%20z%3D5-2%0A%20%20%20%20z%3D3%0A%20%20y%3Dy_2%3A%0A%20%20%20%20z%3D5-3%0A%20%20%20%20z%3D2%0A%0Ax%3D2%3A%0A%20%20y%2Bz%3D4%20%D0%B8%20yz%3D3%0A%20%20%281%2C%203%29%20%D0%B8%D0%BB%D0%B8%20%283%2C%201%29%0A%0Ax%3D3%3A%0A%20%20y%2Bz%3D3%20%D0%B8%20yz%3D2%0A%20%20y%3D1%3A%0A%20%20%20%20z%3D2%0A%20%20y%3D2%3A%0A%20%20%20%20z%3D1) or
[ошибку во вложенном случае](https://legostin.github.io/stepcas/#m=check&lang=ru&topic=triple-vieta-system-1&q=x%2By%2Bz%3D6%20%D0%B8%20xy%2Bxz%2Byz%3D11%20%D0%B8%20xyz%3D6%0A%0Ax%3D1%3A%0A%20%20y%2Bz%3D5%20%D0%B8%20yz%3D6%0A%20%201%29%20z%3D5-y%0A%20%202%29%20y%5E2-5y%2B6%3D0%0A%20%20D%3D25-24%3D1%0A%20%20y_1%3D2%0A%20%20y_2%3D3%0A%20%20y%3Dy_1%3A%0A%20%20%20%20z%3D5-1%0A%20%20%20%20z%3D3%0A%20%20y%3Dy_2%3A%0A%20%20%20%20z%3D5-3%0A%20%20%20%20z%3D2%0A%0Ax%3D2%3A%0A%20%20y%2Bz%3D4%20%D0%B8%20yz%3D3%0A%20%20%281%2C%203%29%20%D0%B8%D0%BB%D0%B8%20%283%2C%201%29%0A%0Ax%3D3%3A%0A%20%20y%2Bz%3D3%20%D0%B8%20yz%3D2%0A%20%20y%3D1%3A%0A%20%20%20%20z%3D2%0A%20%20y%3D2%3A%0A%20%20%20%20z%3D1).

You can also recover the three numbers from the sums of their first three powers.
Write the sum `S`, sum of pairwise products `P` and product `Q` separately. The checker
verifies each equality, the cubic, its factorisation and the multiplicity of each indexed
root. Finish by giving all distinct orders allowed by the original system.

```text
x+y+z=6 and x^2+y^2+z^2=14 and x^3+y^3+z^3=36
S=x+y+z=6
P=(S^2-14)/2=11
Q=(36-S^3+3SP)/3=6
t^3-S*t^2+P*t-Q=0
(t-1)(t-2)(t-3)=0
t_1=1, t_2=2, t_3=3

x=t_1:
  (2, 3) or (3, 2)

x=t_2:
  (1, 3) or (3, 1)

x=t_3:
  (1, 2) or (2, 1)
```

Open [the cubic](https://legostin.github.io/stepcas/#m=check&lang=en&topic=triple-newton-system-2&q=x%2By%2Bz%3D6%20and%20x%5E2%2By%5E2%2Bz%5E2%3D14%20and%20x%5E3%2By%5E3%2Bz%5E3%3D36%0AS%3Dx%2By%2Bz%3D6%0AP%3D%28S%5E2-14%29%2F2%3D11%0AQ%3D%2836-S%5E3%2B3SP%29%2F3%3D6%0At%5E3-S*t%5E2%2BP*t-Q%3D0%0A%28t-1%29%28t-2%29%28t-3%29%3D0%0At_1%3D1%2C%20t_2%3D2%2C%20t_3%3D3%0A%0Ax%3Dt_1%3A%0A%20%20%282%2C%203%29%20or%20%283%2C%202%29%0A%0Ax%3Dt_2%3A%0A%20%20%281%2C%203%29%20or%20%283%2C%201%29%0A%0Ax%3Dt_3%3A%0A%20%20%281%2C%202%29%20or%20%282%2C%201%29) or [решение через суммы степеней](https://legostin.github.io/stepcas/#m=check&lang=ru&topic=triple-newton-system-2&q=x%2By%2Bz%3D6%20%D0%B8%20x%5E2%2By%5E2%2Bz%5E2%3D14%20%D0%B8%20x%5E3%2By%5E3%2Bz%5E3%3D36%0AS%3Dx%2By%2Bz%3D6%0AP%3D%28S%5E2-14%29%2F2%3D11%0AQ%3D%2836-S%5E3%2B3SP%29%2F3%3D6%0At%5E3-S*t%5E2%2BP*t-Q%3D0%0A%28t-1%29%28t-2%29%28t-3%29%3D0%0At_1%3D1%2C%20t_2%3D2%2C%20t_3%3D3%0A%0Ax%3Dt_1%3A%0A%20%20%282%2C%203%29%20%D0%B8%D0%BB%D0%B8%20%283%2C%202%29%0A%0Ax%3Dt_2%3A%0A%20%20%281%2C%203%29%20%D0%B8%D0%BB%D0%B8%20%283%2C%201%29%0A%0Ax%3Dt_3%3A%0A%20%20%281%2C%202%29%20%D0%B8%D0%BB%D0%B8%20%282%2C%201%29).
For `xy=2 and xz=3 and yz=6` there are only two triples. The sign of `x` fixes the signs
of both `y` and `z`. After `x^2=2*3/6=1` write `x=±1` and start two cases.
Inside `x=-1:` you can show `y=2/x=2/(-1)=-2` on one line. See [linked signs](https://legostin.github.io/stepcas/#m=check&lang=en&topic=triple-products-system-1&q=xy%3D2%20and%20xz%3D3%20and%20yz%3D6%0Ax%5E2%3D2*3%2F6%3D1%0Ax%3D%C2%B11%0A%0Ax%3D1%3A%0A%20%20y%3D2%2Fx%3D2%2F1%3D2%0A%20%20z%3D3%2Fx%3D3%2F1%3D3%0A%0Ax%3D-1%3A%0A%20%20y%3D2%2Fx%3D2%2F%28-1%29%3D-2%0A%20%20z%3D3%2Fx%3D3%2F%28-1%29%3D-3) and [два случая по знаку](https://legostin.github.io/stepcas/#m=check&lang=ru&topic=triple-products-system-1&q=xy%3D2%20%D0%B8%20xz%3D3%20%D0%B8%20yz%3D6%0Ax%5E2%3D2*3%2F6%3D1%0Ax%3D%C2%B11%0A%0Ax%3D1%3A%0A%20%20y%3D2%2Fx%3D2%2F1%3D2%0A%20%20z%3D3%2Fx%3D3%2F1%3D3%0A%0Ax%3D-1%3A%0A%20%20y%3D2%2Fx%3D2%2F%28-1%29%3D-2%0A%20%20z%3D3%2Fx%3D3%2F%28-1%29%3D-3).

**When the product has two possible values.** Write `p_k` for the sum of the three
`k`th powers. Newton's identities turn the sum of sixth powers into a quadratic in the
product `Q`. Both values solve that quadratic, but only one gives a cubic with three real
roots. Under each heading, `D` now refers to the discriminant of that monic cubic.

```text
x+y+z=6 and x^2+y^2+z^2=14 and x^6+y^6+z^6=794
S=6
P=(S^2-14)/2=11
p_2=S^2-2P=14
p_3=S*p_2-P*S+3Q
p_4=S*p_3-P*p_2+Q*S
p_5=S*p_4-P*p_3+Q*p_2
p_6=S*p_5-P*p_4+Q*p_3=794
Q^2+168Q-1044=0
D=168^2+4*1044=32400
Q_1=(-168-180)/2=-174
Q_2=(-168+180)/2=6

Q=Q_1:
  t^3-6t^2+11t+174=0
  D=-874796<0
  ∅

Q=Q_2:
  t^3-6t^2+11t-6=0
  D=4>0
  (t-1)(t-2)(t-3)=0
  t_1=1, t_2=2, t_3=3
  (1,2,3) or (1,3,2) or (2,1,3) or (2,3,1) or (3,1,2) or (3,2,1)
```

Try [the two discriminants](https://legostin.github.io/stepcas/#m=check&lang=en&topic=triple-high-system-2&q=x%2By%2Bz%3D6%20and%20x%5E2%2By%5E2%2Bz%5E2%3D14%20and%20x%5E6%2By%5E6%2Bz%5E6%3D794%0AS%3D6%0AP%3D%28S%5E2-14%29%2F2%3D11%0Ap_2%3DS%5E2-2P%3D14%0Ap_3%3DS*p_2-P*S%2B3Q%0Ap_4%3DS*p_3-P*p_2%2BQ*S%0Ap_5%3DS*p_4-P*p_3%2BQ*p_2%0Ap_6%3DS*p_5-P*p_4%2BQ*p_3%3D794%0AQ%5E2%2B168Q-1044%3D0%0AD%3D168%5E2%2B4*1044%3D32400%0AQ_1%3D%28-168-180%29%2F2%3D-174%0AQ_2%3D%28-168%2B180%29%2F2%3D6%0A%0AQ%3DQ_1%3A%0A%20%20t%5E3-6t%5E2%2B11t%2B174%3D0%0A%20%20D%3D-874796%3C0%0A%20%20%E2%88%85%0A%0AQ%3DQ_2%3A%0A%20%20t%5E3-6t%5E2%2B11t-6%3D0%0A%20%20D%3D4%3E0%0A%20%20%28t-1%29%28t-2%29%28t-3%29%3D0%0A%20%20t_1%3D1%2C%20t_2%3D2%2C%20t_3%3D3%0A%20%20%281%2C2%2C3%29%20or%20%281%2C3%2C2%29%20or%20%282%2C1%2C3%29%20or%20%282%2C3%2C1%29%20or%20%283%2C1%2C2%29%20or%20%283%2C2%2C1%29) or
[два дискриминанта](https://legostin.github.io/stepcas/#m=check&lang=ru&topic=triple-high-system-2&q=x%2By%2Bz%3D6%20%D0%B8%20x%5E2%2By%5E2%2Bz%5E2%3D14%20%D0%B8%20x%5E6%2By%5E6%2Bz%5E6%3D794%0AS%3D6%0AP%3D%28S%5E2-14%29%2F2%3D11%0Ap_2%3DS%5E2-2P%3D14%0Ap_3%3DS*p_2-P*S%2B3Q%0Ap_4%3DS*p_3-P*p_2%2BQ*S%0Ap_5%3DS*p_4-P*p_3%2BQ*p_2%0Ap_6%3DS*p_5-P*p_4%2BQ*p_3%3D794%0AQ%5E2%2B168Q-1044%3D0%0AD%3D168%5E2%2B4*1044%3D32400%0AQ_1%3D%28-168-180%29%2F2%3D-174%0AQ_2%3D%28-168%2B180%29%2F2%3D6%0A%0AQ%3DQ_1%3A%0A%20%20t%5E3-6t%5E2%2B11t%2B174%3D0%0A%20%20D%3D-874796%3C0%0A%20%20%E2%88%85%0A%0AQ%3DQ_2%3A%0A%20%20t%5E3-6t%5E2%2B11t-6%3D0%0A%20%20D%3D4%3E0%0A%20%20%28t-1%29%28t-2%29%28t-3%29%3D0%0A%20%20t_1%3D1%2C%20t_2%3D2%2C%20t_3%3D3%0A%20%20%281%2C2%2C3%29%20%D0%B8%D0%BB%D0%B8%20%281%2C3%2C2%29%20%D0%B8%D0%BB%D0%B8%20%282%2C1%2C3%29%20%D0%B8%D0%BB%D0%B8%20%282%2C3%2C1%29%20%D0%B8%D0%BB%D0%B8%20%283%2C1%2C2%29%20%D0%B8%D0%BB%D0%B8%20%283%2C2%2C1%29).
Changing `-874796` to `-874797` keeps the sign right. The checker still catches
the arithmetic error. [Find the wrong line](https://legostin.github.io/stepcas/#m=check&lang=en&topic=triple-high-system-2&q=x%2By%2Bz%3D6%20and%20x%5E2%2By%5E2%2Bz%5E2%3D14%20and%20x%5E6%2By%5E6%2Bz%5E6%3D794%0AS%3D6%0AP%3D%28S%5E2-14%29%2F2%3D11%0Ap_2%3DS%5E2-2P%3D14%0Ap_3%3DS*p_2-P*S%2B3Q%0Ap_4%3DS*p_3-P*p_2%2BQ*S%0Ap_5%3DS*p_4-P*p_3%2BQ*p_2%0Ap_6%3DS*p_5-P*p_4%2BQ*p_3%3D794%0AQ%5E2%2B168Q-1044%3D0%0AQ%3D6%20or%20Q%3D-174%0A%0AQ%3D-174%3A%0A%20%20t%5E3-6t%5E2%2B11t%2B174%3D0%0A%20%20D%3D-874797%3C0%0A%20%20%E2%88%85%0A%0AQ%3D6%3A%0A%20%20t%5E3-6t%5E2%2B11t-6%3D0%0A%20%20D%3D4%3E0%0A%20%20%28t-1%29%28t-2%29%28t-3%29%3D0%0A%20%20t_1%3D1%2C%20t_2%3D2%2C%20t_3%3D3%0A%20%20%281%2C2%2C3%29%20or%20%281%2C3%2C2%29%20or%20%282%2C1%2C3%29%20or%20%282%2C3%2C1%29%20or%20%283%2C1%2C2%29%20or%20%283%2C2%2C1%29) or
[найдите ошибку](https://legostin.github.io/stepcas/#m=check&lang=ru&topic=triple-high-system-2&q=x%2By%2Bz%3D6%20%D0%B8%20x%5E2%2By%5E2%2Bz%5E2%3D14%20%D0%B8%20x%5E6%2By%5E6%2Bz%5E6%3D794%0AS%3D6%0AP%3D%28S%5E2-14%29%2F2%3D11%0Ap_2%3DS%5E2-2P%3D14%0Ap_3%3DS*p_2-P*S%2B3Q%0Ap_4%3DS*p_3-P*p_2%2BQ*S%0Ap_5%3DS*p_4-P*p_3%2BQ*p_2%0Ap_6%3DS*p_5-P*p_4%2BQ*p_3%3D794%0AQ%5E2%2B168Q-1044%3D0%0AQ%3D6%20%D0%B8%D0%BB%D0%B8%20Q%3D-174%0A%0AQ%3D-174%3A%0A%20%20t%5E3-6t%5E2%2B11t%2B174%3D0%0A%20%20D%3D-874797%3C0%0A%20%20%E2%88%85%0A%0AQ%3D6%3A%0A%20%20t%5E3-6t%5E2%2B11t-6%3D0%0A%20%20D%3D4%3E0%0A%20%20%28t-1%29%28t-2%29%28t-3%29%3D0%0A%20%20t_1%3D1%2C%20t_2%3D2%2C%20t_3%3D3%0A%20%20%281%2C2%2C3%29%20%D0%B8%D0%BB%D0%B8%20%281%2C3%2C2%29%20%D0%B8%D0%BB%D0%B8%20%282%2C1%2C3%29%20%D0%B8%D0%BB%D0%B8%20%282%2C3%2C1%29%20%D0%B8%D0%BB%D0%B8%20%283%2C1%2C2%29%20%D0%B8%D0%BB%D0%B8%20%283%2C2%2C1%29).

When every exponent is even, the roots of the cubic can be the three **squares**.
For squares `1, 4, 9` there are six orders, each with eight choices of signs.
An answer like `x=±1 and y=±2 and z=±3` covers just one of the six orders.
Explore [all 48 triples](https://legostin.github.io/stepcas/#m=check&lang=en&topic=triple-even-system-3&q=x%5E2%2By%5E2%2Bz%5E2%3D14%20and%20x%5E4%2By%5E4%2Bz%5E4%3D98%20and%20x%5E6%2By%5E6%2Bz%5E6%3D794%0AS%3Dx%5E2%2By%5E2%2Bz%5E2%3D14%0AP%3D%28S%5E2-98%29%2F2%3D49%0AQ%3D%28794-S%5E3%2B3SP%29%2F3%3D36%0At%5E3-S*t%5E2%2BP*t-Q%3D0%0A%28t-1%29%28t-4%29%28t-9%29%3D0%0At_1%3D1%2C%20t_2%3D4%2C%20t_3%3D9%0A%28x%3D%C2%B11%20and%20y%3D%C2%B12%20and%20z%3D%C2%B13%29%20or%20%28x%3D%C2%B11%20and%20y%3D%C2%B13%20and%20z%3D%C2%B12%29%20or%20%28x%3D%C2%B12%20and%20y%3D%C2%B11%20and%20z%3D%C2%B13%29%20or%20%28x%3D%C2%B12%20and%20y%3D%C2%B13%20and%20z%3D%C2%B11%29%20or%20%28x%3D%C2%B13%20and%20y%3D%C2%B11%20and%20z%3D%C2%B12%29%20or%20%28x%3D%C2%B13%20and%20y%3D%C2%B12%20and%20z%3D%C2%B11%29) or
[все 48 троек](https://legostin.github.io/stepcas/#m=check&lang=ru&topic=triple-even-system-3&q=x%5E2%2By%5E2%2Bz%5E2%3D14%20%D0%B8%20x%5E4%2By%5E4%2Bz%5E4%3D98%20%D0%B8%20x%5E6%2By%5E6%2Bz%5E6%3D794%0AS%3Dx%5E2%2By%5E2%2Bz%5E2%3D14%0AP%3D%28S%5E2-98%29%2F2%3D49%0AQ%3D%28794-S%5E3%2B3SP%29%2F3%3D36%0At%5E3-S*t%5E2%2BP*t-Q%3D0%0A%28t-1%29%28t-4%29%28t-9%29%3D0%0At_1%3D1%2C%20t_2%3D4%2C%20t_3%3D9%0A%28x%3D%C2%B11%20%D0%B8%20y%3D%C2%B12%20%D0%B8%20z%3D%C2%B13%29%20%D0%B8%D0%BB%D0%B8%20%28x%3D%C2%B11%20%D0%B8%20y%3D%C2%B13%20%D0%B8%20z%3D%C2%B12%29%20%D0%B8%D0%BB%D0%B8%20%28x%3D%C2%B12%20%D0%B8%20y%3D%C2%B11%20%D0%B8%20z%3D%C2%B13%29%20%D0%B8%D0%BB%D0%B8%20%28x%3D%C2%B12%20%D0%B8%20y%3D%C2%B13%20%D0%B8%20z%3D%C2%B11%29%20%D0%B8%D0%BB%D0%B8%20%28x%3D%C2%B13%20%D0%B8%20y%3D%C2%B11%20%D0%B8%20z%3D%C2%B12%29%20%D0%B8%D0%BB%D0%B8%20%28x%3D%C2%B13%20%D0%B8%20y%3D%C2%B12%20%D0%B8%20z%3D%C2%B11%29).
For a system linear in `xy`, `xz` and `yz`, the other two signs instead follow from
the first. See [recover the products](https://legostin.github.io/stepcas/#m=check&lang=en&topic=triple-coupled-system-1&q=xy%2Byz%3D8%20and%20xy%2Bxz%3D5%20and%20xz%2Byz%3D9%0Au%3Dxy%0Av%3Dxz%0Aw%3Dyz%0Au%2Bw%3D8%0Au%2Bv%3D5%0Av%2Bw%3D9%0Axy%3D%288%2B5-9%29%2F2%3D2%0Axz%3D5-2%3D3%0Ayz%3D8-2%3D6%0Ax%5E2%3Du*v%2Fw%3D2*3%2F6%3D1%0Ax%3D%C2%B11%0A%0Ax%3D1%3A%0A%20%20y%3D2%2Fx%3D2%0A%20%20z%3D3%2Fx%3D3%0Ax%3D-1%3A%0A%20%20y%3D2%2Fx%3D-2%0A%20%20z%3D3%2Fx%3D-3) or
[как восстановить произведения](https://legostin.github.io/stepcas/#m=check&lang=ru&topic=triple-coupled-system-1&q=xy%2Byz%3D8%20%D0%B8%20xy%2Bxz%3D5%20%D0%B8%20xz%2Byz%3D9%0Au%3Dxy%0Av%3Dxz%0Aw%3Dyz%0Au%2Bw%3D8%0Au%2Bv%3D5%0Av%2Bw%3D9%0Axy%3D%288%2B5-9%29%2F2%3D2%0Axz%3D5-2%3D3%0Ayz%3D8-2%3D6%0Ax%5E2%3Du*v%2Fw%3D2*3%2F6%3D1%0Ax%3D%C2%B11%0A%0Ax%3D1%3A%0A%20%20y%3D2%2Fx%3D2%0A%20%20z%3D3%2Fx%3D3%0Ax%3D-1%3A%0A%20%20y%3D2%2Fx%3D-2%0A%20%20z%3D3%2Fx%3D-3).

### Checking a function study

[Explore the graph of x + 1/x](https://legostin.github.io/stepcas/#m=study&lang=en&q=x%2B1%2Fx)
or [исследуйте график на русском](https://legostin.github.io/stepcas/#m=study&lang=ru&q=x%2B1%2Fx).
Move the horizontal line through −2, 0 and 2. A height belongs to the range if
the line meets the graph at least once. An open circle may have a second point at the same height.

Start a check with `study(f, x)` or `исследовать(f, x)`, replacing `f` with an expression.
For example, [check the two branches](https://legostin.github.io/stepcas/#m=check&lang=en&topic=study-abs-3&q=study%28x%5E2-4%7Cx%7C%29%0AD%28f%29%3DR%0A%0Ax%3C0%3A%0A%20%20%20%20f%28x%29%3Dx%5E2%2B4x%0A%20%20%20%20f%27%3D2x%2B4%0A%20%20%20%20min%28-2%29%3D-4%0A%0Ax%3E0%3A%0A%20%20%20%20f%28x%29%3Dx%5E2-4x%0A%20%20%20%20f%27%3D2x-4%0A%20%20%20%20min%282%29%3D-4%0A%0AD%28f%27%29%3Dx!%3D0%0Amax%280%29%3D0%0Aincreasing%3A%20%28-2%3B0%29%20U%20%282%3Binf%29%0Adecreasing%3A%20%28-inf%3B-2%29%20U%20%280%3B2%29%0Amax%3D0%0Amin%3D%7B-2%3B2%7D%0AE%28f%29%3D%5B-4%3Binf%29)
or [проверьте решение по ветвям](https://legostin.github.io/stepcas/#m=check&lang=ru&topic=study-abs-3&q=%D0%B8%D1%81%D1%81%D0%BB%D0%B5%D0%B4%D0%BE%D0%B2%D0%B0%D1%82%D1%8C%28x%5E2-4%7Cx%7C%29%0AD%28f%29%3DR%0A%0Ax%3C0%3A%0A%20%20%20%20f%28x%29%3Dx%5E2%2B4x%0A%20%20%20%20f%27%3D2x%2B4%0A%20%20%20%20min%28-2%29%3D-4%0A%0Ax%3E0%3A%0A%20%20%20%20f%28x%29%3Dx%5E2-4x%0A%20%20%20%20f%27%3D2x-4%0A%20%20%20%20min%282%29%3D-4%0A%0AD%28f%27%29%3Dx!%3D0%0Amax%280%29%3D0%0A%D0%B2%D0%BE%D0%B7%D1%80%D0%B0%D1%81%D1%82%D0%B0%D0%B5%D1%82%3A%20%28-2%3B0%29%20U%20%282%3Binf%29%0A%D1%83%D0%B1%D1%8B%D0%B2%D0%B0%D0%B5%D1%82%3A%20%28-inf%3B-2%29%20U%20%280%3B2%29%0Amax%3D0%0Amin%3D%7B-2%3B2%7D%0AE%28f%29%3D%5B-4%3Binf%29).

```text
study(x^2-4|x|)
D(f)=R

x<0:
    f(x)=x^2+4x
    f'=2x+4
    min(-2)=-4

x>0:
    f(x)=x^2-4x
    f'=2x-4
    min(2)=-4

D(f')=x!=0
max(0)=0
increasing: (-2;0) U (2;inf)
decreasing: (-inf;-2) U (0;2)
max=0
min={-2;2}
E(f)=[-4;inf)
```

Here `f'(0)` does not exist, but the direction changes from increasing to decreasing
at zero. For `x^3`, the opposite trap arises. The derivative is zero at the origin,
yet the function increases through it. Write `f'>0: x!=0` and `increasing: R`.
Try [correcting a sign in the left branch](https://legostin.github.io/stepcas/#m=check&lang=en&topic=study-abs-1&q=study%28abs%28x%29%29%0AD%28f%29%3DR%0Ax%3C0%3A%0A%20%20%20%20f%28x%29%3Dx%0A%20%20%20%20f%27%3D-1%0Ax%3E0%3A%0A%20%20%20%20f%28x%29%3Dx%0A%20%20%20%20f%27%3D1%0Aincreasing%3A%20x%3E0%0Adecreasing%3A%20x%3C0%0Amin%3D0%0Amax%3D%E2%88%85%0AE%28f%29%3D%5B0%3Binf%29)
or [исправьте знак в левой ветви](https://legostin.github.io/stepcas/#m=check&lang=ru&topic=study-abs-1&q=%D0%B8%D1%81%D1%81%D0%BB%D0%B5%D0%B4%D0%BE%D0%B2%D0%B0%D1%82%D1%8C%28abs%28x%29%29%0AD%28f%29%3DR%0Ax%3C0%3A%0A%20%20%20%20f%28x%29%3Dx%0A%20%20%20%20f%27%3D-1%0Ax%3E0%3A%0A%20%20%20%20f%28x%29%3Dx%0A%20%20%20%20f%27%3D1%0A%D0%B2%D0%BE%D0%B7%D1%80%D0%B0%D1%81%D1%82%D0%B0%D0%B5%D1%82%3A%20x%3E0%0A%D1%83%D0%B1%D1%8B%D0%B2%D0%B0%D0%B5%D1%82%3A%20x%3C0%0Amin%3D0%0Amax%3D%E2%88%85%0AE%28f%29%3D%5B0%3Binf%29).

A complete summary includes the domain, maximal open intervals of increase and
decrease, any constant intervals, abscissas of strict interior maxima and minima,
and the range. Use `∅` for an empty set. You can also show intermediate claims
about zeros, derivatives, signs, discontinuities, asymptotes and inflection points.
The checker grades each one even after an earlier error. The [API guide](docs/API.md#checking-function-studies)
lists both languages and the exact coverage.

```js
import { studyFunction } from 'stepcas';

const r = studyFunction('(x^3-x^2)/(x-1)');
if (r.ok) {
    r.holes.toText('en');  // "{1}"
    r.range.toText('en');  // "[0, +∞)" because f(-1) = 1
}
```

#### Exponentials, logarithms and periodic functions

For `ln(x)/x`, the maximum is attained at `x=e`. The limit at positive infinity
is zero, and the graph also passes through zero at `x=1`. A horizontal asymptote
can be part of the range. [Check each step](https://legostin.github.io/stepcas/#m=check&lang=en&topic=study-growth-3&q=study%28ln%28x%29%2Fx%2C%20x%29%0AD%28f%29%3Dx%3E0%0Alim%280%2B%29%3D-inf%0Alim%28%2Binf%29%3D0%0Apoles%3D0%0A%0Af%27%3D%281-ln%28x%29%29%2Fx%5E2%0Af%27%28x%29%3D0%0A%20%20%20%20x%3De%0Af%27%3E0%3A%20%280%3Be%29%0Af%27%3C0%3A%20x%3Ee%0Aincreasing%3A%20%280%3Be%29%0Adecreasing%3A%20x%3Ee%0A%0Amax%3De%0A%20%20%20%20f%28e%29%3D1%2Fe%0Amin%3D%E2%88%85%0Af%27%27%3D%282ln%28x%29-3%29%2Fx%5E3%0Ainflections%3De%5E%283%2F2%29%0AE%28f%29%3D%28-inf%3B1%2Fe%5D)
or [проверьте решение по шагам](https://legostin.github.io/stepcas/#m=check&lang=ru&topic=study-growth-3&q=%D0%B8%D1%81%D1%81%D0%BB%D0%B5%D0%B4%D0%BE%D0%B2%D0%B0%D1%82%D1%8C%28ln%28x%29%2Fx%2C%20x%29%0AD%28f%29%3Dx%3E0%0Alim%280%2B%29%3D-inf%0Alim%28%2Binf%29%3D0%0A%D0%BF%D0%BE%D0%BB%D1%8E%D1%81%D1%8B%3D0%0A%0Af%27%3D%281-ln%28x%29%29%2Fx%5E2%0Af%27%28x%29%3D0%0A%20%20%20%20x%3De%0Af%27%3E0%3A%20%280%3Be%29%0Af%27%3C0%3A%20x%3Ee%0A%D0%B2%D0%BE%D0%B7%D1%80%D0%B0%D1%81%D1%82%D0%B0%D0%B5%D1%82%3A%20%280%3Be%29%0A%D1%83%D0%B1%D1%8B%D0%B2%D0%B0%D0%B5%D1%82%3A%20x%3Ee%0A%0Amax%3De%0A%20%20%20%20f%28e%29%3D1%2Fe%0Amin%3D%E2%88%85%0Af%27%27%3D%282ln%28x%29-3%29%2Fx%5E3%0A%D0%BF%D0%B5%D1%80%D0%B5%D0%B3%D0%B8%D0%B1%3De%5E%283%2F2%29%0AE%28f%29%3D%28-inf%3B1%2Fe%5D).

```text
study(ln(x)/x)
D(f)=x>0
lim(0+)=-inf
lim(+inf)=0

f'=(1-ln(x))/x^2
f'(x)=0
    1-ln(x)=0
    ln(x)=1
    x=e

increasing: (0;e)
decreasing: x>e
max=e
    max(e)=1/e
min=∅
E(f)=(-inf;1/e]
```

For a periodic study the graph counts intersections on one half-open interval
`[0,T)`. Your summary should cover every period. For example, the maxima of
sine occur at `pi/2+2pi*k` with integer `k`. The family `pi/2+pi*k` includes
minima too. [Fix this mistake in the example](https://legostin.github.io/stepcas/#m=check&lang=en&topic=study-period-2&q=study%28sin%28x%29%29%0AD%28f%29%3DR%0AT%3D2pi%0A%20%20%20%20max%3Dpi%2F2%2Bpi*k%0Amin%3D-pi%2F2%2B2pi*k%0Aincreasing%3A%20%28-pi%2F2%3Bpi%2F2%29%2B2pi*k%0Adecreasing%3A%20%28pi%2F2%3B3pi%2F2%29%2B2pi*k%0AE%28f%29%3D%5B-1%3B1%5D)
or [исправьте ошибку в примере](https://legostin.github.io/stepcas/#m=check&lang=ru&topic=study-period-2&q=%D0%B8%D1%81%D1%81%D0%BB%D0%B5%D0%B4%D0%BE%D0%B2%D0%B0%D1%82%D1%8C%28sin%28x%29%29%0AD%28f%29%3DR%0AT%3D2pi%0A%20%20%20%20max%3Dpi%2F2%2Bpi*k%0Amin%3D-pi%2F2%2B2pi*k%0A%D0%B2%D0%BE%D0%B7%D1%80%D0%B0%D1%81%D1%82%D0%B0%D0%B5%D1%82%3A%20%28-pi%2F2%3Bpi%2F2%29%2B2pi*k%0A%D1%83%D0%B1%D1%8B%D0%B2%D0%B0%D0%B5%D1%82%3A%20%28pi%2F2%3B3pi%2F2%29%2B2pi*k%0AE%28f%29%3D%5B-1%3B1%5D).

```text
исследовать(sin(x))
период=2pi
D(f)=R
f'=cos(x)
возрастает: (-pi/2;pi/2)+2pi*k
убывает: (pi/2;3pi/2)+2pi*k
max=pi/2+2pi*k
min=-pi/2+2pi*k
перегибы=pi*k
E(f)=[-1;1]
```

Try the [logistic curve](https://legostin.github.io/stepcas/#m=study&lang=en&q=1%2F%281%2Be%5E%28-x%29%29)
or [график тангенса](https://legostin.github.io/stepcas/#m=study&lang=ru&q=tan%28x%29).
The exact methods cover selected forms. A missing sign or curvature chart
is marked as unavailable. For example, `sin(x^2)` still has no exact study.

#### Inverse functions, substitutions and variable powers

Study [atan(1/x)](https://legostin.github.io/stepcas/#m=study&lang=en&q=atan%281%2Fx%29)
and compare it with [atan(1/x²)](https://legostin.github.io/stepcas/#m=study&lang=en&q=atan%281%2Fx%5E2%29).
At zero the first graph approaches −π/2 from the left and π/2 from the right.
Write `jumps=0` and `lim(0)=DNE`. For the second graph, both sides approach π/2.
Write `holes=0` and `lim(0)=pi/2`. The point itself is excluded in both cases.

To show how you found the critical points of `2x+acos(x)`, set
`2-1/sqrt(1-x^2)=0`. The square root must equal 1/2, so squaring is safe.
Use a colon after the substitution. Indent the work in the auxiliary variable
and return to the original variable on the next outer line.

```text
study(2x+acos(x))
D(f')=(-1;1)
f'=2-1/sqrt(1-x^2)

f'(x)=0
    t=x^2:
        4(1-t)=1
        t=3/4
    x=-sqrt(3)/2 or x=sqrt(3)/2

D(f)=[-1;1]
increasing: (-sqrt(3)/2;sqrt(3)/2)
decreasing: (-1;-sqrt(3)/2) U (sqrt(3)/2;1)
max=sqrt(3)/2
min=-sqrt(3)/2
E(f)=[5pi/6-sqrt(3);pi/6+sqrt(3)]
```

Try [restoring a missing root](https://legostin.github.io/stepcas/#m=check&lang=en&q=study%28x%5E3-3x%29%0Af%27%28x%29%3D0%0A%20%20%20%20t%3Dx%5E2%3A%0A%20%20%20%20%20%20%20%203t-3%3D0%0A%20%20%20%20%20%20%20%20t%3D1%0A%20%20%20%20x%3D1%0A%20%20%20%20x%3D1%20or%20x%3D-1)
or [верните потерянный корень](https://legostin.github.io/stepcas/#m=check&lang=ru&q=%D0%B8%D1%81%D1%81%D0%BB%D0%B5%D0%B4%D0%BE%D0%B2%D0%B0%D1%82%D1%8C%28x%5E3-3x%29%0Af%27%28x%29%3D0%0A%20%20%20%20t%3Dx%5E2%3A%0A%20%20%20%20%20%20%20%203t-3%3D0%0A%20%20%20%20%20%20%20%20t%3D1%0A%20%20%20%20x%3D1%0A%20%20%20%20x%3D1%20%D0%B8%D0%BB%D0%B8%20x%3D-1).
The checker maps each intermediate set back to the original variable. Here
`t=3/4` gives two values of x. Leaving out either one changes the solution set.

For `x^x` on the positive real axis, take the logarithm before differentiating.
The result of differentiating `ln(f)` is `f′/f`. Multiply by f to obtain f′.
[Correct the derivative](https://legostin.github.io/stepcas/#m=check&lang=en&topic=study-variable-power-2&q=study%28x%5Ex%29%0AD%28f%29%3Dx%3E0%0Aln%28f%29%3Dx*ln%28x%29%0A%20%20%20%20f%27%2Ff%3Dln%28x%29%0Af%27%3Df*%281%2Bln%28x%29%29%0Aincreasing%3A%20x%3E1%2Fe%0Adecreasing%3A%20%280%3B1%2Fe%29%0Amin%3D1%2Fe%0Amax%3D%E2%88%85%0AE%28f%29%3D%5Be%5E%28-1%2Fe%29%3Binf%29)
or [исправьте производную](https://legostin.github.io/stepcas/#m=check&lang=ru&topic=study-variable-power-2&q=%D0%B8%D1%81%D1%81%D0%BB%D0%B5%D0%B4%D0%BE%D0%B2%D0%B0%D1%82%D1%8C%28x%5Ex%29%0AD%28f%29%3Dx%3E0%0Aln%28f%29%3Dx*ln%28x%29%0A%20%20%20%20f%27%2Ff%3Dln%28x%29%0Af%27%3Df*%281%2Bln%28x%29%29%0A%D0%B2%D0%BE%D0%B7%D1%80%D0%B0%D1%81%D1%82%D0%B0%D0%B5%D1%82%3A%20x%3E1%2Fe%0A%D1%83%D0%B1%D1%8B%D0%B2%D0%B0%D0%B5%D1%82%3A%20%280%3B1%2Fe%29%0Amin%3D1%2Fe%0Amax%3D%E2%88%85%0AE%28f%29%3D%5Be%5E%28-1%2Fe%29%3Binf%29).

```text
исследовать(x^x)
D(f)=x>0
ln(f)=x*ln(x)
    f'/f=1+ln(x)
f'=f*(1+ln(x))

возрастает: x>1/e
убывает: (0;1/e)
min=1/e
max=∅
E(f)=[e^(-1/e);inf)
```

The exact study can succeed even when some charts are unknown. For example,
`x^(1/x)` has a certified maximum at e, while its curvature chart is unavailable.
See [supported studies](docs/API.md#checking-function-studies) for the current limits.

### Checking limits

Start with `lim(expression, x, point)`. Write `0-` or `0+` to specify a side,
and `inf` or `-inf` for infinity. Blank lines and indentation are welcome.
The checker also accepts arrow notation such as `lim(x→2) (x^2-4)/(x-2)`.

[Try a removable discontinuity](https://legostin.github.io/stepcas/#m=check&lang=en&topic=lim-cancel-1&q=lim%28%28x%5E2-4%29%2F%28x-2%29%2C%20x%2C%202%29%0Ax%5E2-4%3D%28x-2%29*%28x%2B2%29%0A%3Dx%2B2%0A%3D4).
[Пример с сокращением дроби](https://legostin.github.io/stepcas/#m=check&lang=ru&topic=lim-cancel-1&q=lim%28%28x%5E2-4%29%2F%28x-2%29%2C%20x%2C%202%29%0Ax%5E2-4%3D%28x-2%29*%28x%2B2%29%0A%3Dx%2B2%0A%3D4).

```text
lim((x^2-4)/(x-2), x, 2)
x^2-4=(x-2)*(x+2)
=x+2
=4
```

A bare expression like `=x+2` has to equal the function near the point.
A line like `=lim(2x, x, 2)` claims only that the limits agree.
A line like `sin(x) ~ x` claims that the ratio tends to one.
An equivalent can be used in a product or quotient. In a difference the leading
terms can cancel. [Find the mistake](https://legostin.github.io/stepcas/#m=check&lang=en&topic=lim-hopital-3&q=lim%28%28x-sin%28x%29%29%2Fx%5E3%2C%20x%2C%200%29%0A%20%20sin%28x%29%20~%20x%0A%0A%20%20%3Dlim%28%28x-x%29%2Fx%5E3%2C%20x%2C%200%29%0A%3D1%2F6)
in a derivation that ends with the correct answer.

Use separate blocks to work out the [two directions](https://legostin.github.io/stepcas/#m=check&lang=en&topic=lim-sides-3&q=lim%28abs%28x%29%2Fx%2Cx%2C0%29%0A%0Aleft%3A%0A%20%20abs%28x%29%3D-x%0A%20%20%3D%20-1%0Aright%3A%0A%20%20abs%28x%29%3Dx%0A%20%20%3D%201%0A%0Adoes%20not%20exist).
Finish with the common value or `does not exist`. The Russian version accepts
`слева`, `справа` and `не существует`.

```text
lim(abs(x)/x,x,0)

слева:
  abs(x)=-x
  = -1
справа:
  abs(x)=x
  = 1

не существует
```

[Исправить ошибку в ветке слева](https://legostin.github.io/stepcas/#m=check&lang=ru&topic=lim-sides-3&q=lim%28abs%28x%29%2Fx%2C%20x%2C%200%29%0A%0A%D1%81%D0%BB%D0%B5%D0%B2%D0%B0%3A%0A%20%20%20%20abs%28x%29%3Dx%0A%20%20%20%20L%3D-1%0A%0A%D1%81%D0%BF%D1%80%D0%B0%D0%B2%D0%B0%3A%0A%20%20%20%20abs%28x%29%3Dx%0A%20%20%20%20L%3D1%0A%0A%D0%BD%D0%B5%20%D1%81%D1%83%D1%89%D0%B5%D1%81%D1%82%D0%B2%D1%83%D0%B5%D1%82).
The checker reports the line in your original text, counting empty lines.

For [L’Hôpital’s rule](https://legostin.github.io/stepcas/#m=check&lang=en&topic=lim-hopital-2&q=lim%28%28e%5Ex-1-x%29%2Fx%5E2%2Cx%2C0%29%0A0%2F0%0Alhopital%28%28e%5Ex-1%29%2F%282x%29%29%0A%5B0%2F0%5D%0Alhopital%28e%5Ex%2F2%29%0A%3D1%2F2), give the full
quotient of the two derivatives. The checker verifies the form and each
derivative separately. A form such as `[0/0]` is an intermediate observation.

```text
lim((e^x-1-x)/x^2,x,0)
0/0
lhopital((e^x-1)/(2x))
[0/0]
lhopital(e^x/2)
=1/2
```

[Два применения правила Лопиталя](https://legostin.github.io/stepcas/#m=check&lang=ru&topic=lim-hopital-2&q=lim%28%28e%5Ex-1-x%29%2Fx%5E2%2Cx%2C0%29%0A0%2F0%0A%D0%BB%D0%BE%D0%BF%D0%B8%D1%82%D0%B0%D0%BB%D1%8C%28%28e%5Ex-1%29%2F%282x%29%29%0A%5B0%2F0%5D%0A%D0%BB%D0%BE%D0%BF%D0%B8%D1%82%D0%B0%D0%BB%D1%8C%28e%5Ex%2F2%29%0A%3D1%2F2).
See the [API guide](docs/API.md#checking-limits) for supported expressions and limitations.

### Checking integrals

Write `int(f, x)` for an indefinite integral. Use `int(f, x, a, b)` for an integral
from a to b. You can also paste `∫ f dx` or `∫[a;b] f dx`. Indentation and blank lines
are fine. The first line contains the task, and `I` denotes its integral.

Here is [a substitution](https://legostin.github.io/stepcas/#m=check&lang=en&topic=int-sub-2&q=%E2%88%AB%202x*cos%28x%5E2%29%20dx%0A%0A%20%20u%3Dx%5E2%0A%20%20du%3D2x%20dx%0AI%3D%E2%88%AB%20cos%28u%29%20du%0A%3Dsin%28u%29%2BC%0A%3Dsin%28x%5E2%29%2BC) with the differential on a separate line.
[Открыть пример с заменой переменной](https://legostin.github.io/stepcas/#m=check&lang=ru&topic=int-sub-2&q=%E2%88%AB%202x*cos%28x%5E2%29%20dx%0A%0A%20%20u%3Dx%5E2%0A%20%20du%3D2x%20dx%0AI%3D%E2%88%AB%20cos%28u%29%20du%0A%3Dsin%28u%29%2BC%0A%3Dsin%28x%5E2%29%2BC).

```text
∫ 2x*cos(x^2) dx

  u=x^2
  du=2x dx
I=∫ cos(u) du
=sin(u)+C
=sin(x^2)+C
```

The checker substitutes back and differentiates. A correct primitive earns credit
for that step. To complete the indefinite integral, return to the original variable
and include an arbitrary constant. On disconnected domains it can be chosen separately
on each interval. For example, `ln(abs(x))+C` covers both sides of zero for `1/x`.
Using `ln(x)+C` loses the negative half-line.

For [integration by parts](https://legostin.github.io/stepcas/#m=check&lang=en&topic=int-parts-2&q=int%28x*cos%28x%29%2C%20x%29%0Au%3Dx%0Adv%3Dcos%28x%29%20dx%0Adu%3Ddx%0Av%3Dsin%28x%29%0AI%3Du*v-%E2%88%AB%20v%20du%0A%3Dx*sin%28x%29%2Bcos%28x%29%2BC) you can write each factor on its own line.
[Открыть пример интегрирования по частям](https://legostin.github.io/stepcas/#m=check&lang=ru&topic=int-parts-2&q=int%28x*cos%28x%29%2C%20x%29%0Au%3Dx%0Adv%3Dcos%28x%29%20dx%0Adu%3Ddx%0Av%3Dsin%28x%29%0AI%3Du*v-%E2%88%AB%20v%20du%0A%3Dx*sin%28x%29%2Bcos%28x%29%2BC).

```text
int(x*cos(x), x)
    u=x
    dv=cos(x) dx
    du=dx
    v=sin(x)

I=u*v-∫ v du
=x*sin(x)+cos(x)+C
```

A substitution in a definite integral also changes the limits.
[Find the incorrect upper limit](https://legostin.github.io/stepcas/#m=check&lang=en&topic=int-bounds-2&q=int%282x*cos%28x%5E2%29%2C%20x%2C%200%2C%202%29%0Au%3Dx%5E2%0Adu%3D2x%20dx%0AI%3Dint%28cos%28u%29%2C%20u%2C%200%2C%204%29%0A%3D%5Bsin%28u%29%5D_0%5E2%0AI%3Dsin%284%29) or
[найти ошибку в верхнем пределе](https://legostin.github.io/stepcas/#m=check&lang=ru&topic=int-bounds-2&q=int%282x*cos%28x%5E2%29%2C%20x%2C%200%2C%202%29%0Au%3Dx%5E2%0Adu%3D2x%20dx%0AI%3Dint%28cos%28u%29%2C%20u%2C%200%2C%204%29%0A%3D%5Bsin%28u%29%5D_0%5E2%0AI%3Dsin%284%29).
The checker flags line 5 even though the final value is correct. Here is the full derivation.

```text
int(2x*cos(x^2), x, 0, 2)
  u=x^2
  du=2x dx

  u(0)=0
  u(2)=4

I=int(cos(u), u, 0, 4)
=[sin(u)]_0^4
=sin(4)
```

For an improper integral, use a limit of the primitive. Try
[an infinite endpoint](https://legostin.github.io/stepcas/#m=check&lang=en&topic=int-improper-1&q=int%281%2Fx%5E2%2C%20x%2C%201%2C%20inf%29%0AF%28x%29%3D-1%2Fx%0Alim%28F%28x%29%2C%20x%2C%20inf%29%3D0%0AF%281%29%3D-1%0AI%3D0-%28-1%29%3D1) or
[особенность на нижней границе](https://legostin.github.io/stepcas/#m=check&lang=ru&topic=int-improper-2&q=int%281%2Fsqrt%28x%29%2C%20x%2C%200%2C%201%29%0AF%28x%29%3D2sqrt%28x%29%0Alim%28F%28x%29%2C%20x%2C%200%2B%29%3D0%0AF%281%29%3D2%0AI%3D2-0%3D2).
A pole inside the interval needs separate one-sided checks. In particular,
`int(1/x, x, -1, 1)` diverges. Subtracting the two endpoint values would hide the pole.
See the [API guide](docs/API.md#checking-integrals) for supported forms and limits.

### Checking derivatives and tangents

Start with a function. You can name the factors, take their derivatives on separate lines
and use a leading `=` to continue the previous calculation.

```text
f(x)=x^2*sin(3x)

  u=x^2
  u'=2x

  v=sin(3x)
  v'=3cos(3x)

f'=u'v+uv'
=2x*sin(3x)+3x^2*cos(3x)
```

[Open the product rule](https://legostin.github.io/stepcas/#m=check&lang=en&topic=diff-product-2&q=f%28x%29%3Dx%5E2*sin%283x%29%0A%0A%20%20u%3Dx%5E2%0A%20%20u%27%3D2x%0A%0A%20%20v%3Dsin%283x%29%0A%20%20v%27%3D3cos%283x%29%0A%0Af%27%3Du%27v%2Buv%27%0A%3D2x*sin%283x%29%2B3x%5E2*cos%283x%29) or
[разобрать производную произведения](https://legostin.github.io/stepcas/#m=check&lang=ru&topic=diff-product-2&q=f%28x%29%3Dx%5E2*sin%283x%29%0A%0A%20%20u%3Dx%5E2%0A%20%20u%27%3D2x%0A%0A%20%20v%3Dsin%283x%29%0A%20%20v%27%3D3cos%283x%29%0A%0Af%27%3Du%27v%2Buv%27%0A%3D2x*sin%283x%29%2B3x%5E2*cos%283x%29).
For another example, find the missing factor on line 5 in
[English](https://legostin.github.io/stepcas/#m=check&lang=en&topic=diff-chain-1&q=f%28x%29%3Dsin%28x%5E2%2B1%29%0A%20%20u%3Dx%5E2%2B1%0A%20%20u%27%3D2x%0A%0Af%27%28x%29%3Dcos%28u%29%0A%3D2x*cos%28x%5E2%2B1%29) or [Russian](https://legostin.github.io/stepcas/#m=check&lang=ru&topic=diff-chain-1&q=f%28x%29%3Dsin%28x%5E2%2B1%29%0A%20%20u%3Dx%5E2%2B1%0A%20%20u%27%3D2x%0A%0Af%27%28x%29%3Dcos%28u%29%0A%3D2x*cos%28x%5E2%2B1%29).
The last line is correct. The checker still points to the first error.
Replace `f'(x)=cos(u)` with `f'(x)=cos(u)*u'` to finish the solution.

For a tangent, compute the ordinate and slope separately. Both the point-slope
form and the slope-intercept form work.

```text
f(x)=x^2; tangent(3)
  f(3)=9
  f'(x)=2x
  f'(3)=6

y-9=6(x-3)
y=6x-9
```

[Try the same tangent using k and b](https://legostin.github.io/stepcas/#m=check&lang=en&topic=diff-tangent-1&q=f%28x%29%3Dx%5E2%3B%20tangent%283%29%0A%20%20f%283%29%3D9%0A%20%20f%27%28x%29%3D2x%0A%20%20f%27%283%29%3D6%0A%0Ak%3Df%27%283%29%0Ab%3D9-6*3%3D-9%0Ay%3Dkx%2Bb%3D6x-9) or
[найти касательную через k и b](https://legostin.github.io/stepcas/#m=check&lang=ru&topic=diff-tangent-1&q=f%28x%29%3Dx%5E2%3B%20%D0%BA%D0%B0%D1%81%D0%B0%D1%82%D0%B5%D0%BB%D1%8C%D0%BD%D0%B0%D1%8F%283%29%0A%20%20f%283%29%3D9%0A%20%20f%27%28x%29%3D2x%0A%20%20f%27%283%29%3D6%0A%0Ak%3Df%27%283%29%0Ab%3D9-6*3%3D-9%0Ay%3Dkx%2Bb%3D6x-9).
In **Derivatives**, enter the point alone for the slope or select **Tangent line** for the equation.

| Goal | First line | An accepted final line |
|---|---|---|
| Slope | `f(x)=x^3-2x; f'(-2)` | `f'(-2)=10` |
| Second derivative | `f(x)=x*e^x; f''(x)` | `f''=(x+2)*e^x` |
| Partial derivative | `f(x,y)=x^2 y+y^3; df/dy` | `df/dy=x^2+3y^2` |

Use `D(f)` and `D(f')` to state domains. For `f(x)=sqrt(x)`, zero belongs to the
function's domain and the two-sided derivative requires `x>0`. For `f(x)=x^2`,
writing `f'=2x^2/x` loses the point 0. In contrast to the corner of `abs(x)`, the
[graph of sin(x)·|x|](https://legostin.github.io/stepcas/#m=derivative&lang=en&q=sin%28x%29*abs%28x%29&at=0&tangent=1)
has a horizontal tangent at zero. The solver compares the left and right derivatives.
See the [API guide](docs/API.md#checking-derivatives)
for supported notation and limits.

### Exact real roots of a cubic

In `x^3-3x^2+1=0`, set `x=t+1`. The quadratic term disappears and the new
equation is `t^3-3t-1=0`. Putting `t=2cos(phi)` gives `cos(3phi)=1/2`.
One angle gives one root. Shifting it by a third of a turn in each direction
gives the other two. Each original root is one greater than the corresponding
root of the reduced equation.

```text
x^3-3x^2+1=0
s=1
x=t+s
t^3-3t-1=0
p=-3, q=-1
D=81
h=1
t=2h*cos(phi)
2h^3(4cos(phi)^3-3cos(phi))=-q
k=cos(3phi)=-q/(2h^3)=1/2
theta=pi/9
x_1=s+2cos(theta)
x_2=s+2cos(theta+2pi/3)
x_3=s+2cos(theta-2pi/3)
```

Try [the full calculation](https://legostin.github.io/stepcas/#m=check&lang=en&topic=cubic-angle-eq-2&q=x%5E3-3x%5E2%2B1%3D0%0As%3D1%0Ax%3Dt%2Bs%0At%5E3-3t-1%3D0%0Ap%3D-3%2C%20q%3D-1%0AD%3D81%0Ah%3D1%0At%3D2h*cos%28phi%29%0A2h%5E3%284cos%28phi%29%5E3-3cos%28phi%29%29%3D-q%0Ak%3Dcos%283phi%29%3D-q%2F%282h%5E3%29%3D1%2F2%0Atheta%3Dpi%2F9%0Ax_1%3Ds%2B2cos%28theta%29%0Ax_2%3Ds%2B2cos%28theta%2B2pi%2F3%29%0Ax_3%3Ds%2B2cos%28theta-2pi%2F3%29) and [расчёт через тройной угол](https://legostin.github.io/stepcas/#m=check&lang=ru&topic=cubic-angle-eq-2&q=x%5E3-3x%5E2%2B1%3D0%0As%3D1%0Ax%3Dt%2Bs%0At%5E3-3t-1%3D0%0Ap%3D-3%2C%20q%3D-1%0AD%3D81%0Ah%3D1%0At%3D2h*cos%28phi%29%0A2h%5E3%284cos%28phi%29%5E3-3cos%28phi%29%29%3D-q%0Ak%3Dcos%283phi%29%3D-q%2F%282h%5E3%29%3D1%2F2%0Atheta%3Dpi%2F9%0Ax_1%3Ds%2B2cos%28theta%29%0Ax_2%3Ds%2B2cos%28theta%2B2pi%2F3%29%0Ax_3%3Ds%2B2cos%28theta-2pi%2F3%29).
If you prefer separate indices, write `t_1`, `t_2`, `t_3` first, then
`x_1=s+t_1`, `x_2=s+t_2`, `x_3=s+t_3`. See
[both sets of indices](https://legostin.github.io/stepcas/#m=check&lang=en&topic=cubic-angle-eq-2&q=x%5E3-3x%5E2%2B1%3D0%0As%3D1%0Ax%3Dt%2Bs%0At%5E3-3t-1%3D0%0At_1%3D2cos%28pi%2F9%29%2C%20t_2%3D-2cos%282pi%2F9%29%2C%20t_3%3D-2cos%284pi%2F9%29%0Ax_1%3Ds%2Bt_1%0Ax_2%3Ds%2Bt_2%0Ax_3%3Ds%2Bt_3) and [индексы до и после замены](https://legostin.github.io/stepcas/#m=check&lang=ru&topic=cubic-angle-eq-2&q=x%5E3-3x%5E2%2B1%3D0%0As%3D1%0Ax%3Dt%2Bs%0At%5E3-3t-1%3D0%0At_1%3D2cos%28pi%2F9%29%2C%20t_2%3D-2cos%282pi%2F9%29%2C%20t_3%3D-2cos%284pi%2F9%29%0Ax_1%3Ds%2Bt_1%0Ax_2%3Ds%2Bt_2%0Ax_3%3Ds%2Bt_3).

When the monic cubic has negative discriminant there is only one real root.
For Cardano’s formula use `R=-D/108`. The product of the two real cube roots
must be `-p/3`. Either order works.

```text
x^3-3x=4
p=-3, q=-4
t^3+p*t+q=0
D=-324<0
R=(q/2)^2+(p/3)^3=3
t=u+v
u*v=-p/3
u^3+v^3=-q
u^3*v^3=(-p/3)^3
u^3=-q/2+sqrt(R)
v^3=-q/2-sqrt(R)
u=cbrt(-q/2+sqrt(R))=cbrt(2+sqrt(3))
v=cbrt(-q/2-sqrt(R))
x=u+v
```

In [this incorrect attempt](https://legostin.github.io/stepcas/#m=check&lang=en&topic=cubic-cardano-eq-1&q=x%5E3-3x%3D4%0Ap%3D-3%2C%20q%3D-4%0At%5E3%2Bp*t%2Bq%3D0%0AD%3D-324%3C0%0AR%3D%28q%2F2%29%5E2%2B%28p%2F3%29%5E3%3D3%0At%3Du%2Bv%0Au*v%3Dp%2F3%0Au%5E3%2Bv%5E3%3D-q%0Au%5E3*v%5E3%3D%28-p%2F3%29%5E3%0Au%5E3%3D-q%2F2%2Bsqrt%28R%29%0Av%5E3%3D-q%2F2-sqrt%28R%29%0Au%3Dcbrt%28-q%2F2%2Bsqrt%28R%29%29%3Dcbrt%282%2Bsqrt%283%29%29%0Av%3Dcbrt%28-q%2F2-sqrt%28R%29%29%0Ax%3Du%2Bv) and [примере с ошибкой](https://legostin.github.io/stepcas/#m=check&lang=ru&topic=cubic-cardano-eq-1&q=x%5E3-3x%3D4%0Ap%3D-3%2C%20q%3D-4%0At%5E3%2Bp*t%2Bq%3D0%0AD%3D-324%3C0%0AR%3D%28q%2F2%29%5E2%2B%28p%2F3%29%5E3%3D3%0At%3Du%2Bv%0Au*v%3Dp%2F3%0Au%5E3%2Bv%5E3%3D-q%0Au%5E3*v%5E3%3D%28-p%2F3%29%5E3%0Au%5E3%3D-q%2F2%2Bsqrt%28R%29%0Av%5E3%3D-q%2F2-sqrt%28R%29%0Au%3Dcbrt%28-q%2F2%2Bsqrt%28R%29%29%3Dcbrt%282%2Bsqrt%283%29%29%0Av%3Dcbrt%28-q%2F2-sqrt%28R%29%29%0Ax%3Du%2Bv) the product on
line 7 has the wrong sign. Change it to `u*v=-p/3` and check again. The checker
also tests each equality inside a chain and rejects a repeated root when the
discriminant is nonzero.

For a three-variable problem, keep the indices of the auxiliary cubic separate
from the final coordinates. In [the six orders](https://legostin.github.io/stepcas/#m=check&lang=en&topic=triple-cubic-system-2&q=x%2By%2Bz%3D3%20and%20xy%2Bxz%2Byz%3D0%20and%20xyz%3D-1%0At%5E3-3t%5E2%2B1%3D0%0As%3D1%0At%3Dr%2Bs%0Ar%5E3-3r-1%3D0%0Ar_1%3D2cos%28pi%2F9%29%0Ar_2%3D-2cos%282pi%2F9%29%0Ar_3%3D-2cos%284pi%2F9%29%0At_1%3Ds%2Br_1%2C%20t_2%3Ds%2Br_2%2C%20t_3%3Ds%2Br_3%0Ax%3Dt_1%3A%0A%20%20%28t_2%3Bt_3%29%20or%20%28t_3%3Bt_2%29%0A%0Ax%3Dt_2%3A%0A%20%20%28t_1%3Bt_3%29%20or%20%28t_3%3Bt_1%29%0A%0Ax%3Dt_3%3A%0A%20%20%28t_1%3Bt_2%29%20or%20%28t_2%3Bt_1%29) and [шести перестановках](https://legostin.github.io/stepcas/#m=check&lang=ru&topic=triple-cubic-system-2&q=x%2By%2Bz%3D3%20%D0%B8%20xy%2Bxz%2Byz%3D0%20%D0%B8%20xyz%3D-1%0At%5E3-3t%5E2%2B1%3D0%0As%3D1%0At%3Dr%2Bs%0Ar%5E3-3r-1%3D0%0Ar_1%3D2cos%28pi%2F9%29%0Ar_2%3D-2cos%282pi%2F9%29%0Ar_3%3D-2cos%284pi%2F9%29%0At_1%3Ds%2Br_1%2C%20t_2%3Ds%2Br_2%2C%20t_3%3Ds%2Br_3%0Ax%3Dt_1%3A%0A%20%20%28t_2%3Bt_3%29%20%D0%B8%D0%BB%D0%B8%20%28t_3%3Bt_2%29%0A%0Ax%3Dt_2%3A%0A%20%20%28t_1%3Bt_3%29%20%D0%B8%D0%BB%D0%B8%20%28t_3%3Bt_1%29%0A%0Ax%3Dt_3%3A%0A%20%20%28t_1%3Bt_2%29%20%D0%B8%D0%BB%D0%B8%20%28t_2%3Bt_1%29)
the shift `t=r+s` is followed by three cases `x=t_1:`, `x=t_2:` and `x=t_3:`.
Each case must give both remaining orders of `y` and `z`.

### Checking the quadratic discriminant

You can show the intermediate arithmetic. If you change `25-24`
to `25-22`, the checker flags line 3 and shows where the two sides disagree. In that step
`b^2-4ac` evaluates to 1 and `25-22` evaluates to 3. The correct roots on the last two lines
cannot hide the earlier mistake. See [a wrong subtraction](https://legostin.github.io/stepcas/#m=check&lang=en&topic=quad-work-eq-2&q=x%5E2-5x%2B6%3D0%0Aa%3D1%2C%20b%3D-5%2C%20c%3D6%0AD%3Db%5E2-4ac%3D25-22%3D1%3E0%0Ax_1%3D%28-b-sqrt%28D%29%29%2F%282a%29%3D2%0Ax_2%3D%28-b%2Bsqrt%28D%29%29%2F%282a%29%3D3)
or [ошибку внутри строки](https://legostin.github.io/stepcas/#m=check&lang=ru&topic=quad-work-eq-2&q=x%5E2-5x%2B6%3D0%0Aa%3D1%2C%20b%3D-5%2C%20c%3D6%0AD%3Db%5E2-4ac%3D25-22%3D1%3E0%0Ax_1%3D%28-b-sqrt%28D%29%29%2F%282a%29%3D2%0Ax_2%3D%28-b%2Bsqrt%28D%29%29%2F%282a%29%3D3).

```text
x^2-5x+6=0
a=1, b=-5, c=6
D=b^2-4ac=25-24=1>0
x_1=(-b-sqrt(D))/(2a)=2
x_2=(-b+sqrt(D))/(2a)=3
```

Try [the calculation in English](https://legostin.github.io/stepcas/#m=check&lang=en&topic=quad-work-eq-2&q=x%5E2-5x%2B6%3D0%0Aa%3D1%2C%20b%3D-5%2C%20c%3D6%0AD%3Db%5E2-4ac%3D25-24%3D1%3E0%0Ax_1%3D%28-b-sqrt%28D%29%29%2F%282a%29%3D2%0Ax_2%3D%28-b%2Bsqrt%28D%29%29%2F%282a%29%3D3) or [дискриминант по шагам](https://legostin.github.io/stepcas/#m=check&lang=ru&topic=quad-work-eq-2&q=x%5E2-5x%2B6%3D0%0Aa%3D1%2C%20b%3D-5%2C%20c%3D6%0AD%3Db%5E2-4ac%3D25-24%3D1%3E0%0Ax_1%3D%28-b-sqrt%28D%29%29%2F%282a%29%3D2%0Ax_2%3D%28-b%2Bsqrt%28D%29%29%2F%282a%29%3D3).
You can also write `x₁,₂ = (5 ± √D) / 2`. For an inequality, follow the roots with an interval,
as in [this example](https://legostin.github.io/stepcas/#m=check&lang=en&topic=quad-work-ineq-2&q=x%5E2-5x%2B6%3C%3D0%0Ax%5E2-5x%2B6%3D0%0AD%3D1%0Ax_1%3D2%0Ax_2%3D3%0A%5Bx_1%3Bx_2%5D).

**Finding y for each x.** Number the equations you change, then start a case for each root.
Names such as `x_1` refer to the values you computed. Indent the steps below each case heading.
You can use spaces or tabs and leave blank lines anywhere.

```text
x+y=5 and xy=6
1) y=5-x
2) x^2-5x+6=0
D=25-24=1
x_1=2
x_2=3

x=x_1:
  y=3
x=x_2:
  y=2
```

Open [the system in English](https://legostin.github.io/stepcas/#m=check&lang=en&topic=quad-work-eq-2&q=x%2By%3D5%20and%20xy%3D6%0A1%29%20y%3D5-x%0A2%29%20x%5E2-5x%2B6%3D0%0AD%3D25-24%3D1%0Ax_1%3D2%0Ax_2%3D3%0A%0Ax%3Dx_1%3A%0A%20%20y%3D3%0Ax%3Dx_2%3A%0A%20%20y%3D2) or [систему на русском](https://legostin.github.io/stepcas/#m=check&lang=ru&topic=quad-work-eq-2&q=x%2By%3D5%20%D0%B8%20xy%3D6%0A1%29%20y%3D5-x%0A2%29%20x%5E2-5x%2B6%3D0%0AD%3D25-24%3D1%0Ax_1%3D2%0Ax_2%3D3%0A%0Ax%3Dx_1%3A%0A%20%20y%3D3%0Ax%3Dx_2%3A%0A%20%20y%3D2).

**Scaled reciprocal quartics.** In `x^4-5x^3+7x^2-10x+4=0`, zero cannot be a root.
Divide by `x^2` and use `t=x+2/x`. Each value of `t` gives a new quadratic in `x` with its own
discriminant. The first case has no real roots. The second has two.

```text
x^4-5x^3+7x^2-10x+4=0

x^2+4/x^2-5(x+2/x)+7=0
t=x+2/x
t^2-5t+3=0
D=25-12=13
t_1=(5-sqrt(D))/2
t_2=(5+sqrt(D))/2

t=t_1:
  x^2-t_1*x+2=0
  D=t_1^2-8<0
  ∅

t=t_2:
  x^2-t_2*x+2=0
  D=t_2^2-8>0
  x_1=(t_2-sqrt(D))/2
  x_2=(t_2+sqrt(D))/2
```

Try [both branches](https://legostin.github.io/stepcas/#m=check&lang=en&topic=quad-reciprocal-eq-2&q=x%5E4-5x%5E3%2B7x%5E2-10x%2B4%3D0%0A%0Ax%5E2%2B4%2Fx%5E2-5%28x%2B2%2Fx%29%2B7%3D0%0At%3Dx%2B2%2Fx%0At%5E2-5t%2B3%3D0%0AD%3D25-12%3D13%0At_1%3D%285-sqrt%28D%29%29%2F2%0At_2%3D%285%2Bsqrt%28D%29%29%2F2%0A%0At%3Dt_1%3A%0A%20%20x%5E2-t_1*x%2B2%3D0%0A%20%20D%3Dt_1%5E2-8%3C0%0A%20%20%E2%88%85%0A%0At%3Dt_2%3A%0A%20%20x%5E2-t_2*x%2B2%3D0%0A%20%20D%3Dt_2%5E2-8%3E0%0A%20%20x_1%3D%28t_2-sqrt%28D%29%29%2F2%0A%20%20x_2%3D%28t_2%2Bsqrt%28D%29%29%2F2), [обе ветви на русском](https://legostin.github.io/stepcas/#m=check&lang=ru&topic=quad-reciprocal-eq-2&q=x%5E4-5x%5E3%2B7x%5E2-10x%2B4%3D0%0A%0Ax%5E2%2B4%2Fx%5E2-5%28x%2B2%2Fx%29%2B7%3D0%0At%3Dx%2B2%2Fx%0At%5E2-5t%2B3%3D0%0AD%3D25-12%3D13%0At_1%3D%285-sqrt%28D%29%29%2F2%0At_2%3D%285%2Bsqrt%28D%29%29%2F2%0A%0At%3Dt_1%3A%0A%20%20x%5E2-t_1*x%2B2%3D0%0A%20%20D%3Dt_1%5E2-8%3C0%0A%20%20%E2%88%85%0A%0At%3Dt_2%3A%0A%20%20x%5E2-t_2*x%2B2%3D0%0A%20%20D%3Dt_2%5E2-8%3E0%0A%20%20x_1%3D%28t_2-sqrt%28D%29%29%2F2%0A%20%20x_2%3D%28t_2%2Bsqrt%28D%29%29%2F2)
or [найдите ошибку в вычислении дискриминанта](https://legostin.github.io/stepcas/#m=check&lang=ru&topic=quad-reciprocal-eq-2&q=x%5E4-5x%5E3%2B7x%5E2-10x%2B4%3D0%0A%0Ax%5E2%2B4%2Fx%5E2-5%28x%2B2%2Fx%29%2B7%3D0%0At%3Dx%2B2%2Fx%0At%5E2-5t%2B3%3D0%0AD%3D25-12%3D13%0At_1%3D%285-sqrt%28D%29%29%2F2%0At_2%3D%285%2Bsqrt%28D%29%29%2F2%0A%0At%3Dt_1%3A%0A%20%20x%5E2-t_1*x%2B2%3D0%0A%20%20D%3Dt_1%5E2-9%3C0%0A%20%20%E2%88%85%0A%0At%3Dt_2%3A%0A%20%20x%5E2-t_2*x%2B2%3D0%0A%20%20D%3Dt_2%5E2-8%3E0%0A%20%20x_1%3D%28t_2-sqrt%28D%29%29%2F2%0A%20%20x_2%3D%28t_2%2Bsqrt%28D%29%29%2F2).

Try [substitution in English](https://legostin.github.io/stepcas/#m=check&lang=en&topic=shifted-power-eq-1&q=x%5E4-5x%5E2%2B4%3D0%0Alet%20t%3Dx%5E2%0At%5E2-5t%2B4%3D0%0A%28t-1%29%28t-4%29%3D0%0At%3D1%20or%20t%3D4%0A%0At%3D1%3A%0A%20%20x%5E2%3D1%0A%20%20x%3D%C2%B11%0A%0At%3D4%3A%0A%20%20x%5E2%3D4%0A%20%20x%3D%C2%B12)
or [замена переменной на русском](https://legostin.github.io/stepcas/#m=check&lang=ru&topic=shifted-power-eq-1&q=x%5E4-5x%5E2%2B4%3D0%0A%D0%BF%D1%83%D1%81%D1%82%D1%8C%20t%3Dx%5E2%0At%5E2-5t%2B4%3D0%0A%28t-1%29%28t-4%29%3D0%0At%3D1%20%D0%B8%D0%BB%D0%B8%20t%3D4%0A%0At%3D1%3A%0A%20%20x%5E2%3D1%0A%20%20x%3D%C2%B11%0A%0At%3D4%3A%0A%20%20x%5E2%3D4%0A%20%20x%3D%C2%B12).
Write the new letter on a separate line. Finish each branch in the original variable.

```text
x^4-5x^2+4=0
let t=x^2
t^2-5t+4=0
(t-1)(t-4)=0
t=1 or t=4

t=1:
  x^2=1
  x=±1

t=4:
  x^2=4
  x=±2
```

The checker accepts `t=x²`, `let t=x²` and `пусть t=x²`. At `t=1 or t=4` the work is correct
and still needs back substitution. Writing just `x=1` in the first branch loses `x=-1`.
For a system, [use two letters for the square roots](https://legostin.github.io/stepcas/#m=check&lang=ru&topic=combined-root-system-3&q=sqrt%28x%29%2Bsqrt%28y%29%3D5%20%D0%B8%20x%2By%3D13%0Au%3Dsqrt%28x%29%0Av%3Dsqrt%28y%29%0Au%2Bv%3D5%20%D0%B8%20u%5E2%2Bv%5E2%3D13%0A2%29%20uv%3D6%0A1%29%20v%3D5-u%0A2%29%20u%285-u%29%3D6%0A2%29%20u%3D2%20%D0%B8%D0%BB%D0%B8%20u%3D3%0A%0Au%3D2%3A%0A%20%20v%3D3%0A%20%20x%3D4%20%D0%B8%20y%3D9%0A%0Au%3D3%3A%0A%20%20v%3D2%0A%20%20x%3D9%20%D0%B8%20y%3D4)
and recover a pair in each branch. The checker compares the original pairs throughout.

For separate cases use `or`. For equations that must hold together use `and`. Number the part you want to
change and the other parts stay in place.

```js
checkSolution(['x(x-2)=0', 'x=0 or x-2=0']).complete;                // false
checkSolution(['x(x-2)=0', 'x=0 or x-2=0', '2) x=2']).complete;      // true

const system = checkSolution([
    'x+y=5 and x-y=1',
    '1) 2x=6',     // add the two equations, replacing the first
    '1) x=3',
    '2) 3-y=1',    // substitute into the second
    '2) y=2',
]);
system.complete;  // true
```

For a nonlinear system each step must preserve the **pairs** of values. Keep the substitution in place
while solving the quadratic, then pair each root with its own second coordinate.

```js
const work = checkSolution([
    'x+y=5 and xy=6',
    '1) y=5-x',
    '2) x(5-x)=6',
    '2) x^2-5x+6=0',
    '2) x=2 or x=3',
    '(2, 3) or (3, 2)',
]);
work.complete;  // true
checkStep('x+y=5 and xy=6', '(2, 3)').checks[0].code;  // 'lost-pairs'
```

You can paste a list of pairs such as `(2, 3), (3, 2)` or `(2; 3); (3; 2)` directly from the solver.
For a linear system with infinitely many solutions, give all coordinates and declare the free parameters.
For example, `x+2y=3 and 2x+4y=6` accepts `(3-2t, t), t ∈ R`. The checker verifies that the family covers
the whole solution set.

You can also give each case its own block. A heading such as `x=2:` keeps that value in effect for every
indented line. A blank line leaves the block open. Return to the level of the heading to start the next case.

```text
x+y=5 and xy=6
1) y=5-x
2) x(5-x)=6
2) x^2-5x+6=0
2) x=2 or x=3

x=2:
  y=5-2
  y=3

x=3:
  y=5-3
  y=2
```

Try the [English example](https://legostin.github.io/stepcas/#m=check&lang=en&q=x%2By%3D5%20and%20xy%3D6%0A1%29%20y%3D5-x%0A2%29%20x%285-x%29%3D6%0A2%29%20x%5E2-5x%2B6%3D0%0A2%29%20x%3D2%20or%20x%3D3%0A%0Ax%3D2%3A%0A%20%20y%3D5-2%0A%20%20y%3D3%0A%0Ax%3D3%3A%0A%20%20y%3D5-3%0A%20%20y%3D2)
or the [Russian example](https://legostin.github.io/stepcas/#m=check&lang=ru&q=x%2By%3D5%20%D0%B8%20xy%3D6%0A1%29%20y%3D5-x%0A2%29%20x%285-x%29%3D6%0A2%29%20x%5E2-5x%2B6%3D0%0A2%29%20x%3D2%20%D0%B8%D0%BB%D0%B8%20x%3D3%0A%0Ax%3D2%3A%0A%20%20y%3D5-2%0A%20%20y%3D3%0A%0Ax%3D3%3A%0A%20%20y%3D5-3%0A%20%20y%3D2).
Both input languages work with either feedback language.

**Systems with a sum and a product** can use Viète’s formulas. If `u=x+y` and
`v=xy`, both numbers solve `t²-ut+v=0`. Here the sum of cubes is `u³-3uv`.
Write the two roots on separate lines and use their names in the answer.

```text
x^3+y^3=35 and xy=6

u=x+y and v=xy
1) u^3-3uv=35
2) v=6
1) u^3-18u-35=0
1) (u-5)(u^2+5u+7)=0
1) u=5

t^2-5t+6=0
D=25-24=1
t_1=(5-sqrt(D))/2=2
t_2=(5+sqrt(D))/2=3

(t_1;t_2) or (t_2;t_1)
```

Try [the two orders in English](https://legostin.github.io/stepcas/#m=check&lang=en&topic=vieta-cube-system-1&q=x%5E3%2By%5E3%3D35%20and%20xy%3D6%0A%0Au%3Dx%2By%20and%20v%3Dxy%0Au%5E3-3uv%3D35%20and%20v%3D6%0A%0A1%29%20u%5E3-18u-35%3D0%0A1%29%20%28u-5%29%28u%5E2%2B5u%2B7%29%3D0%0A1%29%20u%3D5%0A%0At%5E2-5t%2B6%3D0%0AD%3D25-24%3D1%0A%28t-2%29%28t-3%29%3D0%0At%3D2%20or%20t%3D3%0A%0Ax%3D2%3A%0A%20%20y%3D5-2%0A%20%20y%3D3%0Ax%3D3%3A%0A%20%20y%3D5-3%0A%20%20y%3D2)
or [две подстановки на русском](https://legostin.github.io/stepcas/#m=check&lang=ru&topic=vieta-cube-system-1&q=x%5E3%2By%5E3%3D35%20%D0%B8%20xy%3D6%0A%0Au%3Dx%2By%20%D0%B8%20v%3Dxy%0Au%5E3-3uv%3D35%20%D0%B8%20v%3D6%0A%0A1%29%20u%5E3-18u-35%3D0%0A1%29%20%28u-5%29%28u%5E2%2B5u%2B7%29%3D0%0A1%29%20u%3D5%0A%0At%5E2-5t%2B6%3D0%0AD%3D25-24%3D1%0A%28t-2%29%28t-3%29%3D0%0At%3D2%20%D0%B8%D0%BB%D0%B8%20t%3D3%0A%0Ax%3D2%3A%0A%20%20y%3D5-2%0A%20%20y%3D3%0Ax%3D3%3A%0A%20%20y%3D5-3%0A%20%20y%3D2).
For a difference `u=x-y`, the roots are `x` and `-y`. With `v=xy` the equation becomes
`t²-ut-v=0`. Check the signs and all original denominators for each ordered pair.

**Several values of y for one x** belong in the same indented case.
Here the first branch contains three roots. Dividing by `y` would lose `(3,0)`.

```text
x^3+y^3-4(x+y)=15 and (x-3)(y-3)=0

x=3:
  27+y^3-4(3+y)=15
  y^3-4y=0
  y(y-2)(y+2)=0
  y=-2 or y=0 or y=2

x=-2:
  y=3
x=0:
  y=3
x=2:
  y=3
```

Try [finding the missing zero](https://legostin.github.io/stepcas/#m=check&lang=en&topic=vieta-cases-system-1&q=x%5E3%2By%5E3-4%28x%2By%29%3D15%20and%20%28x-3%29%28y-3%29%3D0%0A%0Ax%3D3%3A%0A%20%2027%2By%5E3-4%283%2By%29%3D15%0A%20%20y%5E3-4y%3D0%0A%20%20y%28y-2%29%28y%2B2%29%3D0%0A%20%20y%3D-2%20or%20y%3D2%0A%0Ax%3D-2%3A%0A%20%20y%3D3%0Ax%3D0%3A%0A%20%20y%3D3%0Ax%3D2%3A%0A%20%20y%3D3)
or [найти пропущенный нуль](https://legostin.github.io/stepcas/#m=check&lang=ru&topic=vieta-cases-system-1&q=x%5E3%2By%5E3-4%28x%2By%29%3D15%20%D0%B8%20%28x-3%29%28y-3%29%3D0%0A%0Ax%3D3%3A%0A%20%2027%2By%5E3-4%283%2By%29%3D15%0A%20%20y%5E3-4y%3D0%0A%20%20y%28y-2%29%28y%2B2%29%3D0%0A%20%20y%3D-2%20%D0%B8%D0%BB%D0%B8%20y%3D2%0A%0Ax%3D-2%3A%0A%20%20y%3D3%0Ax%3D0%3A%0A%20%20y%3D3%0Ax%3D2%3A%0A%20%20y%3D3).
For a longer example, [compare three possible sums](https://legostin.github.io/stepcas/#m=check&lang=en&topic=vieta-cube-system-3&q=x%5E3%2By%5E3%3D35%20and%20x%5E2%2By%5E2%3D13%0Au%3Dx%2By%20and%20v%3Dxy%0Au%5E3-3uv%3D35%20and%20u%5E2-2v%3D13%0A2%29%20v%3D%28u%5E2-13%29%2F2%0A1%29%20u%5E3-39u%2B70%3D0%0A1%29%20%28u-5%29%28u-2%29%28u%2B7%29%3D0%0A1%29%20u%3D5%20or%20u%3D2%20or%20u%3D-7%0A%0Au%3D-7%3A%0A%20%20v%3D18%0A%20%20t%5E2%2B7t%2B18%3D0%0A%20%20D%3D49-72%3D-23%3C0%0A%20%20%E2%88%85%0A%0Au%3D5%3A%0A%20%20v%3D6%0A%20%20t%5E2-5t%2B6%3D0%0A%20%20t%3D2%20or%20t%3D3%0A%20%20%282%3B3%29%20or%20%283%3B2%29%0A%0Au%3D2%3A%0A%20%20v%3D-9%2F2%0A%20%20t%5E2-2t-9%2F2%3D0%0A%20%20D%3D22%0A%20%20t%3D1%C2%B1sqrt%2822%29%2F2%0A%20%20%281-sqrt%2822%29%2F2%3B1%2Bsqrt%2822%29%2F2%29%20or%20%281%2Bsqrt%2822%29%2F2%3B1-sqrt%2822%29%2F2%29)
or [разберите три возможные суммы](https://legostin.github.io/stepcas/#m=check&lang=ru&topic=vieta-cube-system-3&q=x%5E3%2By%5E3%3D35%20%D0%B8%20x%5E2%2By%5E2%3D13%0Au%3Dx%2By%20%D0%B8%20v%3Dxy%0Au%5E3-3uv%3D35%20%D0%B8%20u%5E2-2v%3D13%0A2%29%20v%3D%28u%5E2-13%29%2F2%0A1%29%20u%5E3-39u%2B70%3D0%0A1%29%20%28u-5%29%28u-2%29%28u%2B7%29%3D0%0A1%29%20u%3D5%20%D0%B8%D0%BB%D0%B8%20u%3D2%20%D0%B8%D0%BB%D0%B8%20u%3D-7%0A%0Au%3D-7%3A%0A%20%20v%3D18%0A%20%20t%5E2%2B7t%2B18%3D0%0A%20%20D%3D49-72%3D-23%3C0%0A%20%20%E2%88%85%0A%0Au%3D5%3A%0A%20%20v%3D6%0A%20%20t%5E2-5t%2B6%3D0%0A%20%20t%3D2%20%D0%B8%D0%BB%D0%B8%20t%3D3%0A%20%20%282%3B3%29%20%D0%B8%D0%BB%D0%B8%20%283%3B2%29%0A%0Au%3D2%3A%0A%20%20v%3D-9%2F2%0A%20%20t%5E2-2t-9%2F2%3D0%0A%20%20D%3D22%0A%20%20t%3D1%C2%B1sqrt%2822%29%2F2%0A%20%20%281-sqrt%2822%29%2F2%3B1%2Bsqrt%2822%29%2F2%29%20%D0%B8%D0%BB%D0%B8%20%281%2Bsqrt%2822%29%2F2%3B1-sqrt%2822%29%2F2%29).
In that problem, `u=-7` gives `v=18` and `D=49-72=-23`, so that branch ends with `∅`.
The other two sums each yield two ordered pairs.

**Exponential and logarithmic systems** can use two substitutions on one line.
For instance, `2^(x+y)` becomes `uv` after setting `u=2^x` and `v=2^y`.
Each value of `u` gets its own case. Undo both substitutions before finishing.

```text
2^x+2^y=10 and 2^(x+y)=16

u=2^x>0 and v=2^y>0
u+v=10 and uv=16
1) v=10-u
2) u(10-u)=16
2) u=2 or u=8

u=2:
  v=8
  x=1:
    2^y=8
    y=3

u=8:
  v=2
  x=3:
    2^y=2
    y=1
```

Try [the two branches in English](https://legostin.github.io/stepcas/#m=check&lang=en&topic=coord-exp-system-2&q=2%5Ex%2B2%5Ey%3D10%20and%202%5E%28x%2By%29%3D16%0A%0Au%3D2%5Ex%3E0%20and%20v%3D2%5Ey%3E0%0Au%2Bv%3D10%20and%20uv%3D16%0A1%29%20v%3D10-u%0A2%29%20u%2810-u%29%3D16%0A2%29%20u%3D2%20or%20u%3D8%0A%0Au%3D2%3A%0A%20%20v%3D8%0A%20%20x%3D1%3A%0A%20%20%20%202%5Ey%3D8%0A%20%20%20%20y%3D3%0A%0Au%3D8%3A%0A%20%20v%3D2%0A%20%20x%3D3%3A%0A%20%20%20%202%5Ey%3D2%0A%20%20%20%20y%3D1)
or [обе ветви на русском](https://legostin.github.io/stepcas/#m=check&lang=ru&topic=coord-exp-system-2&q=2%5Ex%2B2%5Ey%3D10%20%D0%B8%202%5E%28x%2By%29%3D16%0A%0Au%3D2%5Ex%3E0%20%D0%B8%20v%3D2%5Ey%3E0%0Au%2Bv%3D10%20%D0%B8%20uv%3D16%0A1%29%20v%3D10-u%0A2%29%20u%2810-u%29%3D16%0A2%29%20u%3D2%20%D0%B8%D0%BB%D0%B8%20u%3D8%0A%0Au%3D2%3A%0A%20%20v%3D8%0A%20%20x%3D1%3A%0A%20%20%20%202%5Ey%3D8%0A%20%20%20%20y%3D3%0A%0Au%3D8%3A%0A%20%20v%3D2%0A%20%20x%3D3%3A%0A%20%20%20%202%5Ey%3D2%0A%20%20%20%20y%3D1).
A [shifted log system](https://legostin.github.io/stepcas/#m=check&lang=en&topic=coord-log-system-3&q=log_2%28x-1%29%2Blog_2%28y%2B2%29%3D5%20and%20log_2%28x-1%29*log_2%28y%2B2%29%3D6%0ADomain%3A%20x%3E1%20and%20y%3E-2%0A%0Au%3Dlog_2%28x-1%29%20and%20v%3Dlog_2%28y%2B2%29%0Au%2Bv%3D5%20and%20uv%3D6%0A%0Au%3D2%3A%0A%20%20v%3D3%0A%20%20x-1%3D4%20and%20y%2B2%3D8%0A%20%20%285%3B6%29%0A%0Au%3D3%3A%0A%20%20v%3D2%0A%20%20x-1%3D8%20and%20y%2B2%3D4%0A%20%20%289%3B2%29) can start with
`Domain: x>1 and y>-2` or `ОДЗ: x>1 и y>-2`. The checker compares the whole
domain even if a wrong restriction happens to keep all solution pairs.

Only the **argument** of a logarithm has to be positive. In a [mixed system](https://legostin.github.io/stepcas/#m=check&lang=en&topic=coord-mixed-system-3&q=2%5Ex%2Blog_3%28y%29%3D3%20and%202%5Ex*log_3%28y%29%3D-4%0ADomain%3A%20y%3E0%0Au%3D2%5Ex%20and%20v%3Dlog_3%28y%29%0Au%2Bv%3D3%20and%20uv%3D-4%0A1%29%20v%3D3-u%0A2%29%20u%283-u%29%3D-4%0A2%29%20u%3D4%20or%20u%3D-1%0A2%29%20u%3D4%0Au%3D4%20and%20v%3D-1%0Ax%3D2%20and%20y%3D1%2F3),
`v=log_3(y)=-1` gives `y=1/3`. And `log_2(xy)=3` allows
two negative factors. Splitting it into two logs would lose that case.

For **even powers**, introduce two nonnegative variables. Here `(u+v)^2 = 17 + 2·4 = 25`,
so only `u+v=5` is possible. Each case gives four ordered pairs when you return to `x` and `y`.

```text
x^4+y^4=17 and x^2*y^2=4

  u=x^2; u>=0
  v=y^2; v>=0
u^2+v^2=17 and uv=4

1) (u+v)^2=25
1) u+v=5
1) v=5-u
2) u(5-u)=4
2) (u-1)(u-4)=0
2) u=1 or u=4

u=1:
  v=4
  x=±1 and y=±2

u=4:
  v=1
  x=±2 and y=±1
```

Try [one branch for each value of x](https://legostin.github.io/stepcas/#m=check&lang=ru&topic=power-system-2&q=x%5E4%2By%5E4%3D17%20%D0%B8%20x%5E2%2Ay%5E2%3D4%0A%0A%20%20u%3Dx%5E2%3B%20u%3E%3D0%0A%20%20v%3Dy%5E2%3B%20v%3E%3D0%0Au%5E2%2Bv%5E2%3D17%20%D0%B8%20uv%3D4%0A%0A1%29%20%28u%2Bv%29%5E2%3D25%0A1%29%20u%2Bv%3D5%0A1%29%20v%3D5-u%0A2%29%20u%285-u%29%3D4%0A2%29%20%28u-1%29%28u-4%29%3D0%0A2%29%20u%3D1%20%D0%B8%D0%BB%D0%B8%20u%3D4%0A%0Au%3D1%3A%0A%20%20v%3D4%0A%20%20x%3D1%3A%0A%20%20%20%20y%3D%C2%B12%0A%20%20x%3D-1%3A%0A%20%20%20%20y%3D%C2%B12%0A%0Au%3D4%3A%0A%20%20v%3D1%0A%20%20x%3D2%3A%0A%20%20%20%20y%3D%C2%B11%0A%20%20x%3D-2%3A%0A%20%20%20%20y%3D%C2%B11)
or [two rounds of substitution](https://legostin.github.io/stepcas/#m=check&lang=en&topic=power-system-3&q=x%5E8%2By%5E8%3D257%20and%20x%5E4%2By%5E4%3D17%0A%0A%20%20u%3Dx%5E2%0A%20%20v%3Dy%5E2%0Au%5E4%2Bv%5E4%3D257%20and%20u%5E2%2Bv%5E2%3D17%0A%0A%20%20s%3Du%5E2%0A%20%20t%3Dv%5E2%0As%5E2%2Bt%5E2%3D257%20and%20s%2Bt%3D17%0A1%29%20st%3D16%0A2%29%20t%3D17-s%0A1%29%20s%2817-s%29%3D16%0A1%29%20s%3D1%20or%20s%3D16%0A%0As%3D1%3A%0A%20%20t%3D16%0A%20%20u%3D1%20and%20v%3D4%0A%20%20x%3D%C2%B11%20and%20y%3D%C2%B12%0A%0As%3D16%3A%0A%20%20t%3D1%0A%20%20u%3D4%20and%20v%3D1%0A%20%20x%3D%C2%B12%20and%20y%3D%C2%B11).
If you leave out a branch, the feedback lists the missing pairs.
When the original equation is `xy=2`, squaring gives `uv=4` but also allows `xy=-2`.
Keep [the sign condition](https://legostin.github.io/stepcas/#m=check&lang=en&topic=power-system-2&q=x%5E4%2By%5E4%3D17%20and%20xy%3D2%0Au%3Dx%5E2%0Av%3Dy%5E2%0Au%5E2%2Bv%5E2%3D17%20and%20uv%3D4%0Au%5E2%2Bv%5E2%3D17%20and%20uv%3D4%20and%20xy%3E%3D0%0Au%2Bv%3D5%20and%20uv%3D4%20and%20xy%3E%3D0%0A%281%2C2%29%20or%20%282%2C1%29%20or%20%28-1%2C-2%29%20or%20%28-2%2C-1%29)
or test the candidates in the original equations before finishing.

For a [circle and a parabola](https://legostin.github.io/stepcas/#m=check&topic=nested-system-2&q=x%5E2%2By%5E2%3D1%20and%20y%3Dx%5E2%0A),
replace the square in equation 1 by `y`. Both roots of the quadratic are candidates, but only the
nonnegative one can equal `x^2`. The last step needs both signs.

```text
x^2+y^2=1 and y=x^2
1) y+y^2=1
1) y=(-1±sqrt(5))/2
1) y=(sqrt(5)-1)/2

2) x^2=(sqrt(5)-1)/2
2) x=±sqrt((sqrt(5)-1)/2)
```

Another route starts with `1) x^4+x^2=1`. The checker accepts equivalent nested square roots.
It distinguishes exact constants such as `sqrt(2)` and `sqrt(2)+1/10^18` even when their
floating-point values coincide.

When you [square an equation with an absolute value](https://legostin.github.io/stepcas/#m=check&lang=en&topic=radical-system-1&q=x%5E2%2By%5E2%3D8%20and%20y%3D%7Cx%7C%0A2%29%20y%5E2%3Dx%5E2%0A1%29%20x%3D%C2%B12%0A2%29%20y%3D%C2%B12%0A%0A2%29%20y%3D2),
remember that `y=|x|` requires `y>=0`. You can carry the condition forward by writing the whole
system as `x^2+y^2=8 and y^2=x^2 and y>=0`. You can also check the candidate pairs at the end.

```text
x^2+y^2=8 and y=|x|
2) y^2=x^2
1) x=±2
2) y=±2

2) y=2
```

Line 2 introduces two extra pairs, `(-2,-2)` and `(2,-2)`. The checker marks that step as conditional.
The last line removes both and keeps the original solutions `(-2,2)` and `(2,2)`.
Dropping either original solution is an error, even while the check is pending.

When the same two roots appear in both equations, you can
[eliminate them like linear unknowns](https://legostin.github.io/stepcas/#m=check&lang=en&topic=combined-root-system-2&q=sqrt%28x%29%2Bsqrt%28y%29%3D5%20and%20sqrt%28x%29-sqrt%28y%29%3D1%0A1%29%202sqrt%28x%29%3D6%0A1%29%20sqrt%28x%29%3D3%0A2%29%203-sqrt%28y%29%3D1%0A2%29%20sqrt%28y%29%3D2%0A%0A1%29%20x%3D9%0A2%29%20y%3D4).

```text
sqrt(x)+sqrt(y)=5 and sqrt(x)-sqrt(y)=1
1) 2sqrt(x)=6
1) sqrt(x)=3
2) 3-sqrt(y)=1
2) sqrt(y)=2

1) x=9
2) y=4
```

Try [two possible orders of the coordinates](https://legostin.github.io/stepcas/#m=check&lang=en&topic=combined-root-system-3&q=sqrt%28x%29%2Bsqrt%28y%29%3D5%20and%20x%2By%3D13%0A1%29%20x%2By%2B2sqrt%28xy%29%3D25%0A1%29%2013%2B2sqrt%28xy%29%3D25%0A1%29%20sqrt%28xy%29%3D6%0A1%29%20xy%3D36%0A%0A2%29%20y%3D13-x%0A1%29%20x%2813-x%29%3D36%0A1%29%20x%5E2-13x%2B36%3D0%0A1%29%20x%3D4%20or%20x%3D9%0A%0Ax%3D4%3A%0A%20%20y%3D13-4%0A%20%20y%3D9%0A%0Ax%3D9%3A%0A%20%20y%3D13-9%0A%20%20y%3D4)
or [eight intersections with a circle](https://legostin.github.io/stepcas/#m=check&lang=en&topic=absolute-system-3&q=x%5E2%2By%5E2%3D25%20and%20%7Cx%7C%2B%7Cy%7C%3D7%0A).
For the second problem you need both orders of 3 and 4 with all four sign choices.

A denominator can change which pairs work. In `x+y=5 and xy=6`, writing `2) y=6/x` is safe because
the product is nonzero. In `x+y=1 and xy=0`, writing `2) y=0/x` loses `(0, 1)`. To clear a denominator
and keep its restriction, write a full line such as `x+y=1 and xy=0 and x!=0`.

The checker covers real expressions, equations and inequalities in one variable, linear systems over the
rationals and selected nonlinear systems in two or three unknowns. It needs to certify the full finite
set of real solutions for a nonlinear system. In three variables it handles symmetric sums, pairwise
products, some systems linear in powers and reductions to two variables. Two-variable methods cover
polynomial and rational systems, systems reducible by exponential or logarithmic substitutions,
and some systems with up to two square roots or absolute values
per equation. Restrictions still matter after cancellation. For example, `x=-1 and y=sqrt(x)^2` has
no real solutions.
See [student work in the API](docs/API.md#checking-student-work) for limits, notation and result fields.

### When division can change the order

In `x*sqrt(x+1)>=2x`, dividing by a negative `x` reverses the inequality. Dividing by
zero would lose a solution. Give each case its own indented block and finish with the union.

```text
x*sqrt(x+1)>=2x
Domain: x>=-1

x<0:
  sqrt(x+1)<=2
  x+1<=4
  -1<=x<0
x=0:
  x=0
x>0:
  sqrt(x+1)>=2
  x+1>=4
  x>=3

[-1;0] U [3;+inf)
```

[Check this derivation](https://legostin.github.io/stepcas/#m=check&lang=en&topic=root-ineq-product-2&q=x*sqrt%28x%2B1%29%3E%3D2x%0ADomain%3A%20x%3E%3D-1%0A%0Ax%3C0%3A%0A%20%20sqrt%28x%2B1%29%3C%3D2%0A%20%20x%2B1%3C%3D4%0A%20%20-1%3C%3Dx%3C0%0Ax%3D0%3A%0A%20%20x%3D0%0Ax%3E0%3A%0A%20%20sqrt%28x%2B1%29%3E%3D2%0A%20%20x%2B1%3E%3D4%0A%20%20x%3E%3D3%0A%0A%5B-1%3B0%5D%20U%20%5B3%3B%2Binf%29) or [try a nested root with a substitution](https://legostin.github.io/stepcas/#m=check&lang=en&topic=root-ineq-nested-2&q=sqrt%28x-4sqrt%28x%29%29%3C%3Dsqrt%285%29%0ADomain%3A%20x%3D0%20or%20x%3E%3D16%0A%0At%3Dsqrt%28x%29%0Asqrt%28t%5E2-4t%29%3C%3Dsqrt%285%29%0At%5E2-4t%3C%3D5%0A%28t-5%29%28t%2B1%29%3C%3D0%0A0%3C%3Dt%3C%3D5%0A%0A%7B0%7D%20U%20%5B16%3B25%5D).
You can write `Domain:` or `ОДЗ:` before the cases. The checker keeps that restriction for
the intermediate calculations. Include it in the final interval too. Blank lines are fine.
For example, changing `<=` to `>=` in the first block above flags line 5, even with the right
answer on the last line.

### When the base depends on x

For `log_x(4)<=2` the base must be positive and different from one. If the
base is below one, increasing the argument makes the logarithm smaller.
This reverses the order when you compare the arguments.

```text
log_x(4)<=2
Domain: x>0 and x!=1

0<x<1:
  4>=x^2
  0<x<1
x>1:
  4<=x^2
  x>=2

(0;1) U [2;+inf)
```

[Check this example](https://legostin.github.io/stepcas/#m=check&lang=en&topic=base-log-1&q=log_x%284%29%3C%3D2%0ADomain%3A%20x%3E0%20and%20x!%3D1%0A%0A0%3Cx%3C1%3A%0A%20%204%3E%3Dx%5E2%0A%20%200%3Cx%3C1%0Ax%3E1%3A%0A%20%204%3C%3Dx%5E2%0A%20%20x%3E%3D2%0A%0A%280%3B1%29%20U%20%5B2%3B%2Binf%29).
Changing the sign on line 5 gives targeted feedback on the decreasing logarithm.
For [a power with the same base on both sides](https://legostin.github.io/stepcas/#m=equation&lang=en&q=x%5Ex%3Dx%5E2),
the base **can** equal one. Equating the exponents alone would miss that solution.

With different bases, try a substitution. In
[the reciprocal logarithm example](https://legostin.github.io/stepcas/#m=check&lang=en&topic=base-surd-2&q=log_x%282%29%2Blog_2%28x%29%3E%3D3%0ADomain%3A%20x%3E0%20and%20x!%3D1%0At%3Dlog_2%28x%29%0At%2B1%2Ft%3E%3D3%0A%28t%5E2-3t%2B1%29%2Ft%3E%3D0%0A0%3Ct%3C%3D%283-sqrt%285%29%29%2F2%20or%20t%3E%3D%283%2Bsqrt%285%29%29%2F2%0A%281%3B2%5E%28%283-sqrt%285%29%29%2F2%29%5D%20U%20%5B2%5E%28%283%2Bsqrt%285%29%29%2F2%29%3B%2Binf%29),
`t=log_2(x)` changes the inequality to `t+1/t>=3`.
Here `t=0` is excluded, and multiplying by `t` requires a sign check.
The final endpoints are exact powers of two with irrational exponents.

When the argument contains the base as a factor, try
[extracting the factor](https://legostin.github.io/stepcas/#m=check&lang=en&topic=base-log-3&q=log_x%282x%29%3E%3D6%0ADomain%3A%20x%3E0%20and%20x!%3D1%0A1%2Blog_x%282%29%3E%3D6%0Alog_x%282%29%3E%3D5%0A1%3Cx%3C%3D2%5E%281%2F5%29).
For `log_x(2x)>=6`, the left side becomes `1+log_x(2)`.
With `t=log_2(x)` the inequality is `1/t>=5`, so `0<t<=1/5`.
The answer is `1<x<=2^(1/5)`. The same substitution can
[expose a pole hidden inside a fraction](https://legostin.github.io/stepcas/#m=check&lang=en&topic=base-inverse-1&q=%28log_x%283%29-1%29%2F%28log_x%283%29%2B3%29%3E%3D0%0ADomain%3A%20x%3E0%20and%20x!%3D1%20and%20x!%3D3%5E%28-1%2F3%29%0At%3Dlog_3%28x%29%0A%281-t%29%2F%281%2B3t%29%3E%3D0%0A-1%2F3%3Ct%3C%3D1%0A%283%5E%28-1%2F3%29%3B1%29%20U%20%281%3B3%5D).

### Checking a parameter problem

For which values of `a` does `ax²+2x+1=0` have exactly one real root?
Write `N=1` on the problem line. At `a=0` the equation is linear. For all other
values of `a`, a single root requires a zero discriminant.

```text
ax^2+2x+1=0; N=1

a=0:
  2x+1=0
  x=-1/2
  N=1

a!=0:
  D=2^2-4a=4-4a
  D=0
  4-4a=0
  a=1

a=0 or a=1
```

Try the [complete solution in Russian](https://legostin.github.io/stepcas/#m=check&lang=ru&topic=param-two-roots&q=ax%5E2%2B2x%2B1%3D0%3B%20N%3D1%0A%0Aa%3D0%3A%0A%20%202x%2B1%3D0%0A%20%20x%3D-1%2F2%0A%20%20N%3D1%0A%0Aa!%3D0%3A%0A%20%20D%3D2%5E2-4a%3D4-4a%0A%20%20D%3D0%0A%20%204-4a%3D0%0A%20%20a%3D1%0A%0Aa%3D0%20%D0%B8%D0%BB%D0%B8%20a%3D1)
or [find the missing case in English](https://legostin.github.io/stepcas/#m=check&lang=en&topic=param-leading-1&q=ax%5E2%2B2x%2B1%3D0%3B%20N%3D1%0A%0Aa!%3D0%3A%0A%20%20D%3D4-4a%0A%20%20D%3D0%0A%20%20a%3D1).
You can also write `one root` or `один корень` in place of `N=1`. For at least one root
use `N>=1`. An identity has `N=∞`. For a graph, you can also ask for three, four or more distinct real roots.
Try the [cubic in Russian](https://legostin.github.io/stepcas/#m=check&lang=ru&topic=param-cubic-1&q=x%5E3-3x%3Da%3B%20N%3D3%0Af%28x%29%3Dx%5E3-3x%0Af%27%28x%29%3D3x%5E2-3%0Af%27%28x%29%3D0%0A3%28x-1%29%28x%2B1%29%3D0%0Ax%3D-1%20%D0%B8%D0%BB%D0%B8%20x%3D1%0A%0Af%27%28x%29%3E0%0Ax%3C-1%20%D0%B8%D0%BB%D0%B8%20x%3E1%0Af%27%28x%29%3C0%0A-1%3Cx%3C1%0Amax%28-1%29%3D2%0Amin%281%29%3D-2%0A%0Aa%3D-2%3A%0A%20%20%28x-1%29%5E2%28x%2B2%29%3D0%0A%20%20x%3D-2%20%D0%B8%D0%BB%D0%B8%20x%3D1%0A%20%20N%3D2%0A%0A-2%3Ca%3C2%3A%0A%20%20N%3D3%0A%0Aa%3D2%3A%0A%20%20N%3D2%0A%0A-2%3Ca%3C2)
or [work on both sides of a corner in English](https://legostin.github.io/stepcas/#m=check&lang=en&topic=param-quartic-1&q=x%5E2-4%7Cx%7C%3Da%3B%20N%3D4%0Af%28x%29%3Dx%5E2-4%7Cx%7C%0A%0Ax%3C0%3A%0A%20%20f%28x%29%3Dx%5E2%2B4x%0A%20%20f%27%28x%29%3D2x%2B4%0A%20%20f%27%28x%29%3D0%0A%20%20x%3D-2%0A%20%20f%28-2%29%3D-4%0A%0Ax%3E0%3A%0A%20%20f%28x%29%3Dx%5E2-4x%0A%20%20f%27%28x%29%3D2x-4%0A%20%20f%27%28x%29%3D0%0A%20%20x%3D2%0A%20%20f%282%29%3D-4%0A%0Amax%280%29%3D0%0Aa%3D-4%3A%0A%20%20N%3D2%0A-4%3Ca%3C0%3A%0A%20%20N%3D4%0Aa%3D0%3A%0A%20%20N%3D3%0A%0A-4%3Ca%3C0).

```text
x^3-3x=a; N=3
f(x)=x^3-3x
f'(x)=3x^2-3=0
x=-1 or x=1
f(-1)=2
f(1)=-2

a=-2 or a=2:
  N=2

-2<a<2:
  N=3

-2<a<2
```

At either turning height the line touches one branch and crosses another. The repeated root
counts once, so there are only two distinct roots. Between the heights there are three.
In [the interactive graph](https://legostin.github.io/stepcas/#m=parameter&lang=en&param=a&want=3&q=x%5E3-3x%3Da), move the slider
or select a height. Try `a=0`, then `a=2` and `a=3` to see the count drop from three to two to one.
The slider stops at the boundary heights and one sample in each intervening or outer interval.
The solver supplies the exact counts. The drawing places the points numerically. Graphs that cannot
be drawn clearly keep the symbolic explanation. In **Check steps**, open **Show worked solution**
to see the same graph without changing the submitted work.

To check where the graph rises, add `f'(x)>0` and then `x<-1 or x>1`. To check a strict
local maximum, write `max(-1)=2`. The checker tests the change of direction as well as the height.

Linear and quadratic equations use the coefficient method by default. Graph steps require
exactly determined intervals and levels. See [the supported forms](docs/API.md#checking-student-work).

### Why two real roots can give just one solution

For `sqrt(x+3)=x+a`, let `t=sqrt(x+3)`. Each nonnegative `t` gives exactly one `x=t²−3`.
At `a=1` the quadratic has roots −1 and 2. Only 2 is allowed, so the original equation
has just one solution, `x=1`.

```text
sqrt(x+3)=x+a; N=2
x>=-3

t=sqrt(x+3)
t>=0
x=t^2-3
t=t^2-3+a
t^2-t+a-3=0
D=1-4(a-3)=13-4a
D>0
S=1
P=a-3
P>=0
3<=a<13/4
```

Two distinct nonnegative roots require a positive discriminant, a positive sum and a
nonnegative product. Here the sum is always 1. At `a=3` the roots are 0 and 1, so the
left endpoint belongs to the answer. At `a=13/4` they coincide, so the right endpoint
is excluded. [Move the line on the graph](https://legostin.github.io/stepcas/#m=parameter&lang=en&param=a&want=two-roots&q=sqrt%28x%2B3%29%3Dx%2Ba)
or [check the substitution in Russian](https://legostin.github.io/stepcas/#m=check&lang=ru&topic=param-sqrt-line-1&q=sqrt%28x%2B3%29%3Dx%2Ba%3B%20N%3D2%0Ax%3E%3D-3%0A%0At%3Dsqrt%28x%2B3%29%0At%3E%3D0%0Ax%3Dt%5E2-3%0At%3Dt%5E2-3%2Ba%0At%5E2-t%2Ba-3%3D0%0AD%3D1-4%28a-3%29%3D13-4a%0AD%3E0%0AS%3D1%0AP%3Da-3%0AP%3E%3D0%0A3%3C%3Da%3C13%2F4).

You can also [square both sides in English](https://legostin.github.io/stepcas/#m=check&lang=en&topic=param-sqrt-line-2&q=sqrt%28x%2B3%29%3Dx%2Ba%3B%20N%3D2%0Ax%3E%3D-3%0Ax%2B3%3D%28x%2Ba%29%5E2%0Ax%5E2%2B%282a-1%29x%2Ba%5E2-3%3D0%0Ax%2Ba%3E%3D0%0AD%3D%282a-1%29%5E2-4%28a%5E2-3%29%3D13-4a%0AD%3E0%0A%0Aa%3D3%3A%0A%20%20x%3D-3%20or%20x%3D-2%0A%20%20N%3D2%0A%0A3%3Ca%3C13%2F4%3A%0A%20%20N%3D2%0A%0Aa%3D13%2F4%3A%0A%20%20x%3D-11%2F4%0A%20%20N%3D1%0A%0A3%3C%3Da%3C13%2F4).
The checker keeps `x+3=(x+a)^2` pending until you give `x+a>=0` or, at a fixed value
of `a`, keep exactly the valid candidates. A sign check in a different case leaves the
original step pending.

### Two square roots and two sign checks

When does a horizontal line meet the graph of `sqrt(x)+sqrt(4-x)` twice?
The sum cannot be negative. After the first square the product of the two
square roots cannot be negative either. Keep both conditions.

```text
sqrt(x)+sqrt(4-x)=a; N=2
0<=x<=4
a>=0

4+2sqrt(x(4-x))=a^2
2sqrt(x(4-x))=a^2-4
a^2-4>=0
a>=2

4x(4-x)=(a^2-4)^2
4x^2-16x+(a^2-4)^2=0
D=256-16(a^2-4)^2
D>0
2<=a<2sqrt(2)
```

At `a=2` both endpoints solve the equation. At `a=2sqrt(2)` they have merged
into one solution at `x=2`. With either sign check missing, the checker points
to the first square that still needs justification. You can supply the check later.

[Try two substitutions in English](https://legostin.github.io/stepcas/#m=check&lang=en&topic=param-pair-sum-1&q=sqrt%28x%29%2Bsqrt%284-x%29%3Da%3B%20N%3D2%0A0%3C%3Dx%3C%3D4%0Au%3Dsqrt%28x%29%0Av%3Dsqrt%284-x%29%0Au%3E%3D0%0Av%3E%3D0%0A%0Au%2Bv%3Da%0Au%5E2%2Bv%5E2%3D4%0Au%5E2%2B2uv%2Bv%5E2%3Da%5E2%0A2uv%3Da%5E2-4%0A%0AS%3Da%0AP%3D%28a%5E2-4%29%2F2%0AD%3D8-a%5E2%0AS%3E%3D0%0AP%3E%3D0%0AD%3E0%0A2%3C%3Da%3C2sqrt%282%29)
or [inspect the two squares in Russian](https://legostin.github.io/stepcas/#m=check&lang=ru&topic=param-pair-sum-1&q=sqrt%28x%29%2Bsqrt%284-x%29%3Da%3B%20N%3D2%0A0%3C%3Dx%3C%3D4%0Aa%3E%3D0%0A%0A4%2B2sqrt%28x%284-x%29%29%3Da%5E2%0A2sqrt%28x%284-x%29%29%3Da%5E2-4%0Aa%5E2-4%3E%3D0%0Aa%3E%3D2%0A%0A4x%284-x%29%3D%28a%5E2-4%29%5E2%0A4x%5E2-16x%2B%28a%5E2-4%29%5E2%3D0%0AD%3D256-16%28a%5E2-4%29%5E2%0AD%3E0%0A2%3C%3Da%3C2sqrt%282%29).
For an example with two separate intervals in the domain,
[move the line through four intersections](https://legostin.github.io/stepcas/#m=parameter&lang=ru&param=a&want=4&q=sqrt%284-x%5E2%29%2Bsqrt%28x%5E2-1%29%3Da).

### A parameter under the square root

In `sqrt(x+a)=x`, squaring gives `a=x²−x`. Keep `x≥0`. The parabola reaches its
minimum at `x=1/2`, where `a=−1/4`. At `a=0` both 0 and 1 solve the equation.
There are two distinct roots precisely when `−1/4<a≤0`.

An equation with a factor of the parameter needs one more check. Dividing `ax=x²`
by `x` would lose the solution 0. [Test it in its own case](https://legostin.github.io/stepcas/#m=check&lang=en&topic=param-sqrt-factor-1&q=sqrt(ax)%3Dx%3B%20N%3D2%0Ax%3E%3D0%0Aax%3Dx%5E2%0A%0Ax%3D0%3A%0A%20%200*a%3D0%0A%20%200%3D0%0A%20%20N%3D1%0A%0Ax%3E0%3A%0A%20%20a%3Dx%0A%0Aa%3D0%3A%0A%20%20x%3D0%0A%20%20N%3D1%0Aa%3E0%3A%0A%20%20N%3D2%0A%0Aa%3E0).

A quadratic substitution can give several original roots for each new value.
In the following example, write `N(t)` for the number of admissible values after
substitution and `N(x)` for the number of original roots. At `a=−1`, the two
values 0 and 1 of `t` give four roots of the original equation.

```text
sqrt(a+x^2)=x^2-1; N=4
t=x^2-1
t>=0
x^2=t+1
t^2-t-a-1=0

-5/4<a<-1:
  N(t)=2
  N(x)=4

a=-1:
  t^2-t=0
  t=0 or t=1

  t=0:
    x^2=1
    x=±1
    N(x)=2

  t=1:
    x^2=2
    x=±sqrt(2)
    N(x)=2

  N(t)=2
  N(x)=4

-5/4<a<=-1
```

At the other endpoint `a=−5/4` there is only one value of `t`, so only two roots
of the original equation. [Check each branch in Russian](https://legostin.github.io/stepcas/#m=check&lang=ru&topic=param-sqrt-quartic-1&q=sqrt%28a%2Bx%5E2%29%3Dx%5E2-1%3B%20N%3D4%0At%3Dx%5E2-1%0At%3E%3D0%0Ax%5E2%3Dt%2B1%0At%5E2-t-a-1%3D0%0A%0A-5%2F4%3Ca%3C-1%3A%0A%20%20N%28t%29%3D2%0A%20%20N%28x%29%3D4%0A%0Aa%3D-1%3A%0A%20%20t%5E2-t%3D0%0A%20%20t%3D0%20or%20t%3D1%0A%0A%20%20t%3D0%3A%0A%20%20%20%20x%5E2%3D1%0A%20%20%20%20x%3D%C2%B11%0A%20%20%20%20N%28x%29%3D2%0A%0A%20%20t%3D1%3A%0A%20%20%20%20x%5E2%3D2%0A%20%20%20%20x%3D%C2%B1sqrt%282%29%0A%20%20%20%20N%28x%29%3D2%0A%0A%20%20N%28t%29%3D2%0A%20%20N%28x%29%3D4%0A%0A-5%2F4%3Ca%3C%3D-1),
[find the missing sign in English](https://legostin.github.io/stepcas/#m=check&lang=en&topic=param-sqrt-quartic-1&q=sqrt%28a%2Bx%5E2%29%3Dx%5E2-1%3B%20N%3D4%0At%3Dx%5E2-1%0At%3E%3D0%0Ax%5E2%3Dt%2B1%0At%5E2-t-a-1%3D0%0A%0A-5%2F4%3Ca%3C-1%3A%0A%20%20N%28t%29%3D2%0A%20%20N%28x%29%3D4%0A%0Aa%3D-1%3A%0A%20%20t%5E2-t%3D0%0A%20%20t%3D0%20or%20t%3D1%0A%0A%20%20t%3D0%3A%0A%20%20%20%20x%5E2%3D1%0A%20%20%20%20x%3D1%0A%20%20%20%20N%28x%29%3D2%0A%0A%20%20t%3D1%3A%0A%20%20%20%20x%5E2%3D2%0A%20%20%20%20x%3D%C2%B1sqrt%282%29%0A%20%20%20%20N%28x%29%3D2%0A%0A%20%20N%28t%29%3D2%0A%20%20N%28x%29%3D4%0A%0A-5%2F4%3Ca%3C%3D-1)
or [explore the four intersections](https://legostin.github.io/stepcas/#m=parameter&lang=en&param=a&want=4&q=sqrt%28a%2Bx%5E2%29%3Dx%5E2-1).

## Showing the solution

`r.steps` is a list of steps. After `localize`, each one looks like this:

```js
{
  title: 'Product rule',                   // what we do; may hold inline TeX between $…$
  tex: "\\left(x^{2}\\sin x\\right)' = …",  // the formula, in TeX (no $ around it)
  text: 'By the product rule: …',          // why; may hold inline TeX between $…$
  rule: 'product',                         // the rule's name, for programs
  sub: [ /* nested steps */ ],             // the details of this step, when it has any
  data: { /* facts for programs */ },      // a table, a row operation…
  final: true,                             // only on the answer step
}
```

Every field except `title` may be missing. Here is a renderer with [KaTeX](https://katex.org):

```js
import katex from 'katex';
import { derivative, localize } from 'stepcas';

const escape = (s) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const tex = (s, displayMode) => katex.renderToString(s, { displayMode, throwOnError: false });
// "text with $inline$ maths": odd pieces are TeX
const inline = (s) => s.split(/\$([^$]+)\$/).map((p, i) => (i % 2 ? tex(p, false) : escape(p))).join('');

function renderSteps(steps) {
  return '<ol>' + steps.map((s) => `<li><b>${inline(s.title)}</b>
    ${s.tex ? tex(s.tex, true) : ''}
    ${s.text ? `<p>${inline(s.text)}</p>` : ''}
    ${s.sub ? renderSteps(s.sub) : ''}</li>`).join('') + '</ol>';
}

const r = localize(derivative('x^2 sin x'), 'en');
document.body.innerHTML = renderSteps(r.steps);
```

The derivative above comes out as three steps: «What we differentiate», «Product rule» (with «Power rule» and
«Table derivative» nested inside it) and «Answer».

## Languages

Russian and English are built in. Russian is the default, with its school notation: tg, ctg, lg, a decimal comma,
`;` between items. English writes tan, cot, `\log_{10}`, `2.5` and `,`.

```js
localize(r, 'ru');                 // the whole result in Russian
r.steps[0].title.en;               // one message in English
r.steps[0].title.in('ru');         // the same, by code
```

A new language is one catalog and one call, with no change to the code. Keys you leave out come from the base
language:

```js
import { registerLanguage } from 'stepcas';
registerLanguage('kk', catalog, { base: 'ru' });
```

The catalogs are in [src/i18n/](src/i18n/). Each one is a set of files, one file per domain.

## What it can solve

All examples are real output, after `localize(r, 'en')`.

### Equations and inequalities

| Call | `answer.text` |
|---|---|
| `solveEquation('log_2(x + 3) = 5')` | `29` |
| `solveEquation('sqrt(x + 7) = x - 5')` | `9` (the extraneous root 2 is shown and dropped) |
| `solveEquation('\|2x - 3\| = 5')` | `-1, 4` |
| `solveEquation('x^2 + 1 = 0')` | `No roots.` |
| `solveEquation('x^2 + 1 = 0', 'x', {domain: 'complex'})` | `-i, i` |
| `solveTrig('2sin^2 x - sin x - 1 = 0')` | families of roots with `n ∈ Z` |
| `solveTrig('2cos^2 x - 3cos x + 1 = 0', 'x', {interval: '[0; 2pi]'})` | the families, and `r.inInterval`: 0, π/3, 5π/3, 2π |
| `solveInequality('log_(1/2)(x - 1) > -2')` | `(1, 5)` |
| `checkRoot('sqrt(x + 7) = x - 5', 'x', 2)` | `kind: 'not-root'`, «an extraneous root» |

Equations: linear, quadratic, rational, radical, exponential, logarithmic, with |x|, trigonometric. The steps
find the domain and drop extraneous roots. Inequalities are solved by the method of intervals, also the
generalised one. Trigonometric inequalities use the unit circle or a sign chart over a full period.
For a repeating answer, `r.periodic` holds the base intervals and their period in radians.
Supply `{interval: '[0;2pi]'}` to get the selected intervals and isolated points in `r.set`.

### Systems and parameters

| Call | `answer.text` |
|---|---|
| `solveLinearSystem('x + y = 3; x - y = 1')` | `(2, 1)` |
| `solveLinearSystem(['x + y + z = 6', '2x - y + z = 3', 'x + 2y - z = 2'], null, {method: 'gauss'})` | `(1, 2, 3)` |
| `solveSystem3('xy=2; xz=3; yz=6')` | `(-1, -2, -3), (1, 2, 3)` |
| `solveSystem2('x + y = 5; x y = 6')` | `(2, 3), (3, 2)` |
| `solveSystem2('x^2 + y^2 = 25; x^2 - y^2 = 7')` | `(-4, -3), (-4, 3), (4, -3), (4, 3)` |
| `solveSystem2('x^2 + y^2 = 5; xy = 2')` | `(-2, -1), (-1, -2), (1, 2), (2, 1)` |
| `solveSystem2('x^2 + y^2 = 8; y = abs(x)')` | `(-2, 2), (2, 2)` |
| `solveSystem2('x = sqrt(y + 2); y = sqrt(x + 2)')` | `(2, 2)` |
| `solveSystem2('1/x + 1/y = 1; x + y = 4')` | `(2, 2)` |
| `solveWithParameter({task: 'x^3 - 3x = a', want: 3})` | `(-2, 2)` (the graphical way) |
| `solveWithParameter('x^2 - 2a x + a + 6 = 0', {want: 'two-roots'})` | `(-∞, -2) ∪ (3, +∞)` (the discriminant) |
| `solveWithParameter('(a-1)x^2=0', {want: 'infinite-roots'})` | `{1}` (an identity) |

`method` for linear systems is `'substitution'`, `'addition'`, `'cramer'` or `'gauss'`. `want` is
`'two-roots'`, `'one-root'`, `'no-roots'`, `'has-roots'`, `'infinite-roots'` or a number of roots.
`rootCounts` groups parameter values by the number of distinct real roots.

### Calculus

| Call | `answer.text` |
|---|---|
| `derivative('ln(cos x)')` | `-tan(x)` |
| `derivativeAt('x^3-2x', 'x', -2)` | `10` |
| `derivativeN('x e^x', 'x', 3)` | `e^x*(x + 3)` |
| `partialDerivative('x^2 y + y^3', 'y')` | `x^2 + 3y^2` |
| `gradientOf('x^2 y + y^3')` | `(2x*y, x^2 + 3y^2)` |
| `tangentLine('x^3', 'x', 1)` | `3x - 2` |
| `integrate('x cos x')` | `x*sin(x) + cos(x) + C` (by parts) |
| `integrate('x e^(x^2)')` | `e^(x^2)/2 + C` (substitution) |
| `integrateDefinite('1/x^2', 'x', 1, 'inf')` | `1` |
| `integrateDefinite('1/x', 'x', 1, 'inf')` | `diverges` |
| `areaBetween('x', 'x^2', 'x', 0, 1)` | `1/6` |
| `limit('sin(3x)/x', 'x', 0)` | `3` |
| `limit('(1 + 1/x)^x', 'x', 'inf')` | `e` |
| `limit('1/x', 'x', 0, {side: 'right'})` | `+∞` |
| `taylorPolynomial('e^x', 'x', 0, 4)` | `1 + x + x^2/2 + x^3/6 + x^4/24` |
| `extremeOnSegment('x^3 - 3x', 'x', 0, 2, {kind: 'min'})` | `-2` (at x = 1) |
| `extremePoints('x^3 - 3x')` | `max: -1; min: 1` |

Integrals use the table, substitution, parts, partial fractions and trigonometric forms. `r.method` names the
method. Limits use L'Hôpital's rule, equivalents and Taylor series.

### Differential equations and series

| Call | `answer.text` |
|---|---|
| `solveOde("y'' + y = x; y(0) = 0; y'(0) = 0")` | `x - sin(x)` |
| `solveOde("y' = 2xy")` | `C*e^(x^2)` |
| `sumSeries('sum(1/(k(k + 1)), k, 1, inf)')` | `1` (telescoping) |
| `sumSeries('sum(1/2^k, k, 0, inf)')` | `2` |
| `sumSeries('sum(1/k, k, 1, inf)')` | `diverges` |

ODEs: separable, linear and homogeneous first-order equations, and second-order equations with constant
coefficients. Right-hand sides are solved by undetermined coefficients or by variation of parameters. Initial
conditions go after `;`.

### Values and transformations

| Call | `answer.text` |
|---|---|
| `evaluateSteps('36^(log_6(5))')` | `25` |
| `evaluateSteps('log_2(12) - log_2(3)')` | `2` |
| `factorSteps('x^3 - 8')` | `(x - 2)*(x^2 + 2x + 4)` |
| `factorSteps('2x^2 - 7x + 3')` | `(2x - 1)*(x - 3)` |
| `expandSteps('(2x - 3)^2')` | `4x^2 - 12x + 9` |
| `simplifySteps('(x^2 - 4)/(x^2 + 4x + 4)')` | `(x - 2)/(x + 2)` (with the excluded value x ≠ -2) |

`evaluateSteps` computes a value the way a school solution does, with one named rule per step: logarithms,
powers, roots, reduction formulas.

Each solver's `kind` values are listed in [docs/API.md](docs/API.md#api--the-contract-solver-by-solver).

## Calculators

Number theory (`nt*`), numeric methods (`num*`) and exact linear algebra (`mat*`) return a bare value. With
`{steps: true}` they return `{value, steps}` too.

```js
import { ntGcd, ntFactor, ntFactorTex, ntCrt, ntToBase, ntBestApprox, matInverse, matSolve } from 'stepcas';

ntGcd(252, 198);                        // 18n
ntGcd(252, 198, { steps: true }).steps; // Euclid's algorithm, one division per step
ntFactorTex(ntFactor(360));             // "2^{3} \cdot 3^{2} \cdot 5"
ntCrt([2, 3, 2], [3, 5, 7]);            // {solvable: true, x: 23n, m: 105n}
ntToBase(0.1, 2);                       // "0.0(0011)"
ntBestApprox(Math.PI, 1000);            // {p: 355n, q: 113n}
matInverse([[2, 1], [1, 3]]).toString(); // "[[3/5, -1/5], [-1/5, 2/5]]"
matSolve([[1, 1], [1, -1]], [3, 1]);     // {kind: 'unique', x: [2, 1], …}
```

These also include primality tests, Miller–Rabin, φ(n), congruences, RSA keys, continued fractions, Egyptian
fractions, determinants (Gauss, cofactors, Sarrus), rank, eigenvalues, diagonalisation and Gram–Schmidt. Numbers
are exact: BigInt and rationals over BigInt.

## Building blocks

The solvers are built from parts you can use directly:

```js
import { parse, tryParse, toTex, toText, simplify, expand, equivalent, compile } from 'stepcas';

toTex(parse('x²−5x+6=0'));                    // "x^{2} - 5x + 6 = 0"
toTex(simplify(parse('sqrt(8)/2 + sin(pi/6)'))); // "\frac{1}{2} + \sqrt{2}"
toText(expand(parse('(2x-3)^2')));            // "4x^2 - 12x + 9"
equivalent('ln(x^2)', '2ln|x|');              // true: check a student's answer
toTex(parse('tg x'), { lang: 'en' });         // "\tan x"
compile(parse('x^3 - x'))(2);                 // 6: a fast function for plots
tryParse('sqr(x)').error.msg.en;              // '"sqr" is not supported here'
```

Expressions are frozen plain objects (`{type: 'add', args: […]}`). Never change them, build new ones.
[docs/API.md](docs/API.md) describes every function.

## Task generators

There are 145 families of exam-style tasks. The generators construct the expected answers independently
of the solver. The same seed gives the same task with a given generator version.

```js
import { TASK_KINDS, generateTask, generateSet, localize } from 'stepcas';

TASK_KINDS; // linear-eq, quadratic-eq, exp-eq, log-eq, radical-eq, quad-ineq, rat-ineq, log-value, …

localize(generateTask('quadratic-eq', { seed: 42, level: 2 }), 'en');
// {family: 'quadratic-eq', level: 2, seed: 42, op: 'solve', task: '-x^2 - 8x = 12',
//  answer: {roots: [-6, -2]}, prompt: 'Solve the equation'}

generateSet('linear-eq', { count: 10, seed: 1, level: 1 }); // ten different tasks
```

Level 1 uses small integers, level 2 wider ranges and the usual traps, level 3 fractions. Pass `task` to a
solver to get the solution, or compare a student's answer with `equivalent`.

## What you can type

The parser reads maths the way people type it:

- `2x`, `x y`, `2(x+1)`, `x²`, `√x`, `∛x`, `|x|`, `π`, `∞`, `≤ ≥ ≠`, a decimal comma `3,5`;
- functions with or without brackets: `sin x`, `sin^2 x`, `tg x`, `arctg x`, `lg x`, `log_2 x`, `log_(a+1)(x)`;
- a bit of LaTeX: `\frac{a}{b}`, `\sqrt{x}`, `\cdot`, `\le`;
- Cyrillic look-alikes (`х`, `у`, `а`) are read as Latin letters;
- systems with `;` or one equation per line, a double inequality `-1 < x <= 2`.

Some readings to know: `1/2x` is (1/2)·x, `sin x^2` is sin(x²), `log x` is log base 10, and `e^2x` is e²·x (write
`e^(2x)`). Mistakes get a message and a position: `abc(x)` gets «Did you mean "abs"?». The full grammar is in
[docs/API.md](docs/API.md#coreparsejs).

## The bench

`bench/` runs the engine against real exam tasks: ЕГЭ (profile and base levels), ОГЭ, ЕНТ (Kazakhstan) and a
first-year university course, plus generated tasks. `bench/verify.py` checks expected answers independently
with SymPy and flags cases it cannot verify. The benchmark uses numeric tolerances for some comparisons,
including system answers. Separate tests check exact signs, equivalence and case coverage.
The [report](bench/REPORT.md) measures this corpus only.

The 5232 generated cases include 5220 reproducible tasks and 12 earlier power exercises preserved
in `bench/gen/archived-powers.json`. Run `node bench/gen.mjs --check` to detect generator drift without
writing files. This check is part of `npm run check`.

Run `node bench/prep-verify.mjs && python3 bench/verify.py --op study --all` with SymPy
to check all 540 generated studies. It preserves the original denominators, solves for
the stationary points on each branch and computes their images with one-sided limits.
`node --test test/study.test.cjs` checks a separate batch of 540 tasks, including
both localized summaries and deliberately incorrect ranges.
`node bench/study.mjs` runs 2560 further coefficient combinations, checks 5120 localized
summaries and probes domain, range and available signs at sample points. The numerical
probes can expose errors and do not establish exactness.

Run `node bench/prep-verify.mjs && python3 bench/verify.py --op diff --all` to check
the 320 differentiation answers with SymPy. The 252 new tasks require symbolic agreement.
Run `node --test test/derivativework.test.cjs` to grade the answer key, the solver's own
answer and a change of 10⁻²⁵ on all 288 generated differentiation tasks in both languages.

Run `node bench/prep-verify.mjs && python3 bench/verify.py --op limit --all` to
recompute the 445 limits with SymPy. The verifier computes each required side,
then compares the results with both the answer key and the StepCAS answer.
Run `node --test test/limitwork.test.cjs` to check 396 generated limits and 3000
extra practice draws in both languages. For finite values it adds 10⁻²⁵ to the key
and checks that the altered answer fails. It tests wrong signs for infinite limits
and a false finite value when a limit does not exist.

The integrals suite checks 245 antiderivatives by differentiating the solver output in
SymPy, plus any constructed answer keys. It also recomputes 146 definite integrals.
These checks cover the expressions on their intervals of validity. Domain preservation,
the placement of `+ C`, transformed limits and one-sided limits have separate tests.

```sh
node bench/prep-verify.mjs
python3 bench/verify.py --op integrate --all
python3 bench/verify.py --op integral --all
node --test test/integralwork.test.cjs
```

To recompute just the systems with SymPy installed, run
`node bench/prep-verify.mjs && python3 bench/verify.py --op system --all`.
For systems with up to two absolute values, the verifier enumerates the possible signs and checks the
resulting points in the original equations. The JavaScript solver uses squaring and sign conditions.
For the 180 generated exponential, logarithmic and mixed systems, run
`node bench/prep-verify.mjs && python3 bench/verify.py --prefix gen-coord- --all`.
SymPy derives inverse maps from the first equation, solves the polynomial system exactly
and checks every pair against the original equations. Run `node --test test/coordinates.test.cjs`
to check 1800 additional seed and level combinations in both languages.

To recompute the 504 generated three-variable systems, run
`node bench/prep-verify.mjs && python3 bench/verify.py --prefix gen-triple- --all`.
SymPy solves the polynomial systems independently. An extra equation rules out poles in
rational systems. For the higher powers and sign cases, the verifier reduces the squared
product of pairwise differences modulo the original equations using a Gröbner basis.
A negative value rules out a real triple. The verifier checks the remaining points by
exact substitution. Run `node --test test/triples.test.cjs` to test 2520 combinations of family,
level and seed, including exact substitution and copying answers back into the checker in
both languages.

The 180 cubic tasks include 72 equations, 36 inequalities and 72 systems.
The previous version at `1955caf` returned approximate answers for the first 108 tasks
and declined all 72 systems. The current version gives exact real answers on all 180.
Run `node --test test/cubic.test.cjs` for a separate sweep of 2922 irreducible cubics,
including a check by exact substitution. Recompute the generated keys with SymPy using

```sh
node bench/prep-verify.mjs
python3 bench/verify.py --prefix gen-cubic- --all
python3 bench/verify.py --prefix gen-triple-cubic- --all
```

The verifier checks minimal polynomials or triple-angle identities and counts real
roots. For the triples it compares the Gröbner basis of the input with the basis
obtained from the coefficients of the projection polynomial.

Run `node bench/cubic.mjs` to check 398 more generated problems outside the
committed corpus. Each appears in English and Russian with a correct answer
and one deliberate error. We change a root or coordinate by `1/10^25`, or
toggle one finite interval endpoint. The checker must accept the complete
answer and locate the changed line after a blank line and indentation.
Both versions accepted all 796 correct submissions. Running
`node bench/cubic.mjs /path/to/previous/checkout` with commit `0f49c2b`
located 730 errors and left 66 undecided. The current version locates all
796. The problems use the same five generators as the cubic practice set.

Run `node bench/quadratic.mjs` for 216 generated equations and inequalities from six families.
All 216 answers match the exact roots or interval endpoints and pass the checker in both
languages. Running `node bench/quadratic.mjs /path/to/previous/checkout` on commit `859f762`
with the same input gives 168 exact and 48 approximate answers. For a separate SymPy check, run
`node bench/prep-verify.mjs && python3 bench/verify.py --prefix gen-quad- --all`.
This includes 36 older tasks. Run `node --test test/quadraticwork.test.cjs` for a wider
sweep of 2160 combinations of seed, family and difficulty. The same file tests 2400 reciprocal
inequalities at 65 points each using direct polynomial evaluation with exactly representable
inputs. Sampling checks the signs at those points only.

For the 216 generated systems with higher powers and Viète’s formulas, run
`node bench/prep-verify.mjs && python3 bench/verify.py --prefix gen-vieta- --all`.
SymPy uses the original equations, eliminates one variable by a resultant and counts distinct
real roots to verify that no candidates were skipped. It checks the original denominators too.
Run `node --test test/symmetric.test.cjs` for 2160 further seed and level combinations in both languages.

For the 72 generated systems with even powers, SymPy eliminates one variable from the original
equations and uses a Sturm count to check that all real roots were found. It checks each pair
exactly and compares the full set against the generated key. Use the prefixes `gen-power-system-`
and `gen-shifted-power-system-` with `--prefix` to run the two groups separately.

For the 540 generated parameter problems run
`node bench/prep-verify.mjs && python3 bench/verify.py --prefix gen-param- --all`.
SymPy finds possible changes of degree, collisions between roots and intersections with poles.
For rational equations it counts distinct roots by Sturm sequences at each boundary and inside each interval.
For the 216 problems with one square root and 108 with two, it also splits where any domain
or sign condition changes, solves the squared equation and filters every distinct candidate.
The verifier compares the entire parameter set.

To verify the 252 generated equations and inequalities with variable bases, run
`node bench/prep-verify.mjs && python3 bench/verify.py --prefix gen-base- --all`.
SymPy splits comparisons into monotone cases or changes variables to a logarithm.
It solves the resulting rational relations and checks the full sets, including all
open and closed endpoints, against the generated keys.

Run `node --test test/logorder.test.cjs` for an additional 1680 comparisons.
The test uses independent linear and quadratic formulas for the critical values,
compares every endpoint numerically and checks its inclusion separately.

For the 180 generated radical inequalities run
`node bench/prep-verify.mjs && python3 bench/verify.py --prefix gen-root-ineq- --all`.
SymPy eliminates the radicals to find possible boundaries, including zeros of radicands
and denominators. It tests those points and one point in each open interval in the original
inequality, then compares the entire solution set with the answer key.

To check the 36 generated trigonometric fractions independently, run
`node bench/prep-verify.mjs && python3 bench/verify.py --prefix gen-fraction-trig- --all`.
SymPy finds the domain and the numerator zeros, then checks each endpoint and each open interval.

For the 72 auxiliary-angle tasks, run
`node bench/prep-verify.mjs && python3 bench/verify.py --prefix gen-phase-trig- --all`.
Each generated line cuts the unit circle twice. The verifier substitutes both crossings
into the original expression and checks the signs between them using the derivative.

For the 72 generated tasks with trigonometric absolute values, run
`node bench/prep-verify.mjs && python3 bench/verify.py --prefix gen-abs-trig- --all`.
The verifier squares the two nonnegative sides and solves for the squared sine.
It checks each quadrant separately and excludes the original poles.

| | tasks | solved | wrong | with steps |
|---|---:|---:|---:|---:|
| ЕГЭ, профиль | 212 | 100% | 0 | 100% |
| ЕГЭ, база | 20 | 100% | 0 | 100% |
| ОГЭ | 54 | 100% | 0 | 100% |
| ЕНТ | 67 | 100% | 0 | 100% |
| First-year course | 190 | 100% | 0 | 100% |
| Generated | 5232 | 100% | 0 | 100% |

A wrong answer counts against the engine. A refusal only counts as unsolved. Separate tests check
the printed solutions, including whether the checker accepts the solver's own answers.

### Grading student work

Run `npm run bench:student` to reproduce the [student work report](bench/STUDENT.md).
The suite checks each transition, the first issue line and whether a derivation is finished.
It includes a wrong intermediate step followed by the right answer, a missing case and a squaring
step that needs a later check. The expected verdicts are specified independently of the solver.

Run `node --test test/systemanswers.test.cjs` for a separate test of the 1260 generated
systems. It submits each answer key in English and Russian, adds an extra point, then
starts from the key again and removes one solution. Removing the only solution leaves
`∅`. Across 2520 complete and 5040 altered answers, the test checks the verdict, the
line number of each error and the coordinates reported as lost or added.

On the same 780 synthetic templates with eight choices of constants in two languages,
[the previous version](https://github.com/legostin/stepcas/commit/fae6202798dc869f1052b110c8d94397eda33ffe)
matched 11712 of 12480 submissions. The current checker matches all 12480, grades all 56256 transitions
as labelled and locates the first error in all 7168 incorrect submissions.
The 768 additional matches cover inverse functions, one-sided limits, variable powers, mixed functions and changes of variable.
The templates share structure across constants and languages. Classroom accuracy
and performance relative to other checkers remain unmeasured.

To reproduce the comparison, run these commands from the repository root.
Both runs use the current labels. The earlier checker should exit with a
nonzero status because it misses some examples. Its mismatch report goes
in the temporary directory under `bench/out/`.

```sh
npm run bench:student
previous=$(mktemp -d)
git archive fae6202 src bench/lib package.json | tar -x -C "$previous"
cp bench/student.mjs "$previous/bench/"
node "$previous/bench/student.mjs"
```

## How it compares

The other open-source projects with step-by-step output, as their own READMEs describe them in November 2026:

| | stepcas | [mathsteps](https://github.com/google/mathsteps) | [StepSolver](https://github.com/DavideGalilei/stepsolver) | [MathHook](https://docs.rs/crate/mathhook/latest) | [SymPy](https://www.sympy.org) |
|---|---|---|---|---|---|
| Language | JavaScript | JavaScript | Python | Rust, with Python bindings | Python |
| Computes with | its own engine | its own engine | SymPy | its own engine | itself |
| Runs in a page with no server | yes | yes | no | not documented | through Pyodide |
| Steps for | algebra to first-year calculus, ODEs, series, matrices, number theory | simplifying, equations | a broad range, some steps not yet student-facing | simplification, expanding, derivatives | integrals only (`integral_steps`) |
| Languages of the steps | Russian, English; more as catalogs | English | English | English | — |
| Published accuracy | 5775 benchmark tasks, 0 wrong | — | — | — | — |
| Status | active | archived in 2024 | early research software | first release December 2025 | mature |
| License | MIT | Apache-2.0 | MIT | MIT or Apache-2.0 | BSD |

StepCAS focuses on school methods, step checking, bilingual explanations and exercises built
from their answers. The table lists features documented by each project. A dash means we have
no comparable published score for this corpus. The other engines have not been run on the
same tasks here. The benchmark provides no ranking across projects.

## Development

```sh
git clone https://github.com/legostin/stepcas && cd stepcas && npm install
npm run check            # lint, formatting, tests (architecture, i18n and the result contract included),
                         # types and the golden fingerprints: run it before every commit
npm run bench            # the corpus → bench/REPORT.md (--strict fails on a wrong answer)
npm run snapshot:verify  # every answer and step against bench/golden.json
npm run snapshot:update  # after an intended change of output; commit golden.json with it
node bench/gen.mjs       # rebuild the generated part from fixed seeds
npm run bench:verify     # recheck the expected answers with SymPy (needs bench/.venv with sympy)
python3 -m http.server   # then open http://localhost:8000/demo/ for the demo page
```

The demo lives in [demo/](demo/). Its examples are in `demo/examples.js`, and a test runs every one of them.
Each push to `main` publishes the demo to GitHub Pages.

The engine is built in layers, from messages and core expressions up to the solvers, with no import cycles. A
test enforces this. [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) describes the layers, the result contract, the
step model and how to add a method or a language.

## License

MIT © 2026 legostin
