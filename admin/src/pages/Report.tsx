import { useRef } from 'react';

import { Button, Flex, SingleSelect, SingleSelectOption } from '@strapi/design-system';
import { Download, Duplicate, File } from '@strapi/icons';
import { useNotification } from '@strapi/strapi/admin';
import { useSearchParams } from 'react-router-dom';
import { styled } from 'styled-components';

import { LoadError, Screen } from '../components/Screen';
import { Card, DataTable, Empty, Loading, Notice, Scroll } from '../components/ui';
import { count, download, when } from '../lib/format';
import { useApi } from '../lib/hooks';
import { useShared } from '../lib/shared';
import { printReport, toMarkdown } from '../lib/share';
import type { ReportData, RunRow } from '../lib/types';

const Document = styled.article`
  max-width: 860px;
  font-size: 15px;
  line-height: 1.55;
  h1 {
    font-size: 22px;
    font-weight: 600;
    line-height: 1.3;
  }
  h2 {
    font-size: 17px;
    font-weight: 600;
    margin: 28px 0 8px;
  }
  p {
    margin-bottom: 8px;
  }
  ul {
    list-style: disc;
    padding-left: 20px;
  }
  li {
    margin-bottom: 4px;
  }
  p[role='note'] {
    font-weight: 600;
    border: 1px solid ${({ theme }) => (theme as any).colors.warning600};
    border-radius: 4px;
    padding: 8px 12px;
    margin: 12px 0;
  }
`;

export const Report = () => {
  const { version, status } = useShared();
  const { toggleNotification } = useNotification();
  const [params, setParams] = useSearchParams();
  const page = useRef<HTMLElement>(null);
  const wanted = params.get('run') ?? '';
  const { data: runs } = useApi<RunRow[]>(`/runs?v=${version}&r=${status.running}`);
  const { data, error, reload } = useApi<{ data: ReportData | null }>(`/report?run=${encodeURIComponent(wanted)}&v=${version}&r=${status.running}`);
  if (error && !data) return <LoadError message={error} />;

  const report = data?.data;
  const title = `How often AI names ${report?.brand ?? 'your brand'}`;
  const subtitle = report ? `Run of ${when(report.run.startedAt)}. ${count(report.run.succeeded, 'answer')} from ${count(report.run.total, 'call')}${report.run.failed ? `, ${report.run.failed} failed` : ''}.` : '';
  const markdown = () => toMarkdown(title, subtitle, report!.notices, report!.sections);
  const ready = !!report?.sections.length;

  const pick = (id: string | number) =>
    setParams((old) => {
      const next = new URLSearchParams(old);
      next.set('run', String(id));
      return next;
    }, { replace: true });
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(markdown());
      toggleNotification({ type: 'success', message: 'Report copied' });
    } catch {
      toggleNotification({ type: 'danger', message: 'The browser did not allow copying. Download the report instead.' });
    }
  };

  return (
    <Screen title="Report" subtitle="A written summary of one run, made from its saved answers with no API calls">
      {!data ? <Loading /> : !report ? <Empty title="No runs yet">Press Run now. The report is written from the answers of that run.</Empty> : (
        <>
          <Flex justifyContent="space-between" gap={3} wrap="wrap">
            <SingleSelect aria-label="Run" value={report.run.id} onChange={pick}>
              {(runs?.some((r) => r.id === report.run.id) ? runs : [report.run, ...(runs ?? [])]).map((r) => (
                <SingleSelectOption key={r.id} value={r.id}>{when(r.startedAt)}</SingleSelectOption>
              ))}
            </SingleSelect>
            <Flex gap={2} wrap="wrap">
              <Button variant="tertiary" startIcon={<File />} disabled={!ready} onClick={() => printReport(page.current!, title)}>Print</Button>
              <Button variant="tertiary" startIcon={<Duplicate />} disabled={!ready} onClick={copy}>Copy</Button>
              <Button variant="tertiary" startIcon={<Download />} disabled={!ready} onClick={() => download(`aeo-report-${report.run.startedAt.slice(0, 10)}.md`, markdown(), 'text/markdown;charset=utf-8')}>Download</Button>
            </Flex>
          </Flex>
          {error && (
            <Notice role="alert">
              <b>That run could not be loaded.</b> {error} {wanted && wanted !== report.run.id ? `Still showing the run of ${when(report.run.startedAt)}.` : ''}{' '}
              <Button variant="tertiary" size="S" onClick={reload}>Try again</Button>
            </Notice>
          )}
          {!ready ? <Empty title="Nothing to report yet">This run has no usable answers.</Empty> : (
            <Card>
              <Document ref={page}>
                <h1>{title}</h1>
                <p>{subtitle}</p>
                {report.notices.map((n) => <p role="note" key={n}>{n}</p>)}
                {report.sections.map((s) => (
                  <section key={s.title}>
                    <h2>{s.title}</h2>
                    {s.text?.map((t) => <p key={t}>{t}</p>)}
                    {s.table && (
                      <Scroll>
                        <DataTable>
                          <thead><tr>{s.table.head.map((h) => <th scope="col" key={h}>{h}</th>)}</tr></thead>
                          <tbody>{s.table.rows.map((r, row) => <tr key={row}>{r.map((c, i) => <td key={i}>{c}</td>)}</tr>)}</tbody>
                        </DataTable>
                      </Scroll>
                    )}
                    {s.bullets && <ul>{s.bullets.map((b) => <li key={b}>{b}</li>)}</ul>}
                  </section>
                ))}
              </Document>
            </Card>
          )}
        </>
      )}
    </Screen>
  );
};
