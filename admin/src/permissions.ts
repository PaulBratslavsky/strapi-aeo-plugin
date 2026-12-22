import { PLUGIN_ID } from './pluginId';

const permission = (name: string) => [{ action: `plugin::${PLUGIN_ID}.${name}`, subject: null }];

export const PERMISSIONS = {
  read: permission('read'),
  edit: permission('edit'),
  run: permission('run'),
  settings: permission('settings'),
};
