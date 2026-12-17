const express = require('express');
const router = express.Router();
const chatController = require('../controllers/chatController');
const { validateSendMessage } = require('../validators/chatValidator');
const { getPublicTrackingLocation } = require('../controllers/locationController');

// Option B: Public customer tracking info & chat (no login, authenticated by trackingToken)
router.get('/:trackingToken', chatController.getCustomerTrackingInfo);
// Courier position, only while the parcel is Out for Delivery
router.get('/:trackingToken/location', getPublicTrackingLocation);
router.get('/:trackingToken/chat', chatController.getCustomerTrackingChat);
router.post('/:trackingToken/chat/messages', validateSendMessage, chatController.sendCustomerMessage);

module.exports = router;
