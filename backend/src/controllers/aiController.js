const aiService = require('../services/aiService');
const ttsService = require('../services/ttsService');
const { sendSuccess, sendError } = require('../utils/apiResponse');

// Add more roles here when rolling out AI Assistant to other logins
const AI_ASSISTANT_ENABLED_ROLES = ['SuperAdmin', 'Admin', 'Manager', 'Agent'];

/**
 * POST /api/ai/chat
 * Role-aware AI Assistant endpoint.
 */
const chat = async (req, res, next) => {
  try {
    if (!req.user || !AI_ASSISTANT_ENABLED_ROLES.includes(req.user.role)) {
      return sendError(res, 403, 'AI Assistant is not enabled for your role yet.');
    }

    const rawMessage = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
    if (!rawMessage) {
      return sendError(res, 400, 'Message is required.');
    }
    if (rawMessage.length > 2000) {
      return sendError(res, 400, 'Message must be 2000 characters or fewer.');
    }

    const history = Array.isArray(req.body?.history) ? req.body.history : [];
    const result = await aiService.chat({
      user: req.user,
      message: rawMessage,
      history,
    });

    return sendSuccess(res, 200, 'AI response generated', result);
  } catch (err) {
    return next(err);
  }
};

/**
 * POST /api/ai/confirm
 * Executes a confirmed AI action after re-verifying user role and inputs.
 */
const confirm = async (req, res, next) => {
  try {
    if (!req.user || !AI_ASSISTANT_ENABLED_ROLES.includes(req.user.role)) {
      return sendError(res, 403, 'AI Assistant is not enabled for your role yet.');
    }

    const tool = typeof req.body?.tool === 'string' ? req.body.tool.trim() : '';
    const args = req.body?.args && typeof req.body.args === 'object' ? req.body.args : {};
    if (!tool) {
      return sendError(res, 400, 'Action tool name is required.');
    }

    const result = await aiService.executeConfirmedAction({
      user: req.user,
      tool,
      args,
    });

    return sendSuccess(res, 200, 'Action executed successfully', result);
  } catch (err) {
    return next(err);
  }
};

/**
 * POST /api/ai/tts
 * Converts AI assistant text into MP3 audio via ElevenLabs.
 */
const tts = async (req, res, next) => {
  try {
    if (!req.user || !AI_ASSISTANT_ENABLED_ROLES.includes(req.user.role)) {
      return sendError(res, 403, 'AI Assistant is not enabled for your role yet.');
    }

    const rawText = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    if (!rawText) {
      return sendError(res, 400, 'Text is required.');
    }
    if (rawText.length > 1000) {
      return sendError(res, 400, 'Text must be 1000 characters or fewer.');
    }

    const targetLanguage =
      typeof req.body?.targetLanguage === 'string' && req.body.targetLanguage.trim()
        ? req.body.targetLanguage.trim()
        : req.user.preferredLanguage || 'en';

    const { audioBuffer, contentType, languageCode } = await ttsService.synthesizeSpeech({
      text: rawText,
      voiceId: req.body?.voiceId,
      targetLanguage,
    });

    res.setHeader('Content-Type', contentType);
    res.setHeader('X-Spoken-Language', languageCode);
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).send(audioBuffer);
  } catch (err) {
    return next(err);
  }
};

module.exports = {
  chat,
  confirm,
  tts,
};
