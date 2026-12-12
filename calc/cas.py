# -*- coding: utf-8 -*-
"""공학용 CAS 계산기 엔진 (SymPy 기반).

입력 문법은 계산기식:  2x^2 + 3x,  solve(x^2=4, x),  f(x):=x^2,  expr | x=3
"""
import re
import json
import sympy as sp
from sympy.parsing.sympy_parser import (
    parse_expr, standard_transformations, implicit_multiplication,
    convert_xor, convert_equals_signs,
)
from sympy.physics import units as U
from sympy.physics.units import convert_to
from sympy.printing.str import StrPrinter
from sympy.printing.latex import LatexPrinter

# ---------------------------------------------------------------- 설정
SETTINGS = {'deg': False, 'approx': False, 'exact': False, 'digits': 10}
USER = {}          # 사용자 변수/함수
ANS = [sp.Integer(0)]

# ---------------------------------------------------------------- 단위
_kN = U.Quantity('kilonewton', abbrev='kN')
_kN.set_global_relative_scale_factor(1000, U.newton)
_MN = U.Quantity('meganewton', abbrev='MN')
_MN.set_global_relative_scale_factor(10**6, U.newton)
_tf = U.Quantity('tonforce', abbrev='tf')
_tf.set_global_relative_scale_factor(sp.Rational(980665, 100), _kN)
_kgf = U.Quantity('kilogramforce', abbrev='kgf')
_kgf.set_global_relative_scale_factor(sp.Rational(980665, 100000), U.newton)
_MPa = U.Quantity('megapascal', abbrev='MPa')
_MPa.set_global_relative_scale_factor(10**6, U.pascal)
_GPa = U.Quantity('gigapascal', abbrev='GPa')
_GPa.set_global_relative_scale_factor(10**9, U.pascal)
_kPa = U.Quantity('kilopascal_', abbrev='kPa')
_kPa.set_global_relative_scale_factor(1000, U.pascal)
_ton = U.Quantity('tonne_', abbrev='t')
_ton.set_global_relative_scale_factor(1000, U.kilogram)

UNITS = {
    '_N': U.newton, '_kN': _kN, '_MN': _MN, '_tf': _tf, '_kgf': _kgf,
    '_Pa': U.pascal, '_kPa': _kPa, '_MPa': _MPa, '_GPa': _GPa,
    '_m': U.meter, '_cm': U.centimeter, '_mm': U.millimeter, '_km': U.kilometer,
    '_kg': U.kilogram, '_g': U.gram, '_t': _ton,
    '_s': U.second, '_min': U.minute, '_h': U.hour, '_Hz': U.hertz,
    '_J': U.joule, '_W': U.watt,
    '_rad': U.radian, '_deg': U.degree, '_K': U.kelvin,
}
UNIT_ABBR = {}
for _k, _q in UNITS.items():
    UNIT_ABBR[_q] = _k[1:]
UNIT_ABBR[U.degree] = '°'


GREEK = ['alpha', 'beta', 'gamma', 'delta', 'epsilon', 'zeta', 'eta', 'theta', 'iota',
         'kappa', 'lamda', 'mu', 'nu', 'xi', 'rho', 'sigma', 'tau', 'upsilon', 'phi',
         'chi', 'psi', 'omega', 'Gamma', 'Delta', 'Theta', 'Lambda', 'Sigma', 'Phi', 'Psi', 'Omega']
GREEK_CH = dict(zip('αβγδεζηθικλμνξρστυφχψωΓΔΘΛΣΦΨΩ', GREEK))
GREEK_OUT = {v: k for k, v in GREEK_CH.items()}


# ---------------------------------------------------------------- 출력기
class CalcStr(StrPrinter):
    def _print_Quantity(self, e):
        return '_' + UNIT_ABBR.get(e, str(e.abbrev))

    def _print_MatrixBase(self, e):
        return '[' + ','.join('[' + ','.join(self._print(x) for x in e.row(i)) + ']'
                              for i in range(e.rows)) + ']'
    _print_ImmutableDenseMatrix = _print_MatrixBase
    _print_MutableDenseMatrix = _print_MatrixBase

    def _print_ImaginaryUnit(self, e):
        return 'ⅈ'

    def _print_Exp1(self, e):
        return 'ℯ'

    def _print_exp(self, e):
        return 'ℯ^(%s)' % self._print(e.args[0])

    def _print_Infinity(self, e):
        return '∞'

    def _print_Pi(self, e):
        return 'π'

    def _print_ComplexInfinity(self, e):
        return 'undef'

    def _print_NaN(self, e):
        return 'undef'

    def _print_NegativeInfinity(self, e):
        return '-∞'

    def _print_Pow(self, e, rational=False):
        return super()._print_Pow(e, rational).replace('**', '^')

    def _print_Mul(self, e):
        return super()._print_Mul(e).replace('**', '^')

    def _print_Symbol(self, e):
        return GREEK_OUT.get(e.name, e.name)

    def _print_Equality(self, e):
        return '%s = %s' % (self._print(e.lhs), self._print(e.rhs))


class CalcLatex(LatexPrinter):
    def _print(self, expr, **kw):
        if expr is sp.zoo or expr is sp.nan:
            return r'\text{undef}'
        if isinstance(expr, U.Quantity):
            return r'\mathrm{%s}' % UNIT_ABBR.get(expr, str(expr.abbrev)).replace('°', r'^\circ')
        return super()._print(expr, **kw)

    def _print_ComplexInfinity(self, e):
        return r'\text{undef}'

    def _print_NaN(self, e):
        return r'\text{undef}'

    def _print_Quantity(self, e):
        return r'\,\mathrm{%s}' % UNIT_ABBR.get(e, str(e.abbrev)).replace('°', r'^\circ')

    def _print_Symbol(self, e, style='plain'):
        return sym_tex(e.name)


GREEK_TEX = {ch: '\\' + ('lambda' if n == 'lamda' else n) for ch, n in GREEK_CH.items()}
GREEK_WORDS = set(GREEK) | {'lambda', 'epsilon', 'varepsilon', 'varphi', 'vartheta'}


