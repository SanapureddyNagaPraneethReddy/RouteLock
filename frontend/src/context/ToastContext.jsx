import { createContext, useCallback, useContext, useMemo, useState } from 'react';

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((toast) => toast.id !== id));
  }, []);

  const addToast = useCallback(
    ({ title, message, type = 'info', duration = 4500 }) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      setToasts((prev) => [...prev.slice(-3), { id, title, message, type }]);
      if (duration > 0) {
        window.setTimeout(() => dismissToast(id), duration);
      }
      return id;
    },
    [dismissToast],
  );

  const value = useMemo(
    () => ({
      toasts,
      addToast,
      dismissToast,
      success: (message, title = 'Confirmed') =>
        addToast({ title, message, type: 'success' }),
      error: (message, title = 'Error') =>
        addToast({ title, message, type: 'error', duration: 6000 }),
      info: (message, title = 'Notice') =>
        addToast({ title, message, type: 'info' }),
      warning: (message, title = 'Attention') =>
        addToast({ title, message, type: 'warning', duration: 5500 }),
    }),
    [toasts, addToast, dismissToast],
  );

  return <ToastContext.Provider value={value}>{children}</ToastContext.Provider>;
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return ctx;
}
