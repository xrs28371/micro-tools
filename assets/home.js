'use strict';

(() => {
  const input = $('draft-input');
  if (!input) return;

  const mode = $('draft-mode');
  const metrics = new Map(['chars', 'han', 'paragraphs'].map((key) => [key, $('draft-' + key)]));
  let timer;

  function show(data) {
    for (const [key, element] of metrics) element.textContent = data[key];
  }

  function update() {
    worker.invalidate();
    clearTimeout(timer);
    for (const element of metrics.values()) element.textContent = input.value ? '—' : '0';
    timer = setTimeout(() => worker.send({ text: input.value }), input.value.length > 10000 ? 120 : 0);
  }

  const worker = site.worker('word-count', {
    ready: update,
    result(data) {
      show(data);
      mode.textContent = data.estimated
        ? '估算模式：按码点计字符，汉字逐字计词，其他词按连续字母或数字估算。'
        : '字符按字素计算，段落以空行分隔。';
    },
    failed() {
      mode.textContent = '统计组件暂不可用，请刷新页面。';
    },
  });

  input.addEventListener('input', update);
  window.addEventListener('pagehide', () => clearTimeout(timer));
  worker.start();
})();
