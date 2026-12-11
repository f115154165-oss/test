(function () {
  'use strict';

  var Engine = window.CalculatorEngine;
  var STORAGE_KEY = 'web_calculator_state_v1';
  var MAX_HISTORY = 30;

  var BINARY_OPS = ['+', '−', '×', '÷', '^'];
  var POSTFIX_OPS = ['%', '!'];
  var FUNC_END_REGEX = /(?:sqrt|sin|cos|tan|log|ln|abs)\($/;

  var state = {
    expression: '',
    lastExpression: '',
    justEvaluated: false,
    hasError: false,
    errorMessage: '',
    mode: 'standard',
    angleMode: 'DEG',
    theme: 'dark',
    history: []
  };

  var el = {
    expressionDisplay: document.getElementById('expressionDisplay'),
    mainDisplay: document.getElementById('mainDisplay'),
    previewDisplay: document.getElementById('previewDisplay'),
    scientificPanel: document.getElementById('scientificPanel'),
    angleToggle: document.getElementById('angleToggle'),
    themeToggle: document.getElementById('themeToggle'),
    copyBtn: document.getElementById('copyBtn'),
    clearHistoryBtn: document.getElementById('clearHistoryBtn'),
    historyList: document.getElementById('historyList'),
    modeButtons: document.querySelectorAll('.mode-btn')
  };

  var copyTimer = null;

  function loadPersistedState() {
    try {
      var raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        return;
      }
      var parsed = JSON.parse(raw);
      if (parsed && (parsed.mode === 'standard' || parsed.mode === 'scientific')) {
        state.mode = parsed.mode;
      }
      if (parsed && (parsed.angleMode === 'DEG' || parsed.angleMode === 'RAD')) {
        state.angleMode = parsed.angleMode;
      }
      if (parsed && (parsed.theme === 'dark' || parsed.theme === 'light')) {
        state.theme = parsed.theme;
      }
      if (parsed && Array.isArray(parsed.history)) {
        state.history = parsed.history.slice(0, MAX_HISTORY).filter(function (item) {
          return (
            item &&
            typeof item.expression === 'string' &&
            typeof item.result === 'string' &&
            typeof item.rawResult === 'string'
          );
        });
      }
    } catch (err) {
      // Ignore storage errors (e.g. restricted file:// context)
    }
  }

  function savePersistedState() {
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          mode: state.mode,
          angleMode: state.angleMode,
          theme: state.theme,
          history: state.history
        })
      );
    } catch (err) {
      // Ignore storage errors
    }
  }

  function isBinaryOp(ch) {
    return BINARY_OPS.indexOf(ch) !== -1;
  }

  function isPostfixOp(ch) {
    return POSTFIX_OPS.indexOf(ch) !== -1;
  }

  function getLastChar(str) {
    return str.length > 0 ? str[str.length - 1] : '';
  }

  function getTrailingNumberToken(expr) {
    var match = expr.match(/(\d+\.?\d*|\.\d+)$/);
    return match ? match[0] : '';
  }

  function clearErrorState() {
    if (state.hasError) {
      state.hasError = false;
      state.errorMessage = '';
    }
  }

  function appendDigit(digit) {
    if (state.hasError || state.justEvaluated) {
      state.expression = '';
      state.lastExpression = '';
      state.justEvaluated = false;
      clearErrorState();
    }

    if (state.expression === '0') {
      state.expression = digit;
    } else {
      state.expression += digit;
    }
    render();
  }

  function appendDecimal() {
    if (state.hasError || state.justEvaluated) {
      state.expression = '0.';
      state.lastExpression = '';
      state.justEvaluated = false;
      clearErrorState();
      render();
      return;
    }

    var trailingNum = getTrailingNumberToken(state.expression);
    if (trailingNum.indexOf('.') !== -1) {
      return;
    }

    var last = getLastChar(state.expression);
    if (!last || isBinaryOp(last) || last === '(' || last === ')' || last === 'π' || last === 'e' || isPostfixOp(last)) {
      state.expression += '0.';
    } else {
      state.expression += '.';
    }
    render();
  }

  function appendBinaryOperator(op) {
    if (state.hasError) {
      return;
    }

    if (state.justEvaluated) {
      state.justEvaluated = false;
      state.lastExpression = '';
    }

    if (!state.expression) {
      if (op === '−') {
        state.expression = '−';
        render();
      } else {
        state.expression = '0' + op;
        render();
      }
      return;
    }

    var last = getLastChar(state.expression);
    if (last === '(') {
      if (op === '−') {
        state.expression += '−';
        render();
      }
      return;
    }

    if (isBinaryOp(last)) {
      if (op === '−' && (last === '×' || last === '÷' || last === '^')) {
        state.expression += '−';
      } else {
        // Avoid replacing unary minus right after another operator/paren with another binary op
        var prev = state.expression.length >= 2 ? state.expression[state.expression.length - 2] : '';
        if (last === '−' && (state.expression.length === 1 || prev === '(' || isBinaryOp(prev))) {
          return;
        }
        state.expression = state.expression.slice(0, -1) + op;
      }
      render();
      return;
    }

    state.expression += op;
    render();
  }

  function appendPostfix(op) {
    if (state.hasError || !state.expression) {
      return;
    }

    if (state.justEvaluated) {
      state.justEvaluated = false;
      state.lastExpression = '';
    }

    var last = getLastChar(state.expression);
    if ((last >= '0' && last <= '9') || last === 'π' || last === 'e' || last === ')' || isPostfixOp(last)) {
      state.expression += op;
      render();
    }
  }

  function appendConstantOrParen(val) {
    if (state.hasError || state.justEvaluated) {
      state.expression = '';
      state.lastExpression = '';
      state.justEvaluated = false;
      clearErrorState();
    }

    if (state.expression === '0') {
      state.expression = '';
    }

    state.expression += val;
    render();
  }

  function appendFunction(fnName) {
    if (state.hasError || state.justEvaluated) {
      state.expression = '';
      state.lastExpression = '';
      state.justEvaluated = false;
      clearErrorState();
    }

    if (state.expression === '0') {
      state.expression = '';
    }

    state.expression += fnName + '(';
    render();
  }

  function handleSquare() {
    if (state.hasError || !state.expression) {
      return;
    }

    if (state.justEvaluated) {
      state.justEvaluated = false;
      state.lastExpression = '';
      if (state.expression[0] === '-') {
        state.expression = '(' + state.expression + ')^2';
      } else {
        state.expression += '^2';
      }
      render();
      return;
    }

    var last = getLastChar(state.expression);
    if ((last >= '0' && last <= '9') || last === 'π' || last === 'e' || last === ')' || isPostfixOp(last)) {
      state.expression += '^2';
      render();
    }
  }

  function handleReciprocal() {
    if (state.hasError) {
      return;
    }

    if (state.justEvaluated && state.expression) {
      state.justEvaluated = false;
      state.lastExpression = '';
      state.expression = '1÷(' + state.expression + ')';
      render();
      return;
    }

    if (/^-?(?:\d+\.?\d*|\.\d+)$/.test(state.expression)) {
      state.expression = '1÷(' + state.expression + ')';
      render();
      return;
    }

    if (state.expression === '0') {
      state.expression = '';
    }
    state.expression += '1÷(';
    render();
  }

  function handleNegate() {
    if (state.hasError) {
      return;
    }

    if (!state.expression || state.expression === '0') {
      return;
    }

    if (state.justEvaluated) {
      if (state.expression[0] === '-') {
        state.expression = state.expression.slice(1);
      } else {
        state.expression = '-' + state.expression;
      }
      render();
      return;
    }

    var wrappedMatch = state.expression.match(/\([−-](\d+\.?\d*|\.\d+)\)$/);
    if (wrappedMatch) {
      state.expression = state.expression.slice(0, -wrappedMatch[0].length) + wrappedMatch[1];
      render();
      return;
    }

    var leadingNegMatch = state.expression.match(/^[−-](\d+\.?\d*|\.\d+)$/);
    if (leadingNegMatch) {
      state.expression = leadingNegMatch[1];
      render();
      return;
    }

    var trailingNumMatch = state.expression.match(/(\d+\.?\d*|\.\d+)$/);
    if (trailingNumMatch) {
      var num = trailingNumMatch[1];
      var prefix = state.expression.slice(0, -num.length);
      if (prefix === '') {
        state.expression = '−' + num;
      } else {
        state.expression = prefix + '(−' + num + ')';
      }
      render();
    }
  }

  function handleBackspace() {
    if (state.hasError) {
      state.expression = '';
      state.lastExpression = '';
      clearErrorState();
      render();
      return;
    }

    state.justEvaluated = false;
    if (!state.expression) {
      return;
    }

    var fnMatch = state.expression.match(FUNC_END_REGEX);
    if (fnMatch) {
      state.expression = state.expression.slice(0, -fnMatch[0].length);
    } else {
      state.expression = state.expression.slice(0, -1);
    }
    render();
  }

  function handleClear() {
    state.expression = '';
    state.lastExpression = '';
    state.justEvaluated = false;
    clearErrorState();
    render();
  }

  function handleEvaluate() {
    if (state.hasError || !state.expression) {
      return;
    }

    var closedExpr = Engine.autoCloseParentheses(state.expression);
    try {
      var rawValue = Engine.evaluate(closedExpr, { angleMode: state.angleMode });
      var formattedResult = Engine.formatNumber(rawValue);
      var rawResultStr = String(rawValue);

      state.lastExpression = closedExpr + ' =';
      state.expression = rawResultStr;
      state.justEvaluated = true;
      clearErrorState();

      state.history.unshift({
        expression: closedExpr,
        result: formattedResult,
        rawResult: rawResultStr
      });
      if (state.history.length > MAX_HISTORY) {
        state.history.length = MAX_HISTORY;
      }
      savePersistedState();
      render();
    } catch (err) {
      state.hasError = true;
      state.errorMessage = err && err.message ? err.message : '算式錯誤';
      state.justEvaluated = false;
      render();
    }
  }

  function computeLivePreview() {
    if (state.hasError || state.justEvaluated || !state.expression) {
      return '';
    }

    var hasOperatorOrSpecial = /[+−×÷^%!()πe]|sqrt|sin|cos|tan|log|ln|abs/.test(state.expression);
    if (!hasOperatorOrSpecial) {
      return '';
    }

    try {
      var val = Engine.evaluate(state.expression, { angleMode: state.angleMode });
      return '= ' + Engine.formatNumber(val);
    } catch (err) {
      return '';
    }
  }

  function getMainDisplayText() {
    if (!state.expression) {
      return '0';
    }
    if (state.justEvaluated) {
      var num = Number(state.expression);
      if (Number.isFinite(num)) {
        return Engine.formatNumber(num);
      }
    }
    return state.expression;
  }

  function updateMainDisplayScale(text) {
    el.mainDisplay.classList.remove('is-medium', 'is-small');
    if (text.length > 18) {
      el.mainDisplay.classList.add('is-small');
    } else if (text.length > 12) {
      el.mainDisplay.classList.add('is-medium');
    }
  }

  function renderHistory() {
    el.historyList.innerHTML = '';

    if (state.history.length === 0) {
      var empty = document.createElement('p');
      empty.className = 'history-empty';
      empty.textContent = '尚無計算紀錄';
      el.historyList.appendChild(empty);
      return;
    }

    state.history.forEach(function (item) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'history-item';
      btn.setAttribute('aria-label', item.expression + ' 等於 ' + item.result);

      var exprSpan = document.createElement('span');
      exprSpan.className = 'history-item-expr';
      exprSpan.textContent = item.expression + ' =';

      var resSpan = document.createElement('span');
      resSpan.className = 'history-item-res';
      resSpan.textContent = item.result;

      btn.appendChild(exprSpan);
      btn.appendChild(resSpan);
      btn.addEventListener('click', function () {
        state.expression = item.rawResult;
        state.lastExpression = item.expression + ' =';
        state.justEvaluated = true;
        clearErrorState();
        render();
      });

      el.historyList.appendChild(btn);
    });
  }

  function renderModeAndTheme() {
    var isSci = state.mode === 'scientific';
    el.scientificPanel.classList.toggle('is-hidden', !isSci);
    el.angleToggle.classList.toggle('is-hidden', !isSci);
    el.angleToggle.textContent = state.angleMode;

    el.modeButtons.forEach(function (btn) {
      var active = btn.getAttribute('data-mode') === state.mode;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });

    document.documentElement.setAttribute('data-theme', state.theme);
    el.themeToggle.textContent = state.theme === 'dark' ? '淺色' : '深色';
  }

  function render() {
    renderModeAndTheme();

    el.expressionDisplay.textContent = state.lastExpression;

    var displayText = getMainDisplayText();
    el.mainDisplay.textContent = displayText;
    updateMainDisplayScale(displayText);
    el.mainDisplay.scrollLeft = el.mainDisplay.scrollWidth;

    if (state.hasError) {
      el.previewDisplay.textContent = state.errorMessage;
      el.previewDisplay.classList.add('is-error');
    } else {
      el.previewDisplay.textContent = computeLivePreview();
      el.previewDisplay.classList.remove('is-error');
    }

    renderHistory();
  }

  function handleCopy() {
    var textToCopy = getMainDisplayText();

    function markCopied() {
      el.copyBtn.textContent = '已複製';
      el.copyBtn.classList.add('is-copied');
      if (copyTimer) {
        window.clearTimeout(copyTimer);
      }
      copyTimer = window.setTimeout(function () {
        el.copyBtn.textContent = '複製';
        el.copyBtn.classList.remove('is-copied');
      }, 1500);
    }

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(textToCopy).then(markCopied).catch(fallbackCopy);
    } else {
      fallbackCopy();
    }

    function fallbackCopy() {
      var ta = document.createElement('textarea');
      ta.value = textToCopy;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
        markCopied();
      } catch (err) {
        // Ignore clipboard failure
      }
      document.body.removeChild(ta);
    }
  }

  function handleKeypadClick(event) {
    var btn = event.target.closest('button.key');
    if (!btn) {
      return;
    }

    var value = btn.getAttribute('data-value');
    var func = btn.getAttribute('data-func');
    var action = btn.getAttribute('data-action');

    if (value !== null) {
      if (value >= '0' && value <= '9') {
        appendDigit(value);
      } else if (value === '.') {
        appendDecimal();
      } else if (isBinaryOp(value)) {
        appendBinaryOperator(value);
      } else if (isPostfixOp(value)) {
        appendPostfix(value);
      } else {
        appendConstantOrParen(value);
      }
      return;
    }

    if (func !== null) {
      appendFunction(func);
      return;
    }

    switch (action) {
      case 'clear':
        handleClear();
        break;
      case 'backspace':
        handleBackspace();
        break;
      case 'negate':
        handleNegate();
        break;
      case 'evaluate':
        handleEvaluate();
        break;
      case 'square':
        handleSquare();
        break;
      case 'reciprocal':
        handleReciprocal();
        break;
      default:
        break;
    }
  }

  function handleKeyDown(event) {
    if (event.ctrlKey || event.altKey || event.metaKey) {
      return;
    }

    var key = event.key;

    if (key >= '0' && key <= '9') {
      appendDigit(key);
      return;
    }

    if (key === '.') {
      appendDecimal();
      return;
    }

    if (key === '+') {
      appendBinaryOperator('+');
      return;
    }

    if (key === '-') {
      appendBinaryOperator('−');
      return;
    }

    if (key === '*') {
      appendBinaryOperator('×');
      return;
    }

    if (key === '/') {
      event.preventDefault();
      appendBinaryOperator('÷');
      return;
    }

    if (key === '^') {
      appendBinaryOperator('^');
      return;
    }

    if (key === '%' || key === '!') {
      appendPostfix(key);
      return;
    }

    if (key === '(' || key === ')') {
      appendConstantOrParen(key);
      return;
    }

    if (key === 'Enter' || key === '=') {
      event.preventDefault();
      handleEvaluate();
      return;
    }

    if (key === 'Backspace') {
      event.preventDefault();
      handleBackspace();
      return;
    }

    if (key === 'Escape' || key === 'Delete') {
      event.preventDefault();
      handleClear();
    }
  }

  function bindEvents() {
    document.querySelector('.calculator-card').addEventListener('click', handleKeypadClick);

    el.modeButtons.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var nextMode = btn.getAttribute('data-mode');
        if (nextMode === 'standard' || nextMode === 'scientific') {
          state.mode = nextMode;
          savePersistedState();
          render();
        }
      });
    });

    el.angleToggle.addEventListener('click', function () {
      state.angleMode = state.angleMode === 'DEG' ? 'RAD' : 'DEG';
      savePersistedState();
      render();
    });

    el.themeToggle.addEventListener('click', function () {
      state.theme = state.theme === 'dark' ? 'light' : 'dark';
      savePersistedState();
      render();
    });

    el.copyBtn.addEventListener('click', handleCopy);

    el.clearHistoryBtn.addEventListener('click', function () {
      state.history = [];
      savePersistedState();
      render();
    });

    document.addEventListener('keydown', handleKeyDown);
  }

  loadPersistedState();
  bindEvents();
  render();
})();
