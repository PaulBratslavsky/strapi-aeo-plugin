import { errors } from '@strapi/utils';

const { ValidationError } = errors;
export const FORMAT = 'aeo-tracker';
export const VERSION = 1;
const MOST = { brands: 200, prompts: 1000 };

const keyOf = (value: unknown) => (typeof value === 'string' ? value.trim().toLowerCase() : '');

/** Checks the outside of an exported file and drops repeats. Each item is checked when it is saved. */
export function readTransfer(input: any): { brands: any[]; prompts: any[] } {
  if (input?.format !== FORMAT) throw new ValidationError('This is not an AEO Tracker export file');
  if (input.version !== VERSION) throw new ValidationError('This file was made by a different version of AEO Tracker');
  const read = (name: 'brands' | 'prompts', field: string) => {
    const items = input[name] ?? [];
    if (!Array.isArray(items)) throw new ValidationError(`The ${name} in this file are not a list`);
    if (items.length > MOST[name]) throw new ValidationError(`A file can hold up to ${MOST[name]} ${name}`);
    const seen = new Set<string>();
    return items.filter((item: any) => {
      const key = keyOf(item?.[field]);
      if (!key) throw new ValidationError(`One of the ${name} in this file has no ${field}`);
      return !seen.has(key) && seen.add(key);
    });
  };
  return { brands: read('brands', 'name'), prompts: read('prompts', 'text') };
}
