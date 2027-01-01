/**
 * BatiSwift — teams.js
 * Helper frontend pour les espaces de travail, equipes d'abonnement,
 * invitations et affichage transparent des sources de droits (Solo + Equipe).
 */
(function () {
  'use strict';

  function authHeaders() {
    var headers = { 'Content-Type': 'application/json', 'Accept': 'application/json' };
    var token = (typeof Session !== 'undefined' && Session.getToken) ? Session.getToken() : null;
    if (token) headers['Authorization'] = 'Bearer ' + token;
    return headers;
  }

  function apiBase() {
    if (typeof CONFIG !== 'undefined' && CONFIG.API_URL) return CONFIG.API_URL.replace(/\/+$/, '');
    return '';
  }

  async function request(path, options) {
    var res = await fetch(apiBase() + path, Object.assign({ headers: authHeaders() }, options || {}));
    var data = await res.json().catch(function () { return {}; });
    if (!res.ok) throw new Error(data.error || ('Erreur serveur ' + res.status));
    return data;
  }

  window.BatiSwiftTeams = {
    getMyTeams: function () { return request('/api/teams/me', { method: 'GET' }); },
    getMyWorkspaces: function () { return request('/api/workspaces/me', { method: 'GET' }); },
    createWorkspace: function (name, companyId) {
      return request('/api/workspaces', {
        method: 'POST',
        body: JSON.stringify({ name: name, company_id: companyId || null }),
      });
    },
    inviteMember: function (teamId, email, role) {
      return request('/api/teams/' + encodeURIComponent(teamId) + '/invitations', {
        method: 'POST',
        body: JSON.stringify({ email: email, role: role || 'member' }),
      });
    },
    acceptInvitation: function (token) {
      return request('/api/teams/invitations/accept', {
        method: 'POST',
        body: JSON.stringify({ token: token }),
      });
    },
    leaveTeam: function (teamId) {
      return request('/api/teams/' + encodeURIComponent(teamId) + '/leave', { method: 'POST' });
    },
    removeMember: function (teamId, memberId) {
      return request('/api/teams/' + encodeURIComponent(teamId) + '/members/' + encodeURIComponent(memberId), {
        method: 'DELETE',
      });
    },
  };
})();
