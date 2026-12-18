import { publication } from '../lib/publication.ts';

/** The last deployed, public guide metadata. Excerpts are served separately by project. */
export async function GET() {
  return Response.json((await publication()).snapshot);
}
