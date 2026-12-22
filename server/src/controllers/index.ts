import type { Core } from '@strapi/strapi';

import { PLUGIN_ID } from '../pluginId';
import { readFilters } from '../services/report';

const service = (strapi: Core.Strapi, name: string) => strapi.plugin(PLUGIN_ID).service(name);

const report = ({ strapi }: { strapi: Core.Strapi }) => ({
  async overview(ctx: any) {
    ctx.body = await service(strapi, 'report').overview(readFilters(ctx.query));
  },
  async citations(ctx: any) {
    ctx.body = await service(strapi, 'report').citations(readFilters(ctx.query));
  },
  async prompts(ctx: any) {
    ctx.body = await service(strapi, 'report').prompts(readFilters(ctx.query));
  },
  async prompt(ctx: any) {
    const page = Math.max(1, Math.floor(Number(ctx.query.page)) || 1);
    ctx.body = await service(strapi, 'report').prompt(ctx.params.id, readFilters(ctx.query), page);
  },
  async run(ctx: any) {
    ctx.body = { data: await service(strapi, 'report').run(typeof ctx.query.run === 'string' && ctx.query.run ? ctx.query.run : undefined) };
  },
  async settings(ctx: any) {
    ctx.body = await service(strapi, 'report').settings();
  },
});

const catalog = ({ strapi }: { strapi: Core.Strapi }) => ({
  async brands(ctx: any) {
    ctx.body = await service(strapi, 'catalog').brands();
  },
  async createBrand(ctx: any) {
    ctx.body = await service(strapi, 'catalog').createBrand(ctx.request.body);
  },
  async updateBrand(ctx: any) {
    ctx.body = await service(strapi, 'catalog').updateBrand(ctx.params.id, ctx.request.body);
  },
  async deleteBrand(ctx: any) {
    await service(strapi, 'catalog').deleteBrand(ctx.params.id);
    ctx.body = { ok: true };
  },
  async exportSetup(ctx: any) {
    ctx.body = await service(strapi, 'catalog').exportSetup();
  },
  async importSetup(ctx: any) {
    ctx.body = await service(strapi, 'catalog').importSetup(ctx.request.body);
  },
  async createPrompts(ctx: any) {
    ctx.body = await service(strapi, 'catalog').createPrompts(ctx.request.body?.prompts);
  },
  async updatePrompt(ctx: any) {
    await service(strapi, 'catalog').updatePrompt(ctx.params.id, ctx.request.body);
    ctx.body = { ok: true };
  },
  async deletePrompt(ctx: any) {
    await service(strapi, 'catalog').deletePrompt(ctx.params.id);
    ctx.body = { ok: true };
  },
});

const runs = ({ strapi }: { strapi: Core.Strapi }) => ({
  async start(ctx: any) {
    const ids = ctx.request.body?.promptIds;
    const promptIds = Array.isArray(ids) ? ids.filter((i: unknown): i is string => typeof i === 'string') : undefined;
    ctx.status = 202;
    const demo = ctx.request.body?.demo;
    ctx.body = await service(strapi, 'runner').start({ trigger: 'manual', promptIds, expectDemo: typeof demo === 'boolean' ? demo : undefined });
  },
  async status(ctx: any) {
    ctx.body = service(strapi, 'runner').status();
  },
  async stop(ctx: any) {
    await service(strapi, 'runner').stop();
    ctx.body = service(strapi, 'runner').status();
  },
  async recent(ctx: any) {
    ctx.body = await service(strapi, 'runner').recent();
  },
});

const settings = ({ strapi }: { strapi: Core.Strapi }) => ({
  async setDemo(ctx: any) {
    ctx.body = await service(strapi, 'settings').setDemo(ctx.request.body?.demo);
  },
  async list(ctx: any) {
    ctx.body = await service(strapi, 'settings').list();
  },
  async save(ctx: any) {
    ctx.body = await service(strapi, 'settings').save(ctx.params.provider, ctx.request.body?.apiKey);
  },
  async remove(ctx: any) {
    ctx.body = await service(strapi, 'settings').remove(ctx.params.provider);
  },
});

export default { report, catalog, runs, settings };
