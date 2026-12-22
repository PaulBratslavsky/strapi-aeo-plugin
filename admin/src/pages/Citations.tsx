import { Fragment, useState, type ChangeEvent } from 'react';

import { Button, Flex, SearchForm, Searchbar } from '@strapi/design-system';
import { Download } from '@strapi/icons';
import { styled } from 'styled-components';

import { FilterBar } from '../components/FilterBar';
import { LoadError, Screen } from '../components/Screen';
import { Card, DataTable, Empty, Loading, Muted, Scroll, Tag } from '../components/ui';
import { count, downloadCsv, percent } from '../lib/format';
import { useApi, useFilters, usePalette } from '../lib/hooks';
import { useShared } from '../lib/shared';
import type { CitationsData } from '../lib/types';

const Bar = styled.div<{ $value: number; $color: string }>`
  height: 10px;
  min-width: 2px;
  border-radius: 0 4px 4px 0;
  width: ${({ $value }) => $value * 100}%;
  background: ${({ $color }) => $color};
`;

const Toggle = styled.button`
  border: 0;
  padding: 0;
  background: none;
  cursor: pointer;
  font: inherit;
  font-weight: 600;
  color: inherit;
  text-align: left;
`;

const Pages = styled.ul`
  display: grid;
  gap: 8px;
  padding: 4px 0 8px 18px;
  li {
    display: flex;
    justify-content: space-between;
    gap: 20px;
  }
  a {
    font-weight: 400;
    overflow-wrap: anywhere;
  }
`;

