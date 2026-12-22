import type { StrapiApp } from '@strapi/strapi/admin';

import { Initializer } from './components/Initializer';
import { PluginIcon } from './components/PluginIcon';
import { PERMISSIONS } from './permissions';
import { PLUGIN_ID } from './pluginId';

const plugin: StrapiApp['appPlugins'][string] = {
  register(app) {
    app.addMenuLink({
      to: `plugins/${PLUGIN_ID}`,
      icon: PluginIcon,
      intlLabel: { id: `${PLUGIN_ID}.name`, defaultMessage: 'AEO Tracker' },
      Component: () => import('./pages/App'),
      permissions: PERMISSIONS.read as any,
    });
    app.addSettingsLink(
      { id: PLUGIN_ID, intlLabel: { id: `${PLUGIN_ID}.name`, defaultMessage: 'AEO Tracker' } },
      {
        id: 'api-keys',
        to: `${PLUGIN_ID}/api-keys`,
        intlLabel: { id: `${PLUGIN_ID}.settings.api-keys`, defaultMessage: 'API keys' },
        Component: () => import('./pages/ApiKeys'),
        permissions: PERMISSIONS.settings as any,
      }
    );
    app.registerPlugin({ id: PLUGIN_ID, initializer: Initializer, isReady: false, name: PLUGIN_ID });
  },
};

export default plugin;
