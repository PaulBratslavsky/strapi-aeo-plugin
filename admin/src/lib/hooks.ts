import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { useFetchClient } from '@strapi/strapi/admin';
import { useSearchParams } from 'react-router-dom';
import { useTheme } from 'styled-components';

import { PLUGIN_ID } from '../pluginId';
import { errorText } from './format';

/** Loads a plugin endpoint, keeps the last good data while reloading, drops late replies. */
export function useApi<T>(path: string | null) {
  const { get } = useFetchClient();
  const getRef = useRef(get);
  getRef.current = get;
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!path) return undefined;
    let live = true;
    getRef
      .current(`/${PLUGIN_ID}${path}`)
      .then((r: any) => {
        if (!live) return;
        setData(r.data);
        setError(null);
      })
      .catch((e: any) => live && e?.name !== 'AbortError' && setError(errorText(e)));
    return () => {
      live = false;
    };
  }, [path, version]);

  return { data, error, reload: useCallback(() => setVersion((v) => v + 1), []) };
}

const KEYS = ['provider', 'topic', 'wording', 'days'] as const;
export type FilterKey = (typeof KEYS)[number];

/** Filters live in the address, so they carry between pages and can be shared as a link. */
export function useFilters() {
  const [params, setParams] = useSearchParams();
  const values = Object.fromEntries(KEYS.map((k) => [k, params.get(k) ?? (k === 'days' ? '30' : '')])) as Record<FilterKey, string>;
  const set = (key: FilterKey, value: string) =>
    setParams(
      (old) => {
        const next = new URLSearchParams(old);
        if (value) next.set(key, value);
        else next.delete(key);
        next.delete('page');
        return next;
      },
      { replace: true }
    );
  const query = new URLSearchParams({
    ...Object.fromEntries(Object.entries(values).filter(([, v]) => v)),
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  }).toString();
  const kept = new URLSearchParams(Object.entries(values).filter(([k, v]) => v && params.has(k))).toString();
  return { values, set, query, keep: kept ? `?${kept}` : '' };
}

const LIGHT = { series: ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac'], heat: '37, 125, 224', good: '#006c10', bad: '#b72b1a', tones: ['#0aac23', '#c2c2c2', '#dc3c3d'] };
const DARK = { series: ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b'], heat: '51, 140, 237', good: '#53c556', bad: '#ee8579', tones: ['#0aac23', '#666687', '#dc3c3d'] };

export function usePalette() {
  const theme = useTheme() as any;
  return useMemo(() => (theme.colors.neutral0.toLowerCase() === '#ffffff' ? LIGHT : DARK), [theme]);
}

export function useWidth<E extends HTMLElement>() {
  const ref = useRef<E>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    if (!ref.current) return undefined;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}
