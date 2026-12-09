'use strict';

const graphemes = typeof Intl.Segmenter === 'function'
  ? new Intl.Segmenter('zh', { granularity: 'grapheme' }) : null;
const wordSegments = graphemes ? new Intl.Segmenter('zh', { granularity: 'word' }) : null;

self.onmessage = ({ data: { id, text } }) => {
  let chars = 0;
  let nonspace = 0;
  let words = 0;
  const whitespace = /^\s+$/u;
  if (graphemes) {
    for (const { segment } of graphemes.segment(text)) {
      chars++;
      if (!whitespace.test(segment)) nonspace++;
    }
    for (const { isWordLike } of wordSegments.segment(text)) {
      if (isWordLike) words++;
    }
  } else {
    for (const point of text) {
      chars++;
      if (!whitespace.test(point)) nonspace++;
    }
    for (const _ of text.matchAll(/\p{Script=Han}|(?:(?!\p{Script=Han})[\p{L}\p{N}])+/gu)) words++;
  }
  let han = 0;
  for (const _ of text.matchAll(/\p{Script=Han}/gu)) han++;
  const paragraphs = text.replace(/\r\n?/g, '\n').split(/\n[^\S\n]*\n+/u)
    .filter((part) => part.trim()).length;
  self.postMessage({ id, chars, nonspace, han, words, paragraphs, estimated: !graphemes });
};
self.postMessage({ type: 'ready' });
