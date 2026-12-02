import { query } from '../config/db.js';

export async function writeAudit({ userId = null, action, module, entityId = null, details = null, req = null }) {
  try {
    await query(
      `INSERT INTO audit_logs (user_id, action, module, entity_id, details, ip_address, user_agent)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        userId,
        action,
        module,
        entityId ? String(entityId) : null,
        details ? JSON.stringify(details) : null,
        req?.ip || null,
        req?.headers?.['user-agent'] || null,
      ],
    );
  } catch (error) {
    // Audit failures must never break the business operation.
    console.error('Failed to write audit log:', error.message);
  }
}

export const auditFromRequest = (req, action, module, entityId = null, details = null) =>
  writeAudit({ userId: req.user?.id || null, action, module, entityId, details, req });
