const locationService = require('../services/locationService');
const { sendSuccess, sendError } = require('../utils/apiResponse');

/** GET /api/agents/locations — Live Map (Admin / Manager) */
const getFleetLocations = async (req, res) => {
  const data = await locationService.getFleet(req.user);
  return sendSuccess(res, 200, 'Live agent locations retrieved', data, { total: data.length });
};

/** POST /api/agents/me/location — the signed-in agent's phone (fallback when the socket is down) */
const recordMyLocation = async (req, res) => {
  const result = await locationService.recordAgentLocation(req.user, req.body);
  if (!result.onDuty) {
    return sendError(res, 409, `You are '${result.status}'. Go on duty to share your location.`);
  }
  return sendSuccess(res, 200, 'Location received', result);
};

/** GET /api/agents/:id/location — one agent's latest position */
const getAgentLocation = async (req, res) => {
  const data = await locationService.getAgentLocation(req.user, req.params.id);
  if (!data) return sendError(res, 404, `Agent with ID '${req.params.id}' not found`);
  return sendSuccess(res, 200, 'Agent location retrieved', data);
};

/** GET /api/agents/:id/location-history?from=ISO&to=ISO — route breadcrumbs (Admin / Manager) */
const getAgentLocationHistory = async (req, res) => {
  const data = await locationService.getAgentLocationHistory(req.user, req.params.id, {
    from: typeof req.query.from === 'string' ? req.query.from : undefined,
    to: typeof req.query.to === 'string' ? req.query.to : undefined,
  });
  if (!data) return sendError(res, 404, `Agent with ID '${req.params.id}' not found`);
  return sendSuccess(res, 200, 'Route history retrieved', data, { total: data.points.length });
};

/** GET /api/track/:trackingToken/location — public, only while Out for Delivery */
const getPublicTrackingLocation = async (req, res, next) => {
  try {
    const data = await locationService.getPublicTrackingLocation(req.params.trackingToken);
    return sendSuccess(res, 200, 'Courier location retrieved', data);
  } catch (err) {
    return next(err);
  }
};

module.exports = {
  getFleetLocations,
  recordMyLocation,
  getAgentLocation,
  getAgentLocationHistory,
  getPublicTrackingLocation,
};
