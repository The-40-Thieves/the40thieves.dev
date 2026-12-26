// CSS minification may serialize 340ms as .34s. Both animation APIs take ms.
export function motionMilliseconds(token: string): number {
  const match = /^((?:\d*\.)?\d+)(ms|s)$/i.exec(token.trim());
  if (!match) return 0;
  const ms = Number(match[1]) * (match[2].toLowerCase() === 's' ? 1000 : 1);
  return Number.isFinite(ms) ? ms : 0;
}
