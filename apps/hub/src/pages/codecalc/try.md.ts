import { twinAt } from '../../lib/all-twins.ts';
import { markdownResponse } from '../../lib/twins.ts';

export async function GET(): Promise<Response> {
  return markdownResponse(await twinAt('/codecalc/try.md'));
}
