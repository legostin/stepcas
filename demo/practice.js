// The practice menu shares the task generators with the solvers. The three levels of
// quadratic systems teach distinct methods, so each can be selected directly.
const choices = [
    ['linear-eq', 'Linear equations', 'Линейные уравнения'],
    ['quadratic-eq', 'Quadratic equations', 'Квадратные уравнения'],
    ['cubic-cardano-eq', 'Cardano’s formula', 'Формула Кардано', 1],
    ['cubic-cardano-eq', 'A shift before Cardano’s formula', 'Сдвиг перед формулой Кардано', 2],
    ['cubic-cardano-eq', 'A negative cube root', 'Отрицательный кубический корень', 3],
    ['cubic-angle-eq', 'Three roots by a triple angle', 'Три корня через тройной угол', 1],
    ['cubic-angle-eq', 'Three roots after a shift', 'Три корня после сдвига', 2],
    ['cubic-angle-eq', 'A cubic with a nonstandard angle', 'Кубическое уравнение с нетабличным углом', 3],
    ['cubic-ineq', 'A single cubic boundary', 'Одна граница кубического неравенства', 1],
    ['cubic-ineq', 'A sign chart with three cosines', 'Три косинуса на числовой прямой', 2],
    ['cubic-ineq', 'Cubic intervals with inverse cosines', 'Границы через арккосинус', 3],
    ['cubic-system', 'One intersection of a line and a cubic', 'Прямая и кубическая кривая с одной общей точкой', 1],
    ['cubic-system', 'Three points on a cubic', 'Три точки на кубической кривой', 2],
    ['cubic-system', 'Inverse cosines in both coordinates', 'Арккосинусы в обеих координатах', 3],
    ['triple-cubic-system', 'Six orders of three irrational roots', 'Шесть порядков трёх иррациональных корней', 1],
    ['triple-cubic-system', 'From the sum of squares to three cosines', 'От суммы квадратов к трём косинусам', 2],
    ['triple-cubic-system', 'From the sum of cubes to inverse cosines', 'От суммы кубов к арккосинусам', 3],
    ['quad-work-eq', 'A double root and a negative coefficient', 'Двойной корень и отрицательный коэффициент', 1],
    ['quad-work-eq', 'Two fractional roots', 'Два дробных корня', 2],
    ['quad-work-eq', 'Simplify the square root of D', 'Упрощение квадратного корня из D', 3],
    ['quad-surd-eq', 'A square root in the middle coefficient', 'Корень в среднем коэффициенте', 1],
    ['quad-surd-eq', 'A radical in the leading coefficient', 'Радикал в старшем коэффициенте', 2],
    ['quad-surd-eq', 'Viète’s formulas with square roots', 'Теорема Виета с квадратными корнями', 3],
    ['quad-work-ineq', 'An isolated point of a parabola', 'Единственная точка параболы', 1],
    ['quad-work-ineq', 'Two outer intervals', 'Два внешних промежутка', 2],
    ['quad-work-ineq', 'Irrational endpoints from a quadratic', 'Иррациональные границы по дискриминанту', 3],
    ['quad-reciprocal-eq', 'The substitution t = x + k/x', 'Замена t = x + k/x', 1],
    ['quad-reciprocal-eq', 'One admissible value of t', 'Одно допустимое значение t', 2],
    ['quad-reciprocal-eq', 'Four roots via t = x − k/x', 'Четыре корня через t = x − k/x', 3],
    ['quad-reciprocal-ineq', 'A double zero inside an interval', 'Двойной нуль внутри промежутка', 1],
    ['quad-reciprocal-ineq', 'A fourth degree inequality with two zeros', 'Два нуля многочлена четвёртой степени', 2],
    ['quad-reciprocal-ineq', 'Four nested radical boundaries', 'Четыре границы с вложенными корнями', 3],
    ['quad-inverse-ineq', 'A positive product and a pole', 'Положительное произведение и полюс', 1],
    ['quad-inverse-ineq', 'A zero on each side of a pole', 'Нули по обе стороны от полюса', 2],
    ['quad-inverse-ineq', 'A radical threshold and a pole', 'Иррациональная граница и полюс', 3],
    ['shifted-power-eq', 'Substitution with x²', 'Замена t = x²', 1],
    ['shifted-power-eq', 'Shifted square and a negative root', 'Квадрат со сдвигом и отрицательный корень', 2],
    ['shifted-power-eq', 'Shifted square and nested radicals', 'Квадрат со сдвигом и вложенные корни', 3],
    ['function-substitution-eq', 'Square root substitution', 'Замена квадратного корня', 1],
    ['function-substitution-eq', 'Exponential substitution', 'Замена показательной функции', 2],
    ['function-substitution-eq', 'Logarithmic substitution', 'Замена логарифма', 3],
    ['exp-eq', 'Exponential equations', 'Показательные уравнения'],
    ['log-eq', 'Logarithmic equations', 'Логарифмические уравнения'],
    ['radical-eq', 'Radical equations', 'Иррациональные уравнения'],
    ['rational-eq', 'Rational equations', 'Дробные уравнения'],
    ['abs-eq', 'Absolute value equations', 'Уравнения с модулем'],
    ['trig-series-eq', 'Sine and cosine series of solutions', 'Серии корней синуса и косинуса', 1],
    ['trig-series-eq', 'Double angles and zero products', 'Двойной угол и разложение на множители', 2],
    ['trig-series-eq', 'Three equally spaced angles', 'Три угла с равным шагом', 3],
    ['trig-eq-interval', 'Roots in an interval', 'Отбор корней на промежутке'],
    ['trig-ineq', 'Sine and cosine inequalities', 'Неравенства с синусом и косинусом', 1],
    ['trig-ineq', 'Tangent and cotangent inequalities', 'Неравенства с тангенсом и котангенсом', 2],
    ['trig-ineq', 'Squared sine and cosine on an interval', 'Квадраты синуса и косинуса на отрезке', 3],
    ['inverse-trig-eq', 'Arcsine and arccosine', 'Арксинус и арккосинус', 1],
    ['inverse-trig-eq', 'Arctangent and arccotangent', 'Арктангенс и арккотангенс', 2],
    ['inverse-trig-eq', 'Select inverse angles', 'Отбор нетабличных углов', 3],
    ['inverse-trig-ineq', 'Arcs with asin and acos', 'Дуги с arcsin и arccos', 1],
    ['inverse-trig-ineq', 'Inverse angles and poles', 'Углы и точки разрыва', 2],
    ['inverse-trig-ineq', 'Squares and inverse angles', 'Квадраты и нетабличные углы', 3],
    ['fraction-trig-ineq', 'Fractions with sine or cosine', 'Дроби с синусом или косинусом', 1],
    ['fraction-trig-ineq', 'Fractions with tan or cot', 'Дроби с тангенсом или котангенсом', 2],
    ['fraction-trig-ineq', 'Two signs on a full turn', 'Знаки дроби на полном обороте', 3],
    ['phase-trig-eq', 'Zeros of a shifted sine', 'Нули сдвинутого синуса', 1],
    ['phase-trig-eq', 'Two roots per period', 'Два корня за период', 2],
    ['phase-trig-eq', 'Auxiliary angle on a segment', 'Вспомогательный угол на отрезке', 3],
    ['phase-trig-ineq', 'Sign of a shifted sine', 'Знак сдвинутого синуса', 1],
    ['phase-trig-ineq', 'Phase and frequency', 'Сдвиг и частота', 2],
    ['phase-trig-ineq', 'Shifted arcs on a full turn', 'Сдвинутые дуги на полном обороте', 3],
    ['abs-trig-eq', 'Absolute sine and cosine', 'Модуль синуса и косинуса', 1],
    ['abs-trig-eq', 'Two signs of tan or cot', 'Оба знака тангенса и котангенса', 2],
    ['abs-trig-eq', 'Equal absolute values on a segment', 'Равные модули на отрезке', 3],
    ['abs-trig-ineq', 'Inside and outside the bounds', 'Модуль и две границы', 1],
    ['abs-trig-ineq', 'Absolute values and poles', 'Модуль и точки разрыва', 2],
    ['abs-trig-ineq', 'Compare two absolute values', 'Сравнение двух модулей', 3],
    ['linear-ineq', 'Linear inequalities', 'Линейные неравенства'],
    ['quad-ineq', 'Quadratic inequalities', 'Квадратные неравенства'],
    ['rat-ineq', 'Rational inequalities', 'Дробные неравенства'],
    ['root-ineq-sign', 'A negative right side', 'Отрицательная правая часть', 1],
    ['root-ineq-sign', 'Filter after squaring', 'Отбор после возведения в квадрат', 2],
    ['root-ineq-sign', 'Two rays in the domain', 'Два луча в ОДЗ', 3],
    ['root-ineq-pair', 'Compare two radicals', 'Сравнение двух корней', 1],
    ['root-ineq-pair', 'A sum of square roots', 'Сумма квадратных корней', 2],
    ['root-ineq-pair', 'A difference of square roots', 'Разность квадратных корней', 3],
    ['root-ineq-product', 'An isolated zero of a product', 'Изолированный нуль произведения', 1],
    ['root-ineq-product', 'Divide by a factor of unknown sign', 'Деление на множитель неизвестного знака', 2],
    ['root-ineq-product', 'A negative factor reverses the sign', 'Отрицательный множитель меняет знак', 3],
    ['root-ineq-fraction', 'A root in the denominator', 'Корень в знаменателе', 1],
    ['root-ineq-fraction', 'A numerator zero and a pole', 'Нуль числителя и полюс', 2],
    ['root-ineq-fraction', 'Compare a radical fraction with one', 'Сравнение дроби с корнем и единицы', 3],
    ['root-ineq-nested', 'A square root inside another', 'Корень под корнем', 1],
    ['root-ineq-nested', 'The inner root may be zero', 'Внутренний корень может равняться нулю', 2],
    ['root-ineq-nested', 'Two intervals after substitution', 'Два промежутка после замены', 3],
    ['base-log', 'A logarithm with a variable base', 'Логарифм с переменным основанием', 1],
    ['base-log', 'A negative logarithm threshold', 'Сравнение логарифма с отрицательным числом', 2],
    ['base-log', 'Variable base and argument', 'Переменные основание и аргумент', 3],
    ['base-compare', 'Two arguments and one base', 'Два аргумента и одно основание', 1],
    ['base-compare', 'Compare logs on a bounded domain', 'Сравнение логарифмов на ограниченной ОДЗ', 2],
    ['base-compare', 'Compare two different bases', 'Сравнение при разных основаниях', 3],
    ['base-inverse', 'A fraction of logarithms', 'Дробь с логарифмами', 1],
    ['base-inverse', 'Reciprocal logarithms', 'Взаимно обратные логарифмы', 2],
    ['base-inverse', 'Two powers after substitution', 'Две степени после замены', 3],
    ['base-power', 'Keep the base one', 'Случай единичного основания', 1],
    ['base-power', 'Compare two variable exponents', 'Сравнение переменных показателей', 2],
    ['base-power', 'Two bases with the same exponent', 'Два основания с одинаковым показателем', 3],
    ['base-exponent', 'Logarithm in the exponent', 'Логарифм в показателе', 1],
    ['base-exponent', 'Take logs of both positive sides', 'Логарифмирование положительных частей', 2],
    ['base-exponent', 'Compare with a cubic power', 'Сравнение с третьей степенью', 3],
    ['base-equation', 'Equal powers with different exponents', 'Равные степени с разными показателями', 1],
    ['base-equation', 'An equation with reciprocal logs', 'Уравнение со взаимно обратными логарифмами', 2],
    ['base-equation', 'A quadratic after taking logs', 'Квадратное уравнение после логарифмирования', 3],
    ['base-surd', 'Irrational exponents at the endpoints', 'Иррациональные показатели на границах', 1],
    ['base-surd', 'Two positive logarithmic roots', 'Два положительных корня после замены', 2],
    ['base-surd', 'Two negative logarithmic roots', 'Два отрицательных корня после замены', 3],
    ['log-ineq', 'Logarithmic inequalities', 'Логарифмические неравенства'],
    ['exp-ineq', 'Exponential inequalities', 'Показательные неравенства'],
    ['linear-system', 'Linear systems', 'Линейные системы'],
    ['nonlinear-system', 'Sum and product', 'Сумма и произведение'],
    ['quadratic-system', 'Independent signs', 'Независимые знаки', 1],
    ['quadratic-system', 'Circle and hyperbola', 'Окружность и гипербола', 2],
    ['quadratic-system', 'Two circles', 'Две окружности', 3],
    ['nested-system', 'Fourth roots', 'Корни четвёртой степени', 1],
    ['nested-system', 'Circle and parabola', 'Окружность и парабола', 2],
    ['nested-system', 'Four intersections with a parabola', 'Четыре пересечения с параболой', 3],
    ['radical-system', 'Systems with absolute values', 'Системы с модулем', 1],
    ['radical-system', 'Circle and square root', 'Окружность и квадратный корень', 2],
    ['radical-system', 'Two square roots', 'Два квадратных корня', 3],
    ['combined-root-system', 'Isolate a square root', 'Выделение корня', 1],
    ['combined-root-system', 'Elimination with two roots', 'Исключение одного из корней', 2],
    ['combined-root-system', 'Sum of square roots', 'Сумма квадратных корней', 3],
    ['absolute-system', 'Isolate an absolute value', 'Выделение модуля', 1],
    ['absolute-system', 'Two absolute values', 'Два модуля', 2],
    ['absolute-system', 'Eight intersections', 'Восемь точек пересечения', 3],
    ['power-system', 'Two fourth powers', 'Две четвёртые степени', 1],
    ['power-system', 'Squares and all eight pairs', 'Квадраты и восемь пар', 2],
    ['power-system', 'Eighth powers by substitution', 'Замена в системе восьмой степени', 3],
    ['shifted-power-system', 'Shifted powers and a signed product', 'Сдвиг и знак произведения', 1],
    ['shifted-power-system', 'Independent signs after a shift', 'Независимые знаки после сдвига', 2],
    ['shifted-power-system', 'Eighth powers and linked signs', 'Восьмые степени и связанные знаки', 3],
    ['coord-exp-system', 'Exponentials with two bases', 'Показательная система с разными основаниями', 1],
    ['coord-exp-system', 'Product from a sum of exponents', 'Произведение из суммы показателей', 2],
    ['coord-exp-system', 'A linear condition on the exponents', 'Линейная связь показателей', 3],
    ['coord-scale-system', 'Exponents with a shift', 'Сдвиг в показателе', 1],
    ['coord-scale-system', 'Squares of two exponentials', 'Квадраты двух показательных функций', 2],
    ['coord-scale-system', 'Discard a negative exponential value', 'Отбрасываем отрицательное значение степени', 3],
    ['coord-log-system', 'Logarithms with two bases', 'Логарифмы с разными основаниями', 1],
    ['coord-log-system', 'Sum and product of logarithms', 'Сумма и произведение логарифмов', 2],
    ['coord-log-system', 'Two shifted log arguments', 'Два аргумента логарифмов со сдвигом', 3],
    ['coord-log-square-system', 'A negative logarithm', 'Отрицательное значение логарифма', 1],
    ['coord-log-square-system', 'Sum of two squared logarithms', 'Сумма квадратов логарифмов', 2],
    ['coord-log-square-system', 'Change the base in a system', 'Смена основания в системе', 3],
    ['coord-mixed-system', 'An exponential and a logarithm', 'Степень и логарифм', 1],
    ['coord-mixed-system', 'Two inverse substitutions', 'Две обратные замены', 2],
    ['coord-mixed-system', 'Only one coordinate must be positive', 'Только одна новая переменная положительна', 3],
    ['vieta-cube-system', 'Sum of cubes and a product', 'Сумма кубов и произведение', 1],
    ['vieta-cube-system', 'Difference of cubes and a product', 'Разность кубов и произведение', 2],
    ['vieta-cube-system', 'Recover the cube of the sum', 'Восстанавливаем куб суммы', 3],
    ['vieta-odd-system', 'Product of two cubes', 'Произведение двух кубов', 1],
    ['vieta-odd-system', 'Fifth powers and Viète’s formulas', 'Пятые степени и теорема Виета', 2],
    ['vieta-odd-system', 'A difference of seventh powers', 'Разность седьмых степеней', 3],
    ['vieta-sign-system', 'Recover the sum before the roots', 'От куба суммы к корням', 1],
    ['vieta-sign-system', 'A product times a sum of squares', 'Произведение и сумма квадратов', 2],
    ['vieta-sign-system', 'Reject a negative discriminant', 'Исключаем отрицательный дискриминант', 3],
    ['vieta-domain-system', 'One order is undefined', 'Один порядок корней недопустим', 1],
    ['vieta-domain-system', 'A denominator after factoring', 'Знаменатель после разложения', 2],
    ['vieta-domain-system', 'A restriction on the sum', 'Ограничение на сумму', 3],
    ['vieta-cases-system', 'Three values of y for one x', 'Три значения y при одном x', 1],
    ['vieta-cases-system', 'Six pairs from two lines', 'Шесть пар на двух прямых', 2],
    ['vieta-cases-system', 'Four values of y for one x', 'Четыре значения y при одном x', 3],
    ['vieta-independent-system', 'Sum and difference of cubes', 'Сумма и разность кубов', 1],
    ['vieta-independent-system', 'Fifth and fourth powers', 'Пятая и четвёртая степени', 2],
    ['vieta-independent-system', 'Seventh and fifth powers', 'Седьмая и пятая степени', 3],
    ['triple-vieta-system', 'Three distinct roots', 'Три различных корня', 1],
    ['triple-vieta-system', 'A double root and three orders', 'Двойной корень и три перестановки', 2],
    ['triple-vieta-system', 'A cubic with two irrational roots', 'Кубическое уравнение с двумя иррациональными корнями', 3],
    ['triple-newton-system', 'A sum of squares and a product', 'Сумма квадратов и произведение', 1],
    ['triple-newton-system', 'Three power sums', 'Три суммы степеней', 2],
    ['triple-newton-system', 'Power sums with conjugate roots', 'Суммы степеней и сопряжённые корни', 3],
    ['triple-powers-system', 'Three independent squares', 'Три независимых квадрата', 1],
    ['triple-powers-system', 'Squares with shifted centres', 'Квадраты со сдвигами', 2],
    ['triple-powers-system', 'A cube and two squares', 'Куб и два квадрата', 3],
    ['triple-products-system', 'Three positive pairwise products', 'Три положительных попарных произведения', 1],
    ['triple-products-system', 'Signs linked by three products', 'Знаки, связанные тремя произведениями', 2],
    ['triple-products-system', 'A common square root in three coordinates', 'Общий радикал трёх координат', 3],
    ['triple-spheres-system', 'Three spheres and two points', 'Три сферы и две точки', 1],
    ['triple-spheres-system', 'Spheres meeting at one point', 'Сферы с одной общей точкой', 2],
    ['triple-spheres-system', 'Spheres with a shifted centre', 'Сферы со смещённым центром', 3],
    ['triple-plane-system', 'A plane and two possible orders', 'Плоскость и два порядка корней', 1],
    ['triple-plane-system', 'Four triples on a plane', 'Четыре тройки на плоскости', 2],
    ['triple-plane-system', 'A plane and a circle with radicals', 'Плоскость и окружность с радикалами', 3],
    ['triple-domain-system', 'A forbidden first coordinate', 'Запрещённое значение первой координаты', 1],
    ['triple-domain-system', 'A pole removes two permutations', 'Полюс исключает две перестановки', 2],
    ['triple-domain-system', 'A denominator involving two coordinates', 'Знаменатель с двумя переменными', 3],
    ['triple-high-system', 'Fourth power sum', 'Сумма четвёртых степеней', 1],
    ['triple-high-system', 'Sixth powers and two possible products', 'Шестые степени и два произведения', 2],
    ['triple-high-system', 'Eighth powers and a discarded cubic', 'Восьмые степени и исключённый случай', 3],
    ['triple-identities-system', 'Product of the three pairwise sums', 'Произведение трёх попарных сумм', 1],
    ['triple-identities-system', 'Squares of pairwise products', 'Квадраты попарных произведений', 2],
    ['triple-identities-system', 'Sum of three reciprocals', 'Сумма трёх обратных величин', 3],
    ['triple-coupled-system', 'Three sums of products', 'Три суммы произведений', 1],
    ['triple-coupled-system', 'Recovering signed products', 'Восстановление знаков произведений', 2],
    ['triple-coupled-system', 'Three products with irrational coordinates', 'Произведения и иррациональные координаты', 3],
    ['triple-mixed-system', 'Linear combinations of symmetric sums', 'Линейные комбинации симметрических сумм', 1],
    ['triple-mixed-system', 'Products with shifted factors', 'Произведения со сдвигом', 2],
    ['triple-mixed-system', 'A linear system for the cubic coefficients', 'Линейная система для коэффициентов кубического уравнения', 3],
    ['triple-signs-system', 'Choosing the sign of the product', 'Выбор знака произведения', 1],
    ['triple-signs-system', 'Choosing the sign of the sum', 'Выбор знака суммы', 2],
    ['triple-signs-system', 'Two real cubics and twelve orders', 'Два кубических уравнения и двенадцать троек', 3],
    ['triple-even-system', 'Three equal squares', 'Три равных квадрата', 1],
    ['triple-even-system', 'A zero and two positive squares', 'Нуль и два положительных квадрата', 2],
    ['triple-even-system', 'Six orders and eight sign choices', 'Шесть порядков и восемь сочетаний знаков', 3],
    ['param-two-roots', 'Parameter for two distinct roots', 'Параметр и два различных корня'],
    ['param-leading', 'One root in two different cases', 'Один корень в двух случаях', 1],
    ['param-leading', 'Exclude the linear case', 'Исключаем линейный случай', 2],
    ['param-leading', 'When every x is a solution', 'Когда подходит любое x', 3],
    ['param-threshold', 'Parameter for no real roots', 'Параметр и отсутствие корней', 1],
    ['param-threshold', 'A linear equation with a parameter', 'Линейное уравнение с параметром', 2],
    ['param-threshold', 'Include the double roots', 'Учитываем кратные корни', 3],
    ['param-cubic', 'Three intersections of a cubic', 'Три пересечения с кубической кривой', 1],
    ['param-cubic', 'Tangency at either turning point', 'Касание в одном из экстремумов', 2],
    ['param-cubic', 'One intersection outside both levels', 'Одно пересечение за пределами двух уровней', 3],
    ['param-quartic', 'Four roots between two heights', 'Четыре корня между двумя уровнями', 1],
    ['param-quartic', 'Three roots at the central peak', 'Три корня на уровне среднего максимума', 2],
    ['param-quartic', 'Two roots at a point or on a ray', 'Два корня в отдельной точке и на луче', 3],
    ['param-pole', 'A gap in the range of a fraction', 'Разрыв в множестве значений дроби', 1],
    ['param-pole', 'One intersection on either branch', 'Касание одной из двух ветвей', 2],
    ['param-pole', 'Two intersections beyond the gap', 'Два пересечения за пределами разрыва', 3],
    ['param-sqrt-line', 'Two nonnegative substitution roots', 'Два неотрицательных корня после замены', 1],
    ['param-sqrt-line', 'One valid root after squaring', 'Один допустимый корень после возведения в квадрат', 2],
    ['param-sqrt-line', 'A square root with no intersections', 'Когда у графика с корнем нет пересечений', 3],
    ['param-sqrt-arc', 'Both ends of a semicircle', 'Оба конца полуокружности', 1],
    ['param-sqrt-arc', 'Two crossings of a semicircle', 'Два пересечения с полуокружностью', 2],
    ['param-sqrt-arc', 'One crossing or a tangency', 'Одно пересечение или касание', 3],
    ['param-sqrt-gap', 'Two separate parts of the domain', 'Две части области определения', 1],
    ['param-sqrt-gap', 'An unattainable limiting value', 'Недостижимое предельное значение', 2],
    ['param-sqrt-gap', 'The gap between two branches', 'Промежуток между двумя ветвями', 3],
    ['param-sqrt-inside', 'Parameter under a square root', 'Параметр под корнем', 1],
    ['param-sqrt-inside', 'Tangency or a single intersection', 'Касание или одно пересечение', 2],
    ['param-sqrt-inside', 'An upper bound for the parameter', 'Верхняя граница параметра', 3],
    ['param-sqrt-factor', 'Keep the fixed root', 'Сохраняем постоянный корень', 1],
    ['param-sqrt-factor', 'Where two roots coincide', 'Когда два корня совпадают', 2],
    ['param-sqrt-factor', 'A pole after squaring', 'Разрыв после возведения в квадрат', 3],
    ['param-sqrt-quartic', 'Four roots after substitution', 'Четыре корня после замены', 1],
    ['param-sqrt-quartic', 'A bounded substitution variable', 'Ограничения на новую переменную', 2],
    ['param-sqrt-quartic', 'Two turning points at one height', 'Две точки поворота на одной высоте', 3],
    ['param-pair-sum', 'Two roots on a quarter circle', 'Два корня на четверти окружности', 1],
    ['param-pair-sum', 'Unequal endpoint heights', 'Разные высоты на концах ОДЗ', 2],
    ['param-pair-sum', 'A reflected sum of radicals', 'Сумма корней со знаком минус', 3],
    ['param-pair-difference', 'Difference of two square roots', 'Разность двух квадратных корней', 1],
    ['param-pair-difference', 'Levels outside the range', 'Уровни вне области значений', 2],
    ['param-pair-difference', 'A decreasing difference', 'Убывающая разность корней', 3],
    ['param-pair-ray', 'Two roots on a half-line', 'Два радикала на луче', 1],
    ['param-pair-ray', 'A limit that is never attained', 'Предел, который не достигается', 2],
    ['param-pair-ray', 'A minimum and an endpoint', 'Минимум и конец луча', 3],
    ['lim-cancel', 'Cancel a difference of squares', 'Сокращение разности квадратов', 1],
    ['lim-cancel', 'Factor a cubic at a root', 'Разложение разности кубов', 2],
    ['lim-cancel', 'Cancel a repeated factor', 'Сокращение кратного множителя', 3],
    ['lim-root', 'Multiply by the conjugate', 'Домножение на сопряжённое', 1],
    ['lim-root', 'Two square roots', 'Разность двух корней', 2],
    ['lim-root', 'A root minus a linear term at infinity', 'Корень минус линейное выражение на бесконечности', 3],
    ['lim-infinity', 'Divide by the highest power', 'Деление на старшую степень', 1],
    ['lim-infinity', 'Square root at negative infinity', 'Корень при минус бесконечности', 2],
    ['lim-infinity', 'Compare polynomial degrees and signs', 'Сравнение степеней и знаков', 3],
    ['lim-equiv', 'Sine over sine', 'Синус в числителе и знаменателе', 1],
    ['lim-equiv', 'A cosine difference', 'Разность единицы и косинуса', 2],
    ['lim-equiv', 'A logarithm over a tangent', 'Логарифм и тангенс', 3],
    ['lim-power', 'Exponential limit at infinity', 'Второй замечательный предел', 1],
    ['lim-power', 'Variable exponent near zero', 'Переменный показатель вблизи нуля', 2],
    ['lim-power', 'Cosine raised to a divergent power', 'Косинус в бесконечно большой степени', 3],
    ['lim-hopital', 'Differentiate a quotient of vanishing functions', 'Правило Лопиталя для двух бесконечно малых', 1],
    ['lim-hopital', 'Two applications of the rule', 'Два применения правила Лопиталя', 2],
    ['lim-hopital', 'Three derivatives of a sine difference', 'Три производные разности с синусом', 3],
    ['lim-sides', 'Approach a pole from one side', 'Подход к полюсу с одной стороны', 1],
    ['lim-sides', 'Absolute value from one side', 'Односторонний предел с модулем', 2],
    ['lim-sides', 'Compare limits across a jump', 'Сравнение пределов в точке скачка', 3],
    ['lim-squeeze', 'Bounded sine times a vanishing factor', 'Ограниченный синус и бесконечно малый множитель', 1],
    ['lim-squeeze', 'Oscillation without decay', 'Незатухающие колебания', 2],
    ['lim-squeeze', 'A bounded perturbation at infinity', 'Ограниченное слагаемое на бесконечности', 3],
    ['lim-growth', 'Logarithm versus power at zero', 'Логарифм и степень в нуле', 1],
    ['lim-growth', 'Power versus exponential growth', 'Степень и экспонента', 2],
    ['lim-growth', 'A power with base and exponent tending to zero', 'Основание и показатель стремятся к нулю', 3],
    ['lim-series', 'Fifth-order cancellation', 'Сокращение до пятой степени', 1],
    ['lim-series', 'Sixth-order cancellation', 'Сокращение до шестой степени', 2],
    ['lim-series', 'Seventh-order cancellation', 'Сокращение до седьмой степени', 3],
    ['antiderivative', 'Find a primitive', 'Найти первообразную', 1],
    ['antiderivative', 'Differentiate to check a primitive', 'Проверка дифференцированием', 2],
    ['antiderivative', 'Keep the constant of integration', 'Постоянная интегрирования', 3],
    ['definite-integral', 'Integrate a quadratic', 'Интеграл квадратного трёхчлена', 1],
    ['definite-integral', 'Evaluate a cubic at both limits', 'Интеграл кубического многочлена', 2],
    ['definite-integral', 'Subtract fractional endpoint values', 'Вычитание дробей на границах', 3],
    ['int-sub', 'Substitute a quadratic in a power', 'Замена в степени многочлена', 1],
    ['int-sub', 'Cosine of a quadratic', 'Косинус квадратичной функции', 2],
    ['int-sub', 'Substitution in an exponential', 'Замена в показателе степени', 3],
    ['int-parts', 'A linear factor times an exponential', 'Линейный множитель и экспонента', 1],
    ['int-parts', 'A polynomial times a cosine', 'Многочлен и косинус', 2],
    ['int-parts', 'Integrate a logarithm by parts', 'Логарифм по частям', 3],
    ['int-rational', 'Logarithm of an absolute value', 'Логарифм модуля', 1],
    ['int-rational', 'Recognise an arctangent', 'Арктангенс в первообразной', 2],
    ['int-rational', 'Split into two simple fractions', 'Разложение на две простые дроби', 3],
    ['int-trig', 'Rescale the argument of a sine', 'Замена аргумента синуса', 1],
    ['int-trig', 'Reduce a squared sine', 'Понижение степени синуса', 2],
    ['int-trig', 'Double-angle substitution', 'Замена через двойной угол', 3],
    ['int-bounds', 'Reverse the limits', 'Пределы в обратном порядке', 1],
    ['int-bounds', 'Change limits with the variable', 'Замена переменной и пределов', 2],
    ['int-bounds', 'Integrate over half a period', 'Интеграл за половину периода', 3],
    ['int-improper', 'A rational tail at infinity', 'Рациональная дробь на бесконечности', 1],
    ['int-improper', 'Square root singularity at a limit', 'Корневая особенность на границе', 2],
    ['int-improper', 'An exponential tail by parts', 'По частям на бесконечном промежутке', 3],
    ['derivative', 'Powers and sums', 'Степени и суммы', 1],
    ['derivative', 'Differentiate a product or a fraction', 'Производная произведения или дроби', 2],
    ['derivative', 'Find the inner function', 'Ищем внутреннюю функцию', 3],
    ['diff-product', 'Two polynomial factors', 'Произведение многочленов', 1],
    ['diff-product', 'A polynomial times a sine', 'Многочлен и синус', 2],
    ['diff-product', 'An exponential times a sine', 'Экспонента и синус', 3],
    ['diff-quotient', 'A ratio of linear functions', 'Частное линейных функций', 1],
    ['diff-quotient', 'A quadratic denominator', 'Квадратный трёхчлен в знаменателе', 2],
    ['diff-quotient', 'A sine over a polynomial', 'Синус в числителе дроби', 3],
    ['diff-chain', 'A sine with a linear argument', 'Синус линейного выражения', 1],
    ['diff-chain', 'A logarithm of a quadratic', 'Логарифм квадратного трёхчлена', 2],
    ['diff-chain', 'A sine in the exponent', 'Синус в показателе степени', 3],
    ['diff-higher', 'Second derivative of a polynomial', 'Вторая производная многочлена', 1],
    ['diff-higher', 'Third derivative of a trigonometric sum', 'Третья производная суммы синуса и косинуса', 2],
    ['diff-higher', 'Three product rules in a row', 'Трижды применяем правило произведения', 3],
    ['diff-partial', 'Hold x constant', 'Считаем x постоянной', 1],
    ['diff-partial', 'The chain rule with two variables', 'Сложная функция двух переменных', 2],
    ['diff-partial', 'Differentiate with respect to z', 'Частная производная по z', 3],
    ['diff-slope', 'Slope at a point on a parabola', 'Наклон касательной к параболе', 1],
    ['diff-slope', 'Slope at a point on a radical curve', 'Производная корня в точке', 2],
    ['diff-slope', 'Evaluate after the product rule', 'Подстановка после правила произведения', 3],
    ['diff-tangent', 'Tangent to a parabola', 'Касательная к параболе', 1],
    ['diff-tangent', 'Tangent to a square root graph', 'Касательная к графику квадратного корня', 2],
    ['diff-tangent', 'Tangent to a product with an exponential', 'Касательная к графику с экспонентой', 3],
    ['study-turns', 'Vertex of a translated parabola', 'Вершина сдвинутой параболы', 1],
    ['study-turns', 'A cubic with two turning points', 'Кубическая функция с двумя экстремумами', 2],
    ['study-turns', 'Two minima at one height', 'Два минимума на одной высоте', 3],
    ['study-bend', 'A stationary inflection', 'Стационарная точка перегиба', 1],
    ['study-bend', 'Zero curvature at a minimum', 'Нулевая вторая производная в минимуме', 2],
    ['study-bend', 'Inflection with a nonzero slope', 'Перегиб с ненулевым наклоном', 3],
    ['study-poles', 'Two decreasing branches', 'Две убывающие ветви', 1],
    ['study-poles', 'An oblique asymptote and a gap in the range', 'Наклонная асимптота и разрыв области значений', 2],
    ['study-poles', 'A bounded rational function', 'Ограниченная рациональная функция', 3],
    ['study-hole', 'An omitted point on a line', 'Выколотая точка на прямой', 1],
    ['study-hole', 'A missing vertex', 'Выколотая вершина параболы', 2],
    ['study-hole', 'A hole with a second preimage', 'Второй прообраз выколотой точки', 3],
    ['study-abs', 'A minimum at a corner', 'Минимум в угловой точке', 1],
    ['study-abs', 'A whole interval of minima', 'Минимум на целом промежутке', 2],
    ['study-abs', 'A corner between two smooth minima', 'Угловая точка между двумя гладкими минимумами', 3],
    ['study-root', 'A square root at the boundary', 'Квадратный корень на границе', 1],
    ['study-root', 'Range of a semicircle', 'Область значений полуокружности', 2],
    ['study-root', 'A height approached at infinity', 'Предельное значение на бесконечности', 3],
    ['study-exp', 'Exponential with a horizontal asymptote', 'Экспонента с горизонтальной асимптотой', 1],
    ['study-exp', 'A bell curve centred at a shift', 'Сдвинутый колокол Гаусса', 2],
    ['study-exp', 'A quadratic in the exponential', 'Квадратный трёхчлен от экспоненты', 3],
    ['study-log', 'A shifted logarithm and its boundary', 'Сдвинутый логарифм и граница области определения', 1],
    ['study-log', 'The square of a logarithm', 'Квадрат логарифма', 2],
    ['study-log', 'A logarithm between two poles', 'Логарифм между двумя асимптотами', 3],
    ['study-growth', 'A linear factor times exponential decay', 'Линейный множитель и убывающая экспонента', 1],
    ['study-growth', 'A quadratic factor times exponential decay', 'Квадратичный множитель и убывающая экспонента', 2],
    ['study-growth', 'A logarithm divided by its argument', 'Логарифм, делённый на свой аргумент', 3],
    ['study-period', 'A cosine maximum at the period boundary', 'Максимум косинуса на границе периода', 1],
    ['study-period', 'A rising interval across the period boundary', 'Возрастание синуса через границу периода', 2],
    ['study-period', 'The shorter period of a squared sine', 'Сокращение периода у квадрата синуса', 3],
    ['study-inverse', 'Arcsine and its two endpoints', 'Арксинус и обе границы области определения', 1],
    ['study-inverse', 'Arccosine and a decreasing branch', 'Арккосинус и убывающая ветвь', 2],
    ['study-inverse', 'Two unattained limits of the arctangent', 'Два недостижимых предела арктангенса', 3],
    ['study-contact', 'Arcsine of a squared expression', 'Арксинус квадрата выражения', 1],
    ['study-contact', 'A corner in the arccosine graph', 'Угловая точка графика арккосинуса', 2],
    ['study-contact', 'A jump between arctangent branches', 'Скачок между ветвями арктангенса', 3],
    ['study-log-line', 'A logarithm on both sides of a gap', 'Логарифм по обе стороны от разрыва', 1],
    ['study-log-line', 'A line minus a logarithm', 'Разность линейной функции и логарифма', 2],
    ['study-log-line', 'A maximum between two infinite limits', 'Максимум между двумя бесконечными пределами', 3],
    ['study-exp-line', 'An exponential with a slant asymptote', 'Показательная функция с наклонной асимптотой', 1],
    ['study-exp-line', 'A maximum found with a logarithm', 'Поиск максимума с помощью логарифма', 2],
    ['study-exp-line', 'An exponential with a reversed argument', 'Экспонента с противоположным аргументом', 3],
    ['study-variable-power', 'A logarithm in the exponent', 'Логарифм в показателе степени', 1],
    ['study-variable-power', 'Both base and exponent vary', 'Переменные основание и показатель', 2],
    ['study-variable-power', 'A reciprocal in the exponent', 'Обратная величина в показателе степени', 3],
];

