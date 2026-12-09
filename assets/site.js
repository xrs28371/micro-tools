'use strict';

const scriptUrl = document.currentScript.src;
const $ = (id) => document.getElementById(id);

const site = (() => {
  const manual = $('manual-copy');
  let copyVersion = 0;
  const downloads = new Set();

  function status(message, state = 'idle') {
    $('status').textContent = message;
    $('status').dataset.state = state;
  }

  function clearManual() {
    copyVersion++;
    if (!manual) return;
    manual.hidden = true;
    manual.value = '';
  }

  function release() {
    for (const url of downloads) URL.revokeObjectURL(url);
    downloads.clear();
    clearManual();
  }

  function download(blob, filename) {
    const url = URL.createObjectURL(blob);
    downloads.add(url);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => {
      URL.revokeObjectURL(url);
      downloads.delete(url);
    }, 30000);
  }

  async function copy(value) {
    clearManual();
    const version = copyVersion;
    try {
      await navigator.clipboard.writeText(value);
      if (version === copyVersion) status('已复制。', 'success');
    } catch {
      if (version !== copyVersion) return;
      manual.hidden = false;
      manual.value = value;
      manual.focus();
      manual.select();
      status('浏览器未允许直接复制。文本已选中，请使用系统复制功能。', 'warning');
    }
  }

  function files(input, drop, receive) {
    input.addEventListener('change', () => {
      const selected = Array.from(input.files);
      input.value = '';
      receive(selected);
    });
    if (!drop) return;
    drop.addEventListener('dragover', (event) => {
      event.preventDefault();
      if (!input.matches(':disabled')) drop.dataset.active = '';
    });
    drop.addEventListener('dragleave', () => delete drop.dataset.active);
    drop.addEventListener('drop', (event) => {
      event.preventDefault();
      delete drop.dataset.active;
      if (!input.matches(':disabled')) receive(Array.from(event.dataTransfer.files));
    });
  }

  function worker(name, handlers) {
    let instance;
    let sequence = 0;
    let ready = false;

    const invalidate = () => ++sequence;

    function stop() {
      invalidate();
      ready = false;
      instance?.terminate();
      instance = undefined;
    }

    function fail() {
      stop();
      handlers.failed();
    }

    function start() {
      stop();
      try {
        const current = new Worker(new URL('workers/' + name + '.worker.js', scriptUrl));
        instance = current;
        current.onmessage = ({ data }) => {
          if (current !== instance) return;
          if (data.type === 'ready') {
            ready = true;
            handlers.ready();
          } else if (data.type === 'unavailable') {
            fail();
          } else if (data.id === sequence) {
            handlers.result(data);
          }
        };
        current.onerror = (event) => {
          event.preventDefault();
          if (current === instance) fail();
        };
        current.onmessageerror = () => {
          if (current === instance) fail();
        };
      } catch {
        fail();
      }
    }

    function send(payload) {
      if (!ready) return false;
      instance.postMessage({ ...payload, id: invalidate() });
      return true;
    }

    window.addEventListener('pagehide', stop);
    window.addEventListener('pageshow', (event) => {
      if (event.persisted) start();
    });
    return { start, send, invalidate };
  }

  window.addEventListener('pagehide', release);
  return { status, release, download, copy, files, worker };
})();
