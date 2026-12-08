// Rôles applicatifs définis dans l'énoncé (matrice RBAC) et dans auth.roles.
// Le frontend ne fait que masquer ou rediriger : la vraie sécurité reste dans les API (401/403).
export const CUSTOMER_ROLES = ['customer'];
export const STAFF_ROLES = ['admin', 'logistics', 'analyst', 'catalog_manager', 'service_account'];

export const ROLE_LABELS = {
  admin: 'Administrateur',
  catalog_manager: 'Gestion catalogue',
  analyst: 'Analyste',
  logistics: 'Logistique',
  customer: 'Client',
  service_account: 'Compte technique',
};

export function hasAnyRole(user, allowedRoles) {
  if (!allowedRoles || allowedRoles.length === 0) return true;
  return Boolean(user?.roles?.some((role) => allowedRoles.includes(role)));
}

export function isStaff(user) {
  return hasAnyRole(user, STAFF_ROLES);
}

export function formatRoles(roles = []) {
  return roles.map((role) => ROLE_LABELS[role] || role).join(', ');
}
