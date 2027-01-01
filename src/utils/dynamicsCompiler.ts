// Safe N-dimensional arithmetic expression compiler for dynamical systems.
// Zero eval / zero property access; compiles to (state, t, params) => number.

export type CompiledDynExpr = (state: Float64Array, t: number, params: Float64Array) => number;

const UNARY_FNS: Record<string, (x: number) => number> = {
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  asin: Math.asin,
  acos: Math.acos,
  atan: Math.atan,
  sinh: Math.sinh,
  cosh: Math.cosh,
  tanh: Math.tanh,
  sqrt: Math.sqrt,
  abs: Math.abs,
  exp: Math.exp,
  ln: Math.log,
  log: Math.log10,
  floor: Math.floor,
  ceil: Math.ceil,
  round: Math.round,
  sign: Math.sign,
};

const BINARY_FNS: Record<string, (a: number, b: number) => number> = {
  atan2: Math.atan2,
  min: Math.min,
  max: Math.max,
  pow: Math.pow,
  mod: (a, b) => a % b,
};

const TOKEN_RE = /\s*(=>|<=|>=|==|!=|\d*\.?\d+(?:e[+-]?\d+)?|[a-zA-Z_]\w*|[+\-*/^(),<>])/gi;
const MAX_TOKENS = 1024;

function tokenize(source: string): string[] {
  if (source.length > 4096) throw Error('Expression is too long.');
  const cleaned = source.replaceAll('π', 'pi').replaceAll('−', '-');
  const tokens: string[] = [];
  let pos = 0;
  TOKEN_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = TOKEN_RE.exec(cleaned)) !== null) {
    if (m.index !== pos && cleaned.slice(pos, m.index).trim() !== '') {
      throw Error(`Unexpected character "${cleaned[pos]}" in expression.`);
    }
    tokens.push(m[1]);
    pos = TOKEN_RE.lastIndex;
    if (tokens.length > MAX_TOKENS) throw Error('Expression exceeds maximum complexity.');
  }
  if (cleaned.slice(pos).trim() !== '') {
    throw Error(`Unexpected character "${cleaned.slice(pos).trim()[0]}" in expression.`);
  }
  return tokens;
}

function isImplicitMulPrev(tok: string): boolean {
  return /^(\d|\.)/.test(tok) || /^[a-zA-Z_]\w*$/.test(tok) || tok === ')';
}

function isImplicitMulNext(tok: string): boolean {
  return /^[a-zA-Z_]\w*$/.test(tok) || tok === '(';
}

