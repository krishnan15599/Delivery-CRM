const express = require('express');
const router = express.Router();
const aiController = require('../controllers/aiController');

router.post('/chat', aiController.chat);
router.post('/confirm', aiController.confirm);
router.post('/tts', aiController.tts);

module.exports = router;
