/**
 * Cliente API para el Sistema de Monitoreo de Trefilado (Aceros AZA) — JavaScript puro
 */

const API_BASE = import.meta.env.VITE_BACKEND_URL || '/api';

function notifyForbidden(detailMessage) {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('aza:forbidden', {
        detail: {
          message: 'Error 403: Acceso no autorizado',
          detail: detailMessage || 'Su rol actual no tiene permisos para acceder a este recurso.',
        },
      })
    );
  }
}

async function apiFetch(endpoint, options = {}) {
  const headers = {
    ...(options.headers || {}),
  };

  if (!options.skipJsonContentType && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  const response = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    credentials: 'include',
    headers,
  });

  if (response.status === 403) {
    const errBody = await response.clone().json().catch(() => ({}));
    const msg = errBody.error || 'Error 403: Acceso no autorizado';
    notifyForbidden(msg);
    throw new Error(msg);
  }

  return response;
}

async function request(endpoint, options = {}) {
  const response = await apiFetch(endpoint, options);
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || `Error ${response.status}: ${response.statusText}`);
  }

  return data;
}

export const api = {
  // Autenticación
  getCaptcha: () => request('/auth/captcha'),

  login: (credentials) =>
    request('/auth/login', {
      method: 'POST',
      body: JSON.stringify(credentials),
    }),

  logout: () =>
    request('/auth/logout', {
      method: 'POST',
    }),

  getMe: () => request('/auth/me'),

  getDemoUsers: () => request('/auth/demo-users'),

  recuperarPassword: (identificador) =>
    request('/auth/recuperar-password', {
      method: 'POST',
      body: JSON.stringify({ identificador }),
    }),

  verificarTokenReset: (token) =>
    request(`/auth/verificar-token-reset?token=${encodeURIComponent(token)}`),

  resetPassword: (token, nuevaPassword) =>
    request('/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ token, nuevaPassword }),
    }),

  // Inspecciones
  getUltimoResultado: () => request('/inspecciones/ultimo'),

  getFiltrosMeta: () => request('/inspecciones/meta/filtros'),

  getHistorico: (params) => {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([key, val]) => {
      if (val !== undefined && val !== null && val !== '') {
        query.append(key, String(val));
      }
    });
    return request(`/inspecciones?${query.toString()}`);
  },

  getInspeccionDetalle: (id) => request(`/inspecciones/${id}`),

  crearInspeccion: (data, serviceToken) => {
    const headers = {};
    if (serviceToken) {
      headers['x-service-token'] = serviceToken;
    }
    return request('/inspecciones', {
      method: 'POST',
      headers,
      body: JSON.stringify(data),
    });
  },

  // Observaciones
  getObservaciones: (params) => {
    if (!params) return request('/observaciones');
    if (typeof params === 'number' || typeof params === 'string') {
      return request(`/observaciones?id_inspeccion=${params}`);
    }
    const query = new URLSearchParams();
    Object.entries(params).forEach(([key, val]) => {
      if (val !== undefined && val !== null && val !== '') {
        query.append(key, String(val));
      }
    });
    const qs = query.toString();
    return request(`/observaciones${qs ? `?${qs}` : ''}`);
  },

  getObservacionesPorInspeccion: (idInspeccion) =>
    request(`/observaciones/por-inspeccion/${idInspeccion}`),

  crearObservacion: (data) =>
    request('/observaciones', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  actualizarEstadoObservacion: (id, estado) =>
    request(`/observaciones/${id}/estado`, {
      method: 'PUT',
      body: JSON.stringify({ estado }),
    }),

  // Recetas
  getRecetas: (soloVigentes = false) =>
    request(`/recetas${soloVigentes ? '?solo_vigentes=true' : ''}`),

  crearReceta: (data) =>
    request('/recetas', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  cerrarVigenciaReceta: (id, motivo = '') =>
    request(`/recetas/${id}/cerrar-vigencia`, {
      method: 'PUT',
      body: JSON.stringify({ motivo }),
    }),

  // Usuarios
  getUsuarios: () => request('/usuarios'),

  getUsuariosBloqueados: () => request('/usuarios/bloqueados'),

  crearUsuario: (data) =>
    request('/usuarios', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  actualizarUsuario: (id, data) =>
    request(`/usuarios/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  toggleUsuarioEstado: (id, motivo = '') =>
    request(`/usuarios/${id}/toggle-estado`, {
      method: 'PUT',
      body: JSON.stringify({ motivo }),
    }),

  // Dashboard
  getDashboardSummary: (params) => {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([key, val]) => {
      if (val !== undefined && val !== null && val !== '') query.append(key, String(val));
    });
    return request(`/dashboard/summary?${query.toString()}`);
  },

  getDashboardTrend: (params) => {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([key, val]) => {
      if (val !== undefined && val !== null && val !== '') query.append(key, String(val));
    });
    return request(`/dashboard/trend?${query.toString()}`);
  },

  getDashboardByRecipe: (params) => {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([key, val]) => {
      if (val !== undefined && val !== null && val !== '') query.append(key, String(val));
    });
    return request(`/dashboard/by-recipe?${query.toString()}`);
  },

  getDashboardByShift: (params) => {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([key, val]) => {
      if (val !== undefined && val !== null && val !== '') query.append(key, String(val));
    });
    return request(`/dashboard/by-shift?${query.toString()}`);
  },

  getDashboardHistogram: (params) => {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([key, val]) => {
      if (val !== undefined && val !== null && val !== '') query.append(key, String(val));
    });
    return request(`/dashboard/histogram?${query.toString()}`);
  },

  getDashboardDrilldown: (params) => {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([key, val]) => {
      if (val !== undefined && val !== null && val !== '') query.append(key, String(val));
    });
    return request(`/dashboard/drilldown?${query.toString()}`);
  },

  getDashboardDesempenoOperadores: (params = {}) => {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([key, val]) => {
      if (val !== undefined && val !== null && val !== '') query.append(key, String(val));
    });
    const qs = query.toString();
    return request(`/dashboard/desempeno-operadores${qs ? `?${qs}` : ''}`);
  },

  // Alertas
  getAlertasRechazos: () => request('/alertas/rechazos'),

  // Base de Datos (Admin)
  getDbTables: () => request('/database/tables'),

  getDbTableSchema: (tableName) => request(`/database/schema/${tableName}`),

  getDbTablePreview: (tableName, page = 1, limit = 20) =>
    request(`/database/preview/${tableName}?page=${page}&limit=${limit}`),

  ejecutarDbQuery: (sql) =>
    request('/database/query', {
      method: 'POST',
      body: JSON.stringify({ query: sql }),
    }),

  // Auditoría (Admin)
  exportarAuditoria: async (formato = 'csv', filtros = {}) => {
    const query = new URLSearchParams();
    query.append('format', String(formato || 'csv').toLowerCase());
    Object.entries(filtros || {}).forEach(([key, val]) => {
      if (val !== undefined && val !== null && val !== '') {
        query.append(key, String(val));
      }
    });

    const response = await apiFetch(`/admin/auditoria/exportar?${query.toString()}`, {
      method: 'GET',
      skipJsonContentType: true,
    });

    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      throw new Error(data.error || `Error ${response.status} al exportar informe de auditoría`);
    }

    return response.blob();
  },

  exportarAuditoriaCsv: async (params = {}) => api.exportarAuditoria('csv', params),

  // Exportación Histórico (Supervisor / Administrador)
  exportarHistorico: async (formato = 'csv', filtros = {}) => {
    const query = new URLSearchParams();
    query.append('format', String(formato || 'csv').toLowerCase());
    Object.entries(filtros || {}).forEach(([key, val]) => {
      if (val !== undefined && val !== null && val !== '') {
        query.append(key, String(val));
      }
    });

    const response = await apiFetch(`/inspecciones/exportar?${query.toString()}`, {
      method: 'GET',
      skipJsonContentType: true,
    });

    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      throw new Error(data.error || `Error ${response.status} al exportar histórico`);
    }

    return response.blob();
  },

  // Importación Masiva CSV (Admin)
  descargarPlantillaCsv: async () => {
    const response = await apiFetch('/importar/plantilla', {
      method: 'GET',
      skipJsonContentType: true,
    });

    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      throw new Error(data.error || `Error ${response.status} al descargar plantilla CSV`);
    }

    return response.blob();
  },

  importarInspeccionesCsv: async (archivo) => {
    const formData = new FormData();
    formData.append('archivo', archivo);

    const response = await apiFetch('/importar/inspecciones', {
      method: 'POST',
      body: formData,
      skipJsonContentType: true,
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.error || `Error ${response.status} al importar archivo CSV`);
    }

    return data;
  },

  // Configuración de Seguridad (Admin)
  getSeguridadConfig: () => request('/config/seguridad'),

  updateSeguridadConfig: (data) =>
    request('/config/seguridad', {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  // Simulador
  dispararSimulador: () => request('/simulador/disparar', { method: 'POST' }),
};
