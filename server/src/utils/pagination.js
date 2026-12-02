export function getPagination(query, defaultLimit = 20, maxLimit = 200) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(maxLimit, Math.max(1, Number.parseInt(query.limit, 10) || defaultLimit));
  return { page, limit, offset: (page - 1) * limit };
}

export function paginationMeta(total, page, limit) {
  return {
    total: Number(total),
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(Number(total) / limit)),
  };
}

export function buildOrderBy(sortBy, sortDir, allowed, fallback = 'created_at DESC', prefix = '') {
  if (!sortBy || !allowed.includes(sortBy)) return fallback;
  const direction = String(sortDir).toLowerCase() === 'asc' ? 'ASC' : 'DESC';
  return `${prefix}${sortBy} ${direction}`;
}
