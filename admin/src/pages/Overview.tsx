import { useState } from 'react';

import { Link } from 'react-router-dom';
import { styled } from 'styled-components';

import { FilterBar } from '../components/FilterBar';
import { TrendChart } from '../components/TrendChart';
import { LoadError, Screen } from '../components/Screen';
import { Card, Change, Columns, DataTable, Empty, Loading, Muted, Scroll, Tag, You } from '../components/ui';
import { count, money, percent } from '../lib/format';
import { useApi, useFilters, usePalette } from '../lib/hooks';
import { useShared } from '../lib/shared';
import type { BrandStats, OverviewData } from '../lib/types';
import { PLUGIN_ID } from '../pluginId';
import { BrandDialog } from './Competitors';

const Big = styled.div`
  display: flex;
  align-items: baseline;
  gap: 14px;
  margin: 2px 0 4px;
  strong {
    font-size: 60px;
    line-height: 1.05;
    font-weight: 600;
    letter-spacing: -0.02em;
  }
`;

const Meters = styled.dl`
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 12px;
  margin-top: 22px;
  dd {
    font-variant-numeric: tabular-nums;
    font-weight: 600;
  }
`;

const Track = styled.div<{ $value: number; $color: string }>`
  height: 8px;
  border-radius: 4px;
  overflow: hidden;
  background: ${({ theme }) => (theme as any).colors.neutral150};
  &::before {
    content: '';
    display: block;
    height: 100%;
    border-radius: 4px;
    width: ${({ $value }) => $value * 100}%;
    background: ${({ $color }) => $color};
  }
`;

const Facts = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(110px, 1fr));
  gap: 14px;
  margin-top: 22px;
  padding-top: 18px;
  border-top: 1px solid ${({ theme }) => (theme as any).colors.neutral150};
  b {
    display: block;
    font-size: 20px;
    font-weight: 600;
  }
`;

const Rank = styled.ol`
  display: grid;
  gap: 4px;
  li {
    display: grid;
    grid-template-columns: 22px minmax(110px, 190px) minmax(0, 1fr) 44px;
    align-items: center;
    gap: 10px;
    min-height: 30px;
  }
  li > span:first-child {
    color: ${({ theme }) => (theme as any).colors.neutral600};
    font-variant-numeric: tabular-nums;
  }
  b {
    text-align: right;
    font-variant-numeric: tabular-nums;
    font-weight: 600;
  }
  @media (max-width: 640px) {
    li {
      grid-template-columns: 18px minmax(96px, 1fr) minmax(0, 1fr) 40px;
      gap: 8px;
    }
  }
`;

const Name = styled.span`
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const RankBar = styled.div<{ $value: number; $color?: string }>`
  height: 14px;
  border-radius: 0 4px 4px 0;
  min-width: 2px;
  width: ${({ $value }) => $value * 100}%;
  background: ${({ theme, $color }) => $color ?? (theme as any).colors.neutral300};
`;

const Kinds = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  button {
    cursor: pointer;
    font-size: 13px;
    padding: 5px 10px;
    border-radius: 4px;
    border: 0;
    background: none;
    color: ${({ theme }) => (theme as any).colors.neutral600};
  }
  button[aria-pressed='true'] {
    font-weight: 600;
    color: ${({ theme }) => (theme as any).colors.primary700};
    background: ${({ theme }) => (theme as any).colors.primary100};
  }
`;

const Heat = styled(DataTable)`
  th:not(:first-child) {
    text-align: center;
    padding: 8px 6px;
  }
  th:first-child,
  td:first-child {
    position: sticky;
    left: 0;
    min-width: 210px;
    padding-left: 0;
    background: ${({ theme }) => (theme as any).colors.neutral0};
  }
  td.h {
    text-align: center;
    padding: 11px 6px;
    font-variant-numeric: tabular-nums;
    border: 2px solid ${({ theme }) => (theme as any).colors.neutral0};
    border-radius: 6px;
  }
  @media (max-width: 640px) {
    th:first-child,
    td:first-child {
      min-width: 150px;
      max-width: 170px;
    }
  }
