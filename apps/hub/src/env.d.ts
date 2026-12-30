/// <reference types="astro/client" />

declare namespace Astro {
  interface ClientDirectives {
    'client:after-paint'?: boolean;
  }
}

/** Injected by `vite.define` in astro.config.ts; see src/lib/build-info.ts. */
declare const __BUILD_INFO__: import('@the40thieves/manifest').BuildInfo;

/** Worker bindings the on-demand routes read through `import { env } from 'cloudflare:workers'`. */
declare namespace Cloudflare {
  interface Env {
    NEON_STACKS_URL?: string;
    NEON_RELEASE_SIGNUP_URL?: string;
    RELEASE_TURNSTILE_SECRET?: string;
    RELEASE_RESEND_KEY?: string;
    RELEASE_SENDER?: string;
    RELEASE_LIMIT?: { limit(options: { key: string }): Promise<{ success: boolean }> };
    STACK_LIMIT?: { limit(options: { key: string }): Promise<{ success: boolean }> };
    /** Optional Worker secret: when set, `/healthz?boom=1` throws for requests carrying it. */
    HEALTHZ_BOOM_TOKEN?: string;
  }
}
