const form = document.querySelector('form');
const submit = form.querySelector('button');
if (form.dataset.action) {
  // Fragments never reach the edge request URL. Consume once and post in the form body.
  const input = form.querySelector('input');
  const label = submit.textContent;
  let sequence = 0;
  let entry;
  let proof;
  function clear() {
    entry = undefined;
    proof = undefined;
    submit.textContent = 'Reopen the original email link';
    input.value = '';
    submit.disabled = true;
  }
  function refresh() {
    clear();
    const token = location.hash.slice(1);
    // The marker only distinguishes history entries within this document.
    entry = ++sequence;
    history.replaceState({ entry }, '', location.pathname + location.search);
    if (/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(token)) {
      proof = token;
      input.value = token;
      submit.textContent = label;
      submit.disabled = false;
    }
  }
  refresh();
  window.addEventListener('hashchange', refresh);
  window.addEventListener('popstate', clear);
  window.addEventListener('pagehide', clear);
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) clear();
  });
  form.addEventListener('submit', (event) => {
    if (location.hash || !proof || input.value !== proof || history.state?.entry !== entry) {
      event.preventDefault();
      clear();
    }
  });
} else {
  const feedback = form.querySelector('[role="status"]');
  window.readyToSubscribe = () => {
    submit.disabled = false;
    feedback.textContent = 'Verification complete.';
  };
  window.resetChallenge = () => {
    submit.disabled = true;
    feedback.textContent = 'Verification expired or failed. Restart verification to retry.';
  };
}
