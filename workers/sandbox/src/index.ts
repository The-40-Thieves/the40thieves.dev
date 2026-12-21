import policy from '../../../security/headers.policy.json' with { type: 'json' };

const rules = policy.headers.filter((rule) => rule.classes.includes('sandbox'));

export default {
  async fetch(
    request: Request,
    env: { ASSETS: { fetch(request: Request): Promise<Response> } },
  ): Promise<Response> {
    const read = request.method === 'GET' || request.method === 'HEAD';
    const headers = new Headers();
    const url = new URL(request.url);
    for (const rule of rules) {
      if (!rule.path || rule.path === url.pathname) headers.set(rule.name, rule.value);
    }
    if (!read) {
      headers.set('Allow', 'GET, HEAD');
      return new Response(null, { status: 405, headers });
    }
    // Never forward cookies, Authorization, search parameters or asset response cookies.
    url.search = '';
    try {
      const asset = await env.ASSETS.fetch(
        new Request(url.href, { method: request.method, redirect: 'manual' }),
      );
      for (const name of ['content-type', 'etag', 'cache-control', 'location']) {
        const value = asset.headers.get(name);
        if (value) headers.set(name, value);
      }
      return new Response(asset.body, { status: asset.status, headers });
    } catch {
      return new Response(null, { status: 503, headers });
    }
  },
};