`;

const Also = styled.ul`
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  li {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 6px 12px;
    border-radius: 6px;
    background: ${({ theme }) => (theme as any).colors.neutral100};
  }
  button {
    border: 0;
    background: none;
    cursor: pointer;
    font-weight: 600;
    color: ${({ theme }) => (theme as any).colors.primary600};
  }
`;

const byShare = (a: BrandStats, b: BrandStats) => (b.visibility ?? 0) - (a.visibility ?? 0);
const KINDS = ['All', 'Headless', 'Enterprise', 'General'];
const shortName = (b: BrandStats) => (b.name.length > 14 && b.aliases?.[0] && b.aliases[0].length < b.name.length ? b.aliases[0] : b.name);

export const Overview = () => {
  const { settings, version, canEdit } = useShared();
  const { query, keep } = useFilters();
  const palette = usePalette();
  const { data, error } = useApi<OverviewData>(`/overview?${query}&v=${version}`);
  const [kind, setKind] = useState('All');
  const [adding, setAdding] = useState<string | null>(null);

  const own = data?.brands.find((b) => b.isOwn);
  const title = `How often AI names ${own?.name ?? 'you'}`;
  if (error && !data) return <LoadError message={error} />;
  if (!data || !own) return <Screen title={title}><Loading /></Screen>;

  const label = (id: string) => settings.providers.find((p) => p.id === id)?.label ?? id;
  const ranked = data.brands.filter((b) => b.isOwn || kind === 'All' || b.kind === kind).sort(byShare);
  const place = ranked.filter((b) => (b.visibility ?? 0) > (own.visibility ?? 0)).length + 1;
  const tones = own.tone.positive + own.tone.neutral + own.tone.negative;

  return (
    <Screen title={title} subtitle={data.answers ? `${count(data.answers, 'saved answer')}, each checked for ${own.name} and ${count(data.brands.length - 1, 'competitor')}` : 'No saved answers for this view yet'}>
      <FilterBar />
      {!data.answers ? (
        <Empty title="No answers yet">
          Press Run now to ask your prompts. The first numbers show up as soon as the run is done. If you have already run some, widen the period or clear a filter.
        </Empty>
      ) : (
        <>
          <Columns $wide="5fr 7fr">
            <Card title={`${own.name} is named in`}>
              <Big>
                <strong>{percent(own.visibility)}</strong>
                <Change value={own.change} />
              </Big>
              {own.range && <Muted>of answers. With this many answers, the true share likely sits between {percent(own.range[0])} and {percent(own.range[1])}.</Muted>}
              <Meters>
                {data.providers.map((p) => (
                  <Provider key={p} label={label(p)} value={own.byProvider[p]} color={palette.series[0]} />
                ))}
              </Meters>
              <Facts>
                <div><b>{own.position ? own.position.toFixed(1) : '–'}</b><Muted>average place when named</Muted></div>
                <div><b>{percent(own.positive)}</b><Muted>{tones ? 'positive in tone' : 'tone not scored yet'}</Muted></div>
                <div><b>{percent(data.ownCitationRate)}</b><Muted>of web answers cite {own.website ?? 'your site'}</Muted></div>
              </Facts>
            </Card>
            <Card
              title={place === 1 ? `${own.name} leads` : `${own.name} is number ${place} of ${ranked.length}`}
              note="Share of answers naming each brand"
              action={
                <Kinds role="group" aria-label="Kind of competitor">
                  {KINDS.filter((k) => k === 'All' || data.brands.some((b) => b.kind === k && !b.isOwn)).map((k) => (
                    <button key={k} type="button" aria-pressed={k === kind} onClick={() => setKind(k)}>{k}</button>
                  ))}
                </Kinds>
              }
            >
              <Rank>
                {ranked.map((b, i) => (
                  <li key={b.id}>
                    <span>{i + 1}</span>
                    <Name title={b.name} style={{ fontWeight: b.isOwn ? 600 : 400 }}>
                      {b.name}
                      {b.isOwn && <You>You</You>}
                    </Name>
                    <RankBar $value={b.visibility ?? 0} $color={b.isOwn ? palette.series[0] : undefined} />
                    <b>{percent(b.visibility)}</b>
                  </li>
                ))}
              </Rank>
            </Card>
          </Columns>

          <Card title="Over time" note="Each point averages up to three run days. Switch up to five brands on.">
            <TrendChart series={data.series} brands={data.brands} />
          </Card>

          <Card title="Who gets named for each prompt" note="Stronger color means named more often. Open a prompt to read its answers.">
            <Scroll>
              <Heat>
                <thead>
                  <tr>
                    <th scope="col">Prompt</th>
                    {data.brands.map((b) => <th scope="col" key={b.id} title={b.name}>{shortName(b)}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {data.matrix.filter((p) => p.answers).map((p) => (
                    <tr key={p.id}>
                      <td><Link to={`/plugins/${PLUGIN_ID}/prompts/${p.id}${keep}`}>{p.text}</Link></td>
                      {data.brands.map((b) => (
                        <td key={b.id} className="h" style={{ background: `rgba(${palette.heat}, ${(0.05 + (p.share[b.id] ?? 0) * 0.5).toFixed(2)})`, fontWeight: b.isOwn ? 600 : 400 }}>
                          {percent(p.share[b.id])}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </Heat>
            </Scroll>
          </Card>

          <Columns>
            <Card title="Sites cited most" note="By answers that could search the web" action={<Link to={`/plugins/${PLUGIN_ID}/citations${keep}`} style={{ fontSize: 13, color: 'inherit' }}>See all</Link>}>
              {data.topSites.length ? (
                <DataTable>
                  <thead><tr><th scope="col">Site</th><th scope="col">Kind</th><th scope="col" className="n">Cited in</th></tr></thead>
                  <tbody>
                    {data.topSites.map((s) => (
                      <tr key={s.host}><td><b>{s.host}</b></td><td><Tag>{s.kind}</Tag></td><td className="n">{percent(s.rate)}</td></tr>
                    ))}
                  </tbody>
                </DataTable>
              ) : <Muted>No cited pages in this view. Gemini runs without web search, so it never cites any.</Muted>}
            </Card>
            <Card title="Also named, not tracked" note="Other products these answers brought up">
              {data.untracked.length ? (
                <Also>
                  {data.untracked.map((u) => (
                    <li key={u.name}>
                      {u.name} <Muted>{count(u.answers, 'answer')}</Muted>
                      {canEdit && <button type="button" onClick={() => setAdding(u.name)} aria-label={`Track ${u.name}`}>Track</button>}
                    </li>
                  ))}
                </Also>
              ) : <Muted>{settings.classifier.enabled || settings.demo ? 'None so far.' : 'This needs the tone check, which uses your Anthropic key.'}</Muted>}
            </Card>
          </Columns>
          {!settings.demo && data.cost.priced > 0 && (
            <Muted>
              These answers cost about {money(data.cost.total)}, going by the prices in the plugin config
              {data.cost.priced < data.cost.answers && `, not counting ${count(data.cost.answers - data.cost.priced, 'answer')} from models with no price set`}.
            </Muted>
          )}
        </>
      )}
      {adding !== null && <BrandDialog preset={{ name: adding }} onClose={() => setAdding(null)} />}
    </Screen>
  );
};

const Provider = ({ label, value, color }: { label: string; value: number | null; color: string }) => (
  <>
    <dt>{label}</dt>
    <Track $value={value ?? 0} $color={color} />
    <dd>{percent(value)}</dd>
  </>
);

