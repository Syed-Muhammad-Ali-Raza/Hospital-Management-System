import bcrypt from 'bcryptjs';
import { query } from '../config/db.js';
import { signToken } from '../middleware/auth.js';
import { ApiError } from '../utils/ApiError.js';
import { auditFromRequest } from '../services/auditService.js';

async function loadPermissions(role) {
  const { rows } = await query(
    'SELECT module, can_view, can_create, can_edit, can_delete FROM role_permissions WHERE role = $1',
    [role],
  );
  return Object.fromEntries(rows.map((row) => [row.module, {
    view: row.can_view,
    create: row.can_create,
    edit: row.can_edit,
    delete: row.can_delete,
  }]));
}

export async function login(req, res) {
  const { email, password } = req.body;
  const { rows } = await query(
    `SELECT u.*, d.name AS department_name
     FROM users u LEFT JOIN departments d ON d.id = u.department_id
     WHERE LOWER(u.email) = LOWER($1)`,
    [email],
  );
  const user = rows[0];
  if (!user || !user.is_active) throw ApiError.unauthorized('Invalid email or password');

  const matches = await bcrypt.compare(password, user.password_hash);
  if (!matches) throw ApiError.unauthorized('Invalid email or password');

  const permissions = await loadPermissions(user.role);
  await query('UPDATE users SET last_login = NOW() WHERE id = $1', [user.id]);
  await auditFromRequest({ user }, 'login', 'auth', user.id, { email: user.email });

  const { password_hash: _ignored, ...safeUser } = user;
  res.json({
    success: true,
    data: {
      token: signToken(user),
      user: safeUser,
      permissions,
    },
  });
}

export async function me(req, res) {
  res.json({ success: true, data: { user: req.user, permissions: req.user.permissions } });
}

export async function changePassword(req, res) {
  const { currentPassword, newPassword } = req.body;
  const { rows } = await query('SELECT password_hash FROM users WHERE id = $1', [req.user.id]);
  const valid = await bcrypt.compare(currentPassword, rows[0].password_hash);
  if (!valid) throw ApiError.badRequest('Current password is incorrect');
  const hash = await bcrypt.hash(newPassword, 10);
  await query('UPDATE users SET password_hash = $1 WHERE id = $2', [hash, req.user.id]);
  await auditFromRequest(req, 'change_password', 'auth', req.user.id, null);
  res.json({ success: true, message: 'Password updated successfully' });
}

export async function logout(req, res) {
  await auditFromRequest(req, 'logout', 'auth', req.user.id, null);
  res.json({ success: true, message: 'Signed out' });
}
