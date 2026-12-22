/** Provider error text can repeat part of a key, so strip anything that looks like one. */
export function safeMessage(error: unknown, secrets: (string | undefined)[] = []): string {
  let message = error instanceof Error ? error.message : String(error);
  for (const secret of secrets) if (secret) message = message.split(secret).join('[key]');
  message = message
    .replace(/\bsk-[\w*.-]{4,}/g, '[key]')
    .replace(/\bAIza[\w*-]{4,}/g, '[key]')
    .replace(/\s+/g, ' ');
  return message.slice(0, 500);
}

const statusOf = (error: any): number | undefined => {
  const status = error?.status ?? error?.statusCode;
  return typeof status === 'number' ? status : undefined;
};

/** Errors that will hit every other call too, such as a wrong key or an unknown model. */
export const stopsProvider = (error: unknown) => [401, 402, 403, 404].includes(statusOf(error) ?? 0);
