import type { ReactNode } from 'react';

import { Loader } from '@strapi/design-system';
import { styled } from 'styled-components';

import { points } from '../lib/format';
import { usePalette } from '../lib/hooks';

export const Stack = styled.div<{ $gap?: number }>`
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: ${({ $gap = 20 }) => $gap}px;
`;

export const Columns = styled.div<{ $wide?: string }>`
  display: grid;
  gap: 20px;
  grid-template-columns: ${({ $wide = '1fr 1fr' }) => $wide.split(' ').map((w) => `minmax(0, ${w})`).join(' ')};
  @media (max-width: 1080px) {
    grid-template-columns: minmax(0, 1fr);
  }
`;

const CardBox = styled.section`
  background: ${({ theme }) => (theme as any).colors.neutral0};
  border: 1px solid ${({ theme }) => (theme as any).colors.neutral150};
  border-radius: 8px;
  padding: 22px 24px;
  min-width: 0;
  color: ${({ theme }) => (theme as any).colors.neutral800};
  font-size: 14px;
  line-height: 1.45;
  @media (max-width: 640px) {
    padding: 18px 16px;
  }
`;

const CardHead = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  flex-wrap: wrap;
  gap: 10px 16px;
  margin-bottom: 16px;
  h2 {
    font-size: 16px;
    font-weight: 600;
    line-height: 1.3;
  }
`;

export const Muted = styled.span`
  color: ${({ theme }) => (theme as any).colors.neutral600};
  font-size: 13px;
`;

export const Card = ({ title, note, action, children }: { title?: string; note?: ReactNode; action?: ReactNode; children: ReactNode }) => (
  <CardBox>
    {title && (
      <CardHead>
        <div>
          <h2>{title}</h2>
          {note && <Muted>{note}</Muted>}
        </div>
        {action}
      </CardHead>
    )}
    {children}
  </CardBox>
);

export const Scroll = styled.div`
  overflow-x: auto;
`;

export const DataTable = styled.table`
  width: 100%;
  border-collapse: collapse;
  font-size: 14px;
  color: ${({ theme }) => (theme as any).colors.neutral800};
  th {
    text-align: left;
    white-space: nowrap;
    font-size: 12px;
    font-weight: 600;
    padding: 8px 12px;
    color: ${({ theme }) => (theme as any).colors.neutral600};
    border-bottom: 1px solid ${({ theme }) => (theme as any).colors.neutral150};
  }
  td {
    padding: 12px;
    vertical-align: middle;
    border-bottom: 1px solid ${({ theme }) => (theme as any).colors.neutral150};
  }
  tbody tr:last-child td {
    border-bottom: 0;
  }
  .n {
    text-align: right;
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
  }
  a {
    color: inherit;
    font-weight: 600;
    text-decoration: none;
  }
  a:hover {
    text-decoration: underline;
  }
`;

export const Tag = styled.span`
  display: inline-block;
  font-size: 12px;
  line-height: 1.4;
  padding: 2px 8px;
  border-radius: 4px;
  white-space: nowrap;
  color: ${({ theme }) => (theme as any).colors.neutral600};
  background: ${({ theme }) => (theme as any).colors.neutral100};
`;

export const You = styled(Tag)`
  font-weight: 600;
  margin-left: 8px;
  color: ${({ theme }) => (theme as any).colors.primary700};
  background: ${({ theme }) => (theme as any).colors.primary100};
`;

export const Dot = styled.i<{ $color: string }>`
  display: inline-block;
  flex: none;
  width: 10px;
  height: 10px;
  border-radius: 50%;
  margin-right: 8px;
  background: ${({ $color }) => $color};
`;

/** plain leaves out the red and green, because a rival going up is not good news. */
export const Change = ({ value, plain }: { value: number | null; plain?: boolean }) => {
  const palette = usePalette();
  if (value === null) return <Muted>No earlier answers</Muted>;
  if (Math.round(value * 100) === 0) return <Muted>No change</Muted>;
  const up = value > 0;
  return (
    <span style={{ color: plain ? undefined : up ? palette.good : palette.bad, fontSize: 13, whiteSpace: 'nowrap' }}>
      {up ? '▲' : '▼'} {points(value)}
      <span style={{ position: 'absolute', clip: 'rect(0 0 0 0)', width: 1, height: 1, overflow: 'hidden' }}>{up ? ' up' : ' down'}</span>
    </span>
  );
};

const Center = styled.div`
  display: grid;
  place-items: center;
  gap: 10px;
  text-align: center;
  padding: 48px 20px;
  color: ${({ theme }) => (theme as any).colors.neutral600};
  font-size: 14px;
  line-height: 1.5;
  strong {
    display: block;
    font-size: 17px;
    color: ${({ theme }) => (theme as any).colors.neutral800};
  }
  p {
    max-width: 52ch;
  }
`;

export const Empty = ({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) => (
  <Card>
    <Center>
      <strong>{title}</strong>
      {children && <p>{children}</p>}
      {action}
    </Center>
  </Card>
);

export const Loading = () => (
  <Center>
    <Loader>Loading</Loader>
  </Center>
);

export const Notice = styled.div`
  font-size: 14px;
  line-height: 1.45;
  padding: 12px 16px;
  border-radius: 6px;
  color: ${({ theme }) => (theme as any).colors.warning700};
  background: ${({ theme }) => (theme as any).colors.warning100};
  border: 1px solid ${({ theme }) => (theme as any).colors.warning200};
`;
