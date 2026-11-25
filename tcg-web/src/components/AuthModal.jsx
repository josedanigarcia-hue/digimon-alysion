import { useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useAuth } from '../context/useAuth';
import { useI18n } from '../i18n/useI18n';

const USERNAME_REGEX = /^[a-zA-Z0-9]+$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PASSWORD_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).+$/;

function validateRegisterForm({ username, email, password, confirmPassword }) {
  const errors = {};
  const trimmedUsername = username.trim();
  const trimmedEmail = email.trim();

  if (!trimmedUsername) {
    errors.username = { key: 'auth.validation.usernameRequired' };
  } else if (trimmedUsername.length < 3 || trimmedUsername.length > 30) {
    errors.username = { key: 'auth.validation.usernameLength' };
  } else if (!USERNAME_REGEX.test(trimmedUsername)) {
    errors.username = { key: 'auth.validation.usernamePattern' };
  }

  if (!trimmedEmail) {
    errors.email = { key: 'auth.validation.emailRequired' };
  } else if (trimmedEmail.length > 100 || !EMAIL_REGEX.test(trimmedEmail)) {
    errors.email = { key: 'auth.validation.emailInvalid' };
  }

  if (!password) {
    errors.password = { key: 'auth.validation.passwordRequired' };
  } else if (password.length < 8 || password.length > 72) {
    errors.password = { key: 'auth.validation.passwordLength' };
  } else if (!PASSWORD_REGEX.test(password)) {
    errors.password = { key: 'auth.validation.passwordPattern' };
  }

  if (!confirmPassword) {
    errors.confirmPassword = { key: 'auth.validation.confirmRequired' };
  } else if (password !== confirmPassword) {
    errors.confirmPassword = { key: 'auth.validation.confirmMismatch' };
  }

  return errors;
}

