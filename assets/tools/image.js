'use strict';

(() => {
  const format = $('format');
  const edge = $('edge');
  const quality = $('quality');
  const preview = $('comparison');
  const before = $('before');
  const after = $('after');
  const divider = $('divider');
  const download = $('download');
  const result = $('image-result');
  const number = new Intl.NumberFormat('zh-CN');
  const types = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
  let file;
  let source;
  let originalURL;
  let output;
  let outputURL;
  let selection = 0;
  let revision = 0;
  let encoding = false;

  function clearOutput() {
    revision++;
    site.release();
    output = undefined;
    if (outputURL) URL.revokeObjectURL(outputURL);
    outputURL = undefined;
    after.removeAttribute('src');
    preview.hidden = true;
    download.disabled = true;
    result.textContent = '等待生成图片';
  }

  function clearSource() {
    selection++;
    clearOutput();
    source?.close?.();
    source = undefined;
    file = undefined;
    before.removeAttribute('src');
    if (originalURL) URL.revokeObjectURL(originalURL);
    originalURL = undefined;
    $('reset').disabled = true;
    result.textContent = '等待选择图片';
  }

  function setDivider() {
    after.style.clipPath = 'inset(0 ' + (100 - Number(divider.value)) + '% 0 0)';
  }

  async function isSupported(file) {
    const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
    const matches = (signature, offset = 0) => signature.every((byte, i) => bytes[offset + i] === byte);
    return matches([255, 216, 255]) ||
      matches([137, 80, 78, 71, 13, 10, 26, 10]) ||
      (matches([82, 73, 70, 70]) && matches([87, 69, 66, 80], 8));
  }

  async function decode(file, url) {
    if (typeof createImageBitmap === 'function') {
      try {
        return await createImageBitmap(file);
      } catch {
        // Some browsers decode more formats through their image element.
      }
    }
    const image = new Image();
    await new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = reject;
      image.src = url;
    });
    return image;
  }

  async function pick(selected) {
    clearSource();
    if (!selected.length) {
      site.status('请选择一张图片。');
      return;
    }
    if (selected.length !== 1) {
      site.status('一次处理一张图片，请重新选择。', 'error');
      return;
    }
    const current = selection;
    let url;
    site.status('正在读取图片…', 'loading');
    $('reset').disabled = false;
    try {
      const chosen = selected[0];
      if (!await isSupported(chosen)) throw new Error();
      if (current !== selection) return;
      url = URL.createObjectURL(chosen);
      originalURL = url;
      const decoded = await decode(chosen, url);
      if (current !== selection) {
        decoded.close?.();
        return;
      }
      source = decoded;
      file = chosen;
      before.src = url;
      update();
    } catch {
      if (current !== selection) return;
      clearSource();
      site.status('无法解码图片。请选择有效的 JPEG、PNG 或 WebP，或使用像素更少的原图。', 'error');
    }
  }

  function settings() {
    $('quality-field').hidden = format.value === 'image/png';
    $('quality-value').value = quality.value + '%';
  }

  function update() {
    settings();
    clearOutput();
    if (!source) return;
    site.status('正在生成图片…', 'loading');
    if (!encoding) render();
  }

  async function render() {
    const current = revision;
    const inputWidth = source.width;
    const inputHeight = source.height;
    const scaleTo = Number(edge.value);
    if (!Number.isSafeInteger(scaleTo) || scaleTo < 1) {
      site.status('最长边必须是大于 0 的整数。', 'error');
      return;
    }
    const scale = Math.min(1, scaleTo / Math.max(inputWidth, inputHeight));
    const width = Math.max(1, Math.round(inputWidth * scale));
    const height = Math.max(1, Math.round(inputHeight * scale));
    const type = format.value;
    const canvas = document.createElement('canvas');
    encoding = true;
    try {
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext('2d');
      if (!context) throw new Error();
      if (type === 'image/jpeg') {
        context.fillStyle = '#fff';
        context.fillRect(0, 0, width, height);
      }
      context.drawImage(source, 0, 0, width, height);
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, type, Number(quality.value) / 100));
      if (revision !== current) return;
      if (!blob || !blob.size) throw new Error();
      if (blob.type !== type) {
        site.status('当前浏览器不支持该输出格式，请选择其他格式。', 'error');
        return;
      }
      outputURL = URL.createObjectURL(blob);
      after.src = outputURL;
      output = blob;
      const difference = blob.size - file.size;
      const signed = (difference > 0 ? '+' : '') + number.format(difference);
      result.textContent = inputWidth + ' × ' + inputHeight + ' → ' + width + ' × ' + height +
        ' px · ' + number.format(file.size) + ' → ' + number.format(blob.size) + ' B（' + signed + ' B）';
      $('compare').style.aspectRatio = width + ' / ' + height;
      setDivider();
      preview.hidden = false;
      download.disabled = false;
      site.status(difference > 0 ? '输出更大，可以保留原图或继续调整。' : '图片已生成，可以下载。',
        difference > 0 ? 'warning' : 'success');
    } catch {
      if (revision === current) site.status('无法输出图片。请缩小最长边或更换格式后重试。', 'error');
    } finally {
      canvas.width = canvas.height = 0;
      encoding = false;
      if (revision !== current && source && !output) render();
    }
  }

  site.files($('file'), $('drop'), pick);
  for (const setting of [format, edge, quality]) setting.addEventListener('input', update);
  divider.addEventListener('input', setDivider);
  $('reset').addEventListener('click', () => {
    clearSource();
    site.status('请选择一张图片。');
  });
  download.addEventListener('click', () => {
    if (output) site.download(output, 'converted.' + types[output.type]);
  });
  window.addEventListener('pagehide', clearSource);
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) site.status('请选择一张图片。');
  });
  clearSource();
  settings();
  $('controls').disabled = false;
  site.status('请选择一张图片。');
})();