def _base_tex(b):
    if b in GREEK_TEX:
        return GREEK_TEX[b]
    if b in GREEK_WORDS:
        return '\\' + ('lambda' if b == 'lamda' else b)
    if len(b) == 1:
        return b
    return r'\mathrm{%s}' % b


def sym_tex(n):
    # 그리스 문자/이름 + 아래첨자:  ωn → ω_n,  fck → f_ck,  u0 → u_0,  EI 는 그대로
    for w in sorted(GREEK_WORDS, key=len, reverse=True):
        if n == w:
            return _base_tex(w)
        if n.startswith(w) and len(n) > len(w):
            return '%s_{%s}' % (_base_tex(w), _sub_tex(n[len(w):]))
    if n[0] in GREEK_TEX:
        return GREEK_TEX[n[0]] + ('_{%s}' % _sub_tex(n[1:]) if len(n) > 1 else '')
    m = re.match(r'^([A-Za-z])([a-z0-9]+)$', n)
    if m:
        return '%s_{%s}' % (m.group(1), _sub_tex(m.group(2)))
    m = re.match(r'^([A-Za-z]+)(\d+)$', n)
    if m:
        return '%s_{%s}' % (_base_tex(m.group(1)), m.group(2))
    return ''.join(GREEK_TEX.get(c, c) for c in n) if len(n) <= 3 else r'\mathrm{%s}' % n


def _sub_tex(r):
    return ''.join(GREEK_TEX.get(c, c) + (' ' if c in GREEK_TEX else '') for c in r).strip()


def to_str(e):
    s = CalcStr({'order': None}).doprint(e)
    return s.replace('**', '^')


def to_tex(e):
    return CalcLatex({'mul_symbol': None, 'imaginary_unit': 'i',
                      'mat_delim': '[', 'ln_notation': True}).doprint(e)


# ---------------------------------------------------------------- 결과 객체들
class Text:
    """수식이 아닌 결과 (해 목록 등)"""
    def __init__(self, s, tex):
        self.s, self.tex = s, tex


def eq_join(pairs, sep=' or '):
    s = sep.join('%s = %s' % (to_str(a), to_str(b)) for a, b in pairs)
    t = (r'\;\text{%s}\;' % sep.strip()).join('%s = %s' % (to_tex(a), to_tex(b)) for a, b in pairs)
    return s, t


def _is_real_or_symbolic(v):
    v = sp.sympify(v)
    if v.free_symbols:
        return True
    try:
        return v.is_real is not False and abs(sp.im(sp.N(v))) < 1e-12
    except Exception:
        return True


def f_solve(eqs, vars=None, *rest, complex_=False):
    if isinstance(eqs, (list, tuple, sp.Tuple)):
        eqs = list(eqs)
    else:
        eqs = [eqs]
    eqs = [e if isinstance(e, sp.Equality) else sp.Eq(e, 0) for e in eqs]
    if vars is None:
        syms = set()
        for e in eqs:
            syms |= e.free_symbols
        vars = sorted(syms, key=str)
    elif isinstance(vars, (list, tuple, sp.Tuple)):
        vars = list(vars)
    else:
        vars = [vars] + list(rest)
    sol = sp.solve(eqs, vars, dict=True)
    if not complex_:
        sol = [d for d in sol if all(_is_real_or_symbolic(v) for v in d.values())]
        sol = [{k: _clean_num(v) for k, v in d.items()} for d in sol]
    if not sol:
        return Text('해 없음 (false)', r'\text{해 없음}')
    lines_s, lines_t = [], []
    for d in sol:
        pairs = [(k, d[k]) for k in vars if k in d]
        s, t = eq_join(pairs, ' and ')
        if len(pairs) > 1 and len(sol) > 1:
            s, t = '(' + s + ')', r'\left(' + t + r'\right)'
        lines_s.append(s)
        lines_t.append(t)
    return Text(' or '.join(lines_s), r'\;\text{or}\;'.join(lines_t))


def f_csolve(eqs, vars=None, *rest):
    return f_solve(eqs, vars, *rest, complex_=True)


def f_nsolve(eq, var, guess=0):
    if isinstance(eq, sp.Equality):
        eq = eq.lhs - eq.rhs
    v = sp.nsolve(eq, var, guess)
    return Text('%s = %s' % (to_str(var), to_str(sp.N(v, SETTINGS['digits']))),
                '%s = %s' % (to_tex(var), to_tex(sp.N(v, SETTINGS['digits']))))


def f_zeros(eq, var):
    if isinstance(eq, sp.Equality):
        eq = eq.lhs - eq.rhs
    return [d[var] for d in sp.solve(eq, var, dict=True) if _is_real_or_symbolic(d[var])]


def f_int(f, x=None, a=None, b=None):
    if x is None:
        x = _guess_var(f)
    if a is None:
        return sp.integrate(f, x)
    return sp.integrate(f, (x, a, b), conds='none')


def f_diff(f, x=None, n=1):
    if x is None:
        x = _guess_var(f)
    return sp.diff(f, x, n)


def f_limit(f, x, a, d=None):
    if d is None:
        return sp.limit(f, x, a, '+-') if a not in (sp.oo, -sp.oo) else sp.limit(f, x, a)
    return sp.limit(f, x, a, '+' if d in (1, '+', sp.Integer(1)) else '-')


def f_sum(f, k=None, a=None, b=None):
    if k is None:
        return sp.Add(*_lst(f))
    return sp.summation(f, (k, a, b))


def f_prod(f, k=None, a=None, b=None):
    if k is None:
        return sp.Mul(*_lst(f))
    return sp.product(f, (k, a, b))


def _lst(v):
    if isinstance(v, sp.MatrixBase):
        return list(v)
    if isinstance(v, (list, tuple, sp.Tuple)):
        return list(v)
    return [v]


def f_taylor(f, x, n=6, a=0):
    return sp.series(f, x, a, int(n) + 1).removeO()


