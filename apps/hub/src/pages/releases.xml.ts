import { getCollection } from 'astro:content';
import { releaseFeed } from '../lib/release-feed.ts';

export async function GET(): Promise<Response> {
  const entries = (await getCollection('projects')).map((entry) => entry.data);
  return releaseFeed(entries, 'The 40 Thieves', __BUILD_INFO__.site);
}
