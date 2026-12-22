import { useState, type ChangeEvent } from 'react';

import { Button, Field, Flex, Modal, Switch, Textarea, TextInput } from '@strapi/design-system';
import { Plus } from '@strapi/icons';
import { Link } from 'react-router-dom';

import { ConfirmDelete } from '../components/ConfirmButton';
import { FilterBar } from '../components/FilterBar';
import { RunControl } from '../components/RunControl';
import { LoadError, Screen } from '../components/Screen';
import { Card, DataTable, Empty, Loading, Muted, Scroll, Tag } from '../components/ui';
import { count, percent } from '../lib/format';
import { useApi, useFilters } from '../lib/hooks';
import { useShared } from '../lib/shared';
import type { Brand, PromptRow } from '../lib/types';
import { PLUGIN_ID } from '../pluginId';

const AddPrompts = () => {
  const { settings, save } = useShared();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [topic, setTopic] = useState('');
  const lines = [...new Set(text.split('\n').map((l) => l.trim()).filter(Boolean))];
  const calls = lines.length * settings.runsPerPrompt * settings.providers.filter((p) => p.ready).length;
  const submit = async () => {
    const ok = await save('post', '/prompts', { prompts: lines.map((l) => ({ text: l, topic })) }, `${count(lines.length, 'prompt')} saved`);
    if (ok) {
      setOpen(false);
      setText('');
    }
  };
  return (
    <Modal.Root open={open} onOpenChange={setOpen}>
      <Modal.Trigger>
        <Button startIcon={<Plus />} variant="secondary">Add prompts</Button>
      </Modal.Trigger>
      <Modal.Content>
        <Modal.Header><Modal.Title>Add prompts</Modal.Title></Modal.Header>
        <Modal.Body>
          <Flex direction="column" alignItems="stretch" gap={4}>
            <Field.Root name="prompts" hint={lines.length > 0 && calls ? `Adds ${count(calls, 'call')} to every run.` : 'Write them the way a buyer would ask. One on each line.'}>
              <Field.Label>Prompts</Field.Label>
              <Textarea value={text} onChange={(e: ChangeEvent<any>) => setText(e.target.value)} placeholder="Which CMS is best for a mobile app?" />
              <Field.Hint />
            </Field.Root>
            <Field.Root name="topic" hint={settings.topics.length ? `In use: ${settings.topics.join(', ')}` : undefined}>
              <Field.Label>Topic</Field.Label>
              <TextInput value={topic} onChange={(e: ChangeEvent<any>) => setTopic(e.target.value)} placeholder="General" />
              <Field.Hint />
            </Field.Root>
          </Flex>
        </Modal.Body>
        <Modal.Footer>
          <Modal.Close><Button variant="tertiary">Cancel</Button></Modal.Close>
          <Button onClick={submit} disabled={!lines.length}>{lines.length > 1 ? `Add ${lines.length} prompts` : 'Add prompt'}</Button>
        </Modal.Footer>
      </Modal.Content>
    </Modal.Root>
  );
};

export const Prompts = () => {
  const { settings, version, canEdit, save } = useShared();
  const { query, keep } = useFilters();
  const { data, error } = useApi<{ brands: Brand[]; prompts: PromptRow[] }>(`/prompts?${query}&v=${version}`);
  const own = data?.brands.find((b) => b.isOwn);
  if (error && !data) return <LoadError message={error} />;

  return (
    <Screen
      title="Prompts"
      subtitle={`Each active prompt is asked ${count(settings.runsPerPrompt, 'time')} per AI model in every run`}
      action={<Flex gap={2} wrap="wrap">{canEdit && <AddPrompts />}<RunControl /></Flex>}
    >
      <FilterBar />
      {!data || !own ? <Loading /> : !data.prompts.length ? (
        <Empty title="No prompts here">Add the questions your buyers ask AI, or clear a filter.</Empty>
      ) : (
        <Card>
          <Scroll>
            <DataTable>
              <thead>
                <tr>
                  <th scope="col">Prompt</th><th scope="col">Topic</th><th scope="col" className="n">{own.name} named</th><th scope="col">Named most</th><th scope="col" className="n">Answers</th>
                  {canEdit && <><th scope="col">Active</th><th aria-label="Delete" /></>}
                </tr>
              </thead>
              <tbody>
                {data.prompts.map((p) => {
                  const top = [...data.brands].sort((a, b) => (p.share[b.id] ?? 0) - (p.share[a.id] ?? 0))[0];
                  return (
                    <tr key={p.id}>
                      <td style={{ minWidth: 220 }}>
                        <Link to={`/plugins/${PLUGIN_ID}/prompts/${p.id}${keep}`}>{p.text}</Link>
                        {p.branded && <span title="This prompt names a brand, so that brand will nearly always come up in the answers"> <Tag>Names a brand</Tag></span>}
                      </td>
                      <td><Tag>{p.topic}</Tag></td>
                      <td className="n"><b>{percent(p.share[own.id])}</b></td>
                      <td>{p.answers && (p.share[top.id] ?? 0) > 0 ? `${top.name} ${percent(p.share[top.id])}` : <Muted>{p.answers ? 'No tracked brand' : 'Not run yet'}</Muted>}</td>
                      <td className="n">{p.answers}</td>
                      {canEdit && (
                        <>
                          <td>
                            <Switch
                              aria-label={`Ask "${p.text}" in every run`}
                              checked={p.active}
                              onCheckedChange={(active: boolean) => save('put', `/prompts/${p.id}`, { active }, active ? 'Prompt switched on' : 'Prompt paused. Its answers are kept.')}
                            />
                          </td>
                          <td className="n">
                            <ConfirmDelete label="Delete prompt" message={`Delete "${p.text}" and all of its saved answers? This can't be undone. To keep the answers, pause it instead.`} onConfirm={() => save('del', `/prompts/${p.id}`, null, 'Prompt and its answers deleted')} />
                          </td>
                        </>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </DataTable>
          </Scroll>
        </Card>
      )}
    </Screen>
  );
};
