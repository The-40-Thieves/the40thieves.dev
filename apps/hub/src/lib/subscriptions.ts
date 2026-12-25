import { neon } from '@neondatabase/serverless';

export function subscriptions(url: string) {
  const query = () =>
    neon(url, {
      fetchOptions: { signal: AbortSignal.timeout(8000), redirect: 'manual' },
    });
  return {
    async request(project: string, email: string, token: string) {
      const [row] =
        await query()`SELECT releases.request(${project},${email},${token}::uuid) AS accepted`;
      return row.accepted === true;
    },
    async cancelPending(token: string) {
      await query()`SELECT releases.cancel_pending(${token}::uuid)`;
    },
    async confirm(token: string) {
      const [row] = await query()`SELECT releases.confirm(${token}::uuid) AS accepted`;
      return typeof row.accepted === 'string' && validToken(row.accepted) ? row.accepted : null;
    },
    async stop(token: string) {
      await query()`SELECT releases.stop(${token}::uuid)`;
    },
  };
}
export type SubscriptionStore = ReturnType<typeof subscriptions>;
export const origin = 'https://the40thieves.dev';
export const validToken = (value: string) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);

export async function verifyChallenge(secret: string, token: string) {
  if (!token || token.length > 2048) return false;
  const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    body: new URLSearchParams({ secret, response: token }),
    signal: AbortSignal.timeout(8000),
    redirect: 'error',
  });
  if (!response.ok) return false;
  const check = await response.json<{ success: unknown; action: string; hostname: string }>();
  return (
    check.success === true && check.action === 'subscribe' && check.hostname === 'the40thieves.dev'
  );
}
export class MailRejected extends Error {}
export class InvalidMail extends MailRejected {}
export async function mail(
  key: string,
  from: string,
  to: string,
  subject: string,
  text: string,
  id: string,
) {
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    signal: AbortSignal.timeout(10000),
    redirect: 'error',
    headers: {
      Authorization: 'Bearer ' + key,
      'Content-Type': 'application/json',
      'Idempotency-Key': id,
    },
    body: JSON.stringify({
      from,
      to: [to],
      subject,
      text,
    }),
  });
  if (response.status === 400 || response.status === 422) {
    // Sender/auth failures are shared. Keep jobs retryable after configuration is repaired.
    const detail = await response.json<{ name?: unknown; message?: unknown }>().catch(() => null);
    const name = detail?.name;
    if (
      (typeof name === 'string' &&
        [
          'invalid_from_address',
          'invalid_api_key',
          'missing_api_key',
          'restricted_api_key',
          'return_path_unavailable',
          'invalid_idempotency_key',
          'missing_required_field',
          'missing_required_parameter',
        ].includes(name)) ||
      (typeof detail?.message === 'string' &&
        /api[ _-]?key|sender|\bfrom\b|verify (your|a) domain|domain (is )?not verified|authorization/i.test(
          detail.message,
        ))
    )
      throw new MailRejected('Delivery configuration rejected');
    throw new InvalidMail('Invalid delivery payload');
  }
  if ([401, 403, 429].includes(response.status)) throw new MailRejected('Delivery rejected');
  if (!response.ok) throw Error('Delivery uncertain');
}
export async function subscribe(
  form: URLSearchParams,
  listed: Set<string>,
  store: SubscriptionStore,
  verify: (value: string) => Promise<boolean>,
  send: (address: string, project: string, token: string) => Promise<void>,
  defer: (task: Promise<void>) => void,
) {
  const project = form.get('project') ?? '';
  const email = form.get('email')?.trim().toLowerCase() ?? '';
  if (
    !listed.has(project) ||
    email.length > 254 ||
    !/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(email)
  )
    return 400;
  if (!(await verify(form.get('cf-turnstile-response') ?? ''))) return 403;
  const token = crypto.randomUUID();
  // This decision is private to the signup worker. Keep provider latency, failures
  // and the membership state out of the response to every verified submission.
  if (await store.request(project, email, token)) {
    const deliver = async () => {
      try {
        await send(email, project, token);
      } catch (error) {
        if (error instanceof InvalidMail) {
          await store.cancelPending(token);
        } else if (!(error instanceof MailRejected)) {
          // An unknown outcome may already have sent mail. Replay the same proof
          // and delivery key once. Never invalidate that possibly delivered link.
          await send(email, project, token);
          return;
        }
        // Sender or authentication errors leave the pending membership intact.
        throw error;
      }
    };
    defer(
      deliver().catch(() => {
        console.error('Release confirmation delivery incomplete');
      }),
    );
  }
  return 202;
}
