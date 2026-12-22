import type { ReportSection } from './types';

const line = (text: string) => text.replace(/\s+/g, ' ').trim();
const cell = (text: string) => line(text).replace(/\|/g, '\\|');
const row = (cells: string[]) => `| ${cells.map(cell).join(' | ')} |`;

export function toMarkdown(title: string, subtitle: string, notices: string[], sections: ReportSection[]) {
  const parts = [`# ${line(title)}`, line(subtitle), ...notices.map((n) => `> **${line(n)}**`)];
  for (const s of sections) {
    parts.push(`## ${line(s.title)}`);
    if (s.text) parts.push(...s.text.map(line));
    if (s.table) parts.push([row(s.table.head), row(s.table.head.map(() => '---')), ...s.table.rows.map(row)].join('\n'));
    if (s.bullets) parts.push(s.bullets.map((b) => `- ${line(b)}`).join('\n'));
  }
  return `${parts.join('\n\n')}\n`;
}

const PRINT = `
  body { font: 12px/1.5 -apple-system, "Segoe UI", Roboto, Arial, sans-serif; color: #212134; margin: 0; }
  h1 { font-size: 22px; margin: 0 0 4px; } h2 { font-size: 15px; margin: 20px 0 6px; break-after: avoid; }
  p { margin: 0 0 6px; } p[role=note] { font-weight: 600; border: 1px solid #212134; padding: 6px 8px; margin: 8px 0; } ul { margin: 0; padding-left: 18px; } li { margin-bottom: 3px; }
  table { width: 100%; border-collapse: collapse; margin-top: 6px; } tr { break-inside: avoid; }
  th, td { text-align: left; padding: 4px 8px 4px 0; border-bottom: 1px solid #dcdce4; }
  @page { margin: 18mm; }
`;

/** Prints only the report. The admin's own scrolling layout would cut it off after one page. */
export function printReport(report: HTMLElement, title: string) {
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.style.cssText = 'position:fixed;width:0;height:0;border:0;visibility:hidden';
  document.body.appendChild(frame);
  const doc = frame.contentDocument!;
  const style = doc.createElement('style');
  style.textContent = PRINT;
  doc.title = title;
  doc.head.appendChild(style);
  doc.body.appendChild(doc.importNode(report, true));
  frame.contentWindow!.addEventListener('afterprint', () => setTimeout(() => frame.remove(), 500));
  frame.contentWindow!.focus();
  frame.contentWindow!.print();
}
