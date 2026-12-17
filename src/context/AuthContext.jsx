import React, { createContext, useContext, useState, useEffect } from 'react';
import { loginAdmin, logoutAdmin, getAuthProfile } from '../api/authApi';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [authStage, setAuthStage] = useState('credentials'); // credentials | reset_password
  const [role, setRole] = useState('citizen');
  const [loading, setLoading] = useState(false);
  const [initializing, setInitializing] = useState(true);
  const [isLoginModalOpen, setIsLoginModalOpen] = useState(false);

  // Clean up any legacy localStorage tokens from earlier versions
  useEffect(() => {
    localStorage.removeItem('ocean_admin_token');
    localStorage.removeItem('ocean_admin_user');
  }, []);

  // Listen to 401 unauthorized events from Axios client
  useEffect(() => {
    const handleUnauthorized = () => {
      setUser(null);
      setAuthStage('credentials');
      setRole('citizen');
    };
    window.addEventListener('auth:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('auth:unauthorized', handleUnauthorized);
  }, []);

  // Restore active server-side session from HttpOnly cookie on initial load
  useEffect(() => {
    let mounted = true;
    getAuthProfile()
      .then((payload) => {
        if (!mounted) return;
        const fetchedUser = payload?.user;
        if (fetchedUser && fetchedUser.role === 'admin') {
          setUser(fetchedUser);
          setRole('admin');
        } else {
          setUser(null);
          setRole('citizen');
        }
      })
      .catch(() => {
        if (!mounted) return;
        setUser(null);
        setRole('citizen');
      })
      .finally(() => {
        if (mounted) setInitializing(false);
      });

    return () => {
      mounted = false;
    };
  }, []);

  const login = async (email, password) => {
    setLoading(true);
    try {
      const data = await loginAdmin(email, password);
      const authUser = data.user;
      setUser(authUser);
      setRole('admin');
      setAuthStage('credentials');
      setIsLoginModalOpen(false);
      return { success: true, user: authUser };
    } catch (err) {
      return { success: false, error: err.message || 'Authentication failed' };
    } finally {
      setLoading(false);
    }
  };

  const openRecoveryModal = () => {
    setAuthStage('reset_password');
    setIsLoginModalOpen(true);
  };

  const closeLoginModal = () => {
    setIsLoginModalOpen(false);
    setAuthStage('credentials');
  };

  const logout = async () => {
    await logoutAdmin();
    setUser(null);
    setAuthStage('credentials');
    setRole('citizen');
  };

  const isAdmin = Boolean(user && user.role === 'admin' && user.isActive !== false);

  const toggleRole = (targetRole) => {
    if (targetRole === 'admin') {
      if (isAdmin) {
        setRole('admin');
      } else {
        setAuthStage('credentials');
        setIsLoginModalOpen(true);
      }
    } else {
      setRole('citizen');
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        role,
        loading,
        initializing,
        authStage,
        setAuthStage,
        isAuthenticated: isAdmin,
        isAdmin,
        login,
        logout,
        setRole: toggleRole,
        isLoginModalOpen,
        setIsLoginModalOpen,
        openRecoveryModal,
        closeLoginModal
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

export default AuthContext;
