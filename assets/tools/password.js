'use strict';

(() => {
  const input = $('input');
  const copy = $('copy');
  const length = $('length');
  const show = $('show');
  const strength = $('strength');
  const generate = $('generate');
  const categories = {
    upper: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
    lower: 'abcdefghijklmnopqrstuvwxyz',
    digits: '0123456789',
    symbols: '!@#$%^&*()-_=+[]{}:,.?',
  };
  const descriptions = [
    '很弱 · 很容易猜到',
    '弱 · 含容易猜到的组合',
    '一般 · 仍可增加长度或随机性',
    '较强 · 较难猜到',
    '强 · 评分器判为较难猜到',
  ];
  let timer;
  let scoreAvailable = false;
  let scoreFailed = false;
  let active = true;

  const worker = site.worker('password', {
    ready() {
      scoreAvailable = true;
      scoreFailed = false;
      if (active && input.value) score();
    },
    result(data) {
      if (data.error) {
        strength.textContent = '暂时无法评分';
        site.status('评分未完成，请换一个样例重试。', 'error');
      } else {
        strength.textContent = data.score + ' / 4 · ' + descriptions[data.score];
        site.status('强度评分已更新。', 'success');
      }
    },
    failed() {
      scoreAvailable = false;
      scoreFailed = true;
      strength.textContent = '评分组件暂不可用';
      if (active) site.status('无法加载评分组件。仍可生成密码，也可刷新页面重试。', 'warning');
    },
  });

  function score() {
    clearTimeout(timer);
    worker.invalidate();
    site.release();
    const value = input.value;
    copy.disabled = !value;
    if (!value) {
      strength.textContent = '等待输入';
      site.status('生成密码或输入样例后查看强度。');
      return;
    }
    // UTF-16 uses at most two code units per Unicode code point.
    if (value.length > 256 || Array.from(value).length > 128) {
      strength.textContent = '输入超出评分范围';
      site.status('最多评估 128 个 Unicode 码点，请缩短样例。', 'warning');
      return;
    }
    if (!scoreAvailable) {
      strength.textContent = scoreFailed ? '评分组件暂不可用' : '评分组件未就绪';
      if (scoreFailed) site.status('可继续生成密码，刷新页面后可重试强度评分。', 'warning');
      else site.status('正在准备评分组件…', 'loading');
      return;
    }
    strength.textContent = '正在评分…';
    site.status('正在检查强度…', 'loading');
    timer = setTimeout(() => worker.send({ value }), 60);
  }

  function configuration() {
    const size = Number(length.value);
    const selected = Object.entries(categories).filter(([key]) => $(key).checked).map(([, chars]) => chars);
    let error;
    if (!Number.isInteger(size) || size < 8 || size > 128) {
      error = '长度必须是 8 至 128 之间的整数。';
    } else if (!selected.length) {
      error = '请至少选择一种字符类别。';
    } else if (typeof globalThis.crypto?.getRandomValues !== 'function') {
      error = '此浏览器没有可用的安全随机源。请更换浏览器后生成。';
    }
    return { size, selected, error };
  }

  function uniform(size, selected) {
    const alphabet = selected.join('');
    const limit = 256 - 256 % alphabet.length;
    const bytes = new Uint8Array(256);
    let cursor = bytes.length;
    function draw() {
      for (;;) {
        if (cursor === bytes.length) {
          crypto.getRandomValues(bytes);
          cursor = 0;
        }
        const byte = bytes[cursor++];
        if (byte < limit) return alphabet[byte % alphabet.length];
      }
    }
    for (;;) {
      let value = '';
      for (let i = 0; i < size; i++) value += draw();
      if (selected.every((chars) => Array.from(value).some((char) => chars.includes(char)))) return value;
    }
  }

  function create() {
    const { size, selected, error } = configuration();
    generate.disabled = Boolean(error);
    input.value = '';
    if (error) {
      score();
      site.status(error, 'error');
      return;
    }
    try {
      input.value = uniform(size, selected);
      score();
    } catch {
      score();
      site.status('无法使用安全随机源，请更换浏览器后生成。', 'error');
    }
  }

  function setVisibility() {
    input.type = show.checked ? 'text' : 'password';
  }

  function clear() {
    clearTimeout(timer);
    input.value = '';
    show.checked = false;
    setVisibility();
    copy.disabled = true;
    strength.textContent = '等待输入';
    site.release();
  }

  $('controls').disabled = false;
  site.status('正在准备评分组件…', 'loading');
  input.addEventListener('input', score);
  show.addEventListener('change', setVisibility);
  generate.addEventListener('click', create);
  length.addEventListener('input', create);
  for (const id of Object.keys(categories)) $(id).addEventListener('change', create);
  copy.addEventListener('click', () => site.copy(input.value));
  window.addEventListener('pagehide', () => {
    active = false;
    scoreAvailable = false;
    clear();
  });
  window.addEventListener('pageshow', (event) => {
    if (event.persisted || performance.getEntriesByType('navigation')[0]?.type === 'back_forward') {
      active = true;
      clear();
      score();
    }
  });
  worker.start();
  if (performance.getEntriesByType('navigation')[0]?.type !== 'back_forward') create();
})();
