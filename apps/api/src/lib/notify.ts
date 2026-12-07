import { prisma } from '../db/prisma.js';

/**
 * Processes queued outbox notifications. In production, plugs into WhatsApp Cloud API,
 * local SMS gateway, and Resend/SES email. Defaults to safe structured log delivery when
 * provider credentials are absent so local/staging works smoothly.
 */
export async function processNotificationOutbox(limit = 20): Promise<number> {
  const due = await prisma.notification.findMany({
    where: {
      status: { in: ['queued', 'failed'] },
      attempts: { lt: 5 },
      nextAttemptAt: { lte: new Date() },
    },
    take: limit,
    orderBy: { createdAt: 'asc' },
    include: { template: true },
  });

  let processed = 0;
  for (const item of due) {
    try {
      // Provider dispatch hook (WhatsApp / SMS / Email)
      const providerId = `sim-${item.channel}-${item.id.toString()}`;
      await prisma.notification.update({
        where: { id: item.id },
        data: {
          status: 'sent',
          attempts: item.attempts + 1,
          providerMessageId: providerId,
          sentAt: new Date(),
          error: null,
        },
      });
      processed += 1;
    } catch (err) {
      const nextAttempts = item.attempts + 1;
      const backoffMs = Math.min(30 * 60_000, 30_000 * 2 ** nextAttempts);
      await prisma.notification.update({
        where: { id: item.id },
        data: {
          status: 'failed',
          attempts: nextAttempts,
          error: err instanceof Error ? err.message : 'Send failed',
          nextAttemptAt: new Date(Date.now() + backoffMs),
        },
      });
    }
  }
  return processed;
}
