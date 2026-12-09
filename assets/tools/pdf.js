'use strict';

(() => {
  const controls = $('controls');
  const mode = $('mode');
  const fileInput = $('file');
  const list = $('files');
  const pageCount = $('page-count');
  const range = $('range');
  const run = $('run');
  const cancel = $('cancel');
  const download = $('download');
  const result = $('pdf-result');
  const formatNumber = new Intl.NumberFormat('zh-CN');
  let files = [];
  let count;
  let output;
  let busy = false;
  let inspected = false;
  let cancelled = false;

  function refreshButtons() {
    const split = mode.value === 'split';
    run.textContent = split ? '提取页面' : '合并 PDF';
    run.disabled = busy || (split ? !count : files.length < 2);
    cancel.disabled = !busy;
    download.disabled = !output;
    run.classList.toggle('primary', !output);
    mode.disabled = fileInput.disabled = range.disabled = busy;
    $('reset').disabled = busy || !files.length;
    list.querySelectorAll('button').forEach((button) => { button.disabled = busy; });
  }

  function discard() {
    worker.invalidate();
    site.release();
    output = undefined;
    result.textContent = '等待处理';
  }

  function chooseStatus() {
    if (mode.value === 'merge') {
      site.status(files.length >= 2 ? '可调整顺序，然后合并。' : '请选择至少两份 PDF。');
    } else if (count) {
      site.status('请填写要提取的页码。');
    } else {
      site.status('请选择一份 PDF。');
    }
  }

  function listButton(label, index, action) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.setAttribute('aria-label', '第 ' + (index + 1) + ' 份文件：' + label);
    button.addEventListener('click', action);
    return button;
  }

  function renderFiles() {
    list.replaceChildren();
    files.forEach((file, index) => {
      const li = document.createElement('li');
      const title = document.createElement('span');
      title.textContent = file.name + ' · ' + formatNumber.format(file.size) + ' B';
      title.className = 'mono';
      li.append(title);
      const actions = document.createElement('div');
      actions.className = 'actions';
      for (const [label, offset] of [['上移', -1], ['下移', 1]]) {
        const target = index + offset;
        if (target < 0 || target >= files.length) continue;
        actions.append(listButton(label, index, () => {
          [files[index], files[target]] = [files[target], files[index]];
          discard();
          renderFiles();
          list.children[target].querySelector('button')?.focus();
          chooseStatus();
        }));
      }
      actions.append(listButton('移除', index, () => {
        files.splice(index, 1);
        if (mode.value === 'split') setFiles([]);
        else {
          discard();
          renderFiles();
          chooseStatus();
        }
        (list.children[Math.min(index, files.length - 1)]?.querySelector('button') ?? fileInput).focus();
      }));
      li.append(actions);
      list.append(li);
    });
    refreshButtons();
  }

  function setFiles(selected) {
    discard();
    files = selected;
    count = undefined;
    inspected = false;
    pageCount.hidden = true;
    $('range-field').hidden = true;
    range.value = '';
    renderFiles();
    chooseStatus();
    if (mode.value === 'split' && files.length === 1) {
      busy = worker.send({ operation: 'inspect', files });
      refreshButtons();
    }
  }

  function indices() {
    const seen = new Set();
    for (const item of range.value.split(',')) {
      const match = /^\s*(\d+)\s*(?:-\s*(\d+)\s*)?$/.exec(item);
      if (!match) throw new Error('请使用 1,3-5 这样的页码格式。');
      const first = Number(match[1]);
      const last = Number(match[2] ?? match[1]);
      if (!first || !last || first > count || last > count) throw new Error('页码必须在 1 至 ' + count + ' 之间。');
      if (last < first) throw new Error('范围起始页必须小于或等于结束页。');
      for (let page = first; page <= last; page++) {
        if (seen.has(page - 1)) throw new Error('页码有重复，请删除重叠或重复的范围。');
        seen.add(page - 1);
      }
    }
    return Array.from(seen);
  }

  const worker = site.worker('pdf', {
    ready() {
      controls.disabled = false;
      busy = false;
      refreshButtons();
      if (cancelled) {
        cancelled = false;
        site.status('处理已取消。可重试或更换文件。');
      } else {
        chooseStatus();
      }
    },
    result(data) {
      if (data.type === 'progress') {
        site.status('正在读取第 ' + data.current + ' / ' + data.total + ' 份 PDF…', 'loading');
        return;
      }
      busy = false;
      if (data.type === 'count') {
        count = data.count;
        inspected = true;
        pageCount.textContent = '共 ' + count + ' 页';
        pageCount.hidden = false;
        $('range-field').hidden = !count;
        if (count) chooseStatus();
        else site.status('此 PDF 没有可提取的页面，请选择另一份。', 'error');
      } else if (data.type === 'output') {
        output = new Blob([data.bytes], { type: 'application/pdf' });
        result.textContent = data.count + ' 页 · ' + formatNumber.format(output.size) + ' B';
        site.status('PDF 已生成，可以下载。', 'success');
      } else {
        site.status(data.message, 'error');
      }
      refreshButtons();
    },
    failed() {
      discard();
      controls.disabled = true;
      busy = false;
      refreshButtons();
      site.status('PDF 组件暂不可用，请刷新页面。', 'error');
    },
  });

  site.files(fileInput, $('drop'), (selected) => {
    if (mode.value === 'split' && selected.length > 1) {
      setFiles([]);
      site.status('拆分一次只处理一份 PDF，请重新选择。', 'error');
    } else if (selected.length) {
      setFiles(selected);
    }
  });
  mode.addEventListener('change', () => {
    fileInput.multiple = mode.value === 'merge';
    setFiles([]);
  });
  range.addEventListener('input', () => {
    discard();
    chooseStatus();
    refreshButtons();
  });
  run.addEventListener('click', () => {
    discard();
    let selected;
    try {
      if (mode.value === 'split') selected = indices();
    } catch (error) {
      site.status(error.message, 'error');
      refreshButtons();
      return;
    }
    busy = worker.send({ operation: mode.value, files, indices: selected });
    refreshButtons();
    if (busy) site.status('正在准备处理 PDF…', 'loading');
  });
  cancel.addEventListener('click', () => {
    discard();
    if (mode.value === 'split' && !inspected) setFiles([]);
    busy = false;
    cancelled = true;
    controls.disabled = true;
    site.status('正在停止处理…', 'loading');
    worker.start();
  });
  $('reset').addEventListener('click', () => setFiles([]));
  download.addEventListener('click', () => {
    if (output) site.download(output, mode.value === 'merge' ? 'merged.pdf' : 'extracted.pdf');
  });
  worker.start();
})();
