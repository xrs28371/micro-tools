'use strict';

// Keep parser diagnostics about document contents inside this worker.
console.log = console.warn = () => {};

try {
  importScripts('../../vendor/pdf-lib-1.17.1/pdf-lib.min.js');
  prepare();
} catch {
  self.postMessage({ type: 'unavailable' });
}

function prepare() {
  const { PDFDocument, EncryptedPDFError } = PDFLib;

  async function open(file, position) {
    let bytes;
    try {
      bytes = await file.arrayBuffer();
    } catch {
      throw { publicMessage: '无法读取第 ' + position + ' 份文件。请重新选择，或减少同批文件。' };
    }
    try {
      return await PDFDocument.load(bytes, { updateMetadata: false, throwOnInvalidObject: true });
    } catch (error) {
      // The fixed UMD build can expose this subclass as a plain Error.
      const encrypted = error instanceof EncryptedPDFError ||
        error.message?.startsWith("Input document to `PDFDocument.load` is encrypted.");
      throw {
        publicMessage: encrypted
          ? '第 ' + position + ' 份 PDF 已加密。请选择未加密的原件。'
          : '无法解析第 ' + position + ' 份 PDF。文件可能损坏或内存不足，请检查原件或减少同批文件。',
      };
    }
  }

  self.onmessage = async ({ data: { id, operation, files, indices } }) => {
    const progress = (current) => self.postMessage({ id, type: 'progress', current, total: files.length });
    try {
      if (operation === 'inspect') {
        progress(1);
        const source = await open(files[0], 1);
        self.postMessage({ id, type: 'count', count: source.getPageCount() });
        return;
      }
      const target = await PDFDocument.create();
      for (const [i, file] of files.entries()) {
        progress(i + 1);
        const source = await open(file, i + 1);
        const selected = operation === 'split' ? indices : source.getPageIndices();
        if (!selected.length || selected.some((index) => index < 0 || index >= source.getPageCount())) {
          throw { publicMessage: '文件没有可复制的页面，或页码超出范围。请检查原件和页码。' };
        }
        const pages = await target.copyPages(source, selected);
        for (const page of pages) target.addPage(page);
      }
      const bytes = await target.save();
      self.postMessage({ id, type: 'output', bytes, count: target.getPageCount() }, [bytes.buffer]);
    } catch (error) {
      self.postMessage({ id, type: 'error', message: error.publicMessage ??
        '无法完成处理。请确认原件可打开，或减少同批文件或页数后重试。' });
    }
  };
  self.postMessage({ type: 'ready' });
}
