import { defineCliConfig } from 'sanity/cli';
import { dataset, projectId } from './project';

export default defineCliConfig({
  api: { projectId, dataset },
  deployment: { appId: 'yll7p7rl8dhjuuknal45jua7', autoUpdates: false },
});
