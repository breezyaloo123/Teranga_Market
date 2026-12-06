const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');

const {
  getAllUsers,
  createUser,
  getUserByEmail: findUserByEmail,
  getUserById,
  getUserRoles,
  assignRoleToUser,
  removeRoleFromUser,
  updateUser: updateUserModel,
  deleteUser: deleteUserModel,
} = require('../models/user');

const listUsers = async (_req, res) => {
  try {
    const users = await getAllUsers();
    return res.json(users);
  } catch (error) {
    console.error('Erreur lors de la récupération des utilisateurs :', error);
    return res.status(500).json({ message: 'Erreur lors de la récupération des utilisateurs' });
  }
};

const addUser = async (req, res) => {
  try {
    const { email, password, is_active } = req.body;
    if (!email || !password) {
      return res.status(400).json({ message: 'email et password sont obligatoires.' });
    }
    const user = await createUser(email, password, is_active);
    return res.status(201).json(user);
  } catch (error) {
    if (error.code === '23505') {
      return res.status(409).json({ message: 'Un compte avec cet email existe déjà.' });
    }
    console.error("Erreur lors de la création de l'utilisateur :", error);
    return res.status(500).json({ message: "Erreur lors de la création de l'utilisateur" });
  }
};

const getUserByEmail = async (req, res) => {
  try {
    const { email } = req.params;
    const user = await findUserByEmail(email);
    if (!user) {
      return res.status(404).json({ message: 'Utilisateur non trouvé' });
    }
    const roles = await getUserRoles(user.id);
    return res.json({
      id: user.id,
      email: user.email,
      is_active: user.is_active,
      roles,
      created_at: user.created_at,
    });
  } catch (error) {
    console.error("Erreur lors de la récupération de l'utilisateur :", error);
    return res.status(500).json({ message: "Erreur lors de la récupération de l'utilisateur" });
  }
};

const getProfile = async (req, res) => {
  try {
    const user = await getUserById(req.user.id);
    if (!user) {
      return res.status(404).json({ message: 'Utilisateur non trouvé' });
    }
    const roles = await getUserRoles(user.id);
    return res.json({ ...user, roles });
  } catch (error) {
    console.error('Erreur lors de la récupération du profil :', error);
    return res.status(500).json({ message: 'Erreur lors de la récupération du profil' });
  }
};

const updateUser = async (req, res) => {
  try {
    const { id } = req.params;
    const { email, password, is_active } = req.body;
    const user = await updateUserModel(id, { email, password, is_active });
    if (!user) {
      return res.status(404).json({ message: 'Utilisateur non trouvé' });
    }
    return res.json(user);
  } catch (error) {
    console.error("Erreur lors de la mise à jour de l'utilisateur :", error);
    return res.status(500).json({ message: "Erreur lors de la mise à jour de l'utilisateur" });
  }
};

const deleteUser = async (req, res) => {
  try {
    const { id } = req.params;
    const user = await deleteUserModel(id);
    if (!user) {
      return res.status(404).json({ message: 'Utilisateur non trouvé' });
    }
    return res.json({ message: 'Utilisateur supprimé avec succès' });
  } catch (error) {
    console.error("Erreur lors de la suppression de l'utilisateur :", error);
    return res.status(500).json({ message: "Erreur lors de la suppression de l'utilisateur" });
  }
};

const addUserRole = async (req, res) => {
  try {
    const { id } = req.params;
    const { role } = req.body;
    if (!role) {
      return res.status(400).json({ message: 'Le champ role est obligatoire.' });
    }
    const user = await getUserById(id);
    if (!user) {
      return res.status(404).json({ message: 'Utilisateur non trouvé' });
    }
    const roles = await assignRoleToUser(id, role);
    if (!roles) {
      return res.status(404).json({ message: `Rôle "${role}" introuvable dans auth.roles.` });
    }
    return res.json({ user_id: user.id, email: user.email, roles });
  } catch (error) {
    console.error("Erreur lors de l'attribution du rôle :", error);
    return res.status(500).json({ message: "Erreur lors de l'attribution du rôle" });
  }
};

const deleteUserRole = async (req, res) => {
  try {
    const { id, roleName } = req.params;
    const user = await getUserById(id);
    if (!user) {
      return res.status(404).json({ message: 'Utilisateur non trouvé' });
    }
    const roles = await removeRoleFromUser(id, roleName);
    if (!roles) {
      return res.status(404).json({ message: `Rôle "${roleName}" introuvable.` });
    }
    return res.json({ user_id: user.id, email: user.email, roles });
  } catch (error) {
    console.error('Erreur lors du retrait du rôle :', error);
    return res.status(500).json({ message: 'Erreur lors du retrait du rôle' });
  }
};

const login = async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ message: 'email et password sont obligatoires.' });
  }

  try {
    // 1. Vérifier si l'utilisateur existe dans PostgreSQL
    const user = await findUserByEmail(email);
    if (!user) {
      return res.status(401).json({ message: 'Identifiants invalides (email ou mot de passe incorrect).' });
    }

    // 2. Vérifier si le compte est actif
    if (!user.is_active) {
      return res.status(403).json({ message: 'Compte désactivé. Veuillez contacter un administrateur.' });
    }

    // 3. Comparer le mot de passe fourni avec le hash stocké dans PostgreSQL
    const isPasswordValid = await bcrypt.compare(password, user.password_hash);
    if (!isPasswordValid) {
      return res.status(401).json({ message: 'Identifiants invalides.' });
    }

    // 4. Charger les rôles associés à l'utilisateur et générer le token JWT
    const roles = await getUserRoles(user.id);
    const token = jwt.sign(
      {
        sub: String(user.id),
        email: user.email,
        roles,
      },
      process.env.JWT_SECRET,
      {
        algorithm: 'HS256',
        expiresIn: process.env.JWT_EXPIRES_IN || '24h',
      }
    );

    // 5. Renvoyer le token au client (sans renvoyer le password_hash)
    return res.json({
      message: 'Connexion réussie !',
      token,
      user: {
        id: user.id,
        email: user.email,
        roles,
        created_at: user.created_at,
      },
    });
  } catch (error) {
    console.error('Erreur lors de la connexion :', error);
    return res.status(500).json({ message: 'Erreur serveur lors de la connexion.' });
  }
};

module.exports = {
  listUsers,
  addUser,
  getUserByEmail,
  getProfile,
  updateUser,
  deleteUser,
  addUserRole,
  deleteUserRole,
  login,
};
