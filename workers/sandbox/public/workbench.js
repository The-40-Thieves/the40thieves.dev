import { HUB, validMessage, fromHub } from './contract/v1.js';
import { describeDevice } from './capabilities.js';
describeDevice();
const root = document.documentElement;
root.dataset.theme = matchMedia('(prefers-color-scheme:light)').matches ? 'light' : 'dark';
if (window !== parent) {
  window.addEventListener('message', (e) => {
    if (e.origin === HUB && validMessage(e, parent, fromHub))
      root.dataset.theme = e.data === 'v1:light' ? 'light' : 'dark';
  });
  parent.postMessage('v1:ready', HUB);
}