export const Citations = () => {
  const { version } = useShared();
  const { query } = useFilters();
  const palette = usePalette();
  const [open, setOpen] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [all, setAll] = useState(false);
  const [gap, setGap] = useState<string | null>(null);
  const { data, error } = useApi<CitationsData>(`/citations?${query}&v=${version}`);
  if (error && !data) return <LoadError message={error} />;
  const found = (data?.sites ?? []).filter((s) => !search || s.host.includes(search.toLowerCase()) || s.pages.some((p) => p.url.toLowerCase().includes(search.toLowerCase())));
  const rows = all || search ? found : found.slice(0, 25);

  return (
    <Screen title="Citations" subtitle="The sites Claude and OpenAI cite when they answer your prompts, and what they searched for. Gemini runs without web search.">
      <Flex justifyContent="space-between" gap={3} wrap="wrap">
        <FilterBar />
        <Button
          variant="tertiary" startIcon={<Download />} disabled={!found.length}
          onClick={() => downloadCsv('aeo-citations.csv', [['Site', 'Kind', 'Page', 'Answers citing the page', 'Share of answers citing the site', 'You are named when the site is cited'], ...found.flatMap((s) => s.pages.map((p) => [s.host, s.kind, p.url, p.answers, s.rate, s.ownNamed]))])}
        >
          Export
        </Button>
      </Flex>
      {!data ? <Loading /> : !data.sites.length ? (
        <Empty title="No cited pages yet">{data.answers ? `${count(data.answers, 'answer')} could search the web, and none of them cited a page.` : 'Run your prompts with Claude or OpenAI to see which pages they lean on.'}</Empty>
      ) : (
        <Card
          title={count(data.sites.length, 'site')}
          note={`${count(data.searched, 'answer')} of ${data.answers} searched the web. Open a site to see its pages.`}
          action={<div style={{ width: 240 }}><SearchForm><Searchbar name="site" value={search} onChange={(e: ChangeEvent<any>) => setSearch(e.target.value)} onClear={() => setSearch('')} clearLabel="Clear" placeholder="Find a site or page">Find a site or page</Searchbar></SearchForm></div>}
        >
          <Scroll>
            <DataTable>
              <thead><tr><th scope="col">Site</th><th scope="col">Kind</th><th scope="col" style={{ width: '32%', minWidth: 140 }}>Cited in</th><th scope="col" className="n">Answers</th><th scope="col" className="n">You are named when it is cited</th></tr></thead>
              <tbody>
                {rows.map((s) => (
                  <Fragment key={s.host}>
                    <tr>
                      <td><Toggle type="button" aria-expanded={open === s.host} onClick={() => setOpen(open === s.host ? null : s.host)}>{open === s.host ? '▾' : '▸'} {s.host}</Toggle></td>
                      <td><Tag>{s.kind}</Tag></td>
                      <td><Bar $value={s.rate} $color={palette.series[0]} /></td>
                      <td className="n">{percent(s.rate)} <Muted>({s.answers})</Muted></td>
                      <td className="n">{percent(s.ownNamed)}</td>
                    </tr>
                    {open === s.host && (
                      <tr><td colSpan={5}><Pages>{s.pages.map((p) => <li key={p.url}><a href={p.url} target="_blank" rel="noopener noreferrer nofollow">{p.title || p.url}</a><Muted>{count(p.answers, 'answer')}</Muted></li>)}</Pages></td></tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </DataTable>
          </Scroll>
          {!rows.length && <Muted>No site or page matches.</Muted>}
          {rows.length < found.length && <Flex justifyContent="center" paddingTop={4}><Button variant="tertiary" onClick={() => setAll(true)}>Show all {found.length}</Button></Flex>}
        </Card>
      )}
      {data && data.gaps.sites.length > 0 && (
        <Card
          title="Sites cited where you are left out"
          note={`${count(data.gaps.missing, 'answer')} of ${data.gaps.answers} named a competitor and not you. These are the outside sites those answers cited. Getting mentioned on them is a way in. This is read from the answers, not from the pages themselves.`}
          action={<Button variant="tertiary" startIcon={<Download />} onClick={() => downloadCsv('aeo-gaps.csv', [['Site', 'Kind', 'Page', 'Answers without you citing the page', 'Answers without you citing the site', 'Answers citing the site', 'Competitors named'], ...data.gaps.sites.flatMap((s) => s.pages.map((p) => [s.host, s.kind, p.url, p.answers, s.missing, s.answers, s.rivals.map((r) => r.name).join('; ')]))])}>Export</Button>}
        >
          <Scroll>
            <DataTable>
              <thead><tr><th scope="col">Site</th><th scope="col">Kind</th><th scope="col">Competitors named instead</th><th scope="col" className="n">Answers without you</th><th scope="col" className="n">Answers citing it</th></tr></thead>
              <tbody>
                {data.gaps.sites.map((s) => (
                  <Fragment key={s.host}>
                    <tr>
                      <td><Toggle type="button" aria-expanded={gap === s.host} onClick={() => setGap(gap === s.host ? null : s.host)}>{gap === s.host ? '▾' : '▸'} {s.host}</Toggle></td>
                      <td><Tag>{s.kind}</Tag></td>
                      <td>{s.rivals.slice(0, 3).map((r) => `${r.name} (${r.answers})`).join(', ')}</td>
                      <td className="n">{s.missing}</td>
                      <td className="n">{s.answers}</td>
                    </tr>
                    {gap === s.host && (
                      <tr><td colSpan={5}><Pages>{s.pages.map((p) => <li key={p.url}><a href={p.url} target="_blank" rel="noopener noreferrer nofollow">{p.title || p.url}</a><Muted>{count(p.answers, 'answer')}</Muted></li>)}</Pages></td></tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </DataTable>
          </Scroll>
        </Card>
      )}
      {data && data.answers > 0 && !data.search.answers && (
        <Card title="What the models searched for"><Muted>Search queries, quoted passages and uncited search results are saved from your next run on. Earlier answers don't have them.</Muted></Card>
      )}
      {data && data.search.queries.length > 0 && (
        <Card
          title="What the models searched for"
          note={`The web searches run before answering, across ${count(data.search.answers, 'answer')} saved with search details.`}
          action={<Button variant="tertiary" startIcon={<Download />} onClick={() => downloadCsv('aeo-searches.csv', [['Search', 'Answers'], ...data.search.queries.map((q) => [q.query, q.answers])])}>Export</Button>}
        >
          <Scroll>
            <DataTable>
              <thead><tr><th scope="col">Search</th><th scope="col" className="n">Answers</th></tr></thead>
              <tbody>{data.search.queries.map((q) => <tr key={q.query}><td>{q.query}</td><td className="n">{q.answers}</td></tr>)}</tbody>
            </DataTable>
          </Scroll>
        </Card>
      )}
      {data && data.search.answers > 0 && data.search.hasOwnSite && (
        <Card title="Your pages in those searches" note={`The searches returned one of your pages in ${data.search.ownFound} of ${count(data.search.answers, 'answer')}. ${data.search.ownCited} of those answers cited one.`}>
          {!data.search.passedOver.length && !data.search.quotes.length && <Muted>No page of yours was found and left uncited, and no passage was quoted.</Muted>}
          {data.search.passedOver.length > 0 && (
            <Scroll>
              <DataTable>
                <thead><tr><th scope="col">Found but not cited</th><th scope="col" className="n">Answers</th></tr></thead>
                <tbody>{data.search.passedOver.map((p) => <tr key={p.url}><td><a href={p.url} target="_blank" rel="noopener noreferrer nofollow">{p.title || p.url}</a></td><td className="n">{p.answers}</td></tr>)}</tbody>
              </DataTable>
            </Scroll>
          )}
          {data.search.quotes.length > 0 && (
            <Scroll>
              <DataTable>
                <thead><tr><th scope="col">Passage quoted from your page</th><th scope="col">Page</th><th scope="col" className="n">Answers</th></tr></thead>
                <tbody>{data.search.quotes.map((q) => <tr key={q.url + q.quote}><td>“{q.quote}”</td><td><a href={q.url} target="_blank" rel="noopener noreferrer nofollow">{q.title || q.url}</a></td><td className="n">{q.answers}</td></tr>)}</tbody>
              </DataTable>
            </Scroll>
          )}
        </Card>
      )}
    </Screen>
  );
};
