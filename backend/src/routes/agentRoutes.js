const express = require('express');
const router = express.Router();
const {
  getAgents,
  getAgentById,
  createAgent,
  updateAgent,
  updateAgentStatus,
  deleteAgent,
} = require('../controllers/agentController');
const { validateBody } = require('../middlewares/validate');
const {
  validateCreateAgent,
  validateUpdateAgent,
  validateUpdateAgentStatus,
} = require('../validators/agentValidator');
const { requireAuth, requireRole } = require('../middlewares/auth');
const {
  getFleetLocations,
  recordMyLocation,
  getAgentLocation,
  getAgentLocationHistory,
} = require('../controllers/locationController');

router.use(requireAuth);

router.route('/')
  .get(getAgents)
  .post(requireRole('Admin', 'Manager'), validateBody(validateCreateAgent), createAgent);

// Live location (declared before '/:id' so 'locations' and 'me' are not read as agent ids)
router.get('/locations', requireRole('Admin', 'Manager'), getFleetLocations);
router.post('/me/location', requireRole('Agent'), recordMyLocation);
router.get('/:id/location', getAgentLocation);
router.get('/:id/location-history', requireRole('Admin', 'Manager'), getAgentLocationHistory);

router.get('/:id', getAgentById);

router.put('/:id', requireRole('Admin', 'Manager'), validateBody(validateUpdateAgent), updateAgent);

// Agents can update their own status; Managers and Admins can update any agent's status
router.patch('/:id/status', validateBody(validateUpdateAgentStatus), updateAgentStatus);

router.delete('/:id', requireRole('Admin'), deleteAgent);

module.exports = router;
