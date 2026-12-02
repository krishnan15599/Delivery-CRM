const express = require('express');
const router = express.Router();
const { login, getMe, forgotPassword, resetPassword } = require('../controllers/authController');
const { validateBody } = require('../middlewares/validate');
const { validateLogin, validateForgotPassword, validateResetPassword } = require('../validators/authValidator');
const { requireAuth } = require('../middlewares/auth');

router.post('/login', validateBody(validateLogin), login);
router.post('/forgot-password', validateBody(validateForgotPassword), forgotPassword);
router.post('/reset-password', validateBody(validateResetPassword), resetPassword);
router.get('/me', requireAuth, getMe);

module.exports = router;

