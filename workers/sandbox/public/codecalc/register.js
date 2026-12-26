import { HUB, fromHub, validMessage, reportRejection } from '../contract/v1.js';

import { describeDevice } from '../capabilities.js';
describeDevice();
const root = document.documentElement;
if (parent !== window) {
  root.dataset.embedded = '';
  window.addEventListener('message', (event) => {
    if (event.origin !== HUB || !validMessage(event, parent, fromHub)) {
      reportRejection();
      return;
    }
    root.dataset.theme = event.data === 'v1:light' ? 'light' : 'dark';
  });
}

const decimal = /** @type {HTMLInputElement} */ (document.querySelector('#decimal'));
const hex = /** @type {HTMLOutputElement} */ (document.querySelector('#hex'));
const signed = /** @type {HTMLOutputElement} */ (document.querySelector('#signed'));
const error = /** @type {HTMLElement} */ (document.querySelector('#error'));
const bits = /** @type {HTMLElement} */ (document.querySelector('#bits'));
let value = 40;

const buttons = Array.from({ length: 16 }, (_, index) => {
  const bit = 15 - index;
  const button = document.createElement('button');
  button.type = 'button';
  button.dataset.bit = String(bit);
  button.setAttribute('aria-label', 'Bit ' + String(bit) + ', value ' + String(2 ** bit));
  button.addEventListener('click', () => set(value ^ (1 << bit)));
  bits.append(button);
  return button;
});

/** @param {number} next */
function set(next) {
  decimal.valueAsNumber = next;
  render();
}

function render() {
  const valid = decimal.validity.valid;
  decimal.setAttribute('aria-invalid', String(!valid));
  error.hidden = valid;
  if (valid) value = decimal.valueAsNumber;
  hex.value = valid ? '0x' + value.toString(16).padStart(4, '0').toUpperCase() : '—';
  signed.value = valid ? String(value >= 32768 ? value - 65536 : value) : '—';
  buttons.forEach((button, i) => {
    const on = (value & (1 << (15 - i))) !== 0;
    button.disabled = !valid;
    button.setAttribute('aria-pressed', String(valid && on));
    button.textContent = valid ? (on ? '1' : '0') : '–';
  });
  const invert = /** @type {HTMLButtonElement} */ (document.querySelector('#invert'));
  invert.disabled = !valid;
}
decimal.addEventListener('input', render);
document.querySelector('#reset')?.addEventListener('click', () => set(40));
document.querySelector('#invert')?.addEventListener('click', () => set(value ^ 65535));
render();
