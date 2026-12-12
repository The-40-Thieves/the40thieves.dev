import config from '@the40thieves/config/eslint.config.js';

// The nested Studio workspace runs its checks with its own dependency graph.
export default [...config, { ignores: ['studio/**'] }];
