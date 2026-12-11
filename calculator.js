(function (globalScope) {
  'use strict';

  var FUNCTIONS = {
    sin: true,
    cos: true,
    tan: true,
    sqrt: true,
    log: true,
    ln: true,
    abs: true
  };

  var OPERATORS = {
    '+': true,
    '-': true,
    '*': true,
    '/': true,
    '^': true
  };

  var POSTFIX_OPS = {
    '%': true,
    '!': true
  };

  /**
   * Normalize display operators and trim whitespace.
   * @param {string} expr
   * @returns {string}
   */
  function normalizeInput(expr) {
    if (typeof expr !== 'string') {
      return '';
    }
    return expr
      .replace(/×/g, '*')
      .replace(/÷/g, '/')
      .replace(/−/g, '-')
      .trim();
  }

  /**
   * Append missing closing parentheses when open > close.
   * Extra closing parentheses are left for the parser to reject.
   * @param {string} expr
   * @returns {string}
   */
  function autoCloseParentheses(expr) {
    if (typeof expr !== 'string') {
      return '';
    }
    var openCount = 0;
    var closeCount = 0;
    for (var i = 0; i < expr.length; i++) {
      if (expr[i] === '(') {
        openCount++;
      } else if (expr[i] === ')') {
        closeCount++;
      }
    }
    if (openCount > closeCount) {
      return expr + ')'.repeat(openCount - closeCount);
    }
    return expr;
  }

  /**
   * Check whether a character is an ASCII digit.
   * @param {string} ch
   * @returns {boolean}
   */
  function isDigit(ch) {
    return ch >= '0' && ch <= '9';
  }

  /**
   * Check whether a character is an ASCII letter.
   * @param {string} ch
   * @returns {boolean}
   */
  function isAlpha(ch) {
    return (ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z');
  }

  /**
   * Tokenize a normalized mathematical expression.
   * @param {string} rawExpr
   * @returns {Array<{type: string, value: string}>}
   */
  function tokenize(rawExpr) {
    var expr = normalizeInput(rawExpr);
    var tokens = [];
    var i = 0;
    var len = expr.length;

    while (i < len) {
      var ch = expr[i];

      if (/\s/.test(ch)) {
        i++;
        continue;
      }

      // Numeric literal (supports decimals and scientific notation like 1.5e-4)
      if (isDigit(ch) || ch === '.') {
        var start = i;
        var dotCount = 0;
        var hasDigit = false;

        while (i < len && (isDigit(expr[i]) || expr[i] === '.')) {
          if (expr[i] === '.') {
            dotCount++;
          } else {
            hasDigit = true;
          }
          i++;
        }

        if (!hasDigit || dotCount > 1) {
          throw new Error('數值格式錯誤：' + expr.slice(start, i));
        }

        // Only treat 'e'/'E' as scientific exponent if followed by optional [+-] and at least one digit
        if (i < len && (expr[i] === 'e' || expr[i] === 'E')) {
          var expIdx = i + 1;
          if (expIdx < len && (expr[expIdx] === '+' || expr[expIdx] === '-')) {
            expIdx++;
          }
          if (expIdx < len && isDigit(expr[expIdx])) {
            i = expIdx;
            while (i < len && isDigit(expr[i])) {
              i++;
            }
          }
        }

        // Reject trailing dot directly attached to number like 1.2.3
        if (i < len && expr[i] === '.') {
          throw new Error('數值格式錯誤：' + expr.slice(start, i + 1));
        }

        tokens.push({ type: 'NUMBER', value: expr.slice(start, i) });
        continue;
      }

      if (ch === 'π') {
        tokens.push({ type: 'CONSTANT', value: 'π' });
        i++;
        continue;
      }

      if (isAlpha(ch)) {
        var wordStart = i;
        while (i < len && isAlpha(expr[i])) {
          i++;
        }
        var word = expr.slice(wordStart, i);
        var lower = word.toLowerCase();

        if (FUNCTIONS[lower]) {
          tokens.push({ type: 'FUNCTION', value: lower });
        } else if (word === 'e') {
          tokens.push({ type: 'CONSTANT', value: 'e' });
        } else if (lower === 'pi') {
          tokens.push({ type: 'CONSTANT', value: 'π' });
        } else {
          throw new Error('包含不支援的識別字：' + word);
        }
        continue;
      }

      if (OPERATORS[ch]) {
        tokens.push({ type: 'OPERATOR', value: ch });
        i++;
        continue;
      }

      if (POSTFIX_OPS[ch]) {
        tokens.push({ type: 'POSTFIX', value: ch });
        i++;
        continue;
      }

      if (ch === '(') {
        tokens.push({ type: 'LPAREN', value: '(' });
        i++;
        continue;
      }

      if (ch === ')') {
        tokens.push({ type: 'RPAREN', value: ')' });
        i++;
        continue;
      }

      throw new Error('包含不支援的字元：' + ch);
    }

    return tokens;
  }

  /**
   * Insert implicit multiplication tokens where mathematically implied.
   * @param {Array<{type: string, value: string}>} tokens
   * @returns {Array<{type: string, value: string}>}
   */
  function insertImplicitMultiplication(tokens) {
    var result = [];
    for (var i = 0; i < tokens.length; i++) {
      var curr = tokens[i];
      if (i > 0) {
        var prev = tokens[i - 1];
        var prevCanMultiply =
          prev.type === 'NUMBER' ||
          prev.type === 'CONSTANT' ||
          prev.type === 'RPAREN' ||
          prev.type === 'POSTFIX';

        var currCanMultiply =
          curr.type === 'LPAREN' ||
          curr.type === 'FUNCTION' ||
          curr.type === 'CONSTANT' ||
          (curr.type === 'NUMBER' &&
            (prev.type === 'CONSTANT' || prev.type === 'RPAREN' || prev.type === 'POSTFIX'));

        if (prevCanMultiply && currCanMultiply) {
          result.push({ type: 'OPERATOR', value: '*' });
        }
      }
      result.push(curr);
    }
    return result;
  }

  /**
   * Compute factorial for non-negative integers up to 170.
   * @param {number} n
   * @returns {number}
   */
  function factorial(n) {
    if (!Number.isInteger(n) || n < 0) {
      throw new Error('階乘僅支援非負整數');
    }
    if (n > 170) {
      throw new Error('數值超出可表示範圍');
    }
    var acc = 1;
    for (var i = 2; i <= n; i++) {
      acc *= i;
    }
    return acc;
  }

  /**
   * Clean floating-point rounding noise and validate finiteness.
   * @param {number} num
   * @returns {number}
   */
  function normalizeResult(num) {
    if (Number.isNaN(num)) {
      throw new Error('運算結果無定義');
    }
    if (!Number.isFinite(num)) {
      throw new Error('數值超出可表示範圍');
    }
    if (Math.abs(num) < 1e-15) {
      return 0;
    }
    var cleaned = Number(num.toPrecision(12));
    return Object.is(cleaned, -0) ? 0 : cleaned;
  }

  /**
   * Format a finite number for display with thousand separators or clean scientific notation.
   * @param {number} num
   * @returns {string}
   */
  function formatNumber(num) {
    if (typeof num !== 'number' || Number.isNaN(num)) {
      return '錯誤';
    }
    if (num === 0) {
      return '0';
    }
    var absVal = Math.abs(num);
    if (absVal >= 1e12 || (absVal > 0 && absVal < 1e-7)) {
      var expStr = num.toExponential(8);
      return expStr.replace(/\.?0+e/, 'e');
    }

    var str = String(num);
    var parts = str.split('.');
    var intPart = parts[0];
    var fracPart = parts[1];

    var sign = '';
    if (intPart[0] === '-') {
      sign = '-';
      intPart = intPart.slice(1);
    }

    var withCommas = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return fracPart !== undefined ? sign + withCommas + '.' + fracPart : sign + withCommas;
  }

  /**
   * Evaluate a mathematical expression using a recursive-descent parser.
   * @param {string} rawExpr
   * @param {{angleMode?: 'DEG'|'RAD'}} [options]
   * @returns {number}
   */
  function evaluate(rawExpr, options) {
    var angleMode = (options && options.angleMode) || 'DEG';
    var normalized = normalizeInput(rawExpr);

    if (!normalized) {
      throw new Error('請輸入算式');
    }

    var closedExpr = autoCloseParentheses(normalized);
    var rawTokens = tokenize(closedExpr);
    if (rawTokens.length === 0) {
      throw new Error('請輸入算式');
    }

    var tokens = insertImplicitMultiplication(rawTokens);
    var pos = 0;

    function peek() {
      return pos < tokens.length ? tokens[pos] : null;
    }

    function consume() {
      return tokens[pos++];
    }

    function parseExpression() {
      return parseAdditive();
    }

    function parseAdditive() {
      var left = parseMultiplicative();
      while (peek() && peek().type === 'OPERATOR' && (peek().value === '+' || peek().value === '-')) {
        var op = consume().value;
        var right = parseMultiplicative();
        left = op === '+' ? left + right : left - right;
      }
      return left;
    }

    function parseMultiplicative() {
      var left = parseUnary();
      while (peek() && peek().type === 'OPERATOR' && (peek().value === '*' || peek().value === '/')) {
        var op = consume().value;
        var right = parseUnary();
        if (op === '/') {
          if (right === 0) {
            throw new Error('不可除以 0');
          }
          left = left / right;
        } else {
          left = left * right;
        }
      }
      return left;
    }

    function parseUnary() {
      var tok = peek();
      if (tok && tok.type === 'OPERATOR' && (tok.value === '+' || tok.value === '-')) {
        consume();
        var operand = parseUnary();
        return tok.value === '-' ? -operand : operand;
      }
      return parsePower();
    }

    function parsePower() {
      var base = parsePostfix();
      var tok = peek();
      if (tok && tok.type === 'OPERATOR' && tok.value === '^') {
        consume();
        var exponent = parseUnary();
        var powered = Math.pow(base, exponent);
        if (Number.isNaN(powered)) {
          throw new Error('次方運算無定義');
        }
        if (!Number.isFinite(powered)) {
          throw new Error('數值超出可表示範圍');
        }
        return powered;
      }
      return base;
    }

    function parsePostfix() {
      var value = parsePrimary();
      while (peek() && peek().type === 'POSTFIX') {
        var op = consume().value;
        if (op === '%') {
          value = value / 100;
        } else if (op === '!') {
          value = factorial(value);
        }
      }
      return value;
    }

    function applyFunction(fnName, arg) {
      var rad = angleMode === 'DEG' ? (arg * Math.PI) / 180 : arg;
      switch (fnName) {
        case 'sin':
          return Math.sin(rad);
        case 'cos':
          return Math.cos(rad);
        case 'tan':
          if (Math.abs(Math.cos(rad)) < 1e-12) {
            throw new Error('正切函數在此角度無定義');
          }
          return Math.tan(rad);
        case 'sqrt':
          if (arg < 0) {
            throw new Error('無法對負數開平方根');
          }
          return Math.sqrt(arg);
        case 'log':
          if (arg <= 0) {
            throw new Error('對數的輸入必須大於 0');
          }
          return Math.log10(arg);
        case 'ln':
          if (arg <= 0) {
            throw new Error('對數的輸入必須大於 0');
          }
          return Math.log(arg);
        case 'abs':
          return Math.abs(arg);
        default:
          throw new Error('不支援的函數：' + fnName);
      }
    }

    function parsePrimary() {
      var tok = peek();
      if (!tok) {
        throw new Error('算式不完整');
      }

      if (tok.type === 'NUMBER') {
        consume();
        var num = Number(tok.value);
        if (!Number.isFinite(num)) {
          throw new Error('數值超出可表示範圍');
        }
        return num;
      }

      if (tok.type === 'CONSTANT') {
        consume();
        return tok.value === 'π' ? Math.PI : Math.E;
      }

      if (tok.type === 'FUNCTION') {
        consume();
        var openParen = peek();
        if (!openParen || openParen.type !== 'LPAREN') {
          throw new Error('函數 ' + tok.value + ' 後方必須接括號');
        }
        consume();
        var arg = parseExpression();
        var closeParen = peek();
        if (!closeParen || closeParen.type !== 'RPAREN') {
          throw new Error('括號未正確閉合');
        }
        consume();
        return applyFunction(tok.value, arg);
      }

      if (tok.type === 'LPAREN') {
        consume();
        var inner = parseExpression();
        var rParen = peek();
        if (!rParen || rParen.type !== 'RPAREN') {
          throw new Error('括號未正確閉合');
        }
        consume();
        return inner;
      }

      throw new Error('算式語法錯誤');
    }

    var result = parseExpression();
    if (pos !== tokens.length) {
      throw new Error('算式語法錯誤');
    }

    return normalizeResult(result);
  }

  var api = {
    evaluate: evaluate,
    formatNumber: formatNumber,
    normalizeResult: normalizeResult,
    autoCloseParentheses: autoCloseParentheses,
    tokenize: tokenize
  };

  globalScope.CalculatorEngine = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
