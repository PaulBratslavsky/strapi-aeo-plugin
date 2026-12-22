import { useState } from 'react';

import { Button, Modal } from '@strapi/design-system';
import { Play } from '@strapi/icons';
import { styled } from 'styled-components';

import { count, money } from '../lib/format';
import { useShared } from '../lib/shared';

const Math = styled.p`
  font-size: 20px;
  font-weight: 600;
  line-height: 1.35;
  margin-bottom: 12px;
`;
const Text = styled.p`
  font-size: 14px;
  line-height: 1.5;
  margin-bottom: 8px;
`;
const Progress = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 13px;
  progress {
    width: 130px;
    accent-color: ${({ theme }) => (theme as any).colors.primary600};
  }
`;

export const RunControl = ({ promptId }: { promptId?: string }) => {
  const { settings, status, canRun, start, stop } = useShared();
  const [open, setOpen] = useState(false);
  const ready = settings.providers.filter((p) => p.ready);
  const prompts = promptId ? 1 : settings.activePrompts;
  const calls = prompts * settings.runsPerPrompt * ready.length;

  if (status.running) {
    const done = (status.succeeded ?? 0) + (status.failed ?? 0);
    return (
      <Progress role="status">
        <span>
          {status.stopping ? 'Stopping' : `${done} of ${status.total} answers`}
        </span>
        <progress max={status.total} value={done} aria-label="Run progress" />
        {canRun && (
          <Button variant="tertiary" disabled={status.stopping} onClick={stop}>
            Stop
          </Button>
        )}
      </Progress>
    );
  }
  if (!canRun) return null;
  return (
    <Modal.Root open={open} onOpenChange={setOpen}>
      <Modal.Trigger>
        <Button startIcon={<Play />} disabled={!calls}>
          {promptId ? 'Run this prompt' : 'Run now'}
        </Button>
      </Modal.Trigger>
      <Modal.Content>
        <Modal.Header>
          <Modal.Title>{promptId ? 'Run this prompt now?' : 'Run all active prompts now?'}</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <Math>
            {count(prompts, 'prompt')} × {count(settings.runsPerPrompt, 'run')} × {count(ready.length, 'AI model')} = {count(calls, settings.demo ? 'made-up answer' : 'paid call')}
          </Math>
          {settings.demo ? (
            <Text>Demo mode is on, so this makes no API calls and costs nothing.</Text>
          ) : (
            <>
              <Text>Goes to {ready.map((p) => p.label).join(', ')}. Web searches and tokens are billed to your own accounts.</Text>
              {settings.classifier.enabled && <Text>Each answer also gets one small call to {settings.classifier.model} to read its tone.</Text>}
              {settings.costPerRun !== null && settings.activePrompts > 0 && (
                <Text>
                  <b>About {money((settings.costPerRun * prompts) / settings.activePrompts)}</b>, going by your last answers and the prices in the plugin config.
                </Text>
              )}
            </>
          )}
        </Modal.Body>
        <Modal.Footer>
          <Modal.Close>
            <Button variant="tertiary">Cancel</Button>
          </Modal.Close>
          <Button
            onClick={() => {
              setOpen(false);
              start(promptId ? [promptId] : undefined);
            }}
          >
            {settings.demo ? 'Start' : `Make ${count(calls, 'call')}`}
          </Button>
        </Modal.Footer>
      </Modal.Content>
    </Modal.Root>
  );
};