export function compileDynExpr(
  source: string,
  varNames: string[],
  paramNames: string[],
  timeName = 't',
): CompiledDynExpr {
  const raw = tokenize(source);
  if (raw.length === 0) throw Error('Expression cannot be empty.');

  const varIndex = new Map<string, number>();
  varNames.forEach((v, i) => varIndex.set(v, i));
  const paramIndex = new Map<string, number>();
  paramNames.forEach((p, i) => paramIndex.set(p, i));

  // Insert implicit multiplication where appropriate (e.g. 2x, 2(x+1), (a)(b)),
  // but never between a function name and its opening '('.
  const tokens: string[] = [];
  for (let i = 0; i < raw.length; i++) {
    const cur = raw[i];
    if (i > 0) {
      const prev = raw[i - 1];
      const isFnCall =
        (Object.hasOwn(UNARY_FNS, prev) || Object.hasOwn(BINARY_FNS, prev) || prev === 'if') &&
        cur === '(';
      if (!isFnCall && isImplicitMulPrev(prev) && isImplicitMulNext(cur)) {
        tokens.push('*');
      }
    }
    tokens.push(cur);
  }

  let cursor = 0;
  const peek = () => tokens[cursor];
  const consume = () => tokens[cursor++];

  function parseComparison(): CompiledDynExpr {
    let left = parseAddSub();
    while (['<', '>', '<=', '>=', '==', '!='].includes(peek())) {
      const op = consume();
      const right = parseAddSub();
      const l = left;
      left = (s, t, p) => {
        const a = l(s, t, p);
        const b = right(s, t, p);
        if (op === '<') return a < b ? 1 : 0;
        if (op === '>') return a > b ? 1 : 0;
        if (op === '<=') return a <= b ? 1 : 0;
        if (op === '>=') return a >= b ? 1 : 0;
        if (op === '==') return a === b ? 1 : 0;
        return a !== b ? 1 : 0;
      };
    }
    return left;
  }

  function parseAddSub(): CompiledDynExpr {
    let left = parseMulDiv();
    while (peek() === '+' || peek() === '-') {
      const op = consume();
      const right = parseMulDiv();
      const l = left;
      left = op === '+' ? (s, t, p) => l(s, t, p) + right(s, t, p) : (s, t, p) => l(s, t, p) - right(s, t, p);
    }
    return left;
  }

  function parseMulDiv(): CompiledDynExpr {
    let left = parseUnary();
    while (peek() === '*' || peek() === '/') {
      const op = consume();
      const right = parseUnary();
      const l = left;
      left = op === '*' ? (s, t, p) => l(s, t, p) * right(s, t, p) : (s, t, p) => l(s, t, p) / right(s, t, p);
    }
    return left;
  }

  function parseUnary(): CompiledDynExpr {
    if (peek() === '-') {
      consume();
      const inner = parseUnary();
      return (s, t, p) => -inner(s, t, p);
    }
    if (peek() === '+') {
      consume();
      return parseUnary();
    }
    return parsePower();
  }

  function parsePower(): CompiledDynExpr {
    const base = parsePrimary();
    if (peek() === '^') {
      consume();
      const exp = parseUnary();
      return (s, t, p) => Math.pow(base(s, t, p), exp(s, t, p));
    }
    return base;
  }

  function parsePrimary(): CompiledDynExpr {
    const tok = consume();
    if (!tok) throw Error('Unexpected end of expression.');
    if (tok === '(') {
      const expr = parseComparison();
      if (consume() !== ')') throw Error('Missing closing parenthesis ")".');
      return expr;
    }
    if (/^\d|\./.test(tok)) {
      const val = Number(tok);
      if (!Number.isFinite(val)) throw Error(`Invalid number "${tok}".`);
      return () => val;
    }
    if (tok === 'pi') return () => Math.PI;
    if (tok === 'e') return () => Math.E;
    if (tok === 'if') {
      if (consume() !== '(') throw Error('Expected "(" after if.');
      const cond = parseComparison();
      if (consume() !== ',') throw Error('Expected "," in if(cond, a, b).');
      const a = parseComparison();
      if (consume() !== ',') throw Error('Expected second "," in if(cond, a, b).');
      const b = parseComparison();
      if (consume() !== ')') throw Error('Expected ")" after if(cond, a, b).');
      return (s, t, p) => (cond(s, t, p) ? a(s, t, p) : b(s, t, p));
    }
    if (Object.hasOwn(UNARY_FNS, tok)) {
      if (consume() !== '(') throw Error(`Expected "(" after ${tok}.`);
      const arg = parseComparison();
      if (consume() !== ')') throw Error(`Expected ")" after ${tok}(...).`);
      const fn = UNARY_FNS[tok];
      return (s, t, p) => fn(arg(s, t, p));
    }
    if (Object.hasOwn(BINARY_FNS, tok)) {
      if (consume() !== '(') throw Error(`Expected "(" after ${tok}.`);
      const a = parseComparison();
      if (consume() !== ',') throw Error(`Expected "," in ${tok}(a, b).`);
      const b = parseComparison();
      if (consume() !== ')') throw Error(`Expected ")" after ${tok}(a, b).`);
      const fn = BINARY_FNS[tok];
      return (s, t, p) => fn(a(s, t, p), b(s, t, p));
    }
    if (varIndex.has(tok)) {
      const idx = varIndex.get(tok)!;
      return (s) => s[idx];
    }
    if (paramIndex.has(tok)) {
      const idx = paramIndex.get(tok)!;
      return (_s, _t, p) => p[idx];
    }
    if (tok === timeName) {
      return (_s, t) => t;
    }
    throw Error(`Unknown symbol "${tok}".`);
  }

  const root = parseComparison();
  if (cursor < tokens.length) {
    throw Error(`Unexpected token "${tokens[cursor]}".`);
  }
  return root;
}

export function compileSystem(
  equations: string[],
  varNames: string[],
  paramNames: string[],
  timeName = 't',
): CompiledDynExpr[] {
  if (equations.length !== varNames.length) {
    throw Error('Number of equations must match number of state variables.');
  }
  return equations.map((eq) => compileDynExpr(eq, varNames, paramNames, timeName));
}
