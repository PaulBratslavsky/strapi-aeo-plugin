import type { Core } from '@strapi/strapi';

import { PLUGIN_ID } from './pluginId';

/** Stop paid calls when Strapi shuts down, and record where the run got to. */
const destroy = async ({ strapi }: { strapi: Core.Strapi }) => {
  await strapi.plugin(PLUGIN_ID)?.service('runner').stop();
};

export default destroy;