export const TOPICS = choices.map(([family, en, ru, level]) => ({ id: level ? family + '-' + level : family, family, en, ru, level }));
export const PRACTICE_FAMILIES = [...new Set(TOPICS.map((t) => t.family))];

// Preserve the original syntax (including denominators). Only take the problem line,
// never a student's attempt, even when the latter is invalid.
export function workedProblem(check, input) {
    const first = check.steps[0]?.data;
    if (first?.kind !== 'start' || first.header || first.index) return null;
    const q = input.split(/\r\n?|\n/)[first.line - 1]?.trim();
    if (!q) return null;
    if (first.study) return { mode: 'study', fields: first.study };
    if (first.limiting) {
        const { q, v, at, side } = first.limiting;
        return { mode: 'limit', fields: { q, v, at, side: side === 'both' ? '' : side } };
    }
    if (first.integration) {
        const { q, v, lo, hi } = first.integration;
        return { mode: 'integral', fields: lo ? { q, v, a: lo, b: hi } : { q, v } };
    }
    if (first.differentiation) {
        const t = first.differentiation;
        const fields = { q: t.q, v: t.v };
        if (t.order > 1) fields.n = String(t.order);
        if (t.at) fields.at = t.at;
        if (t.tangent) fields.tangent = true;
        return { mode: 'derivative', fields };
    }
    if (first.parameter) {
        const { task, v, param, want } = first.parameter;
        return { mode: 'parameter', fields: { q: task.trim(), v, param, want: String(want) } };
    }
    if (first.interval) {
        const equation = q.replace(/;\s*[a-zA-Z]\s*(?:∈|in\b|\\in\b).*$/, '').trim();
        return { mode: first.node.op === '=' ? 'equation' : 'inequality', fields: { q: equation, v: check.v, interval: first.interval } };
    }
    if (first.join === 'and' && check.vars && first.branches.every((n) => n?.type === 'rel' && n.op === '=')) {
        const equations = q.split(/\s+(?:and|и)\s+|\s*∧\s*/i);
        return equations.length === first.branches.length ? { mode: 'system', fields: { q: equations.join('\n') } } : null;
    }
    if (first.join || !['rel', 'chain'].includes(first.node?.type) || (first.node.op === '!=' && !first.arcs)) return null;
    return { mode: first.node.op === '=' ? 'equation' : 'inequality', fields: { q, v: check.v } };
}

