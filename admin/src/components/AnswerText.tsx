import { Fragment, type ReactNode } from 'react';

import { styled } from 'styled-components';

import type { AnswerItem } from '../lib/types';

const Body = styled.div`
  max-width: 76ch;
  font-size: 14px;
  line-height: 1.6;
  overflow-wrap: anywhere;
  p,
  li,
  h4 {
    margin: 0 0 8px;
  }
  h4 {
    font-weight: 600;
    font-size: 15px;
  }
  li {
    list-style: disc;
    margin-left: 20px;
  }
  a {
    color: ${({ theme }) => (theme as any).colors.primary600};
  }
  mark {
    padding: 0 3px;
    border-radius: 3px;
    font-weight: 600;
    color: ${({ theme }) => (theme as any).colors.primary700};
    background: ${({ theme }) => (theme as any).colors.primary100};
  }
`;

const isHttp = (url: string) => /^https?:\/\//i.test(url);

/**
 * Shows an answer with light Markdown and the brand names marked. Everything is rendered
 * as React text, never as HTML, because the answer comes from outside.
 */
export const AnswerText = ({ item }: { item: Pick<AnswerItem, 'text' | 'spans'> }) => {
  const { text, spans } = item;

  const marked = (start: number, end: number): ReactNode[] => {
    const out: ReactNode[] = [];
    let at = start;
    for (const s of spans) {
      if (s.start < at || s.end > end) continue;
      if (s.start > at) out.push(text.slice(at, s.start));
      out.push(<mark key={s.start}>{text.slice(s.start, s.end)}</mark>);
      at = s.end;
    }
    if (at < end) out.push(text.slice(at, end));
    return out;
  };

  const inline = (start: number, end: number): ReactNode[] => {
    const out: ReactNode[] = [];
    const pattern = /\*\*|\[([^\]\n]*)\]\(([^)\s]*)[^)\n]*\)/g;
    const slice = text.slice(start, end);
    let at = 0;
    let bold = false;
    const push = (from: number, to: number) => {
      if (from >= to) return;
      const nodes = marked(start + from, start + to);
      out.push(bold ? <strong key={from}>{nodes}</strong> : <Fragment key={from}>{nodes}</Fragment>);
    };
    for (const m of slice.matchAll(pattern)) {
      push(at, m.index!);
      if (m[0] === '**') bold = !bold;
      else {
        const from = start + m.index! + 1;
        const label = marked(from, from + m[1].length);
        out.push(
          isHttp(m[2]) ? (
            <a key={`l${m.index}`} href={m[2]} target="_blank" rel="noopener noreferrer nofollow">
              {label}
            </a>
          ) : (
            <Fragment key={`l${m.index}`}>{label}</Fragment>
          )
        );
      }
      at = m.index! + m[0].length;
    }
    push(at, slice.length);
    return out;
  };

  let offset = 0;
  return (
    <Body>
      {text.split('\n').map((line) => {
        const start = offset;
        offset += line.length + 1;
        if (!line.trim()) return null;
        const prefix = line.match(/^\s*(#{1,6}\s+|[-*•]\s+)/)?.[0] ?? '';
        const nodes = inline(start + prefix.length, start + line.length);
        if (prefix.includes('#')) return <h4 key={start}>{nodes}</h4>;
        return prefix ? <li key={start}>{nodes}</li> : <p key={start}>{nodes}</p>;
      })}
    </Body>
  );
};
