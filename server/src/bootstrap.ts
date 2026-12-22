import type { Core } from '@strapi/strapi';

import type { PluginConfig } from './config';
import { safeMessage } from './lib/errors';
import { PERMISSIONS } from './permissions';
import { PLUGIN_ID } from './pluginId';

const bootstrap = async ({ strapi }: { strapi: Core.Strapi }) => {
  await strapi.service('admin::permission').actionProvider.registerMany(PERMISSIONS);

  const runner = strapi.plugin(PLUGIN_ID).service('runner');
  await runner.closeInterrupted();
  await strapi.plugin(PLUGIN_ID).service('catalog').seed();
  if (await strapi.plugin(PLUGIN_ID).service('settings').demo()) await runner.fillDemo();

  const { schedule } = strapi.config.get(`plugin::${PLUGIN_ID}`) as PluginConfig;
  if (!schedule.enabled) return;
  strapi.cron.add({
    [`${PLUGIN_ID}-run`]: {
      options: { rule: schedule.cron, tz: schedule.timezone },
      task: async () => {
        // Demo mode can be switched while Strapi runs, so it is checked each time.
        try {
          if (await strapi.plugin(PLUGIN_ID).service('settings').demo()) return;
          await runner.start({ trigger: 'schedule' });
        } catch (error) {
          strapi.log.warn(`[aeo-tracker] Scheduled run did not start: ${safeMessage(error)}`);
        }
      },
    },
  });
};

export default bootstrap;
