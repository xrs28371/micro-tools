'use strict';

try {
  importScripts('../../vendor/zxcvbn-4.4.2/zxcvbn.js');
  if (typeof self.zxcvbn !== 'function') throw new Error();
  self.onmessage = ({ data: { id, value } }) => {
    try {
      self.postMessage({ id, score: self.zxcvbn(value).score });
    } catch {
      self.postMessage({ id, error: true });
    }
  };
  self.postMessage({ type: 'ready' });
} catch {
  self.postMessage({ type: 'unavailable' });
}
