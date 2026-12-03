/**
 * Build a safe ILIKE pattern for user-supplied search terms.
 * Escapes the SQL wildcard characters so a term such as "100%" is matched literally.
 */
export function toLikePattern(value) {
  return `%${String(value ?? '').trim().replace(/[\\%_]/g, '\\$&')}%`;
}

export function canViewModule(user, module) {
  if (!user) return false;
  if (user.role === 'admin') return true;
  return Boolean(user.permissions?.[module]?.view);
}
