'use strict';

(() => {
  const input = $('input');
  const preview = $('preview');
  const format = $('format');
  const download = $('download');
  let matrix;
  let canvas;

  function draw() {
    site.release();
    matrix = canvas = undefined;
    preview.replaceChildren();
    preview.hidden = true;
    download.disabled = true;
    if (!input.value) {
      site.status('输入文字或网址后显示二维码。');
      return;
    }
    if (input.value.length > 2331 || new TextEncoder().encode(input.value).length > 2331) {
      site.status('内容超过二维码容量，请缩短后重试。', 'error');
      return;
    }
    try {
      const code = qrcode(0, 'M');
      code.addData(input.value, 'Byte');
      code.make();
      const count = code.getModuleCount();
      matrix = Array.from({ length: count }, (_, row) =>
        Array.from({ length: count }, (_, col) => code.isDark(row, col)));
      const step = Math.max(1, Math.floor(640 / (count + 8)));
      canvas = document.createElement('canvas');
      canvas.width = canvas.height = (count + 8) * step;
      canvas.setAttribute('role', 'img');
      canvas.setAttribute('aria-label', '二维码预览');
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#000';
      matrix.forEach((row, y) => row.forEach((dark, x) => {
        if (dark) ctx.fillRect((x + 4) * step, (y + 4) * step, step, step);
      }));
      preview.append(canvas);
      preview.hidden = false;
      download.disabled = false;
      site.status('二维码已生成，可选择格式下载。', 'success');
    } catch {
      site.status('无法生成二维码，请缩短内容后重试。', 'error');
    }
  }

  function svg() {
    const size = matrix.length + 8;
    const path = matrix.flatMap((row, y) => row.map((dark, x) =>
      dark ? 'M' + (x + 4) + ' ' + (y + 4) + 'h1v1h-1z' : '')).join('');
    return new Blob([
      '<svg xmlns="http://www.w3.org/2000/svg" width="' + size + '" height="' + size +
      '" viewBox="0 0 ' + size + ' ' + size + '" shape-rendering="crispEdges">' +
      '<path fill="#fff" d="M0 0H' + size + 'V' + size + 'H0z"/><path d="' + path + '"/></svg>',
    ], { type: 'image/svg+xml' });
  }

  download.addEventListener('click', () => {
    if (!canvas) return;
    if (format.value === 'svg') {
      site.download(svg(), 'qrcode.svg');
      return;
    }
    const current = canvas;
    current.toBlob((blob) => {
      if (current !== canvas || format.value !== 'png') return;
      if (blob) site.download(blob, 'qrcode.png');
      else site.status('无法生成 PNG，请重试或改用 SVG。', 'error');
    }, 'image/png');
  });
  input.addEventListener('input', draw);
  format.addEventListener('change', site.release);
  try {
    qrcode.stringToBytes = qrcode.stringToBytesFuncs['UTF-8'];
    if (!qrcode.stringToBytes) throw new Error();
    $('controls').disabled = false;
    draw();
  } catch {
    site.status('二维码组件未就绪，请刷新页面。', 'error');
  }
})();
