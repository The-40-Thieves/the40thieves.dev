import { publication } from '../lib/publication.ts';

/** The last deployed, public guide metadata. Bodies and GitHub credentials never leave the build. */
export async function GET() {
  return Response.json((await publication()).snapshot);
}
