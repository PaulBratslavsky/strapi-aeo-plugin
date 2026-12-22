import { useState, type ChangeEvent, type FormEvent } from 'react';

import { Box, Button, Field, Flex, TextInput, Typography } from '@strapi/design-system';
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
  const path = `/${PLUGIN_ID}/keys/${row.id}`;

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

const Keys = () => {
  const { data, error, reload } = useApi<{ demo: boolean; providers: KeyRow[] }>('/keys');
  if (error) return <Page.Error />;
  if (!data) return <Page.Loading />;
  return (
    <Page.Main>
      <Page.Title>API keys | AEO Tracker</Page.Title>
      <Layouts.Header title="API keys" subtitle="A key saved here is used instead of the one in .env. It is encrypted and never shown again." />
      <Layouts.Content>
        <Box background="neutral0" hasRadius shadow="tableShadow" padding={6}>
          <Flex direction="column" alignItems="stretch" gap={6}>
            {data.demo && <Typography textColor="warning700">Demo mode is on. Keys saved here are used once you switch it off.</Typography>}
            {data.providers.map((row) => (
              <KeyField key={row.id} row={row} onChange={reload} />
            ))}
          </Flex>
        </Box>
      </Layouts.Content>
    </Page.Main>
  );
};

const ApiKeys = () => (
  <Page.Protect permissions={PERMISSIONS.settings as any}>
    <Keys />
  </Page.Protect>
);

export default ApiKeys;
