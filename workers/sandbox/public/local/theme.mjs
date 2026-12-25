import { HUB, validMessage, fromHub } from '../contract/v1.js';
const root = document.documentElement;
const scheme = matchMedia('(prefers-color-scheme:light)');
root.dataset.theme = scheme.matches ? 'light' : 'dark';
if (parent !== window) {
  addEventListener('message', (e) => {
    if (e.origin === HUB && validMessage(e, parent, fromHub)) root.dataset.theme = e.data.slice(3);
  });
  parent.postMessage('v1:ready', HUB);
}
export const status = document.querySelector('[role=status]');
