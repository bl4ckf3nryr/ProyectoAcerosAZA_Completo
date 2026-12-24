import React, { createContext, useContext, useState, useEffect } from 'react';
import { api } from '../services/api.js';

const AuthContext = createContext(undefined);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    async function verifyExistingAuth() {
      try {
        const res = await api.getMe();
        if (active) {
          setUser(res.usuario || null);
        }
      } catch {
        if (active) {
          setUser(null);
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    verifyExistingAuth();
    return () => {
      active = false;
    };
  }, []);

  const login = async (nombre_usuario, password, captchaId, captchaRespuesta) => {
    const res = await api.login({ nombre_usuario, password, captchaId, captchaRespuesta });
    setUser(res.usuario);
  };

  const quickLogin = async (rolName) => {
    const creds = {
      Operador: { u: 'operador1', p: 'oper123' },
      Supervisor: { u: 'supervisor', p: 'super123' },
      Administrador: { u: 'admin', p: 'admin123' },
    };
    const c = creds[rolName];
    if (c) {
      await login(c.u, c.p);
    }
  };

  const logout = async () => {
    try {
      await api.logout();
    } catch (err) {
      console.warn('[AUTH] Error al cerrar sesión en el servidor:', err?.message || err);
    } finally {
      setUser(null);
      if (typeof window !== 'undefined' && window.location.pathname.startsWith('/admin')) {
        window.history.replaceState({}, '', '/');
      }
    }
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, quickLogin, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth debe ser utilizado dentro de un AuthProvider');
  }
  return context;
}