function AuthModal({ initialTab = 'login', notice = null, onClose }) {
  const { login, register } = useAuth();
  const { t, resolveMessage } = useI18n();

  const [activeTab, setActiveTab] = useState(initialTab);
  const [identifier, setIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [registerPassword, setRegisterPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});
  const [successMessage, setSuccessMessage] = useState(null);

  const clearPasswords = useCallback(() => {
    setLoginPassword('');
    setRegisterPassword('');
    setConfirmPassword('');
  }, []);

  const handleClose = useCallback(() => {
    clearPasswords();
    onClose();
  }, [clearPasswords, onClose]);

  // Bloquea el scroll del fondo mientras el modal está abierto
  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  // Cierre con Escape y limpieza de listener
  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && !isSubmitting) {
        handleClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [handleClose, isSubmitting]);

  const handleSwitchTab = (tab) => {
    if (isSubmitting) return;
    setActiveTab(tab);
    clearPasswords();
    setFormError(null);
    setFieldErrors({});
    if (tab === 'register') {
      setSuccessMessage(null);
    }
  };

  const handleLoginSubmit = async (event) => {
    event.preventDefault();
    setFormError(null);
    setFieldErrors({});
    setSuccessMessage(null);

    const trimmedIdentifier = identifier.trim();
    const currentPassword = loginPassword;

    const nextFieldErrors = {};
    if (!trimmedIdentifier) {
      nextFieldErrors.identifier = { key: 'auth.validation.identifierRequired' };
    }
    if (!currentPassword) {
      nextFieldErrors.password = { key: 'auth.validation.loginPasswordRequired' };
    }
    if (Object.keys(nextFieldErrors).length > 0) {
      setFieldErrors(nextFieldErrors);
      return;
    }

    setIsSubmitting(true);
    try {
      await login({ identifier: trimmedIdentifier, password: currentPassword });
      clearPasswords();
      onClose();
    } catch (error) {
      setLoginPassword('');
      if (error.fieldErrors) {
        setFieldErrors(error.fieldErrors);
      }
      setFormError(error.message || { key: 'auth.loginError' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRegisterSubmit = async (event) => {
    event.preventDefault();
    setFormError(null);
    setFieldErrors({});
    setSuccessMessage(null);

    const validationErrors = validateRegisterForm({
      username,
      email,
      password: registerPassword,
      confirmPassword,
    });

    if (Object.keys(validationErrors).length > 0) {
      setFieldErrors(validationErrors);
      return;
    }

    const trimmedUsername = username.trim();
    const trimmedEmail = email.trim();
    const rawPassword = registerPassword;

    setIsSubmitting(true);
    try {
      await register({
        username: trimmedUsername,
        email: trimmedEmail,
        password: rawPassword,
      });

      clearPasswords();
      setUsername('');
      setEmail('');
      setIdentifier(trimmedUsername);
      setActiveTab('login');
      setSuccessMessage({ key: 'auth.accountCreated' });
    } catch (error) {
      setRegisterPassword('');
      setConfirmPassword('');
      if (error.fieldErrors) {
        setFieldErrors(error.fieldErrors);
      }
      setFormError(error.message || { key: 'auth.registerError' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const inputClassName = (hasError) =>
    `w-full px-3.5 py-2.5 rounded-lg bg-slate-950 border text-sm text-white placeholder-slate-500 focus:outline-none transition-colors ${
      hasError
        ? 'border-red-500 focus:border-red-400'
        : 'border-slate-700 focus:border-blue-500'
    }`;

  const resolvedNotice = resolveMessage(notice);
  const resolvedSuccess = resolveMessage(successMessage);
  const resolvedFormError = resolveMessage(formError);

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      onClick={(event) => {
        if (event.target === event.currentTarget && !isSubmitting) {
          handleClose();
        }
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
    >
      <div className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl">
        {/* Cabecera del modal */}
        <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-slate-800">
          <h2
            id="auth-modal-title"
            className="font-display text-lg font-bold text-white"
          >
            {activeTab === 'login'
              ? t('auth.loginTitle')
              : t('auth.registerTitle')}
          </h2>
          <button
            type="button"
            onClick={handleClose}
            disabled={isSubmitting}
            aria-label={t('auth.closeAria')}
            className="w-8 h-8 flex items-center justify-center rounded-lg bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white disabled:opacity-40 transition-colors cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Pestañas */}
        <div className="px-5 pt-4">
          <div className="grid grid-cols-2 rounded-xl bg-slate-950 border border-slate-800 p-1">
            <button
              type="button"
              onClick={() => handleSwitchTab('login')}
              className={`py-2 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
                activeTab === 'login'
                  ? 'bg-blue-600 text-white shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {t('auth.loginTitle')}
            </button>
            <button
              type="button"
              onClick={() => handleSwitchTab('register')}
              className={`py-2 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
                activeTab === 'register'
                  ? 'bg-blue-600 text-white shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {t('auth.registerTitle')}
            </button>
          </div>
        </div>

        <div className="p-5 space-y-4">
          {/* Aviso contextual (ej. sesión expirada o guardar sin login) */}
          {resolvedNotice && !resolvedSuccess && (
            <div
              role="status"
              className="px-3.5 py-2.5 rounded-lg bg-amber-950/60 border border-amber-700/60 text-amber-200 text-xs leading-relaxed"
            >
              {resolvedNotice}
            </div>
          )}

          {/* Confirmación tras registro exitoso */}
          {resolvedSuccess && (
            <div
              role="status"
              className="px-3.5 py-2.5 rounded-lg bg-emerald-950/60 border border-emerald-600/60 text-emerald-200 text-xs leading-relaxed"
            >
              {resolvedSuccess}
            </div>
          )}

          {/* Error general del servidor (401, 409, 429, red) */}
          {resolvedFormError && (
            <div
              role="alert"
              className="px-3.5 py-2.5 rounded-lg bg-red-950/70 border border-red-700/70 text-red-200 text-xs leading-relaxed"
            >
              {resolvedFormError}
            </div>
          )}

          {activeTab === 'login' ? (
            <form onSubmit={handleLoginSubmit} noValidate className="space-y-4">
              <div>
                <label
                  htmlFor="login-identifier"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                >
                  {t('auth.identifierLabel')}
                </label>
                <input
                  id="login-identifier"
                  type="text"
                  autoComplete="username"
                  value={identifier}
                  onChange={(event) => setIdentifier(event.target.value)}
                  placeholder={t('auth.identifierPlaceholder')}
                  disabled={isSubmitting}
                  className={inputClassName(Boolean(fieldErrors.identifier))}
                />
                {fieldErrors.identifier && (
                  <p className="mt-1 text-xs text-red-400">
                    {resolveMessage(fieldErrors.identifier)}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                >
                  {t('auth.passwordLabel')}
                </label>
                <input
                  id="login-password"
                  type="password"
                  autoComplete="current-password"
                  value={loginPassword}
                  onChange={(event) => setLoginPassword(event.target.value)}
                  placeholder="••••••••"
                  disabled={isSubmitting}
                  className={inputClassName(Boolean(fieldErrors.password))}
                />
                {fieldErrors.password && (
                  <p className="mt-1 text-xs text-red-400">
                    {resolveMessage(fieldErrors.password)}
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-2.5 rounded-lg text-sm font-semibold bg-blue-600 hover:bg-blue-500 text-white disabled:opacity-50 disabled:cursor-wait transition-colors cursor-pointer"
              >
                {isSubmitting ? t('auth.loggingIn') : t('auth.loginTitle')}
              </button>
            </form>
          ) : (
            <form
              onSubmit={handleRegisterSubmit}
              noValidate
              className="space-y-3.5"
            >
              <div>
                <label
                  htmlFor="register-username"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                >
                  {t('auth.usernameLabel')}
                </label>
                <input
                  id="register-username"
                  type="text"
                  autoComplete="username"
                  value={username}
                  onChange={(event) => setUsername(event.target.value)}
                  placeholder={t('auth.usernamePlaceholder')}
                  disabled={isSubmitting}
                  className={inputClassName(Boolean(fieldErrors.username))}
                />
                {fieldErrors.username && (
                  <p className="mt-1 text-xs text-red-400">
                    {resolveMessage(fieldErrors.username)}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="register-email"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                >
                  {t('auth.emailLabel')}
                </label>
                <input
                  id="register-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder={t('auth.emailPlaceholder')}
                  disabled={isSubmitting}
                  className={inputClassName(Boolean(fieldErrors.email))}
                />
                {fieldErrors.email && (
                  <p className="mt-1 text-xs text-red-400">
                    {resolveMessage(fieldErrors.email)}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="register-password"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                >
                  {t('auth.passwordLabel')}
                </label>
                <input
                  id="register-password"
                  type="password"
                  autoComplete="new-password"
                  value={registerPassword}
                  onChange={(event) => setRegisterPassword(event.target.value)}
                  placeholder={t('auth.passwordPlaceholder')}
                  disabled={isSubmitting}
                  className={inputClassName(Boolean(fieldErrors.password))}
                />
                {fieldErrors.password && (
                  <p className="mt-1 text-xs text-red-400">
                    {resolveMessage(fieldErrors.password)}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="register-confirm-password"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                >
                  {t('auth.confirmPasswordLabel')}
                </label>
                <input
                  id="register-confirm-password"
                  type="password"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  placeholder={t('auth.confirmPasswordPlaceholder')}
                  disabled={isSubmitting}
                  className={inputClassName(
                    Boolean(fieldErrors.confirmPassword)
                  )}
                />
                {fieldErrors.confirmPassword && (
                  <p className="mt-1 text-xs text-red-400">
                    {resolveMessage(fieldErrors.confirmPassword)}
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-2.5 rounded-lg text-sm font-semibold bg-blue-600 hover:bg-blue-500 text-white disabled:opacity-50 disabled:cursor-wait transition-colors cursor-pointer"
              >
                {isSubmitting
                  ? t('auth.creatingAccount')
                  : t('auth.registerTitle')}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}

export default AuthModal;
