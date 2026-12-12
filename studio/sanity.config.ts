import { defineConfig } from 'sanity';
import { structureTool } from 'sanity/structure';
import { cloudinarySchemaPlugin } from 'sanity-plugin-cloudinary';
import { dataset, projectId } from './project';
import { the40thievesSchema } from './schemaTypes';

export default defineConfig({
  // Use the default workspace for this dataset. The legacy multi-site editor
  // already registers a workspace named "the40thieves".
  name: 'default',
  title: 'The 40 Thieves',
  projectId,
  dataset,
  schema: the40thievesSchema,
  document: { singletons: ['hubHome'] },
  plugins: [structureTool(), cloudinarySchemaPlugin()],
});
