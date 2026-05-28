import { prisma } from "./prisma";

export async function logAudit({
  actorId,
  action,
  entity,
  entityId,
  details,
}: {
  actorId?: string | null;
  action: string;
  entity: string;
  entityId?: string | null;
  details?: string;
}) {
  try {
    await prisma.auditLog.create({
      data: {
        actorId,
        action,
        entity,
        entityId,
        details,
      },
    });
  } catch (error) {
    console.error("Audit log failed", error);
  }
}
