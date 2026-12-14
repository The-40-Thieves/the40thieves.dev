import config from '@the40thieves/config/eslint.config.js';

// The nested Studio workspace runs its checks with its own dependency graph.
// Local test output can contain copies of source files outside their TypeScript project.
export default [...config, { ignores: ['studio/**', 'test-results/**'] }];
