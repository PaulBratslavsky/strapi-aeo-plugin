import { styled } from 'styled-components';

import { Screen } from '../components/Screen';
import { TransferCard } from '../components/TransferCard';
import { Card, Columns, DataTable, Muted, Scroll, Tag } from '../components/ui';
import { count, money, when } from '../lib/format';
import { useApi } from '../lib/hooks';
import { useShared } from '../lib/shared';
import type { RunRow } from '../lib/types';

const Pairs = styled.dl`
  > div {
    display: flex;
    justify-content: space-between;
    gap: 20px;
    padding: 11px 0;
    border-bottom: 1px solid ${({ theme }) => (theme as any).colors.neutral150};
  }
  > div:last-child {
    border-bottom: 0;
  }
  dt {
    font-weight: 600;
  }
  dd {
    text-align: right;
    color: ${({ theme }) => (theme as any).colors.neutral600};
  }
`;

const STATUS: Record<string, string> = { running: 'Running', finished: 'Finished', stopped: 'Stopped by you', failed: 'Failed', interrupted: 'Cut off by a restart' };

export const Setup = () => {
  const { settings: s, version, status } = useShared();
  const { data: runs } = useApi<RunRow[]>(`/runs?v=${version}&r=${status.running}`);
  return (
    <Screen title="Runs and setup" subtitle="API keys and demo mode are under Settings > AEO Tracker. The rest comes from the plugin config file and needs a restart.">
      <Columns>
        <Card title="AI models" note="Keys come from Settings > AEO Tracker, or from .env">
          <Pairs>
            {s.providers.map((p) => (
              <div key={p.id}>
                <dt>{p.label}</dt>
                <dd>{p.model}<br />{!p.enabled ? 'Switched off' : s.demo ? 'Demo mode, no calls' : p.hasKey ? 'Key found' : 'No API key'}. {p.webSearch ? 'Can search the web.' : 'No web search, because of Google\'s terms.'}</dd>
              </div>
            ))}
            <div><dt>Tone check</dt><dd>{s.classifier.enabled ? s.classifier.model : 'Off'}</dd></div>
          </Pairs>
        </Card>
        <Card title="Runs" note="More runs per prompt give steadier numbers and cost more">
          <Pairs>
            <div><dt>Runs per prompt</dt><dd>{s.runsPerPrompt} for each AI model</dd></div>
            <div><dt>Schedule</dt><dd>{s.schedule.enabled ? `${s.schedule.cron} (${s.schedule.timezone})` : 'Off. Runs start only when you press Run now.'}</dd></div>
            <div><dt>Calls in one run</dt><dd>{count(s.activePrompts, 'active prompt')} × {s.runsPerPrompt} × {count(s.providers.filter((p) => p.ready).length, 'AI model')} = {s.callsPerRun.toLocaleString()}</dd></div>
            <div><dt>Cost of one run</dt><dd>{s.demo ? 'Nothing in demo mode' : s.costPerRun !== null ? `About ${money(s.costPerRun)}, from your last answers` : 'Known once every AI model has a price set and has answered'}</dd></div>
            <div><dt>Most calls allowed</dt><dd>{s.maxCallsPerRun.toLocaleString()} in one run</dd></div>
          </Pairs>
        </Card>
      </Columns>
      <TransferCard />
      <Card title="Latest runs">
        {runs?.length ? (
          <Scroll>
            <DataTable>
              <thead><tr><th scope="col">Started</th><th scope="col">By</th><th scope="col">Status</th><th scope="col" className="n">Answers</th><th scope="col" className="n">Failed</th><th scope="col">Note</th></tr></thead>
              <tbody>
                {runs.map((r) => (
                  <tr key={r.id}><td style={{ whiteSpace: 'nowrap' }}>{when(r.startedAt)}</td><td>{r.trigger === 'schedule' ? 'Schedule' : 'You or a teammate'}</td><td><Tag>{STATUS[r.status] ?? r.status}</Tag></td><td className="n">{r.succeeded} of {r.total}</td><td className="n">{r.failed}</td><td style={{ minWidth: 200 }}><Muted>{r.note}</Muted></td></tr>
                ))}
              </tbody>
            </DataTable>
          </Scroll>
        ) : <Muted>No runs yet.</Muted>}
      </Card>
    </Screen>
  );
};
