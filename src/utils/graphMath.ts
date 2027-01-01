// Compile a small arithmetic grammar to numeric functions. No property access or JS evaluation.
type Formula = (x: number, y: number, z?: number) => number;

export function splitExpressions(source: string, delimiters: string) {
  const parts: string[] = [];
  let depth = 0, start = 0;
  for (let i = 0; i < source.length; i++) {
    if (source[i] === '(') depth++;
    else if (source[i] === ')') depth--;
    else if (!depth && delimiters.includes(source[i])) {
      parts.push(source.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(source.slice(start));
  return parts;
}
const functions: Record<string, (a: number) => number> = {
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  asin: Math.asin,
  acos: Math.acos,
  atan: Math.atan,
  sqrt: Math.sqrt,
  abs: Math.abs,
  exp: Math.exp,
  ln: Math.log,
  log: Math.log10,
  floor: Math.floor,
  ceil: Math.ceil,
  round: Math.round,
};
const precedence: Record<string, number> = {
  '<': 1,
  '>': 1,
  '<=': 1,
  '>=': 1,
  '=': 1,
  '+': 2,
  '-': 2,
  '*': 3,
  '/': 3,
  '^': 4,
};
function combine(op: string, a: number, b: number) {
  switch (op) {
    case '+':
      return a + b;
    case '-':
      return a - b;
    case '*':
      return a * b;
    case '/':
      return a / b;
    case '^':
      return a ** b;
    case '<':
      return Number(a < b);
    case '>':
      return Number(a > b);
    case '<=':
      return Number(a <= b);
    case '>=':
      return Number(a >= b);
    default:
      return Number(a === b);
  }
}

export function compile(
  source: string,
  constants: Record<string, number>,
  variables = '',
  customFns: Record<string, (a: number, b?: number) => number> = {},
): Formula {
  const normalized = source
    .replaceAll('π', 'pi')
    .replaceAll('−', '-')
    .replace(/\\left\s*([([])/g, '$1')
    .replace(/\\right\s*([)\]])/g, '$1')
    .replace(/\\(?:cdot|times)/g, '*')
    .replace(/\\div/g, '/')
    .replace(/\\([a-zA-Z]+)/g, '$1')
    .replace(/\{([^{}]*)\}/g, '($1)')
    .replace(/\{([^{}]*)\}/g, '($1)');
  const tokens =
    normalized.match(/(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?|[a-zA-Z]\w*|[<>]=|[^\s]/g) ?? [];
  if (tokens.length > 180) throw Error('Use a shorter expression.');
  let index = 0;
  function expect(s: string) {
    if (tokens[index++] !== s) throw Error('Expected ' + s);
  }
  function atom(): Formula {
    const t = tokens[index++];
    if (!t) throw Error('Complete the expression.');
    if (t === '-' || t === '+') {
      const arg = parse(4);
      return (x, y, z) => (t === '-' ? -arg(x, y, z) : arg(x, y, z));
    }
    if (t === '(') {
      const inner = parse();
      expect(')');
      return inner;
    }
    if (t === 'if' || Object.hasOwn(functions, t)) {
      expect('(');
      const arg = parse();
      if (t === 'if') {
        expect(',');
        const yes = parse();
        expect(',');
        const no = parse();
        expect(')');
        return (x, y, z) => (arg(x, y, z) ? yes(x, y, z) : no(x, y, z));
      }
      expect(')');
      return (x, y, z) => functions[t](arg(x, y, z));
    }
    if (tokens[index] === '(' && Object.hasOwn(customFns, t)) {
      const fn = customFns[t];
      expect('(');
      const arg1 = parse();
      if (tokens[index] === ',') {
        index++;
        const arg2 = parse();
        expect(')');
        return (x, y, z) => fn(arg1(x, y, z), arg2(x, y, z));
      }
      expect(')');
      return (x, y, z) => fn(arg1(x, y, z));
    }
    if ((t === 'x' || t === 't' || t === 'u') && variables.includes(t)) return (x) => x;
    if ((t === 'y' || t === 'v') && variables.includes(t)) return (_, y) => y;
    if (t === 'z' && variables.includes(t)) return (_x, _y, z = 0) => z;
    const n =
      t === 'pi' ? Math.PI : t === 'e' ? Math.E : Object.hasOwn(constants, t) ? constants[t] : Number(t);
    if (!Number.isFinite(n)) throw Error('Unknown value “' + t + '”.');
    return () => n;
  }
  function parse(min = 1): Formula {
    let result = atom();
    while (index < tokens.length) {
      const token = tokens[index];
      const implicit = /^[a-zA-Z(]/.test(token);
      const op = implicit ? '*' : token;
      const p = precedence[op];
      if (!p || p < min) break;
      if (!implicit) index++;
      const left = result;
      const right = parse(p + Number(op !== '^'));
      result = (x, y, z) => combine(op, left(x, y, z), right(x, y, z));
    }
    return result;
  }
  const result = parse();
  if (index !== tokens.length) throw Error('Unexpected “' + tokens[index] + '”.');
  return result;
}
