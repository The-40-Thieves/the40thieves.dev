import { publication } from '../../lib/publication.ts';

export async function GET() {
  const { evidence } = await publication();
  return Response.json({ generated_at: __BUILD_INFO__.generatedAt, pages: evidence });
}
