const CONSTANTS = {
  pi: Math.PI,
  e: Math.E,
};

const FUNCTIONS = {
  sqrt: (x) => Math.sqrt(x),
  ln: (x) => Math.log(x),
  log: (x) => Math.log(x),
  log10: (x) => Math.log10(x),
  sin: (x) => Math.sin(x),
  cos: (x) => Math.cos(x),
  tan: (x) => Math.tan(x),
  abs: (x) => Math.abs(x),
  exp: (x) => Math.exp(x),
};

function normalizeInput(raw) {
  return String(raw || '')
    .replace(/π/g, ' pi ')
    .replace(/√/g, ' sqrt ')
    .replace(/[−–—]/g, '-')
    .replace(/[×·]/g, '*')
    .replace(/÷/g, '/')
    .replace(/²/g, '^2')
    .replace(/³/g, '^3');
}

function tokenize(raw) {
  const s = normalizeInput(raw);
  const tokens = [];
  let i = 0;

  while (i < s.length) {
    const ch = s[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }

    if (/[0-9.]/.test(ch)) {
      let numStr = '';
      let dotCount = 0;
      while (i < s.length && /[0-9.]/.test(s[i])) {
        if (s[i] === '.') dotCount++;
        numStr += s[i++];
      }
      if (dotCount > 1 || numStr === '.') {
        throw new Error('Invalid number');
      }
      if (i < s.length && (s[i] === 'e' || s[i] === 'E')) {
        const next = s[i + 1];
        if (/[0-9]/.test(next) || ((next === '+' || next === '-') && /[0-9]/.test(s[i + 2]))) {
          numStr += s[i++];
          if (s[i] === '+' || s[i] === '-') numStr += s[i++];
          while (i < s.length && /[0-9]/.test(s[i])) {
            numStr += s[i++];
          }
        }
      }
      const val = Number(numStr);
      if (!Number.isFinite(val)) throw new Error('Invalid number');
      tokens.push({ type: 'num', value: val });
      continue;
    }

    if (/[a-zA-Z]/.test(ch)) {
      let ident = '';
      while (i < s.length && /[a-zA-Z0-9]/.test(s[i])) {
        ident += s[i++];
      }
      const lower = ident.toLowerCase();
      // Support shorthand like sqrt3 -> sqrt(3)
      const sqrtMatch = lower.match(/^sqrt([0-9]+(?:\.[0-9]+)?)$/);
      if (sqrtMatch) {
        tokens.push({ type: 'ident', value: 'sqrt' });
        tokens.push({ type: 'paren', value: '(' });
        tokens.push({ type: 'num', value: Number(sqrtMatch[1]) });
        tokens.push({ type: 'paren', value: ')' });
      } else {
        tokens.push({ type: 'ident', value: lower });
      }
      continue;
    }

    if ('+-*/^'.includes(ch)) {
      tokens.push({ type: 'op', value: ch });
      i++;
      continue;
    }

    if (ch === '(' || ch === ')') {
      tokens.push({ type: 'paren', value: ch });
      i++;
      continue;
    }

    throw new Error(`Unexpected character "${ch}"`);
  }

  return tokens;
}

function insertImplicitMultiply(tokens) {
  const out = [];
  for (let i = 0; i < tokens.length; i++) {
    const prev = out[out.length - 1];
    const curr = tokens[i];
    if (prev) {
      const prevEndsAtom =
        prev.type === 'num' ||
        (prev.type === 'paren' && prev.value === ')') ||
        (prev.type === 'ident' && prev.value in CONSTANTS);

      const currStartsAtom =
        curr.type === 'num' ||
        (curr.type === 'paren' && curr.value === '(') ||
        curr.type === 'ident';

      if (prevEndsAtom && currStartsAtom) {
        out.push({ type: 'op', value: '*' });
      }
    }
    out.push(curr);
  }
  return out;
}

/**
 * Evaluates mathematical expressions like "32/3", "8pi", "256*sqrt(3)/3",
 * "256√3/3", or "pi*(4/5 + 2*ln(5))" without external dependencies.
 */
