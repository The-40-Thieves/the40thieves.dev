import editor from '@animatorkit/editor/vite';
import type { AstroIntegration } from 'astro';
import hub from './astro.config';

// Astro owns the HTML response, so Vite's transformIndexHtml alone won't
// insert the editor client. Keep both halves exclusive to dev:motion.
const studio: AstroIntegration = {
  name: 'atlas-motion-editor',
  hooks: {
    'astro:config:setup'({ command, injectScript }) {
      if (command === 'dev') injectScript('page', "import '@animatorkit/editor';");
    },
  },
};
export default {
  ...hub,
  devToolbar: { enabled: false },
  integrations: [...(hub.integrations ?? []), studio],
  vite: {
    ...hub.vite,
    plugins: [...(hub.vite?.plugins ?? []), editor({ docked: false })],
  },
};
