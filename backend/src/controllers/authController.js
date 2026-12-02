const authService = require('../services/authService');
const { sendSuccess, sendError } = require('../utils/apiResponse');

const login = async (req, res) => {
  const result = await authService.login(req.body);
  return sendSuccess(res, 200, 'Login successful', result);
};

const forgotPassword = async (req, res) => {
  const origin = req.headers.origin || '';
  const redirectTo = req.body.redirectTo || (origin ? `${origin}/reset-password` : undefined);
  const result = await authService.forgotPassword({
    email: req.body.email,
    redirectTo,
  });
  return sendSuccess(res, 200, result.message, null);
};

const resetPassword = async (req, res) => {
  const result = await authService.resetPassword(req.body);
  return sendSuccess(res, 200, result.message, null);
};

const getMe = async (req, res) => {
  if (!req.user) {
    return sendError(res, 401, 'Not authenticated');
  }
  return sendSuccess(res, 200, 'Current user profile retrieved', req.user);
};

module.exports = {
  login,
  forgotPassword,
  resetPassword,
  getMe,
};

