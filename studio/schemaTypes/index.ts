import { type SchemaTypeDefinition } from 'sanity';

import { changelogPost } from './changelogPost';
import { moderationItem } from './moderationItem';
import { page } from './page';
import { hubHome, projectShowcase } from './showcase';
import { spotlight } from './spotlight';

/** Schema of the `the40thieves` dataset (the40thieves.dev, PLAN P2-11). */
export const the40thievesSchema: { types: SchemaTypeDefinition[] } = {
  types: [spotlight, changelogPost, page, moderationItem, hubHome, projectShowcase],
};
