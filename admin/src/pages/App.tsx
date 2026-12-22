import { Divider } from '@strapi/design-system';
import { Layouts, Page, SubNav } from '@strapi/strapi/admin';
import { Route, Routes } from 'react-router-dom';

import { LINKS } from '../components/Screen';
import { useFilters } from '../lib/hooks';
import { SharedProvider } from '../lib/shared';
import { PERMISSIONS } from '../permissions';
import { PLUGIN_ID } from '../pluginId';
import { Citations } from './Citations';
import { Competitors } from './Competitors';
import { Overview } from './Overview';
import { PromptDetail } from './PromptDetail';
import { Prompts } from './Prompts';
import { Report } from './Report';
import { Setup } from './Setup';

const Nav = () => {
  const { keep } = useFilters();
  const links = LINKS.map(([path, label]) => (
    <SubNav.Link key={path} to={`/plugins/${PLUGIN_ID}${path}${keep}`} end={!path} label={label} />
  ));
  return (
    <SubNav.Main aria-label="AEO Tracker">
      <SubNav.Header label="AEO Tracker" />
      <Divider />
      <SubNav.Content>
        <SubNav.Sections>{[<SubNav.Section key="all" label="Visibility">{links}</SubNav.Section>]}</SubNav.Sections>
      </SubNav.Content>
    </SubNav.Main>
  );
};

const App = () => (
  <Page.Protect permissions={PERMISSIONS.read as any}>
    <SharedProvider>
      <Layouts.Root sideNav={<Nav />}>
        <Page.Main>
          <Routes>
            <Route index element={<Overview />} />
            <Route path="report" element={<Report />} />
            <Route path="prompts" element={<Prompts />} />
            <Route path="prompts/:id" element={<PromptDetail />} />
            <Route path="competitors" element={<Competitors />} />
            <Route path="citations" element={<Citations />} />
            <Route path="setup" element={<Setup />} />
            <Route path="*" element={<Page.Error />} />
          </Routes>
        </Page.Main>
      </Layouts.Root>
    </SharedProvider>
  </Page.Protect>
);

export default App;
