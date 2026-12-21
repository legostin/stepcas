// English mathematical notation.
export default {
    decimalTex: '.',
    decimalText: '.',
    thousandsComma: true, // 1,000 is a thousand
    listTex: ',\\ ',
    listText: ', ',
    listWideTex: ',\\quad ',
    intervalTex: ',\\ ',
    log10Text: 'log₁₀',
    log10Tex: '\\log_{10}',
    combinedSine: false, // sin x = a: two families, arcsin a + 2πn and π − arcsin a + 2πn
    identity: 'I',
    words: {
        none: ['no solutions', 'no solution', 'no roots', 'none', 'empty'],
        all: ['all real numbers', 'any number', 'all reals', 'all real', 'all', 'any'],
        let: ['let'],
        and: ['and'],
        or: ['or'],
        infinity: ['infinity', 'infty', 'inf', 'oo'],
        sum: ['sum'],
    },
    fnTex: {
        tan: '\\tan',
        cot: '\\cot',
        csc: '\\csc',
        atan: '\\arctan',
        acot: '\\operatorname{arccot}',
        sinh: '\\sinh',
        cosh: '\\cosh',
        tanh: '\\tanh',
        coth: '\\coth',
        asinh: '\\operatorname{arsinh}',
        acosh: '\\operatorname{arcosh}',
        atanh: '\\operatorname{artanh}',
        lg: '\\log_{10}',
    },
    fnText: { asin: 'arcsin', acos: 'arccos', atan: 'arctan', acot: 'arccot', asinh: 'arsinh', acosh: 'arcosh', atanh: 'artanh' },
};
