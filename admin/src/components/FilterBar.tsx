import { SingleSelect, SingleSelectOption } from '@strapi/design-system';
import { styled } from 'styled-components';

import { useFilters, type FilterKey } from '../lib/hooks';
import { useShared } from '../lib/shared';

const Bar = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  > div {
    width: 190px;
  }
  @media (max-width: 640px) {
    > div {
      width: calc(50% - 5px);
    }
  }
`;

const ALL = 'all';

export const FilterBar = ({ hide = [] }: { hide?: FilterKey[] }) => {
  const { values, set } = useFilters();
  const { settings } = useShared();
  const pick = (key: FilterKey, label: string, options: [string, string][]) =>
    hide.includes(key) ? null : (
      <div>
        <SingleSelect aria-label={label} value={values[key] || ALL} onChange={(v: string | number) => set(key, v === ALL ? '' : String(v))}>
          {options.map(([value, text]) => (
            <SingleSelectOption key={value} value={value}>
              {text}
            </SingleSelectOption>
          ))}
        </SingleSelect>
      </div>
    );
  return (
    <Bar>
      {pick('days', 'Period', [['7', 'Last 7 days'], ['14', 'Last 14 days'], ['30', 'Last 30 days'], ['90', 'Last 90 days']])}
      {pick('provider', 'AI model', [[ALL, 'All AI models'], ...settings.providers.map((p): [string, string] => [p.id, p.label])])}
      {pick('topic', 'Topic', [[ALL, 'All topics'], ...settings.topics.map((t): [string, string] => [t, t])])}
      {pick('wording', 'Prompt wording', [[ALL, 'All prompts'], ['plain', 'Prompts naming no brand'], ['branded', 'Prompts naming a brand']])}
    </Bar>
  );
};
