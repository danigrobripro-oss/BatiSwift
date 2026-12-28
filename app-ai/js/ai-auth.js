/**
 * BâtiSwift AI — ai-auth.js
 * Gardien de session JWT pour l'Espace Privé BâtiSwift AI.
 * Vérifie l'existence du token avant le rendu de l'interface.
 */

const AIAuth = {
  isTokenExpired(token) {
    try {
      const parts = String(token).split('.');
      if (parts.length !== 3) return false;
      const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
      const payload = JSON.parse(atob(padded));
      return typeof payload.exp === 'number' && payload.exp * 1000 <= Date.now();
    } catch {
      return false;
    }
  },

  init() {
    const token = AIApi.getToken();
    const currentPath = window.location.pathname;
    if (!token) {
      window.location.href = `/connexion.html?redirect=${encodeURIComponent(currentPath)}`;
      return false;
    }

    if (this.isTokenExpired(token)) {
      localStorage.removeItem('batiswift_token');
      localStorage.removeItem('artisan_token');
      localStorage.removeItem('batiswift_user');
      localStorage.removeItem('artisan_user');
      window.location.href = `/connexion.html?redirect=${encodeURIComponent(currentPath)}&expired=1`;
      return false;
    }

    const user = this.getUser();
    if (user && user.role === 'client') {
      window.location.href = '/client-dashboard.html?denied=artisan';
      return false;
    }

    this.renderUserInfo();
    return true;
  },

  getUser() {
    try {
      const raw = localStorage.getItem('batiswift_user') || localStorage.getItem('artisan_user');
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  },

  renderUserInfo() {
    const user = this.getUser();
    const nameEl = document.getElementById('ai-artisan-name');
    const avatarEl = document.getElementById('ai-artisan-avatar');

    if (user) {
      const displayName = user.nom_entreprise || user.nom || 'Mon Entreprise';
      if (nameEl) nameEl.textContent = displayName;
      if (avatarEl) {
        avatarEl.textContent = displayName.charAt(0).toUpperCase();
      }
    }
  },

  logout() {
    localStorage.removeItem('batiswift_token');
    localStorage.removeItem('artisan_token');
    localStorage.removeItem('batiswift_user');
    localStorage.removeItem('artisan_user');
    window.location.href = '/connexion.html';
  },
};

// Exécution immédiate au chargement
document.addEventListener('DOMContentLoaded', () => {
  AIAuth.init();
});