export function evaluateMathExpr(raw) {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return NaN;

  try {
    const tokens = insertImplicitMultiply(tokenize(trimmed));
    if (tokens.length === 0) return NaN;

    let pos = 0;
    const peek = () => tokens[pos];
    const consume = () => tokens[pos++];

    function parseExpr() {
      let left = parseTerm();
      while (
        peek() &&
        peek().type === 'op' &&
        (peek().value === '+' || peek().value === '-')
      ) {
        const op = consume().value;
        const right = parseTerm();
        left = op === '+' ? left + right : left - right;
      }
      return left;
    }

    function parseTerm() {
      let left = parseUnary();
      while (
        peek() &&
        peek().type === 'op' &&
        (peek().value === '*' || peek().value === '/')
      ) {
        const op = consume().value;
        const right = parseUnary();
        left = op === '*' ? left * right : left / right;
      }
      return left;
    }

    function parseUnary() {
      if (
        peek() &&
        peek().type === 'op' &&
        (peek().value === '+' || peek().value === '-')
      ) {
        const op = consume().value;
        const val = parseUnary();
        return op === '-' ? -val : val;
      }
      return parsePower();
    }

    function parsePower() {
      const base = parsePrimary();
      if (peek() && peek().type === 'op' && peek().value === '^') {
        consume();
        const exp = parseUnary();
        return Math.pow(base, exp);
      }
      return base;
    }

    function parsePrimary() {
      const tok = peek();
      if (!tok) throw new Error('Unexpected end of expression');

      if (tok.type === 'num') {
        consume();
        return tok.value;
      }

      if (tok.type === 'paren' && tok.value === '(') {
        consume();
        const val = parseExpr();
        const close = consume();
        if (!close || close.type !== 'paren' || close.value !== ')') {
          throw new Error('Missing closing parenthesis');
        }
        return val;
      }

      if (tok.type === 'ident') {
        consume();
        if (tok.value in CONSTANTS) {
          return CONSTANTS[tok.value];
        }
        if (tok.value in FUNCTIONS) {
          const fn = FUNCTIONS[tok.value];
          if (peek() && peek().type === 'paren' && peek().value === '(') {
            consume();
            const arg = parseExpr();
            const close = consume();
            if (!close || close.type !== 'paren' || close.value !== ')') {
              throw new Error('Missing closing parenthesis');
            }
            return fn(arg);
          }
          // Allow bare √3 or sqrt 3
          return fn(parsePrimary());
        }
        throw new Error(`Unknown symbol "${tok.value}"`);
      }

      throw new Error('Invalid expression');
    }

    const result = parseExpr();
    if (pos !== tokens.length) return NaN;
    return Number.isFinite(result) ? result : NaN;
  } catch {
    return NaN;
  }
}

/**
 * Formats student input into readable LaTeX for live MathJax STIX Two preview.
 */
export function exprToLatex(raw) {
  let s = normalizeInput(raw).trim();
  if (!s) return '';

  // Convert sqrt(...) recursively to \sqrt{...}
  let guard = 0;
  while (/\bsqrt\s*\(/i.test(s) && guard++ < 12) {
    const idx = s.search(/\bsqrt\s*\(/i);
    const openIdx = s.indexOf('(', idx);
    let depth = 0;
    let closeIdx = -1;
    for (let i = openIdx; i < s.length; i++) {
      if (s[i] === '(') depth++;
      else if (s[i] === ')' && --depth === 0) {
        closeIdx = i;
        break;
      }
    }
    if (closeIdx === -1) break;
    const inner = s.slice(openIdx + 1, closeIdx);
    s = `${s.slice(0, idx)}\\sqrt{${inner}}${s.slice(closeIdx + 1)}`;
  }

  s = s
    .replace(/\bpi\b/gi, '\\pi ')
    .replace(/\bln\b/gi, '\\ln')
    .replace(/\blog10\b/gi, '\\log_{10}')
    .replace(/\blog\b/gi, '\\ln')
    .replace(/\*/g, ' \\cdot ');

  // Convert simple single-term fractions like 32/3 or 8\pi/3 when no parens wrap '/'
  if (!s.includes('(') && !s.includes(')')) {
    const slashParts = s.split('/');
    if (slashParts.length === 2 && slashParts[0].trim() && slashParts[1].trim()) {
      s = `\\frac{${slashParts[0].trim()}}{${slashParts[1].trim()}}`;
    }
  }

  return s;
}
