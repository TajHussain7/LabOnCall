import { Prisma } from '@prisma/client';
import { prisma } from '../db/prisma.js';

export interface AuditEntry {
  userId?: bigint | null;
  action: string;
  entityType: string;
  entityId?: string | number | bigint | null;
  beforeData?: unknown;
  afterData?: unknown;
  ipAddress?: string | null;
}

export async function writeAuditLog(
  entry: AuditEntry,
  tx?: Prisma.TransactionClient,
): Promise<void> {
  const client = tx ?? prisma;
  await client.auditLog.create({
    data: {
      userId: entry.userId ?? null,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId !== undefined && entry.entityId !== null ? String(entry.entityId) : null,
      beforeData: entry.beforeData !== undefined ? (JSON.parse(JSON.stringify(entry.beforeData, (_k, v) => (typeof v === 'bigint' ? v.toString() : v))) as Prisma.InputJsonValue) : Prisma.JsonNull,
      afterData: entry.afterData !== undefined ? (JSON.parse(JSON.stringify(entry.afterData, (_k, v) => (typeof v === 'bigint' ? v.toString() : v))) as Prisma.InputJsonValue) : Prisma.JsonNull,
      ipAddress: entry.ipAddress ?? null,
    },
  });
}
