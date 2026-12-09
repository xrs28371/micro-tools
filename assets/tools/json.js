'use strict';

(() => {
  const input = $('input');
  const output = $('output');
  const cancel = $('cancel');
  const copy = $('copy');
  const download = $('download');
  const indent = $('indent');
  let timer;
  let version = 0;

  function invalidate() {
    version++;
    worker.invalidate();
    clearTimeout(timer);
    site.release();
    output.value = '';
    copy.disabled = download.disabled = cancel.disabled = true;
  }

  function update() {
    invalidate();
    if (!input.value.trim()) {
      site.status('输入或导入 JSON 后检查语法。');
      return;
    }
    cancel.disabled = false;
    site.status('正在检查 JSON…', 'loading');
    timer = setTimeout(() => worker.send({ input: input.value, width: Number(indent.value) }),
      input.value.length > 10000 ? 100 : 0);
  }

  let cancelled = false;
  const worker = site.worker('json', {
    ready() {
      $('controls').disabled = false;
      if (cancelled) {
        cancelled = false;
        site.status('处理已取消。可编辑输入或更改排版方式后重试。');
      } else {
        update();
      }
    },
    result(data) {
      cancel.disabled = true;
      if (data.error) {
        site.status(data.error, 'error');
      } else if (data.empty) {
        site.status('输入或导入 JSON 后检查语法。');
      } else {
        output.value = data.output;
        copy.disabled = download.disabled = false;
        site.status('JSON 语法有效，结果已更新。', 'success');
      }
    },
    failed() {
      invalidate();
      $('controls').disabled = true;
      site.status('校验组件暂不可用，请刷新页面。', 'error');
    },
  });

  input.addEventListener('input', update);
  indent.addEventListener('change', update);
  $('reset').addEventListener('click', () => {
    input.value = '';
    update();
  });
  cancel.addEventListener('click', () => {
    invalidate();
    cancelled = true;
    $('controls').disabled = true;
    site.status('正在停止处理…', 'loading');
    worker.start();
  });
  site.files($('file'), null, async ([file]) => {
    if (!file) return;
    invalidate();
    const current = version;
    site.status('正在读取 JSON 文件…', 'loading');
    try {
      const text = await file.text();
      if (current !== version) return;
      input.value = text;
      update();
    } catch {
      if (current === version) site.status('无法读取文件，请重新选择 UTF-8 JSON 文件。', 'error');
    }
  });
  copy.addEventListener('click', () => site.copy(output.value));
  download.addEventListener('click', () =>
    site.download(new Blob([output.value], { type: 'application/json' }), 'formatted.json'));
  worker.start();
})();
