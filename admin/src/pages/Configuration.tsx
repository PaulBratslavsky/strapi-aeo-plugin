import { useState, type ChangeEvent, type FormEvent } from 'react';

import { Box, Button, Field, Flex, TextInput, Toggle, Typography } from '@strapi/design-system';
import { Layouts, Page, useFetchClient, useNotification } from '@strapi/strapi/admin';

import { errorText } from '../lib/format';
import { useApi } from '../lib/hooks';
import { PERMISSIONS } from '../permissions';
import { PLUGIN_ID } from '../pluginId';

interface KeyRow {
  id: string;
  label: string;
  envVar: string;
  source: 'admin' | 'config' | null;
  unreadable: boolean;
}

const describe = (row: KeyRow) => {
  if (row.unreadable) return 'The saved key can no longer be read, because the app secret changed. Enter it again.';
  if (row.source === 'admin') return `Using the key saved here. Remove it to go back to ${row.envVar}.`;
  if (row.source === 'config') return 'Using the key from .env or the config file. Save one here to replace it.';
  return `No key yet. Save one here, or set ${row.envVar} in .env.`;
};

const KeyField = ({ row, onChange }: { row: KeyRow; onChange: () => void }) => {
  const { put, del } = useFetchClient();
  const { toggleNotification } = useNotification();
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const path = `/${PLUGIN_ID}/configuration/keys/${row.id}`;

  const send = async (request: () => Promise<unknown>, message: string) => {
    setBusy(true);
    try {
      await request();
      setValue('');
      onChange();
      toggleNotification({ type: 'success', message });
    } catch (error) {
      toggleNotification({ type: 'danger', message: errorText(error) });
    } finally {
      setBusy(false);
    }
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (value.trim()) send(() => put(path, { apiKey: value }), `${row.label} key saved`);
  };

  return (
    <form onSubmit={submit}>
      <Field.Root name={row.id} hint={describe(row)}>
        <Field.Label>{`${row.label} API key`}</Field.Label>
        <Flex gap={2} alignItems="center">
          <Box flex="1">
            <TextInput
              type="password"
              autoComplete="new-password"
              placeholder={row.source === 'admin' ? 'Saved. Enter a new key to replace it' : 'Paste a key'}
              value={value}
              onChange={(event: ChangeEvent<HTMLInputElement>) => setValue(event.target.value)}
            />
          </Box>
          <Button type="submit" size="L" loading={busy} disabled={!value.trim()}>
            Save
          </Button>
          {(row.source === 'admin' || row.unreadable) && (
            <Button type="button" size="L" variant="danger-light" disabled={busy} onClick={() => send(() => del(path), `${row.label} key removed`)}>
              Remove
            </Button>
          )}
        </Flex>
        <Field.Hint />
      </Field.Root>
    </form>
  );
};

const DemoField = ({ demo, schedule, onChange }: { demo: boolean; schedule: boolean; onChange: () => void }) => {
  const { put } = useFetchClient();
  const { toggleNotification } = useNotification();
  const [busy, setBusy] = useState(false);

  const change = async (event: ChangeEvent<HTMLInputElement>) => {
    const next = event.target.checked;
    setBusy(true);
    try {
      const { data } = await put<{ demo: boolean }>(`/${PLUGIN_ID}/configuration/demo`, { demo: next });
      toggleNotification({ type: 'success', message: data.demo ? 'Demo mode is on' : 'Demo mode is off. Runs now make paid calls.' });
    } catch (error) {
      toggleNotification({ type: 'danger', message: errorText(error) });
    } finally {
      // Show what is saved now, whether or not the change went through.
      onChange();
      setBusy(false);
    }
  };

  const hint = demo
    ? 'The dashboard shows made-up answers, and runs make no API calls. Your real answers are kept. It can only be switched while no run is going.'
    : `The dashboard shows your real answers, and runs make paid calls with the keys below. It can only be switched while no run is going.${schedule ? ' The schedule is on, so runs also start by themselves.' : ''}`;
  return (
    <Field.Root name="demo" hint={hint}>
      <Field.Label>Demo mode</Field.Label>
      <Toggle onLabel="On" offLabel="Off" checked={demo} disabled={busy} onChange={change} />
      <Field.Hint />
    </Field.Root>
  );
};

const Settings = () => {
  const { data, error, reload } = useApi<{ demo: boolean; schedule: boolean; providers: KeyRow[] }>('/configuration');
  if (error) return <Page.Error />;
  if (!data) return <Page.Loading />;
  return (
    <Page.Main>
      <Page.Title>Configuration | AEO Tracker</Page.Title>
      <Layouts.Header title="AEO Tracker" subtitle="What you set here is used instead of .env and the config file, with no restart." />
      <Layouts.Content>
        <Flex direction="column" alignItems="stretch" gap={6}>
          <Box background="neutral0" hasRadius shadow="tableShadow" padding={6}>
            <DemoField demo={data.demo} schedule={data.schedule} onChange={reload} />
          </Box>
          <Box background="neutral0" hasRadius shadow="tableShadow" padding={6}>
            <Flex direction="column" alignItems="stretch" gap={6}>
              <Flex direction="column" alignItems="flex-start" gap={1}>
                <Typography variant="delta" tag="h2">API keys</Typography>
                <Typography textColor="neutral600">Keys are encrypted and never shown again.{data.demo ? ' They are not used while demo mode is on.' : ''}</Typography>
              </Flex>
              {data.providers.map((row) => (
                <KeyField key={row.id} row={row} onChange={reload} />
              ))}
            </Flex>
          </Box>
        </Flex>
      </Layouts.Content>
    </Page.Main>
  );
};

const Configuration = () => (
  <Page.Protect permissions={PERMISSIONS.settings as any}>
    <Settings />
  </Page.Protect>
);

export default Configuration;