def _guess_var(f):
    syms = sorted(sp.sympify(f).free_symbols, key=str)
    for c in ('x', 't'):
        for s in syms:
            if s.name == c:
                return s
    if syms:
        return syms[0]
    return sp.Symbol('x')


def _mat(A):
    return A if isinstance(A, sp.MatrixBase) else sp.Matrix(A)


def _clean_num(v):
    """복소수 근호로 표현된 실수(3차 이상)는 소수로"""
    v = sp.sympify(v)
    if v.is_number and v.has(sp.I):
        n = sp.N(v, SETTINGS['digits'] + 5, chop=True)
        return sp.N(n, SETTINGS['digits']) if not n.has(sp.I) else n
    return v


def f_eigvals(A):
    M = _mat(A)
    ev = M.eigenvals()
    out = []
    for v, m in ev.items():
        out += [_clean_num(sp.simplify(v))] * m
    if all(x.is_number and x.is_real for x in out):
        out.sort(key=lambda x: float(x))
    return out


def f_eigvects(A):
    res = _mat(A).eigenvects()
    ss, tt = [], []
    for val, mult, vecs in res:
        for v in vecs:
            ss.append('λ = %s : %s' % (to_str(val), to_str(v)))
            tt.append(r'\lambda = %s:\ %s' % (to_tex(val), to_tex(v)))
    return Text('\n'.join(ss), r'\\'.join(tt).join([r'\begin{gathered}', r'\end{gathered}']))


def f_linsolve(A, b):
    A = _mat(A)
    b = _mat(b)
    return A.LUsolve(b) if A.is_square and A.det() != 0 else sp.Matrix(list(sp.linsolve((A, b)))[0])


def f_convert(e, unit):
    return convert_to(e, unit)


def f_approx(e, n=None):
    return sp.N(e, int(n) if n else SETTINGS['digits'])


def f_root(x, n=2):
    return sp.real_root(x, n) if (sp.sympify(x).is_number and sp.sympify(x).is_negative) else sp.root(x, n)


def f_log(x, b=10):
    return sp.log(x, b)


def f_subs(e, *conds):
    d = {}
    for c in conds:
        if isinstance(c, sp.Equality):
            d[c.lhs] = c.rhs
        elif isinstance(c, (list, tuple, sp.Tuple)):
            for cc in c:
                d[cc.lhs] = cc.rhs
    return _subs(e, d)


def _subs(e, d):
    if isinstance(e, Text):
        raise ValueError('| 는 수식 결과에만 쓸 수 있습니다')
    if isinstance(e, sp.MatrixBase):
        return e.subs(d)
    if isinstance(e, (list, tuple)):
        return [_subs(x, d) for x in e]
    r = sp.sympify(e).subs(d)
    try:
        r = r.doit()
    except Exception:
        pass
    return r


# ---------------------------------------------------------------- Nspire 호환 함수
def f_nsolve2(eq, var, lo=None, hi=None):
    guess = 0
    if isinstance(var, sp.Equality):
        var, guess = var.lhs, var.rhs
    if isinstance(eq, sp.Equality):
        eq = eq.lhs - eq.rhs
    if lo is not None and hi is not None:
        v = sp.nsolve(eq, var, (lo, hi), solver='bisect')
    else:
        v = sp.nsolve(eq, var, guess)
    return sp.Eq(var, sp.N(v, SETTINGS['digits']))


def f_czeros(eq, var):
    if isinstance(eq, sp.Equality):
        eq = eq.lhs - eq.rhs
    return [d[var] for d in sp.solve(eq, var, dict=True)]


def f_eigvc(A):
    M = _mat(A)
    cols = []
    for val, mult, vecs in sorted(M.eigenvects(), key=lambda t: float(sp.re(sp.N(t[0]))) if t[0].is_number else 0):
        for v in vecs:
            cols.append(sp.simplify(v.applyfunc(_clean_num)))
    return sp.Matrix.hstack(*cols) if cols else sp.Matrix([])


def f_propfrac(e):
    e = sp.sympify(e)
    if e.is_Rational and not e.is_Integer:
        q = sp.Integer(int(e.p / e.q))
        r = e - q
        sg = '+' if r > 0 else '-'
        return Text('%s%s%s' % (q, sg, to_str(abs(r))), '%s%s%s' % (q, sg, to_tex(abs(r))))
    return sp.apart(e)


def f_fminmax(f, x, lo=None, hi=None, kind='min'):
    d = sp.diff(f, x)
    cands = [c for c in sp.solve(d, x) if _is_real_or_symbolic(c)]
    if lo is not None:
        cands = [c for c in cands if not c.is_number or (lo <= c <= hi)] + [lo, hi]
    if not cands:
        return Text('해 없음', r'\text{해 없음}')
    if all(sp.sympify(c).is_number for c in cands):
        vals = [(sp.N(f.subs(x, c)), c) for c in cands]
        best = (min if kind == 'min' else max)(vals, key=lambda t: float(t[0]))[1]
        return sp.Eq(x, _clean_num(best))
    s2 = sp.diff(f, x, 2)
    pick = [c for c in cands if (s2.subs(x, c).is_positive if kind == 'min' else s2.subs(x, c).is_negative) is not False]
    return sp.Eq(x, pick[0] if pick else cands[0])


def f_tangent(f, x, a):
    return sp.expand(f.subs(x, a) + sp.diff(f, x).subs(x, a) * (x - a))


def f_normal(f, x, a):
    m = sp.diff(f, x).subs(x, a)
    return sp.expand(f.subs(x, a) - (x - a) / m)


def f_arclen(f, x, a, b):
    return sp.integrate(sp.sqrt(1 + sp.diff(f, x) ** 2), (x, a, b), conds='none')


def f_impdif(eq, x, y, n=1):
    if isinstance(eq, sp.Equality):
        eq = eq.lhs - eq.rhs
    return sp.simplify(sp.idiff(eq, y, x, int(n)))


