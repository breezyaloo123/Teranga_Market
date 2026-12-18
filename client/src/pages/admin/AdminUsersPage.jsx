import { UserPlus, X } from 'lucide-react';
import { useState } from 'react';
import EmptyState from '../../components/common/EmptyState.jsx';
import LoadingState from '../../components/common/LoadingState.jsx';
import PageIntro from '../../components/common/PageIntro.jsx';
import useApiData from '../../hooks/useApiData.js';
import useAuth from '../../hooks/useAuth.js';
import { createAdminUser, fetchRoles, fetchUsers, grantUserRole, revokeUserRole } from '../../services/adminService.js';
import { formatRoles, ROLE_LABELS } from '../../utils/roles.js';

export default function AdminUsersPage() {
  const { accessToken, user: currentUser } = useAuth();
  const usersQuery = useApiData(fetchUsers);
  const rolesQuery = useApiData(fetchRoles);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [selectedRole, setSelectedRole] = useState('analyst');
  const [grantSelection, setGrantSelection] = useState({});
  const [notice, setNotice] = useState('');
  const [formError, setFormError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const users = usersQuery.data ?? [];
  const availableRoles = rolesQuery.data ?? ['admin', 'catalog_manager', 'analyst', 'logistics', 'customer'];

  async function handleCreateUser(event) {
    event.preventDefault();
    setNotice('');
    setFormError('');

    if (password.length < 12) {
      setFormError('Le mot de passe administrateur doit contenir au moins 12 caractères.');
      return;
    }

    setIsSaving(true);
    try {
      const created = await createAdminUser({
        token: accessToken,
        email: email.trim(),
        password,
        roles: [selectedRole],
      });
      setEmail('');
      setPassword('');
      setNotice(`Compte ${created.email} créé avec le rôle ${ROLE_LABELS[selectedRole] || selectedRole}.`);
      usersQuery.retry();
    } catch (error) {
      setFormError(error.message);
    } finally {
      setIsSaving(false);
    }
  }

  async function handleGrantRole(userId) {
    const roleName = grantSelection[userId] || availableRoles[0];
    if (!roleName) return;
    setNotice('');
    setFormError('');
    try {
      const updated = await grantUserRole({ token: accessToken, user_id: userId, role_name: roleName });
      setNotice(`Rôles mis à jour : ${formatRoles(updated.roles)}.`);
      usersQuery.retry();
    } catch (error) {
      setFormError(error.message);
    }
  }

  async function handleRevokeRole(userId, roleName) {
    setNotice('');
    setFormError('');
    try {
      const updated = await revokeUserRole({ token: accessToken, user_id: userId, role_name: roleName });
      setNotice(`Rôle ${ROLE_LABELS[roleName] || roleName} retiré (${formatRoles(updated.roles) || 'aucun rôle'}).`);
      usersQuery.retry();
    } catch (error) {
      setFormError(error.message);
    }
  }

  return (
    <>
      <PageIntro
        eyebrow="Accès"
        title="Utilisateurs et rôles"
        description="Comptes et habilitations RBAC lus dans PostgreSQL (schéma auth) via l’API Gateway."
      />

      <form className="dashboard-panel product-form" onSubmit={handleCreateUser}>
        <div>
          <p className="eyebrow">Création</p>
          <h2>Nouveau compte</h2>
        </div>

        <div className="product-form-grid">
          <label className="product-form-wide">
            <span>Adresse e-mail</span>
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="utilisateur@market.test"
              required
            />
          </label>
          <label>
            <span>Mot de passe (12 car. min)</span>
            <input
              type="password"
              value={password}
              minLength={12}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="••••••••••••"
              required
            />
          </label>
          <label>
            <span>Rôle initial</span>
            <select value={selectedRole} onChange={(event) => setSelectedRole(event.target.value)}>
              {availableRoles.map((role) => (
                <option key={role} value={role}>{ROLE_LABELS[role] || role}</option>
              ))}
            </select>
          </label>
        </div>

        {formError && <p className="form-message form-message-error" role="alert">{formError}</p>}
        {notice && <p className="form-message form-message-success" role="status">{notice}</p>}

        <div className="product-form-actions">
          <button className="button button-primary" type="submit" disabled={isSaving}>
            <UserPlus size={18} aria-hidden="true" /> {isSaving ? 'Création…' : 'Créer le compte'}
          </button>
        </div>
      </form>

      {usersQuery.isLoading ? (
        <LoadingState message="Chargement des utilisateurs…" />
      ) : usersQuery.error ? (
        <EmptyState className="error-state" title="Utilisateurs indisponibles" description={usersQuery.error.message}>
          <button className="button button-primary" type="button" onClick={usersQuery.retry}>Réessayer</button>
        </EmptyState>
      ) : users.length === 0 ? (
        <EmptyState title="Aucun utilisateur" description="Aucun compte enregistré dans la base auth." />
      ) : (
        <section className="admin-products-panel admin-users" aria-label="Liste des utilisateurs">
          <div className="admin-products-header" aria-hidden="true">
            <span>E-mail</span>
            <span>Statut</span>
            <span>Rôles actuels</span>
            <span>Ajouter un rôle</span>
          </div>
          <div className="admin-products-list">
            {users.map((u) => (
              <article className="admin-products-row" key={u.user_id}>
                <div className="admin-product-field" data-label="E-mail">
                  <strong>{u.email}</strong>
                </div>
                <div className="admin-product-field" data-label="Statut">
                  <span className={`admin-status-badge ${u.is_active ? 'is-active' : 'is-inactive'}`}>
                    {u.is_active ? 'Actif' : 'Inactif'}
                  </span>
                </div>
                <div className="admin-product-field" data-label="Rôles">
                  {u.roles?.length ? (
                    <div className="admin-role-chips">
                      {u.roles.map((role) => {
                        const isSelfAdmin = u.user_id === currentUser?.user_id && role === 'admin';
                        const label = ROLE_LABELS[role] || role;
                        return (
                          <span className="admin-role-chip" key={role}>
                            {label}
                            {!isSelfAdmin && (
                              <button
                                type="button"
                                className="admin-role-remove"
                                onClick={() => handleRevokeRole(u.user_id, role)}
                                aria-label={`Retirer le rôle ${label} à ${u.email}`}
                                title={`Retirer le rôle ${label}`}
                              >
                                <X size={13} aria-hidden="true" />
                              </button>
                            )}
                          </span>
                        );
                      })}
                    </div>
                  ) : (
                    <span>Aucun</span>
                  )}
                </div>
                <div className="admin-product-field" data-label="Action">
                  <div className="admin-users-action">
                    <select
                      aria-label={`Rôle à ajouter pour ${u.email}`}
                      value={grantSelection[u.user_id] || availableRoles[0] || ''}
                      onChange={(event) => setGrantSelection((prev) => ({ ...prev, [u.user_id]: event.target.value }))}
                    >
                      {availableRoles.map((role) => (
                        <option key={role} value={role}>{ROLE_LABELS[role] || role}</option>
                      ))}
                    </select>
                    <button className="button button-outline" type="button" onClick={() => handleGrantRole(u.user_id)}>
                      Attribuer
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}
    </>
  );
}
