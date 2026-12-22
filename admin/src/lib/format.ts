export const percent = (value: number | null | undefined) =>
  value === null || value === undefined ? '–' : `${Math.round(value * 100)}%`;

export const points = (change: number) => {
  const p = Math.round(Math.abs(change) * 100);
  return `${p} ${p === 1 ? 'pt' : 'pts'}`;
};

export const money = (value: number) => (value > 0 && value < 0.01 ? 'under $0.01' : `$${value.toFixed(2)}`);

export const count = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`;

export const when = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

/** Days arrive as YYYY-MM-DD in the viewer's zone, so read them as plain dates. */
export const dayLabel = (day: string) =>
  new Date(`${day}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

export const errorText = (error: any): string =>
  error?.response?.data?.error?.message ?? error?.message ?? 'Something went wrong';

/** Cells starting with these can run as formulas in a spreadsheet, so they get a leading quote. */
const cell = (value: unknown) => {
  const text = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return `"${safe.replace(/"/g, '""')}"`;
};

export const downloadCsv = (name: string, rows: unknown[][]) =>
  download(name, rows.map((r) => r.map(cell).join(',')).join('\n'), 'text/csv;charset=utf-8');

export function download(name: string, text: string, type: string) {
  const blob = new Blob([text], { type });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