def f_nint(f, x, a, b):
    return sp.N(sp.Integral(f, (x, a, b)), SETTINGS['digits'])


def _stats(v):
    return [sp.sympify(t) for t in _lst(v)]


def f_mean(v):
    L = _stats(v)
    return sp.Add(*L) / len(L)


def f_median(v):
    L = sorted(_stats(v), key=lambda t: float(t))
    n = len(L)
    return L[n // 2] if n % 2 else (L[n // 2 - 1] + L[n // 2]) / 2


def f_var(v, pop=False):
    L = _stats(v)
    m = f_mean(L)
    return sp.Add(*[(t - m) ** 2 for t in L]) / (len(L) - (0 if pop else 1))


def f_normcdf(lo, hi, mu=0, sd=1):
    z = lambda t: (1 + sp.erf((t - mu) / (sd * sp.sqrt(2)))) / 2
    return sp.N(z(hi) - z(lo), SETTINGS['digits'])


def f_normpdf(x, mu=0, sd=1):
    return sp.exp(-((x - mu) / sd) ** 2 / 2) / (sd * sp.sqrt(2 * sp.pi))


def f_invnorm(p, mu=0, sd=1):
    return sp.N(mu + sd * sp.sqrt(2) * sp.erfinv(2 * sp.sympify(p) - 1), SETTINGS['digits'])


def f_binompdf(n, p, k):
    return sp.binomial(n, k) * p ** k * (1 - p) ** (n - k)


def f_binomcdf(n, p, lo, hi=None):
    if hi is None:
        lo, hi = 0, lo
    return sp.Add(*[f_binompdf(n, p, k) for k in range(int(lo), int(hi) + 1)])


def f_complete_square(e, x=None):
    e = sp.expand(e)
    if x is None:
        x = _guess_var(e)
    p = sp.Poly(e, x)
    if p.degree() != 2:
        raise ValueError('2차식이 아닙니다')
    a, b, c = p.all_coeffs()
    h = b / (2 * a)
    k = c - b ** 2 / (4 * a)
    sq = sp.Pow(x + h, 2, evaluate=False)
    return sp.Add(sq if a == 1 else sp.Mul(a, sq, evaluate=False), k, evaluate=False)


def _poly_var(p, q=None, x=None):
    if x is None:
        x = _guess_var(p if q is None else p + q)
    return x


def f_polyrem(p, q, x=None):
    return sp.rem(p, q, _poly_var(p, q, x))


def f_polyquo(p, q, x=None):
    return sp.quo(p, q, _poly_var(p, q, x))


def f_polycoeffs(p, x=None):
    return sp.Poly(p, _poly_var(p, None, x)).all_coeffs()


def f_polydeg(p, x=None):
    return sp.degree(p, _poly_var(p, None, x))


def _trig_deg():
    k = sp.pi / 180
    return {
        'sin': lambda x: sp.sin(x * k), 'cos': lambda x: sp.cos(x * k),
        'tan': lambda x: sp.tan(x * k), 'cot': lambda x: sp.cot(x * k),
        'sec': lambda x: sp.sec(x * k), 'csc': lambda x: sp.csc(x * k),
        'asin': lambda x: sp.asin(x) / k, 'acos': lambda x: sp.acos(x) / k,
        'atan': lambda x: sp.atan(x) / k, 'atan2': lambda y, x: sp.atan2(y, x) / k,
    }




def base_ns():
    ns = {
        # 상수
        'pi': sp.pi, 'π': sp.pi, '__E': sp.E, '__I': sp.I, 'inf': sp.oo, 'oo': sp.oo,
        'true': sp.true, 'false': sp.false,
        # 기본 함수
        'sin': sp.sin, 'cos': sp.cos, 'tan': sp.tan, 'cot': sp.cot, 'sec': sp.sec, 'csc': sp.csc,
        'asin': sp.asin, 'acos': sp.acos, 'atan': sp.atan, 'atan2': sp.atan2,
        'sinh': sp.sinh, 'cosh': sp.cosh, 'tanh': sp.tanh,
        'asinh': sp.asinh, 'acosh': sp.acosh, 'atanh': sp.atanh,
        'sqrt': sp.sqrt, 'root': f_root, 'exp': sp.exp, 'ln': sp.log, 'log': f_log,
        'log10': lambda x: sp.log(x, 10), 'abs': sp.Abs, 'sign': sp.sign,
        'floor': sp.floor, 'ceil': sp.ceiling, 'round': lambda x, n=0: sp.N(x).round(int(n)),
        'factorial': sp.factorial, 'nCr': sp.binomial, 'nPr': lambda n, r: sp.ff(n, r),
        'gcd': sp.gcd, 'lcm': sp.lcm, 'mod': sp.Mod, 'min': sp.Min, 'max': sp.Max,
        're': sp.re, 'im': sp.im, 'conj': sp.conjugate, 'arg': sp.arg,
        # 대수
        'expand': sp.expand, 'factor': sp.factor, 'simplify': sp.simplify,
        'trigsimp': sp.trigsimp, 'texpand': lambda e: sp.expand_trig(e),
        'cancel': sp.cancel, 'together': sp.together, 'partfrac': sp.apart, 'apart': sp.apart,
        'collect': sp.collect, 'numer': sp.numer, 'denom': sp.denom,
        'subs': f_subs, 'solve': f_solve, 'csolve': f_csolve, 'nsolve': f_nsolve,
        'zeros': f_zeros, 'approx': f_approx,
        # 미적분
        'diff': f_diff, 'int': f_int, 'integrate': f_int,
        'limit': f_limit, 'sum': f_sum, 'product': f_prod, 'taylor': f_taylor,
        'Derivative': sp.Derivative,
        # 행렬
        'Matrix': sp.Matrix, 'det': lambda A: sp.simplify(_mat(A).det()),
        'inv': lambda A: sp.simplify(_mat(A).inv()),
        'trn': lambda A: _mat(A).T, 'transpose': lambda A: _mat(A).T,
        'eigvals': f_eigvals, 'eigvects': f_eigvects, 'rref': lambda A: _mat(A).rref()[0],
        'rank': lambda A: _mat(A).rank(), 'trace': lambda A: _mat(A).trace(),
        'identity': sp.eye, 'eye': sp.eye, 'zeromat': lambda r, c=None: sp.zeros(r, c or r),
        'linsolve': f_linsolve, 'norm': lambda A: _mat(A).norm(),
        'dot': lambda a, b: _mat(a).dot(_mat(b)), 'cross': lambda a, b: _mat(a).cross(_mat(b)),
        'charpoly': lambda A, l=sp.Symbol('λ'): sp.factor(_mat(A).charpoly(l).as_expr()),
        # 단위
        'convert': f_convert,
        # Nspire 이름
        'completeSquare': f_complete_square, 'polyRemainder': f_polyrem, 'polyQuotient': f_polyquo,
        'polyGcd': sp.gcd, 'polyCoeffs': f_polycoeffs, 'polyDegree': f_polydeg,
        'acsc': sp.acsc, 'asec': sp.asec, 'acot': sp.acot, 'asinh': sp.asinh, 'acosh': sp.acosh, 'atanh': sp.atanh,
        'nSolve': f_nsolve2, 'cSolve': f_csolve, 'cZeros': f_czeros, 'linSolve': f_solve,
        'cFactor': lambda e, *a: sp.factor(e, gaussian=True),
        'eigVl': f_eigvals, 'eigVc': f_eigvc, 'ref': lambda A: _mat(A).echelon_form(),
        'simult': f_linsolve, 'dotP': lambda a, b: _mat(a).dot(_mat(b)),
        'crossP': lambda a, b: _mat(a).cross(_mat(b)), 'unitV': lambda a: _mat(a) / _mat(a).norm(),
        'dim': lambda A: [_mat(A).rows, _mat(A).cols], 'charPoly': lambda A, l=sp.Symbol('λ'): sp.expand(_mat(A).charpoly(l).as_expr()),
        'newMat': lambda r, c: sp.zeros(r, c),
        'comDenom': lambda e: sp.factor_terms(sp.together(e)), 'propFrac': f_propfrac,
        'getNum': lambda e: sp.numer(sp.together(e)), 'getDenom': lambda e: sp.denom(sp.together(e)),
        'tExpand': lambda e: sp.expand_trig(e), 'tCollect': lambda e: sp.trigsimp(sp.fu(e)),
        'iPart': lambda x: sp.sign(x) * sp.floor(sp.Abs(x)), 'fPart': lambda x: x - sp.sign(x) * sp.floor(sp.Abs(x)),
        'ceiling': sp.ceiling, 'remain': sp.Mod, 'real': sp.re, 'imag': sp.im, 'angle': sp.arg,
        'exact': lambda e: sp.nsimplify(e, rational=True),
        'fMin': lambda f, x, a=None, b=None: f_fminmax(f, x, a, b, 'min'),
        'fMax': lambda f, x, a=None, b=None: f_fminmax(f, x, a, b, 'max'),
        'tangentLine': f_tangent, 'normalLine': f_normal, 'arcLen': f_arclen, 'impDif': f_impdif,
        'nInt': f_nint, 'derivative': f_diff,
        'mean': f_mean, 'median': f_median, 'varSamp': f_var, 'varPop': lambda v: f_var(v, True),
        'stDevSamp': lambda v: sp.sqrt(f_var(v)), 'stDevPop': lambda v: sp.sqrt(f_var(v, True)),
        'normPdf': f_normpdf, 'normCdf': f_normcdf, 'invNorm': f_invnorm,
        'binomPdf': f_binompdf, 'binomCdf': f_binomcdf,
        'Integer': sp.Integer, 'Float': sp.Float, 'Rational': sp.Rational, 'Symbol': sp.Symbol,
        'Function': sp.Function, 'Eq': sp.Eq, 'Subs': sp.Subs,
    }
    ns.update(UNITS)
    if SETTINGS['deg']:
        ns.update(_trig_deg())
    return ns


# ---------------------------------------------------------------- 전처리
def split_top(s, sep=','):
    """괄호 바깥 수준에서 sep 로 자르기"""
    out, depth, cur = [], 0, ''
    i = 0
    while i < len(s):
        c = s[i]
        if c in '([{':
            depth += 1
        elif c in ')]}':
            depth -= 1
        if depth == 0 and s.startswith(sep, i):
            out.append(cur)
            cur = ''
            i += len(sep)
            continue
        cur += c
        i += 1
    out.append(cur)
    return out


def find_call(s, name):
    """name( ... ) 의 시작, 인자 문자열, 끝 위치"""
    m = re.search(r'(?<![\w.])' + name + r'\s*\(', s)
    if not m:
        return None
    start, i, depth = m.start(), m.end(), 1
    while i < len(s) and depth:
        if s[i] in '([{':
            depth += 1
        elif s[i] in ')]}':
            depth -= 1
        i += 1
    if depth:
        raise SyntaxError('괄호가 닫히지 않았습니다')
    return start, s[m.end():i - 1], i


ODE_FUNCS = set()


def rewrite_ode(s):
    """ode(y''+k*y=0, y, x, y(0)=0, y'(0)=1) → __ode(...)"""
    while True:
        fc = find_call(s, 'ode')
        if not fc:
            return s
        start, inner, end = fc
        args = [a.strip() for a in split_top(inner)]
        if len(args) < 2:
            raise SyntaxError('ode(방정식, y, x, 조건...) 형식으로 입력하세요')
        y = args[1]
        ODE_FUNCS.add(y)
        x = args[2] if len(args) > 2 and args[2] else 'x'
        conds = args[3:]

        def conv(expr, at_point=False):
            def rep(m):
                n = len(m.group(1))
                pt_given = at_point and m.group(2) is not None
                if pt_given:
                    pt = m.group(2)
                    if n == 0:
                        return '%s(%s)' % (y, pt)
                    return 'Subs(Derivative(%s(%s),%s,%d),%s,%s)' % (y, x, x, n, x, pt)
                if n == 0:
                    return '%s(%s)' % (y, x)
                return 'Derivative(%s(%s),%s,%d)' % (y, x, x, n)
            pat = r'(?<![\w.])' + re.escape(y) + r"(?![\w])('*)" + (r'(?:\(([^()]*)\))?' if at_point else '')
            return re.sub(pat, rep, expr)

        eq = conv(args[0])
        ics = []
        for c in conds:
            parts = split_top(c, '=')
            if len(parts) != 2:
                raise SyntaxError('초기조건은 y(0)=0 형식입니다')
            ics.append('(%s, %s)' % (conv(parts[0].strip(), True), parts[1].strip()))
        rep = '__ode(%s, %s, %s, [%s])' % (eq, y, x, ','.join(ics))
        s = s[:start] + rep + s[end:]


def __ode(eq, y, x, ics):
    if not isinstance(eq, sp.Equality):
        eq = sp.Eq(eq, 0)
    fy = y if isinstance(y, sp.Function) or callable(y) else sp.Function(str(y))
    icd = {k: v for k, v in ics}
    # 구조 물리량(E, I, k, m ...)은 양수로 가정해서 풀고 되돌림
    params = set(eq.free_symbols) - {x}
    for k_, v_ in icd.items():
        params |= sp.sympify(k_).free_symbols | sp.sympify(v_).free_symbols
    params.discard(x)
    pos = {p_: sp.Symbol(p_.name, positive=True) for p_ in params if isinstance(p_, sp.Symbol)}
    back = {v_: k_ for k_, v_ in pos.items()}
    eq = eq.subs(pos)
    icd = {sp.sympify(k_).subs(pos): sp.sympify(v_).subs(pos) for k_, v_ in icd.items()}
    sol = sp.dsolve(eq, fy(x), ics=icd or None)
    def tidy(e):
        e = e.subs(back)
        e = e.subs({c: sp.Symbol('c' + c.name[1:]) for c in e.free_symbols if re.match(r'^C\d+$', c.name)})
        if isinstance(e, sp.Equality) and isinstance(e.lhs, sp.core.function.AppliedUndef):
            e = sp.Eq(sp.Symbol(e.lhs.func.__name__), e.rhs)
        return e
    sol = [tidy(s_) for s_ in sol] if isinstance(sol, list) else tidy(sol)
    if isinstance(sol, list):
        return Text(' or '.join(to_str(s) for s in sol), r'\;\text{or}\;'.join(to_tex(s) for s in sol))
    return sol


def rewrite_desolve(s):
    """deSolve(y''+y=0 and y(0)=1, x, y)  →  ode(y''+y=0, y, x, y(0)=1)"""
    while True:
        fc = find_call(s, 'deSolve')
        if not fc:
            return s
        start, inner, end = fc
        args = [a.strip() for a in split_top(inner)]
        if len(args) != 3:
            raise SyntaxError('deSolve(방정식 and 조건, x, y) 형식입니다')
        parts = [p.strip() for p in re.split(r'\band\b', args[0])]
        new = 'ode(%s)' % ', '.join([parts[0], args[2], args[1]] + parts[1:])
        s = s[:start] + new + s[end:]


def preprocess(s):
    s = s.strip()
    s = s.replace('ℯ', ' __E ').replace('ⅈ', ' __I ').replace('ᵀ', '.T')
    s = s.replace('{', '[').replace('}', ']')
    s = rewrite_desolve(s)
    m = re.match(r'^Define\s+(.+)$', s)
    if m:
        body = m.group(1)
        k = _eq_positions(body)
        if k:
            s = body[:k[0]] + ':=' + body[k[0] + 1:]
    # 유니코드 기호
    s = (s.replace('×', '*').replace('÷', '/').replace('−', '-').replace('√', 'sqrt')
         .replace('≤', '<=').replace('≥', '>=').replace('≠', '!=').replace('∞', 'oo')
         .replace('·', '*').replace('²', '^2').replace('³', '^3').replace('→', '->'))
    s = re.sub(r'\blambda\b', 'λ', s)
    # 각도 기호
    if SETTINGS['deg']:
        s = s.replace('°', '')
    else:
        s = s.replace('°', '*(pi/180)')
    s = re.sub(r'\bans\b', '__ans', s)
    # 숫자 바로 뒤 문자/단위:  384E → 384*E,  10_kN → 10*_kN,  2j → 2*j
    s = re.sub(r'(?<![\w.])((?>\d+(?:\.\d*)?(?:[eE][+-]?\d+)?))(?=[A-Za-z_\u0370-\u03ff])',
               lambda m: m.group(1) + '*', s)
    s = re.sub(r'([)\]])\s*(?=_[A-Za-z])', r'\1*', s)
    return s


def to_matrix_literals(s):
    """[[..],[..]] → Matrix([[..],[..]])"""
    out, i = '', 0
    while i < len(s):
        if s.startswith('[[', i) and not re.search(r'[\w)\]]\s*$', out):
            depth, j = 0, i
            while j < len(s):
                if s[j] == '[':
                    depth += 1
                elif s[j] == ']':
                    depth -= 1
                    if depth == 0:
                        break
                j += 1
            out += 'Matrix(' + to_matrix_literals(s[i + 1:j]).join(['[', ']']) + ')'
            i = j + 1
        else:
            out += s[i]
            i += 1
    return out


TRANS = standard_transformations + (implicit_multiplication, convert_xor)


def _eq_positions(p):
    pos, depth = [], 0
    for i, c in enumerate(p):
        if c in '([{':
            depth += 1
        elif c in ')]}':
            depth -= 1
        elif c == '=' and depth == 0:
            prev = p[i - 1] if i else ''
            nxt = p[i + 1] if i + 1 < len(p) else ''
            if prev not in '<>!=:' and nxt != '=':
                pos.append(i)
    return pos


def eqify(s):
    """a=b 를 Eq(a,b) 로 (함수 인자 안에서도)"""
    def piece(p):
        out, i = '', 0
        while i < len(p):
            c = p[i]
            if c in '([{':
                close = {'(': ')', '[': ']', '{': '}'}[c]
                depth, j = 0, i
                while j < len(p):
                    if p[j] in '([{':
                        depth += 1
                    elif p[j] in ')]}':
                        depth -= 1
                        if depth == 0:
                            break
                    j += 1
                out += c + lst(p[i + 1:j]) + (p[j] if j < len(p) else '')
                i = j + 1
            else:
                out += c
                i += 1
        bar = split_top(out, '|')
        if len(bar) > 1:
            conds = re.sub(r'\band\b', ',', bar[-1])
            cs = []
            for c in split_top(conds, ','):
                if c.strip():
                    cs.append(piece(c))
            return '__with((%s), %s)' % ('|'.join(bar[:-1]), ', '.join(cs))
        ps = _eq_positions(out)
        if len(ps) == 1:
            k = ps[0]
            return 'Eq(%s,%s)' % (out[:k], out[k + 1:])
        return out

    def lst(c):
        return ','.join(piece(x) for x in split_top(c, ','))
    return lst(s)


def _resolve(v, seen):
    """식 안의 문자 중 값이 저장된 것을 현재 값으로 바꾼다 (저장된 값 안의 문자도 차례로)."""
    if isinstance(v, (list, tuple)):
        return type(v)(_resolve(x, seen) for x in v)
    if not isinstance(v, (sp.Basic, sp.MatrixBase)) or isinstance(v, sp.Lambda):
        return v
    try:
        fs = v.free_symbols
    except Exception:
        return v
    rep = {}
    for sym in fs:
        n = getattr(sym, 'name', None)
        if n in USER and n not in seen and not isinstance(USER[n], sp.Lambda):
            rep[sym] = _resolve(USER[n], seen | {n})
    if not rep:
        return v
    try:
        return v.xreplace(rep)
    except Exception:
        return v


def parse(s, local=None):
    ODE_FUNCS.clear()
    s = rewrite_ode(s)
    s = to_matrix_literals(s)
    s = eqify(s)
    ns = base_ns()
    ns['__ode'] = __ode
    ns['__with'] = f_subs
    ns['__ans'] = ANS[0]
    skip = set(local or ())
    ld = {k: _resolve(v, skip | {k}) for k, v in USER.items()}
    for fn in ODE_FUNCS:
        ld[fn] = sp.Function(fn)
    if local:
        ld.update(local)
    try:
        r = parse_expr(s, local_dict=ld, global_dict=ns, transformations=TRANS, evaluate=True)
        # 함수 결과 등에 남은 문자도 저장된 값으로 바꿈 (Nspire 처럼)
        return _resolve(r, skip)
    except (SyntaxError, IndentationError):
        raise SyntaxError('입력 형식 오류')
    except Exception as e:
        if e.__class__.__name__ == 'TokenError':
            raise SyntaxError('괄호가 닫히지 않았습니다')
        raise
    except TypeError as e:
        raise ValueError(str(e))


# ---------------------------------------------------------------- 실행
DELETED = []


def evaluate(line):
    s = preprocess(line)
    if not s:
        return None
    m = re.match(r'^DelVar\s+(.+)$', s)
    if m:
        names = [n.strip() for n in m.group(1).split(',') if n.strip()]
        for n in names:
            USER.pop(n, None)
        DELETED[:] = names
        return Text('Done', r'\text{Done}'), False

    # TI 식 저장:  expr -> a
    m = re.match(r'^(.*)->\s*([^\W\d]\w*)\s*$', s)
    if m:
        s = '%s := %s' % (m.group(2), m.group(1))

    # 함수 정의:  f(x, y) := expr
    m = re.match(r'^([^\W\d_]\w*)\s*\(\s*([^\W\d]\w*(?:\s*,\s*[^\W\d]\w*)*)\s*\)\s*:=(.+)$', s)
    if m:
        name = m.group(1)
        args = [a.strip() for a in m.group(2).split(',')]
        syms = [sp.Symbol(a) for a in args]
        local = {a: sp.Symbol(a) for a in args}
        body = parse(m.group(3), local)
        USER[name] = sp.Lambda(tuple(syms), body)
        return Text('Done', r'\text{Done}'), True

    # 변수 저장:  a := expr
    m = re.match(r'^([^\W\d]\w*)\s*:=(.+)$', s)
    if m:
        name = m.group(1)
        if name in base_ns() and not name.startswith('_'):
            raise ValueError("'%s' 는 내장 이름이라 변수로 쓸 수 없습니다" % name)
        val = evaluate_expr(m.group(2))
        if isinstance(val, Text):
            raise ValueError('이 결과는 변수에 저장할 수 없습니다')
        USER[name] = val
        ANS[0] = val
        return val, True

    val = evaluate_expr(s)
    if not isinstance(val, Text):
        ANS[0] = val
    return val, False


def evaluate_expr(s):
    # 변환:  expr ▸Decimal,  expr ▸_mm
    conv = split_top(s, '▸')
    if len(conv) > 1:
        target = conv[-1].strip()
        left = '▸'.join(conv[:-1])
        if target.lower() == 'decimal':
            return f_approx(evaluate_expr(left))
        return convert_to(evaluate_expr(left), parse(target))
    # TI 식 조건 대입:  expr | x=1 and y=2
    parts = split_top(s, '|')
    if len(parts) > 1:
        cond = re.sub(r'\band\b', ',', parts[-1])
        d = {}
        for c in split_top(cond, ','):
            kv = split_top(c, '=')
            if len(kv) != 2:
                raise SyntaxError('| 뒤에는 x=값 형식으로 입력하세요')
            d[parse(kv[0])] = parse(kv[1])
        e = evaluate_expr('|'.join(parts[:-1]))
        if isinstance(e, Text):
            # solve(...) | b=4 처럼 결과가 식이 아니면, 먼저 대입한 뒤 계산
            local = {str(k): v for k, v in d.items() if isinstance(k, sp.Symbol)}
            return parse('|'.join(parts[:-1]), local)
        return _subs(e, d)
    r = parse(s)
    if isinstance(r, tuple):
        r = list(r)
    return r


SI_PREF = [_kN, U.meter, U.second]


def simplify_units(e):
    if not isinstance(e, sp.Expr) or not e.has(U.Quantity):
        return e
    if len(e.atoms(U.Quantity)) < 2:
        return e
    try:
        r = convert_to(e, SI_PREF)
        if not r.has(U.Quantity):
            return r
        return r
    except Exception:
        return e


def unit_tex(u):
    return re.sub(r'\}\s+\\mathrm\{', r'}\\cdot\\mathrm{', to_tex(u))


def approx_hint(val):
    """정확한 숫자 결과(분수, 루트 등) 옆에 보여줄 소수값"""
    try:
        if not isinstance(val, sp.Expr) or val.has(sp.Float):
            return None
        val = simplify_units(val)
        c, u = val, sp.Integer(1)
        if val.has(U.Quantity):
            if not isinstance(val, sp.Mul):
                return None
            c, u = val.as_independent(*val.atoms(U.Quantity))
        if c.free_symbols or not c.is_number or c.is_Integer:
            return None
        n = sp.N(c, SETTINGS['digits'])
        if n.has(sp.zoo, sp.nan, sp.oo):
            return None
        ns = _clean_float_str(to_str(n))
        nt = _clean_float_str(to_tex(n))
        if u != 1:
            ns += '*' + to_str(u)
            nt += r'\,' + unit_tex(u)
        return nt
    except Exception:
        return None


def fmt(val, approx=False):
    if isinstance(val, Text):
        return val.s, val.tex
    if isinstance(val, sp.Expr):
        val = simplify_units(val)
    if isinstance(val, sp.Equality) and approx:
        val = sp.Eq(sp.N(val.lhs, SETTINGS['digits']), sp.N(val.rhs, SETTINGS['digits']))
    elif approx or SETTINGS['approx']:
        if isinstance(val, list):
            val = [sp.N(v, SETTINGS['digits']) for v in val]
        elif isinstance(val, sp.MatrixBase):
            val = val.evalf(SETTINGS['digits'])
        elif isinstance(val, sp.Basic):
            val = sp.N(val, SETTINGS['digits'])
    elif SETTINGS['exact'] and isinstance(val, sp.Basic) and val.has(sp.Float):
        val = sp.nsimplify(val, rational=True)
    elif isinstance(val, sp.Basic) and val.has(sp.Float):
        val = val.evalf(SETTINGS['digits'])
    if isinstance(val, sp.Mul) and val.has(U.Quantity):
        qs = val.atoms(U.Quantity)
        c, u = val.as_independent(*qs)
        if c != 1:
            return to_str(c) + '*' + to_str(u), to_tex(c) + r'\,' + unit_tex(u)
    if isinstance(val, list):
        s = '{' + ', '.join(to_str(v) for v in val) + '}'
        t = r'\left\{' + ', '.join(to_tex(v) for v in val) + r'\right\}'
        return s, t
    if isinstance(val, bool):
        val = sp.true if val else sp.false
    if not isinstance(val, sp.Basic):
        val = sp.sympify(val)
    return to_str(val), to_tex(val)


def _clean_float_str(s):
    # 1.50000000000000 → 1.5
    return re.sub(r'(\d\.\d*?)0+(?![\d])', lambda m: m.group(1).rstrip('.') if m.group(1).endswith('.') else m.group(1), s)


def run(line, approx=False):
    try:
        r = evaluate(line)
        if r is None:
            return json.dumps({'empty': True})
        val, stored = r
        s, t = fmt(val, approx)
        s = _clean_float_str(s)
        t = _clean_float_str(t)
        res = {'out': s, 'tex': t, 'stored': stored}
        if DELETED:
            res['deleted'] = list(DELETED)
            DELETED.clear()
        if not approx and not SETTINGS['approx']:
            h = approx_hint(val)
            if h:
                res['hint'] = h
        return json.dumps(res)
    except ZeroDivisionError:
        return json.dumps({'error': '0으로 나눌 수 없습니다'})
    except NotImplementedError as e:
        return json.dumps({'error': '이 식은 기호적으로 풀 수 없습니다. nsolve 또는 ≈ 를 사용해 보세요'})
    except SyntaxError as e:
        return json.dumps({'error': str(e.msg if hasattr(e, 'msg') and e.msg else e) or '입력 형식 오류'})
    except Exception as e:
        msg = str(e) or e.__class__.__name__
        return json.dumps({'error': msg[:300]})


def numeric_samples(expr_s, var, x0, x1, n):
    """그래프용: expr 을 [x0, x1] 에서 n+1 점 계산"""
    try:
        v = sp.Symbol(var)
        e = parse(preprocess(expr_s), {var: v})
        if isinstance(e, sp.Equality):
            e = e.rhs
        f = sp.lambdify(v, e, modules=['math', 'mpmath'])
        out = []
        for k in range(n + 1):
            x = x0 + (x1 - x0) * k / n
            try:
                y = f(x)
                y = complex(y)
                out.append(y.real if abs(y.imag) < 1e-9 and y.real == y.real else None)
            except Exception:
                out.append(None)
        return json.dumps({'ys': out})
    except Exception as ex:
        return json.dumps({'error': str(ex)[:200]})


def set_setting(k, v):
    SETTINGS[k] = v
    return 'ok'


def reset():
    USER.clear()
    ANS[0] = sp.Integer(0)
    return 'ok'


def list_vars():
    return json.dumps([[GREEK_OUT.get(k, k), to_str(v) if not isinstance(v, sp.Lambda) else
                        '(%s) ↦ %s' % (','.join(map(str, v.variables)), to_str(v.expr))]
                       for k, v in USER.items()])