// Only top-level punctuation separates equations. A semicolon may also
// separate the arguments of a root or another function.
export function systemLines(input) {
    let depth = 0;
    let start = 0;
    const lines = [];
    for (let i = 0; i < input.length; i++) {
        if ('([{'.includes(input[i])) depth++;
        if (')]}'.includes(input[i])) depth--;
        if (!depth && ';\r\n'.includes(input[i])) {
            lines.push(input.slice(start, i));
            start = i + 1;
        }
    }
    lines.push(input.slice(start));
    return lines.map((line) => line.trim()).filter(Boolean);
}

export function practiceInput(mode, fields, lang) {
    if (mode === 'study') return 'study(' + fields.q.trim() + ', ' + (fields.v?.trim() || 'x') + ')';
    if (mode === 'limit') {
        const at = fields.at?.trim() || '0';
        const sign = /^(?:[+-]?inf|[+-]?∞)$/i.test(at) ? '' : fields.side === 'left' ? '-' : fields.side === 'right' ? '+' : '';
        return 'lim(' + fields.q.trim() + ', ' + (fields.v?.trim() || 'x') + ', ' + at + sign + ')';
    }
    if (mode === 'integral') {
        const v = fields.v?.trim() || 'x',
            a = fields.a?.trim(),
            b = fields.b?.trim();
        if (!!a !== !!b) return null;
        return 'int(' + fields.q.trim() + ', ' + v + (a ? ', ' + a + ', ' + b : '') + ')';
    }
    if (mode === 'derivative') {
        const v = fields.v?.trim() || 'x';
        const variables = fields.variables?.length > 1 ? fields.variables : [v];
        const n = Number(fields.n || 1);
        if (!variables.includes(v) || !variables.every((name) => /^[a-z]$/.test(name)) || !Number.isInteger(n) || n > 4 || n < 1) return null;
        const problem = 'f(' + variables.join(',') + ')=' + fields.q.trim();
        if (variables.length > 1) return n === 1 && !fields.at ? problem + '; df/d' + v : null;
        if (fields.tangent) return problem + '; ' + (lang === 'ru' ? 'касательная' : 'tangent') + '(' + fields.at.trim() + ')';
        if (fields.at) return problem + "; f'(" + fields.at.trim() + ')';
        return n === 1 ? problem : problem + '; f' + "'".repeat(n) + '(' + v + ')';
    }
    if (mode === 'parameter') {
        const marker = /^\d+$/.test(fields.want)
            ? '=' + fields.want
            : { 'no-roots': '=0', 'one-root': '=1', 'two-roots': '=2', 'has-roots': '>=1', 'infinite-roots': '=∞' }[fields.want || 'two-roots'];
        const variable = fields.v?.trim() || 'x';
        if (!marker || !/^[a-z]$/.test(variable)) return null;
        return fields.q.trim() + '; N' + (variable === 'x' ? '' : '(' + variable + ')') + marker;
    }
    if (mode === 'system') return systemLines(fields.q).join(lang === 'ru' ? ' и ' : ' and ');
    if ((mode === 'equation' || mode === 'inequality') && !fields.complex && !/[;\n]/.test(fields.q)) {
        const q = fields.q.trim();
        // solveEquation accepts a bare expression as an equation with zero on the right.
        const problem = mode === 'equation' && !q.includes('=') ? q + ' = 0' : q;
        return fields.interval ? problem + '; ' + (fields.v || 'x') + '∈' + fields.interval : problem;
    }
    return null;
}
