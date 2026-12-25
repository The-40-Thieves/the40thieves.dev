import type { AstroIntegration } from 'astro';
import hub from './astro.config';

// Astro owns the HTML response, so Vite's transformIndexHtml alone won't
// insert the editor client. Keep both halves exclusive to dev:motion.
const studio: AstroIntegration = {
  name: 'atlas-motion-editor',
  hooks: {
    async 'astro:config:setup'({ command, injectScript, updateConfig }) {
      if (command !== 'dev' || process.env.npm_lifecycle_event !== 'dev:motion') return;
      const { default: editor } = await import('@animatorkit/editor/vite');
      updateConfig({ vite: { plugins: [editor({ docked: false })] } });
      injectScript('page', "import '@animatorkit/editor';");
    },
  },
};
export default {
  ...hub,
  devToolbar: { enabled: false },
  integrations: [...(hub.integrations ?? []), studio],
};
