import { ACTIONS } from '../../permissions';

const route = (method: string, path: string, handler: string, action: string) => ({
  method,
  path,
  handler,
  config: {
    policies: ['admin::isAuthenticatedAdmin', { name: 'admin::hasPermissions', config: { actions: [action] } }],
  },
});

export default () => ({
  type: 'admin',
  routes: [
    route('GET', '/overview', 'report.overview', ACTIONS.read),
    route('GET', '/citations', 'report.citations', ACTIONS.read),
    route('GET', '/report', 'report.run', ACTIONS.read),
    route('GET', '/settings', 'report.settings', ACTIONS.read),
    route('GET', '/prompts', 'report.prompts', ACTIONS.read),
    route('GET', '/prompts/:id', 'report.prompt', ACTIONS.read),
    route('POST', '/prompts', 'catalog.createPrompts', ACTIONS.edit),
    route('PUT', '/prompts/:id', 'catalog.updatePrompt', ACTIONS.edit),
    route('DELETE', '/prompts/:id', 'catalog.deletePrompt', ACTIONS.edit),
    route('GET', '/brands', 'catalog.brands', ACTIONS.read),
    route('POST', '/brands', 'catalog.createBrand', ACTIONS.edit),
    route('PUT', '/brands/:id', 'catalog.updateBrand', ACTIONS.edit),
    route('DELETE', '/brands/:id', 'catalog.deleteBrand', ACTIONS.edit),
    route('GET', '/setup', 'catalog.exportSetup', ACTIONS.read),
    route('POST', '/setup', 'catalog.importSetup', ACTIONS.edit),
    route('GET', '/configuration', 'settings.list', ACTIONS.settings),
    route('PUT', '/configuration/demo', 'settings.setDemo', ACTIONS.settings),
    route('PUT', '/configuration/keys/:provider', 'settings.save', ACTIONS.settings),
    route('DELETE', '/configuration/keys/:provider', 'settings.remove', ACTIONS.settings),
    route('GET', '/runs', 'runs.recent', ACTIONS.read),
    route('GET', '/runs/status', 'runs.status', ACTIONS.read),
    route('POST', '/runs', 'runs.start', ACTIONS.run),
    route('POST', '/runs/stop', 'runs.stop', ACTIONS.run),
  ],
});
