'use strict';

(() => {
  const input = $('input');
  const remember = $('remember');
  const copy = $('copy');
  const download = $('download');
  const draftStatus = $('draft-status');
  const fields = new Map([
    ['chars', '字符'], ['nonspace', '非空白字符'], ['han', '汉字'],
    ['words', '词'], ['paragraphs', '非空段落'],
  ]);
  const draftKey = 'micro-tools:word-count:draft';
  let taskTimer;
  let saveTimer;
  let reading = 0;
  let summary;

  function saveDraft() {
    clearTimeout(saveTimer);
    if (!remember.checked) return;
    try {
      if (input.value) localStorage.setItem(draftKey, input.value);
      else localStorage.removeItem(draftKey);
      draftStatus.textContent = input.value ? '草稿已保存在此浏览器。' : '此浏览器没有保存草稿内容。';
    } catch {
      draftStatus.textContent = '草稿未保存，浏览器可能禁用了存储或空间不足。';
    }
  }

  function removeDraft() {
    clearTimeout(saveTimer);
    try {
      localStorage.removeItem(draftKey);
      draftStatus.textContent = '草稿内容已清除。';
    } catch {
      draftStatus.textContent = '无法清除草稿，请检查浏览器的站点存储设置。';
    }
  }

  function invalidate() {
    worker.invalidate();
    clearTimeout(taskTimer);
    site.release();
    summary = undefined;
    copy.disabled = download.disabled = true;
    for (const id of fields.keys()) $(id).textContent = input.value ? '—' : '0';
  }

  function update() {
    reading++;
    invalidate();
    if (input.value) site.status('正在统计…', 'loading');
    else site.status('输入或导入文本后更新统计。');
    taskTimer = setTimeout(() => worker.send({ text: input.value }), input.value.length > 10000 ? 120 : 0);
  }

  const worker = site.worker('word-count', {
    ready() {
      $('controls').disabled = false;
      update();
    },
    result(data) {
      summary = Array.from(fields, ([id, name]) => {
        $(id).textContent = data[id];
        return name + '：' + data[id];
      }).join('\n');
      $('count-mode').textContent = data.estimated
        ? '估算模式：按码点计字符，汉字逐字计词，其他词按连续字母或数字估算。'
        : '字符按字素计算，段落以空行分隔。';
      if (data.estimated) summary += '\n估算模式';
      copy.disabled = download.disabled = false;
      site.status(input.value ? '统计已更新。' : '输入或导入文本后更新统计。', input.value ? 'success' : 'idle');
    },
    failed() {
      invalidate();
      $('controls').disabled = true;
      site.status('统计组件暂不可用，请刷新页面。', 'error');
    },
  });

  function changed() {
    update();
    clearTimeout(saveTimer);
    if (remember.checked) saveTimer = setTimeout(saveDraft, 350);
  }

  try {
    const saved = localStorage.getItem(draftKey);
    if (saved !== null) {
      remember.checked = true;
      input.value = saved;
      draftStatus.textContent = saved ? '已恢复此浏览器的草稿。' : '草稿记忆已开启。';
    }
  } catch {
    draftStatus.textContent = '此浏览器的草稿存储不可用。';
  }

  input.addEventListener('input', changed);
  remember.addEventListener('change', () => {
    if (remember.checked) saveDraft();
    else removeDraft();
  });
  $('reset').addEventListener('click', () => {
    input.value = '';
    update();
    removeDraft();
  });
  site.files($('file'), null, async ([file]) => {
    if (!file) return;
    const version = ++reading;
    invalidate();
    site.status('正在读取文本…', 'loading');
    try {
      const value = await file.text();
      if (version !== reading) return;
      input.value = value;
      changed();
    } catch {
      if (version === reading) site.status('无法读取文本，请重新选择 UTF-8 文本文件。', 'error');
    }
  });
  copy.addEventListener('click', () => summary && site.copy(summary));
  download.addEventListener('click', () => summary &&
    site.download(new Blob([summary + '\n'], { type: 'text/plain;charset=utf-8' }), 'word-count.txt'));
  window.addEventListener('pagehide', () => {
    if (remember.checked) saveDraft();
    reading++;
    clearTimeout(taskTimer);
  });
  worker.start();
})();
