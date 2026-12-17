import { supabase } from './supabaseClient';
import { User } from '../types';

export type AuditEntityType =
  | 'entry'
  | 'accountability'
  | 'contract'
  | 'reprogrammed_balance'
  | 'reconciliation'
  | 'closure'
  | 'planning'
  | 'school'
  | 'supplier'
  | 'user'
  | 'permission'
  | 'settings';

export type AuditAction =
  | 'CREATE'
  | 'UPDATE'
  | 'DELETE'
  | 'DELETE_LOCKED'
  | 'BULK_DELETE'
  | 'BULK_DELETE_LOCKED'
  | 'SUSPEND'
  | 'REACTIVATE'
  | 'CONCILIATE'
  | 'RECONCILE'
  | 'UNRECONCILE'
  | 'CLOSE_SEMESTER'
  | 'REOPEN_SEMESTER'
  | 'ADMIN_OVERRIDE_CLOSURE'
  | 'APPROVE_USER'
  | 'UPDATE_ROLE_PERMISSION'
  | 'UPDATE_USER_PERMISSION'
  | 'RESET_PERMISSIONS';

export interface AuditEventInput {
  user: Pick<User, 'id' | 'name' | 'role'>;
  action: AuditAction | string;
  entityType: AuditEntityType;
  entityId?: string | null;
  entryId?: string | null;
  schoolId?: string | null;
  summary: string;
  details?: string | null;
  changes?: Record<string, { old: any; new: any }> | null;
  metadata?: Record<string, any> | null;
}

/**
 * Computes a field-by-field diff object ({ field: { old, new } }) between two records.
 */
export function computeFieldDiff(
  before: Record<string, any> | null | undefined,
  after: Record<string, any> | null | undefined,
  fields: string[]
): Record<string, { old: any; new: any }> | null {
  if (!before || !after) return null;
  const diff: Record<string, { old: any; new: any }> = {};
  for (const field of fields) {
    const oldVal = before[field] ?? null;
    const newVal = after[field] ?? null;
    if (JSON.stringify(oldVal) !== JSON.stringify(newVal)) {
      diff[field] = { old: oldVal, new: newVal };
    }
  }
  return Object.keys(diff).length > 0 ? diff : null;
}

/**
 * Inserts a structured audit log event into `audit_logs`.
 * Non-blocking and resilient so an audit insert error never breaks the primary user flow.
 */
export async function logAuditEvent(input: AuditEventInput): Promise<void> {
  try {
    const payload = {
      user_id: input.user.id || null,
      user_name: input.user.name || 'Sistema',
      user_role: input.user.role || null,
      action: input.action,
      entity_type: input.entityType,
      entity_id: input.entityId || input.entryId || null,
      entry_id: input.entryId || null,
      school_id: input.schoolId || null,
      summary: input.summary,
      details: input.details || input.summary,
      changes: input.changes || null,
      metadata: input.metadata || null,
      timestamp: new Date().toISOString(),
    };

    const { error } = await supabase.from('audit_logs').insert(payload);
    if (error) {
      console.error('[AuditLogger] Failed to write audit log:', error);
    }
  } catch (err) {
    console.error('[AuditLogger] Unexpected error writing audit log:', err);
  }
}
