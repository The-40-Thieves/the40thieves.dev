import { once } from 'node:events';
import { createServer } from 'node:net';

// Probe after the relay starts, on the same loopback interface as the proxy.
// This is a preflight, not a reservation. A later bind failure still fails CI.
export async function relayProxyPort(first = 18080, last = 18095): Promise<number> {
  for (let port = first; port <= last; port++) {
    const server = createServer();
    try {
      server.listen(port, '127.0.0.1');
      await once(server, 'listening');
      return port;
    } catch (error) {
      if (!(error instanceof Error && 'code' in error && error.code === 'EADDRINUSE')) throw error;
    } finally {
      if (server.listening) await server[Symbol.asyncDispose]();
    }
  }
  throw new Error('No free loopback port for the relay test proxy');
}

if (import.meta.main) console.log(await relayProxyPort());
