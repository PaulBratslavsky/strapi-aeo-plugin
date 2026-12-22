import { useRef, useState, type ChangeEvent } from 'react';

import { Button, Flex, Modal, Typography } from '@strapi/design-system';
import { Download, Upload } from '@strapi/icons';
import { useFetchClient, useNotification } from '@strapi/strapi/admin';

import { count, download, errorText } from '../lib/format';
import { useShared } from '../lib/shared';
import { PLUGIN_ID } from '../pluginId';
import { Card, Muted } from './ui';

interface Changes {
  added: number;
  updated: number;
}
interface Result {
  brands: Changes;
  prompts: Changes;
  addedAsCompetitor: string[];
  ownKept: string | null;
}

const size = (items: unknown) => (Array.isArray(items) ? items.length : 0);

/** Moves prompts and brands between Strapi apps as a JSON file. */
export const TransferCard = () => {
  const { canEdit, changed } = useShared();
  const { get, post } = useFetchClient();
  const { toggleNotification } = useNotification();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<{ name: string; data: any } | null>(null);
  const [busy, setBusy] = useState(false);
  const fail = (message: string) => toggleNotification({ type: 'danger', message });

  const save = async () => {
    try {
      const { data } = await get(`/${PLUGIN_ID}/setup`);
      download(`aeo-tracker-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(data, null, 2), 'application/json');
    } catch (error) {
      fail(errorText(error));
    }
  };

  const pick = async (event: ChangeEvent<HTMLInputElement>) => {
    const picked = event.target.files?.[0];
    event.target.value = '';
    if (!picked) return;
    try {
      const data = JSON.parse(await picked.text());
      if (data?.format !== PLUGIN_ID) fail('This is not an AEO Tracker export file');
      else setFile({ name: picked.name, data });
    } catch {
      fail('This file is not valid JSON');
    }
  };

  const load = async () => {
    setBusy(true);
    try {
      const { data } = await post<Result>(`/${PLUGIN_ID}/setup`, file!.data);
      const extra = data.addedAsCompetitor;
      const own = [
        data.ownKept && ` Your own brand, ${data.ownKept}, was left as it is.`,
        extra.length > 0 && ` Added as ${extra.length > 1 ? 'competitors' : 'a competitor'}, because your own brand is already set: ${extra.join(', ')}.`,
      ].filter(Boolean).join('');
      toggleNotification({
        type: 'success',
        message: `Prompts: ${data.prompts.added} added, ${data.prompts.updated} updated. Brands: ${data.brands.added} added, ${data.brands.updated} updated.${own}`,
      });
      setFile(null);
      changed();
    } catch (error: any) {
      const tooBig = (error?.status ?? error?.response?.status) === 413;
      fail(tooBig ? 'This file is larger than this Strapi accepts. Raise jsonLimit for strapi::body in config/middlewares, then try again.' : errorText(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card title="Import and export" note="Move your prompts and brands to another Strapi, or keep a copy">
      <Flex direction="column" alignItems="flex-start" gap={3}>
        <Flex gap={2} wrap="wrap">
          <Button variant="secondary" startIcon={<Download />} onClick={save}>Export</Button>
          {canEdit && <Button variant="secondary" startIcon={<Upload />} onClick={() => input.current?.click()}>Import</Button>}
        </Flex>
        <Muted>The file never contains API keys or saved answers.</Muted>
      </Flex>
      <input ref={input} type="file" accept=".json,application/json" aria-label="Import file" onChange={pick} hidden />
      <Modal.Root open={!!file} onOpenChange={(open: boolean) => !open && !busy && setFile(null)}>
        <Modal.Content>
          <Modal.Header><Modal.Title>Import prompts and brands</Modal.Title></Modal.Header>
          <Modal.Body>
            <Flex direction="column" alignItems="flex-start" gap={3}>
              <Typography><b>{file?.name}</b> has {count(size(file?.data.prompts), 'prompt')} and {count(size(file?.data.brands), 'brand')}.</Typography>
              <Typography>New ones are added. Ones you already have are updated to match the file. Nothing is deleted, and your own brand is left as it is.</Typography>
            </Flex>
          </Modal.Body>
          <Modal.Footer>
            <Modal.Close><Button variant="tertiary" disabled={busy}>Cancel</Button></Modal.Close>
            <Button onClick={load} loading={busy}>Import</Button>
          </Modal.Footer>
        </Modal.Content>
      </Modal.Root>
    </Card>
  );
};
