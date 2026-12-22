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
  await runner.fillDemo();

  const { schedule, demo } = strapi.config.get(`plugin::${PLUGIN_ID}`) as PluginConfig;
  if (!schedule.enabled || demo) return;
  strapi.cron.add({
    [`${PLUGIN_ID}-run`]: {
      options: { rule: schedule.cron, tz: schedule.timezone },
      task: async () => {
        try {
          await runner.start({ trigger: 'schedule' });
        } catch (error) {
          strapi.log.warn(`[aeo-tracker] Scheduled run did not start: ${safeMessage(error)}`);
        }
      },
    },
  });
};

export default bootstrap;
