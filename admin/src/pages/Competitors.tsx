import { useState, type ChangeEvent } from 'react';

import { Button, Checkbox, Field, Flex, IconButton, Modal, SingleSelect, SingleSelectOption, TextInput } from '@strapi/design-system';
import { Download, Pencil, Plus } from '@strapi/icons';
import { styled } from 'styled-components';

import { ConfirmDelete } from '../components/ConfirmButton';
import { FilterBar } from '../components/FilterBar';
import { LoadError, Screen } from '../components/Screen';
import { Card, Change, DataTable, Loading, Muted, Scroll, Tag, You } from '../components/ui';
import { count, downloadCsv, percent } from '../lib/format';
import { useApi, useFilters, usePalette } from '../lib/hooks';
import { useShared } from '../lib/shared';
import type { Brand, BrandStats, OverviewData } from '../lib/types';

const ToneBar = styled.span`
  display: flex;
  gap: 2px;
  width: 96px;
  height: 8px;
  i {
    border-radius: 2px;
  }
`;

const split = (text: string) => text.split(',').map((t) => t.trim()).filter(Boolean);

export const BrandDialog = ({ brand, preset, onClose }: { brand?: Brand; preset?: Partial<Brand>; onClose: () => void }) => {
  const { save } = useShared();
  const start = { ...preset, ...brand };
  const [name, setName] = useState(start.name ?? '');
  const [website, setWebsite] = useState(start.website ?? '');
  const [domains, setDomains] = useState((start.domains ?? []).join(', '));
  const [kind, setKind] = useState(start.kind ?? 'Headless');
  const [aliases, setAliases] = useState((start.aliases ?? []).join(', '));
  const [ignore, setIgnore] = useState((start.ignorePhrases ?? []).join(', '));
  const [caseSensitive, setCase] = useState(!!start.caseSensitive);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    const body = { name, website, domains: split(domains), kind, aliases: split(aliases), ignorePhrases: split(ignore), caseSensitive };
    const ok = brand
      ? await save('put', `/brands/${brand.id}`, body, `${name} saved. Your saved answers were counted again.`)
      : await save('post', '/brands', body, `${name} added. Your saved answers were checked for it too.`);
    setBusy(false);
    if (ok) onClose();
  };

  return (
    <Modal.Root open onOpenChange={(open: boolean) => !open && onClose()}>
      <Modal.Content>
        <Modal.Header><Modal.Title>{brand ? `Edit ${brand.name}` : 'Add a competitor'}</Modal.Title></Modal.Header>
        <Modal.Body>
          <Flex direction="column" alignItems="stretch" gap={4}>
            <Field.Root name="name" required><Field.Label>Name</Field.Label><TextInput value={name} onChange={(e: ChangeEvent<any>) => setName(e.target.value)} /></Field.Root>
            <Field.Root name="website" hint="Used to tell whose site a cited page is on"><Field.Label>Website</Field.Label><TextInput value={website} onChange={(e: ChangeEvent<any>) => setWebsite(e.target.value)} placeholder="example.com" /><Field.Hint /></Field.Root>
            <Field.Root name="domains" hint="Other addresses for the same brand, separated with commas. Pages on them count as this brand's too."><Field.Label>Other domains</Field.Label><TextInput value={domains} onChange={(e: ChangeEvent<any>) => setDomains(e.target.value)} placeholder="example.org, example.dev" /><Field.Hint /></Field.Root>
            {!brand?.isOwn && (
              <Field.Root name="kind"><Field.Label>Kind</Field.Label>
                <SingleSelect value={kind} onChange={(v: string | number) => setKind(String(v))}>
                  {['Headless', 'Enterprise', 'General'].map((k) => <SingleSelectOption key={k} value={k}>{k}</SingleSelectOption>)}
                </SingleSelect>
              </Field.Root>
            )}
            <Field.Root name="aliases" hint="Separate with commas"><Field.Label>Other spellings to count</Field.Label><TextInput value={aliases} onChange={(e: ChangeEvent<any>) => setAliases(e.target.value)} placeholder="AEM, Adobe AEM" /><Field.Hint /></Field.Root>
            <Field.Root name="ignore" hint="For names that are also ordinary words, such as sanity check"><Field.Label>Phrases to ignore</Field.Label><TextInput value={ignore} onChange={(e: ChangeEvent<any>) => setIgnore(e.target.value)} /><Field.Hint /></Field.Root>
            <Checkbox checked={caseSensitive} onCheckedChange={(v: boolean | string) => setCase(v === true)}>Only count it with the same capital letters</Checkbox>
          </Flex>
        </Modal.Body>
        <Modal.Footer>
          <Modal.Close><Button variant="tertiary">Cancel</Button></Modal.Close>
          <Button onClick={submit} loading={busy} disabled={!name.trim()}>{brand ? 'Save' : 'Add competitor'}</Button>
        </Modal.Footer>
      </Modal.Content>
    </Modal.Root>
  );
};

