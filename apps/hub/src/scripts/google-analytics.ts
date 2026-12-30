// The container already configures GA4. A second config or page_view would double count.
const preference = 'hub.google-analytics.v1';
const container = 'https://www.googletagmanager.com/gtm.js?id=GTM-KMX8H9GK';
const measurement = 'G-CT1Q29QSHG';
const ga = window as Window & {
  dataLayer?: IArguments[];
  gtag?: (...args: unknown[]) => void;
  'ga-disable-G-CT1Q29QSHG'?: boolean;
};

function optedIn() {
  try {
    return localStorage.getItem(preference) === 'allow';
  } catch {
    return false;
  }
}

function privacySignal() {
  const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
  return nav.globalPrivacyControl === true || nav.doNotTrack === '1';
}

function start(canonical: string) {
  ga.dataLayer = [];
  ga.gtag = function () {
    // The Google tag distinguishes an Arguments command from a plain array.
    // eslint-disable-next-line prefer-rest-params
    ga.dataLayer?.push(arguments);
  };
  ga.gtag('consent', 'default', {
    analytics_storage: 'granted',
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied',
  });
  ga.gtag('set', {
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
    page_location: canonical,
    page_referrer: '',
  });
  ga.gtag('js', new Date());
  const script = document.createElement('script');
  script.async = true;
  script.referrerPolicy = 'no-referrer';
  script.src = container;
  document.head.appendChild(script);
}

function withdraw() {
  ga[`ga-disable-${measurement}`] = true;
  for (const name of ['_ga', '_ga_CT1Q29QSHG']) {
    for (const domain of ['', '; Domain=the40thieves.dev']) {
      document.cookie = `${name}=; Max-Age=0; Path=/; Secure; SameSite=Lax${domain}`;
    }
  }
}

function setup() {
  const open = document.querySelector<HTMLButtonElement>('#analytics-open');
  const dialog = document.querySelector<HTMLDialogElement>('#analytics-settings');
  const close = document.querySelector<HTMLButtonElement>('#analytics-close');
  const choice = document.querySelector<HTMLButtonElement>('#analytics-choice');
  const status = document.querySelector('#analytics-status');
  if (!open || !dialog || !close || !choice || !status) return;
  if (location.origin !== 'https://the40thieves.dev' || location.pathname === '/404/') return;
  // A missing page can contain private text in its URL. Only measure a known
  // path, accepting a missing trailing slash but never forwarding the query.
  const canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]')?.href;
  const path = location.origin + location.pathname;
  if (!canonical || (canonical !== path && canonical !== path + '/')) return;

  let canWithdraw = false;
  const refresh = () => {
    canWithdraw = optedIn();
    choice.textContent = canWithdraw ? 'Turn off Google Analytics' : 'Allow Google Analytics';
    choice.disabled = privacySignal() && !canWithdraw;
    status.textContent = privacySignal()
      ? 'Off because of your browser privacy settings.'
      : canWithdraw
        ? 'Allowed on this browser.'
        : 'Off on this browser.';
  };
  open.hidden = false;
  close.addEventListener('click', () => {
    dialog.close();
  });
  open.addEventListener('click', () => {
    refresh();
    dialog.showModal();
    // Reopening a short dialog should start at the explanation, even after scrolling to Close.
    dialog.scrollTop = 0;
  });
  let loaded = false;
  const sync = () => {
    refresh();
    if (!optedIn() || privacySignal()) {
      if (loaded) {
        withdraw();
        location.reload();
      }
    } else if (!loaded) {
      loaded = true;
      start(canonical);
    }
  };
  choice.addEventListener('click', () => {
    try {
      // Act on the displayed choice even if storage changed in another tab.
      if (canWithdraw) {
        localStorage.removeItem(preference);
        if (!loaded) withdraw();
      } else if (!privacySignal()) {
        localStorage.setItem(preference, 'allow');
      }
    } catch {
      if (canWithdraw) withdraw();
      status.textContent = 'Unable to save this choice. Check your browser storage settings.';
      return;
    }
    sync();
  });
  window.addEventListener('storage', (event) => {
    if (event.key === preference || event.key === null) sync();
  });
  window.addEventListener('pageshow', sync);
  sync();
}

setup();
