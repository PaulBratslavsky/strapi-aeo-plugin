import type { ReactNode } from 'react';

import { Layouts, Page, SubNav } from '@strapi/strapi/admin';
import { styled } from 'styled-components';

import { useFilters } from '../lib/hooks';
import { useShared } from '../lib/shared';
import { PLUGIN_ID } from '../pluginId';
import { RunControl } from './RunControl';
import { Empty, Notice, Stack } from './ui';

export const LINKS = [
  ['', 'Overview'],
  ['/report', 'Report'],
  ['/prompts', 'Prompts'],
  ['/competitors', 'Competitors'],
  ['/citations', 'Citations'],
  ['/setup', 'Runs and setup'],
];

const SmallNav = styled.nav`
  display: none;
  @media (max-width: 767px) {
    display: flex;
    gap: 4px;
    overflow-x: auto;
    padding: 10px 12px 0;
    a {
      white-space: nowrap;
    }
  }
`;

/** Header, banners and spacing shared by every page. */
export const Screen = ({ title, subtitle, back, action, children }: { title: string; subtitle?: string; back?: ReactNode; action?: ReactNode; children: ReactNode }) => {
  const { settings } = useShared();
  const { keep } = useFilters();
  const missing = settings.providers.filter((p) => p.enabled && !p.hasKey);
  return (
    <>
      <Page.Title>{`${title} | AEO Tracker`}</Page.Title>
      <SmallNav aria-label="AEO Tracker pages">
        {LINKS.map(([path, label]) => (
          <SubNav.Link key={path} to={`/plugins/${PLUGIN_ID}${path}${keep}`} end={!path} label={label} />
        ))}
      </SmallNav>
      <Layouts.Header title={title} subtitle={subtitle} navigationAction={back} primaryAction={action ?? <RunControl />} />
      <Layouts.Content>
        <Stack>
          {settings.demo && (
            <Notice>
              <b>Demo mode.</b> Every answer and number here is made up. It does not measure any company named. Switch it off under Settings &gt; AEO Tracker to use your real data.
            </Notice>
          )}
          {!settings.demo && missing.length > 0 && (
            <Notice>
              <b>{missing.map((p) => p.label).join(' and ')} will be skipped.</b> Add {missing.length > 1 ? 'their API keys' : 'its API key'} under Settings &gt; AEO Tracker.
            </Notice>
          )}
          {children}
        </Stack>
      </Layouts.Content>
    </>
  );
};

/** Shown in place of a page whose data could not be loaded. */
export const LoadError = ({ message }: { message: string }) => (
  <Screen title="AEO Tracker">
    <Empty title="This page could not load">{message}</Empty>
  </Screen>
);
