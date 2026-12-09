'use strict';

const tokenPattern = /"(?:[^"\\\u0000-\u001f]|\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4}))*"|(?:-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?)|true|false|null|[{}\[\]:,]/y;
const whitespace = /[ \t\r\n]*/y;

function nextToken(text, offset) {
  whitespace.lastIndex = offset;
  whitespace.exec(text);
  tokenPattern.lastIndex = whitespace.lastIndex;
  const start = tokenPattern.lastIndex;
  const match = tokenPattern.exec(text);
  return { start, end: match ? tokenPattern.lastIndex : start, value: match?.[0] };
}

function invalidString(text, start) {
  for (let i = start + 1; i < text.length; i++) {
    const char = text[i];
    if (char === '"') break;
    if (char.charCodeAt(0) < 32) return { offset: i, reason: '字符串中有未转义的控制字符' };
    if (char !== '\\') continue;
    i++;
    if (i === text.length) break;
    if (text[i] === 'u') {
      for (let end = i + 4; i < end;) {
        i++;
        if (!/[0-9a-f]/i.test(text[i] ?? '')) return { offset: i, reason: 'Unicode 转义需要四位十六进制数字' };
      }
    } else if (!'"\\/bfnrt'.includes(text[i])) {
      return { offset: i, reason: '无效的转义字符' };
    }
  }
  return { offset: text.length, reason: '字符串未闭合' };
}

function locate(text) {
  const stack = [{ type: 'root', state: 'value' }];
  let offset = 0;
  while (stack.length) {
    const frame = stack.at(-1);
    const { start, end, value } = nextToken(text, offset);
    offset = end;
    if (start === text.length) {
      return { offset: start, reason: '输入意外结束' };
    }
    if (!value) {
      if (text[start] === '"') return invalidString(text, start);
      return { offset: start, reason: '此处的字符或值不符合 JSON 语法' };
    }

    const close = frame.type === 'object' ? '}' : ']';
    if (value === close && frame.type !== 'root') {
      if (['first-key', 'first-value', 'after'].includes(frame.state)) {
        stack.pop();
        continue;
      }
      if (frame.state === 'key' || frame.state === 'next-value') {
        return { offset: start, reason: '末尾多了逗号' };
      }
    }

    switch (frame.state) {
      case 'first-key':
      case 'key':
        if (value.startsWith('"')) {
          frame.state = 'colon';
          continue;
        }
        return { offset: start, reason: '对象键必须用双引号括起' };
      case 'colon':
        if (value === ':') {
          frame.state = 'value';
          continue;
        }
        return { offset: start, reason: '对象键后缺少冒号' };
      case 'after':
        if (frame.type !== 'root' && value === ',') {
          frame.state = frame.type === 'object' ? 'key' : 'next-value';
          continue;
        }
        return { offset: start, reason: frame.type === 'root' ? '根值后有多余内容' : '值后需要逗号或闭合符号' };
      default:
        if (/^[,\]}:]$/.test(value)) return { offset: start, reason: '此处需要一个值' };
        frame.state = 'after';
        if (value === '{') stack.push({ type: 'object', state: 'first-key' });
        if (value === '[') stack.push({ type: 'array', state: 'first-value' });
    }
  }
  return { offset, reason: '此处不符合 JSON 语法' };
}

function errorMessage(text, exception) {
  const location = locate(text);
  const native = / at position (\d+)(?: \(line \d+ column \d+\))?$/.exec(exception.message);
  const offset = native && location.reason !== '末尾多了逗号' ? Number(native[1]) : location.offset;
  const lines = text.slice(0, offset).split(/\r\n|\n|\r/);
  return '第 ' + lines.length + ' 行，第 ' + (lines.at(-1).length + 1) + ' 列：' + location.reason + '。请修正原文。';
}

function format(text, width) {
  const parts = [];
  let offset = 0;
  let previous = '';
  let depth = 0;
  const indent = () => '\n' + ' '.repeat(depth * width);
  while (offset < text.length) {
    const { value, end } = nextToken(text, offset);
    if (!value) break;
    offset = end;
    if (width) {
      if (value === '}' || value === ']') {
        depth--;
        if (previous !== '{' && previous !== '[') parts.push(indent());
      } else if (previous === '{' || previous === '[' || previous === ',') {
        parts.push(indent());
      } else if (previous === ':') {
        parts.push(' ');
      }
      if (value === '{' || value === '[') depth++;
    }
    parts.push(value);
    previous = value;
  }
  return parts.join('');
}

self.onmessage = ({ data: { id, input, width } }) => {
  const text = input.replace(/^\uFEFF/, '');
  if (!text.trim()) {
    self.postMessage({ id, empty: true });
    return;
  }
  try {
    JSON.parse(text);
  } catch (error) {
    self.postMessage({ id, error: errorMessage(text, error) });
    return;
  }
  try {
    self.postMessage({ id, output: format(text, width) });
  } catch {
    self.postMessage({ id, error: '无法排版。请减少输入量或尝试压紧。' });
  }
};
self.postMessage({ type: 'ready' });
