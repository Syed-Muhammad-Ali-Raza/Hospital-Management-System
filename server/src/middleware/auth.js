import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { query } from '../config/db.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const authenticate = asyncHandler(async (req, _res, next) => {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) throw ApiError.unauthorized('Missing authentication token');

  let payload;
  try {
    payload = jwt.verify(token, env.jwtSecret);
  } catch {
    throw ApiError.unauthorized('Session expired or token is invalid');
  }

  const { rows } = await query(
    `SELECT u.id, u.employee_id, u.first_name, u.last_name, u.email, u.role, u.phone,
            u.department_id, u.specialization, u.license_number, u.avatar_url, u.is_active,
            d.name AS department_name
     FROM users u
     LEFT JOIN departments d ON d.id = u.department_id
     WHERE u.id = $1`,
    [payload.id],
  );
  const user = rows[0];
  if (!user || !user.is_active) throw ApiError.unauthorized('Your account is inactive');

  const permissionRows = await query(
    'SELECT module, can_view, can_create, can_edit, can_delete FROM role_permissions WHERE role = $1',
    [user.role],
  );
  const permissions = {};
  for (const row of permissionRows.rows) {
    permissions[row.module] = {
      view: row.can_view,
      create: row.can_create,
      edit: row.can_edit,
      delete: row.can_delete,
    };
  }

  req.user = { ...user, permissions };
  next();
});

export function authorize(module, action = 'view') {
  return (req, _res, next) => {
    if (!req.user) return next(ApiError.unauthorized());
    if (req.user.role === 'admin') return next();
    const allowed = req.user.permissions?.[module]?.[action];
    if (!allowed) {
      return next(ApiError.forbidden(`Your role cannot ${action} ${module.replace('_', ' ')} records`));
    }
    return next();
  };
}

export function signToken(user) {
  return jwt.sign({ id: user.id, role: user.role }, env.jwtSecret, { expiresIn: env.jwtExpiresIn });
}