export const Competitors = () => {
  const { settings, version, canEdit, save } = useShared();
  const { query } = useFilters();
  const palette = usePalette();
  const [editing, setEditing] = useState<Brand | 'new' | null>(null);
  const { data, error } = useApi<OverviewData>(`/overview?${query}&v=${version}`);
  if (error && !data) return <LoadError message={error} />;
  const brands = data ? [...data.brands].sort((a, b) => (b.visibility ?? 0) - (a.visibility ?? 0)) : [];
  const label = (id: string) => settings.providers.find((p) => p.id === id)?.label ?? id;

  const exportCsv = () =>
    data && downloadCsv('aeo-brands.csv', [
      ['Brand', 'Kind', 'Answers naming it', 'Share', 'Likely low', 'Likely high', 'Change', ...data.providers.map(label), 'Average place', 'Positive', 'Neutral', 'Negative'],
      ...brands.map((b) => [b.name, b.kind, b.answers, b.visibility, b.range?.[0], b.range?.[1], b.change, ...data.providers.map((p) => b.byProvider[p]), b.position, b.tone.positive, b.tone.neutral, b.tone.negative]),
    ]);

  return (
    <Screen title="Competitors" subtitle="Every saved answer is checked for all of these names" action={canEdit ? <Button startIcon={<Plus />} onClick={() => setEditing('new')}>Add competitor</Button> : undefined}>
      <Flex justifyContent="space-between" gap={3} wrap="wrap"><FilterBar /><Button variant="tertiary" startIcon={<Download />} onClick={exportCsv} disabled={!data?.answers}>Export</Button></Flex>
      {!data ? <Loading /> : (
        <Card>
          <Scroll>
            <DataTable>
              <thead>
                <tr>
                  <th scope="col">Brand</th><th scope="col">Kind</th><th scope="col" className="n">Named in</th><th scope="col" className="n">Change</th>
                  {data.providers.map((p) => <th scope="col" key={p} className="n">{label(p)}</th>)}
                  <th scope="col" className="n">Average place</th><th scope="col">Tone</th>{canEdit && <th aria-label="Edit" />}
                </tr>
              </thead>
              <tbody>
                {brands.map((b: BrandStats) => {
                  const total = b.tone.positive + b.tone.neutral + b.tone.negative;
                  return (
                    <tr key={b.id}>
                      <td><b>{b.name}</b>{b.isOwn && <You>You</You>}<br /><Muted>{[b.website, ...(b.domains ?? [])].filter(Boolean).join(', ')}</Muted></td>
                      <td><Tag>{b.kind}</Tag></td>
                      <td className="n" title={b.range ? `Likely between ${percent(b.range[0])} and ${percent(b.range[1])}` : undefined}><b>{percent(b.visibility)}</b></td>
                      <td className="n"><Change value={b.change} plain={!b.isOwn} /></td>
                      {data.providers.map((p) => <td key={p} className="n">{percent(b.byProvider[p])}</td>)}
                      <td className="n">{b.position ? b.position.toFixed(1) : '–'}</td>
                      <td>
                        {total ? (
                          <Flex gap={2} title={`${b.tone.positive} positive, ${b.tone.neutral} neutral, ${b.tone.negative} negative`}>
                            <ToneBar aria-hidden>{[b.tone.positive, b.tone.neutral, b.tone.negative].map((n, i) => (n ? <i key={i} style={{ flex: n, background: palette.tones[i] }} /> : null))}</ToneBar>
                            <Muted style={{ whiteSpace: 'nowrap' }}>{percent(b.positive)} positive</Muted>
                          </Flex>
                        ) : <Muted>Not scored</Muted>}
                      </td>
                      {canEdit && (
                        <td className="n">
                          <Flex gap={1} justifyContent="flex-end">
                            <IconButton label={`Edit ${b.name}`} variant="ghost" onClick={() => setEditing(b)}><Pencil /></IconButton>
                            {!b.isOwn && <ConfirmDelete label={`Remove ${b.name}`} message={`Stop tracking ${b.name}? The saved answers stay, so if you add it back later you will see how often it was named. Its past tone scores will not come back.`} onConfirm={() => save('del', `/brands/${b.id}`, null, `${b.name} removed`)} />}
                          </Flex>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </DataTable>
          </Scroll>
        </Card>
      )}
      <Muted>Answers are saved in full, so a competitor you add today is counted in your past answers too, with no new API calls. {data?.answers ? `This view covers ${count(data.answers, 'answer')}.` : ''}</Muted>
      {editing && <BrandDialog brand={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
    </Screen>
  );
};
