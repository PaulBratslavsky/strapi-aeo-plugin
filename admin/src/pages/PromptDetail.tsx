import { useState } from 'react';

import { Button, Flex } from '@strapi/design-system';
import { ArrowLeft } from '@strapi/icons';
import { Link, useParams } from 'react-router-dom';
import { styled } from 'styled-components';

import { AnswerText } from '../components/AnswerText';
import { FilterBar } from '../components/FilterBar';
import { RunControl } from '../components/RunControl';
import { LoadError, Screen } from '../components/Screen';
import { Card, Empty, Loading, Muted, Tag } from '../components/ui';
import { count, percent, when } from '../lib/format';
import { useApi, useFilters, usePalette } from '../lib/hooks';
import { useShared } from '../lib/shared';
import type { PromptData, Tone } from '../lib/types';
import { PLUGIN_ID } from '../pluginId';

const Tiles = styled.div`
  display: grid;
  gap: 12px;
  grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
  div {
    padding: 14px 16px;
    border-radius: 8px;
    color: ${({ theme }) => (theme as any).colors.neutral800};
    background: ${({ theme }) => (theme as any).colors.neutral0};
    border: 1px solid ${({ theme }) => (theme as any).colors.neutral150};
  }
  b {
    display: block;
    margin-top: 2px;
    font-size: 24px;
    font-weight: 600;
  }
`;

const Answer = styled.article`
  padding: 20px 0;
  border-top: 1px solid ${({ theme }) => (theme as any).colors.neutral150};
  &:first-of-type {
    border-top: 0;
    padding-top: 0;
  }
  header,
  footer {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px 10px;
    margin-bottom: 10px;
  }
  footer {
    margin: 10px 0 0;
  }
  footer a {
    font-size: 13px;
    color: ${({ theme }) => (theme as any).colors.primary600};
    overflow-wrap: anywhere;
  }
`;

const TONE_ICON: Record<Tone, string> = { positive: '＋', neutral: '＝', negative: '－' };
const host = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
};

export const PromptDetail = () => {
  const { id } = useParams();
  const { settings, version } = useShared();
  const { query, keep } = useFilters();
  const palette = usePalette();
  // Reset to the first page whenever the filters change.
  const [at, setAt] = useState({ query, page: 1 });
  const page = at.query === query ? at.page : 1;
  const { data, error } = useApi<PromptData>(`/prompts/${id}?${query}&page=${page}&v=${version}`);
  if (error && !data) return <LoadError message={error} />;
  if (!data) return <Screen title="Prompt"><Loading /></Screen>;

  const own = data.brands.find((b) => b.isOwn);
  const name = (brandId: string) => data.brands.find((b) => b.id === brandId)?.name;
  const tiles = data.brands.filter((b) => b.isOwn || b.answers).sort((a, b) => Number(b.isOwn) - Number(a.isOwn) || (b.visibility ?? 0) - (a.visibility ?? 0));

  return (
    <Screen
      title={data.prompt.text}
      subtitle={`${data.prompt.topic}. ${count(data.answers, 'answer')} in this period.`}
      back={<Link to={`/plugins/${PLUGIN_ID}/prompts${keep}`} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 14, color: 'inherit' }}><ArrowLeft /> All prompts</Link>}
      action={<RunControl promptId={data.prompt.id} />}
    >
      <FilterBar hide={['topic', 'wording']} />
      {!data.items.length ? <Empty title="No answers yet">Run this prompt, or widen the period.</Empty> : (
        <>
          <Tiles>
            {tiles.map((b) => <div key={b.id}><Muted>{b.name}</Muted><b>{percent(b.visibility)}</b></div>)}
          </Tiles>
          <Card title="Saved answers" note="Newest first. Tracked names are marked.">
            {data.items.map((a) => (
              <Answer key={a.id}>
                <header>
                  <b>{settings.providers.find((p) => p.id === a.provider)?.label ?? a.provider}</b>
                  <Muted>{when(a.askedAt)}, {a.model}</Muted>
                  {a.ok && own && !a.spans.some((s) => s.brandId === own.id) && <Tag>{own.name} not named</Tag>}
                  {Object.entries(a.sentiments).filter(([b]) => name(b)).map(([b, tone]) => (
                    <Tag key={b}><span style={{ color: tone === 'positive' ? palette.good : tone === 'negative' ? palette.bad : undefined }} aria-hidden>{TONE_ICON[tone]}</span> {name(b)}: {tone}</Tag>
                  ))}
                </header>
                {a.ok ? <AnswerText item={a} /> : <Muted>This call failed and is not counted. {a.error}</Muted>}
                {a.ok && (
                  <footer>
                    {!a.webSearch ? <Muted>From the model's own knowledge, with no web search</Muted> : a.citations.length ? (
                      <>
                        <Muted>Cited:</Muted>
                        {[...new Map(a.citations.map((c) => [c.url, c])).values()].map((c) => (
                          <a key={c.url} href={c.url} target="_blank" rel="noopener noreferrer nofollow" title={c.url}>{c.title || host(c.url)}</a>
                        ))}
                      </>
                    ) : <Muted>{a.searches ? 'Searched the web, cited no page' : 'Chose not to search the web'}</Muted>}
                  </footer>
                )}
              </Answer>
            ))}
            {data.pages > 1 && (
              <Flex gap={3} justifyContent="center" paddingTop={4}>
                <Button variant="tertiary" disabled={page <= 1} onClick={() => setAt({ query, page: page - 1 })}>Newer</Button>
                <Muted>Page {page} of {data.pages}</Muted>
                <Button variant="tertiary" disabled={page >= data.pages} onClick={() => setAt({ query, page: page + 1 })}>Older</Button>
              </Flex>
            )}
          </Card>
        </>
      )}
    </Screen>
  );
};
