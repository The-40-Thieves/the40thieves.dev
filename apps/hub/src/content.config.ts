import { fileURLToPath } from 'node:url';

import { defineCollection } from 'astro:content';
import { z } from 'zod';
import { validPage, type EvidencePage } from '@the40thieves/manifest/evidence';

import { snapshotSchema } from './lib/mintlify.ts';
import { mintlifyLoader } from './loaders/mintlify.ts';
import { githubLoader } from './loaders/github.ts';
import { changelogLoader, spotlightLoader, homeLoader, showcaseLoader } from './loaders/sanity.ts';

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
export const collections = { guides, projects, spotlights, changelog, home, showcases };
