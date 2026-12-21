export const CHANNEL = 'alexandria:openrouter:';
export const PARAM = 'openrouter';

/** No extra import or network wait between scrubbing the URL and notifying the initiator. */
export function returnFromSignIn() {
  const params = new URLSearchParams(location.search);
  const state = params.get(PARAM);
  if (state === null) return;
  let message =
    'Could not complete OpenRouter sign-in. Return to the original tab, cancel sign-in and try again.';
  try {
    history.replaceState(history.state, '', location.pathname);
    if (/^[A-Za-z0-9_-]{43}$/.test(state)) {
      const channel = new BroadcastChannel(CHANNEL + state);
      const code = params.has('error') ? null : params.get('code');
      try {
        channel.postMessage(code);
      } finally {
        channel.close();
      }
      if (code)
        message =
          'Return to your original Alexandria tab to check the sign-in result. You can close this tab.';
      window.close();
    }
  } catch {
    // Storage partitioning or browser policy can prevent the two tabs from communicating.
  }
  const notice = document.createElement('p');
  notice.setAttribute('role', 'alert');
  notice.className = 'shell py-4';
  notice.textContent = message;
  const main = document.getElementById('main-content');
  main?.insertBefore(notice, main.firstChild);
}
