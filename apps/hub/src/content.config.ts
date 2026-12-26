import { fileURLToPath } from 'node:url';
import { readFile } from 'node:fs/promises';

import { defineCollection } from 'astro:content';
import { z } from 'zod';
import { validPage, type EvidencePage } from '@the40thieves/manifest/evidence';

import { snapshotSchema } from './lib/mintlify.ts';
import { mintlifyLoader } from './loaders/mintlify.ts';
import { githubLoader } from './loaders/github.ts';
import {
  approvedReplies,
  fetchDocuments,
  changelogLoader,
  spotlightLoader,
  homeLoader,
  showcaseLoader,
} from './loaders/sanity.ts';

/**
 * Every public, non-fork, non-archived repository of the org, one entry each (P2-04).
 * Token: GITHUB_TOKEN (CI passes github.token; the GitHub App replaces it at P2-03).
 * Offline: HUB_GITHUB_FIXTURE=<path to a recorded response>.
 */
const projects = defineCollection({
  loader: githubLoader({
    org: 'The-40-Thieves',
    token: process.env.GITHUB_TOKEN,
    overridesDir: fileURLToPath(new URL('../content/hub/', import.meta.url)),
    fixturePath: process.env.HUB_GITHUB_FIXTURE,
  }),
});

/**
 * Editorial content from Sanity (P2-11): project cfnvp6ru, dataset `the40thieves`, published
 * documents only. Token: SANITY_READ_TOKEN (optional while the dataset is public).
 * Offline: HUB_SANITY_FIXTURE=<path to a recorded file keyed by type>.
 */
const sanity = {
  projectId: 'cfnvp6ru',
  dataset: 'the40thieves',
  token: process.env.SANITY_READ_TOKEN,
  fixturePath: process.env.HUB_SANITY_FIXTURE,
};
const replies = defineCollection({
  loader: async () => {
    if (process.env.HUB_APPROVED_REPLIES !== '1' || sanity.fixturePath) return [];
    const dataset = process.env.SANITY_MODERATION_DATASET;
    const token = process.env.SANITY_MODERATION_READ_TOKEN;
    if (!dataset || dataset === sanity.dataset || !/^[a-z0-9-]+$/.test(dataset) || !token) {
      throw new Error('Replies require a dedicated private moderation dataset and reader.');
    }
    return approvedReplies(
      await fetchDocuments({ projectId: sanity.projectId, dataset, token }, 'moderationItem'),
    );
  },
  schema: z.object({ id: z.string(), project: z.string(), content: z.string() }),
});
const spotlights = defineCollection({ loader: spotlightLoader(sanity) });
const changelog = defineCollection({ loader: changelogLoader(sanity) });

const home = defineCollection({ loader: homeLoader(sanity) });
const showcases = defineCollection({ loader: showcaseLoader(sanity) });
const guides = defineCollection({
  loader: mintlifyLoader,
  schema: snapshotSchema.safeExtend({
    evidence: z.array(z.custom<EvidencePage>(validPage)).optional(),
  }),
});
// Only current, public guides can make an earlier Neon reference visible.
const atlasHistory = defineCollection({
  loader: async () => {
    const path = process.env.HUB_NEON_RECOVERY;
    if (path) {
      try {
        const snapshot = snapshotSchema.parse(JSON.parse(await readFile(path, 'utf8')) as unknown);
        return [
          {
            id: 'verified',
            pages: snapshot.pages.filter((p) => /^[\w-]+\/tools\/reference\/[\w-]+$/.test(p.id)),
          },
        ];
      } catch {
        console.warn('Using the current build for tool references');
      }
    }
    return [{ id: 'verified', pages: [] }];
  },
  schema: z.object({ pages: snapshotSchema.shape.pages }),
});
export const collections = {
  replies,
  guides,
  projects,
  spotlights,
  changelog,
  home,
  showcases,
  atlasHistory,
};
