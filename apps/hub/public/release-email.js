const form = document.querySelector('form');
const submit = form.querySelector('button');
if (form.dataset.action) {
  // Fragments never reach the edge request URL. Consume once and post in the form body.
  const input = form.querySelector('input');
  const label = submit.textContent;
  function refresh() {
    input.value = '';
    submit.disabled = true;
    const token = location.hash.slice(1);
    history.replaceState(null, '', location.pathname + location.search);
    if (/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(token)) {
      input.value = token;
      submit.textContent = label;
      submit.disabled = false;
    } else {
      submit.textContent = 'Reopen the original email link';
    }
  }
  refresh();
  window.addEventListener('hashchange', refresh);
  form.addEventListener('submit', (event) => {
    if (location.hash || !input.value) event.preventDefault();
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
