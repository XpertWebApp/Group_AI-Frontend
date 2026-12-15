/**
 * Narrow check for the BE error returned when Odoo is unreachable at send time.
 * Backend body: { success: false, error: 'ODOO_UNREACHABLE', message: '...' }
 * HTTP status: 503
 */
export function isOdooUnreachableError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { response?: { data?: { error?: string }; status?: number } };
  return (
    e.response?.data?.error === 'ODOO_UNREACHABLE' ||
    e.response?.status === 503
  );
}
