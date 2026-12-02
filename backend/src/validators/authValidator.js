const { safeTrim } = require('../utils/sanitize');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const validateLogin = (body = {}) => {
  const email = safeTrim(body.email);
  const password = body.password ? String(body.password) : '';

  if (!email) {
    return {
      error: { message: 'email is required for login.' },
    };
  }

  return {
    value: {
      email: email.toLowerCase(),
      password,
    },
  };
};

const validateForgotPassword = (body = {}) => {
  const email = safeTrim(body.email);
  const redirectTo = safeTrim(body.redirectTo);

  if (!email || !EMAIL_RE.test(email)) {
    return {
      error: { message: 'Please enter a valid email address.' },
    };
  }

  return {
    value: {
      email: email.toLowerCase(),
      redirectTo: redirectTo || undefined,
    },
  };
};

const validateResetPassword = (body = {}) => {
  const accessToken = safeTrim(body.accessToken);
  const password = body.password !== undefined ? String(body.password) : '';

  if (!accessToken) {
    return {
      error: { message: 'Reset token is missing or invalid. Please request a new reset link.' },
    };
  }

  if (password.length < 8) {
    return {
      error: { message: 'New password must be at least 8 characters long.' },
    };
  }

  return {
    value: {
      accessToken,
      password,
    },
  };
};

module.exports = {
  validateLogin,
  validateForgotPassword,
  validateResetPassword,
};

