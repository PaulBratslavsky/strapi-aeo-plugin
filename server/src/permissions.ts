import { PLUGIN_ID } from './pluginId';

export const ACTIONS = {
  read: `plugin::${PLUGIN_ID}.read`,
  edit: `plugin::${PLUGIN_ID}.edit`,
  run: `plugin::${PLUGIN_ID}.run`,
  settings: `plugin::${PLUGIN_ID}.settings`,
};

export const PERMISSIONS = [
  { section: 'plugins', displayName: 'See the dashboard', uid: 'read', pluginName: PLUGIN_ID },
  { section: 'plugins', displayName: 'Change prompts and competitors', uid: 'edit', pluginName: PLUGIN_ID },
  { section: 'plugins', displayName: 'Start and stop runs (makes paid API calls)', uid: 'run', pluginName: PLUGIN_ID },
  { section: 'plugins', displayName: 'Manage API keys and demo mode', uid: 'settings', pluginName: PLUGIN_ID },
];
