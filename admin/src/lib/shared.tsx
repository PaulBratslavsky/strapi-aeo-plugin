import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';

import { Page, useFetchClient, useNotification, useRBAC } from '@strapi/strapi/admin';

import { PERMISSIONS } from '../permissions';
import { PLUGIN_ID } from '../pluginId';
import { errorText } from './format';
import { useApi } from './hooks';
import type { RunStatus, Settings } from './types';

interface Shared {
  settings: Settings;
  status: RunStatus;
  canEdit: boolean;
  canRun: boolean;
  /** Goes up when saved answers, prompts or brands change, so pages know to load again. */
  version: number;
  changed: () => void;
  start: (promptIds?: string[]) => Promise<void>;
  stop: () => Promise<void>;
  /** Sends a change to the server and shows the outcome. True when it worked. */
  save: (method: 'post' | 'put' | 'del', path: string, body: unknown, done?: string) => Promise<boolean>;
}

const Context = createContext<Shared | null>(null);
export const useShared = () => useContext(Context)!;

const POLL_MS = 2500;

export const SharedProvider = ({ children }: { children: ReactNode }) => {
  const client = useFetchClient();
  const clientRef = useRef(client);
  clientRef.current = client;
  const { toggleNotification } = useNotification();
  const { allowedActions } = useRBAC([...PERMISSIONS.edit, ...PERMISSIONS.run] as any);
  const [version, setVersion] = useState(0);
  const { data: settings, error, reload } = useApi<Settings>('/settings');
  const [status, setStatus] = useState<RunStatus>({ running: false });

  const changed = useCallback(() => {
    setVersion((v) => v + 1);
    reload();
  }, [reload]);

  const wasRunning = useRef(false);
  useEffect(() => {
    let live = true;
    const check = () =>
      clientRef.current
        .get(`/${PLUGIN_ID}/runs/status`)
        .then(({ data }: any) => {
          if (!live) return;
          setStatus(data);
          if (wasRunning.current && !data.running) changed();
          wasRunning.current = data.running;
        })
        .catch(() => undefined);
    check();
    const timer = setInterval(() => (wasRunning.current ? check() : undefined), POLL_MS);
    // Notice runs started elsewhere, such as the schedule, without asking all the time.
    const slow = setInterval(check, 30_000);
    return () => {
      live = false;
      clearInterval(timer);
      clearInterval(slow);
    };
  }, [changed]);

  const save: Shared['save'] = async (method, path, body, done) => {
    try {
      if (method === 'del') await clientRef.current.del(`/${PLUGIN_ID}${path}`);
      else await clientRef.current[method](`/${PLUGIN_ID}${path}`, body);
      if (done) toggleNotification({ type: 'success', message: done });
      changed();
      return true;
    } catch (e) {
      toggleNotification({ type: 'danger', message: errorText(e) });
      return false;
    }
  };

  const start = async (promptIds?: string[]) => {
    try {
      // Says which kind of run was confirmed, so a mode switched meanwhile starts nothing.
      const { data } = await clientRef.current.post<RunStatus>(`/${PLUGIN_ID}/runs`, { ...(promptIds ? { promptIds } : {}), demo: settings?.demo });
      wasRunning.current = true;
      setStatus(data);
    } catch (e) {
      toggleNotification({ type: 'danger', message: errorText(e) });
      changed();
    }
  };

  const stop = async () => {
    setStatus((s) => ({ ...s, stopping: true }));
    await save('post', '/runs/stop', {}, 'Run stopped. The answers so far are kept.');
    wasRunning.current = false;
    setStatus({ running: false });
  };

  if (error && !settings) return <Page.Error />;
  if (!settings) return <Page.Loading />;
  return (
    <Context.Provider value={{ settings, status, canEdit: !!allowedActions.canEdit, canRun: !!allowedActions.canRun, version, changed, start, stop, save }}>
      {children}
    </Context.Provider>
  );
};
