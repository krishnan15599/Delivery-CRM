const env = require('../config/env');
const { supabase } = require('../config/supabase');
const { httpError } = require('../utils/access');
const { SUPPORTED_LANGUAGES } = require('../constants/languages');
const { validateCreateOrganization } = require('../validators/platformValidator');
const { validateCreateAgent, VALID_AGENT_STATUSES } = require('../validators/agentValidator');
const platformService = require('./platformService');
const profileService = require('./profileService');
const deliveryService = require('./deliveryService');
const agentService = require('./agentService');
const integrationService = require('./integrationService');
const chatService = require('./chatService');
const ttsService = require('./ttsService');

const GEMINI_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta/models';
const MAX_TOOL_ROUNDS = 3;
const MAX_HISTORY_ITEMS = 12;
const GEMINI_REQUEST_TIMEOUT_MS = 25000;
const FALLBACK_MODELS = [
  'gemini-2.5-flash-lite',
  'gemini-2.5-flash',
  'gemini-2.0-flash',
  'gemini-flash-latest',
];

const CONFIRMATION_TOOLS = new Set([
  'set_business_status',
  'create_business',
  'set_demo_shop_business',
  'assign_delivery',
  'update_agent_status',
  'create_agent',
  'send_agent_message',
]);

const getSystemInstruction = (user) => {
  const base = [
    'You are the Delivery CRM AI Assistant.',
    `Current user: ${user.name || 'User'} (Role: ${user.role}).`,
    'Be concise, helpful, and accurate.',
    'Always use the provided tools when the user asks about live CRM data or wants to perform an action. Never invent IDs, names, or counts.',
    'If a requested capability is not supported by your tools, clearly state that it is not supported yet instead of pretending.',
  ];

  if (user.role === 'SuperAdmin') {
    base.push(
      'As SuperAdmin assistant, you can inspect businesses, create new businesses, suspend/activate businesses, and switch which business receives Demo Shop orders.',
      'Before calling create_business, collect all required details from the user: business name, business code (2-20 uppercase letters/numbers/dashes), first admin name, first admin email, optional admin phone, and temporary password (min 8 chars). Never guess missing credentials.',
      'Do not create a business or admin if the business code, email, or phone number already exists; if a tool reports a duplicate, inform the user clearly.'
    );
  } else if (user.role === 'Admin' || user.role === 'Manager') {
    base.push(
      `You are assisting a business ${user.role}. All tools automatically scope data to their authorized ${user.role === 'Admin' ? 'business' : 'managed teams'}.`,
      'You can summarize deliveries, list deliveries, list agents, assign or reassign deliveries to agents, block/activate/update agent status, create new agents, and send direct chat messages to agents (automatically translated to the agent\'s preferred language).',
      'Before calling create_agent, make sure you have at least name and phone (and if email is provided, a temporaryPassword of at least 8 characters).',
      'Duplicate emails or phone numbers are not allowed for agents or staff accounts; if create_agent reports an existing email or phone, inform the user clearly and ask for different details.'
    );
  } else if (user.role === 'Agent') {
    base.push(
      'You are assisting a delivery rider (Agent). All tools automatically return only deliveries assigned to this rider.',
      'Help them check their assigned/pending deliveries and COD amounts to collect.'
    );
  }

  return base.join('\n');
};

const getToolDeclarations = (role) => {
  if (role === 'SuperAdmin') {
    return [
      {
        name: 'get_platform_summary',
        description:
          'Get overall Delivery CRM platform totals: total businesses, active count, suspended count, total users, total agents, and total deliveries.',
        parameters: { type: 'OBJECT', properties: {} },
      },
      {
        name: 'list_businesses',
        description:
          'List businesses (organizations) registered on Delivery CRM with their code, status, primary admin, and user/agent/delivery counts.',
        parameters: {
          type: 'OBJECT',
          properties: {
            status: {
              type: 'STRING',
              description: 'Optional status filter: "Active" or "Suspended".',
              enum: ['Active', 'Suspended'],
            },
          },
        },
      },
      {
        name: 'set_business_status',
        description: 'Suspend or re-activate a business by name, code, or ID.',
        parameters: {
          type: 'OBJECT',
          properties: {
            businessName: { type: 'STRING', description: 'Business name (e.g. "Flipkart").' },
            businessCode: { type: 'STRING', description: 'Business code (e.g. "DEFAULT").' },
            organizationId: { type: 'STRING', description: 'Organization ID (e.g. "ORG-DEFAULT").' },
            status: {
              type: 'STRING',
              description: 'Target status: "Active" or "Suspended".',
              enum: ['Active', 'Suspended'],
            },
          },
          required: ['status'],
        },
      },
      {
        name: 'create_business',
        description:
          'Create a new business (organization) with its default Main Team and first Admin account. Only call after collecting all required fields from the user.',
        parameters: {
          type: 'OBJECT',
          properties: {
            name: { type: 'STRING', description: 'Business name (2-100 characters).' },
            code: { type: 'STRING', description: 'Unique uppercase business code (2-20 letters, numbers, or dashes).' },
            adminName: { type: 'STRING', description: 'Full name of the first Admin user.' },
            adminEmail: { type: 'STRING', description: 'Valid email address of the first Admin user.' },
            adminPhone: { type: 'STRING', description: 'Optional phone number of the first Admin user.' },
            temporaryPassword: { type: 'STRING', description: 'Temporary password (minimum 8 characters).' },
          },
          required: ['name', 'code', 'adminName', 'adminEmail', 'temporaryPassword'],
        },
      },
      {
        name: 'set_demo_shop_business',
        description:
          'Change which active business receives Demo Shop orders by matching its business name, business code, or admin email.',
        parameters: {
          type: 'OBJECT',
          properties: {
            businessName: { type: 'STRING', description: 'Business name to switch Demo Shop orders to.' },
            businessCode: { type: 'STRING', description: 'Business code to switch Demo Shop orders to.' },
            adminEmail: { type: 'STRING', description: 'Admin/user email belonging to the target business.' },
          },
        },
      },
    ];
  }

  if (role === 'Admin' || role === 'Manager' || role === 'Agent') {
    const tools = [
      {
        name: 'get_delivery_summary',
        description:
          'Get delivery counts by status, unassigned order count, and pending COD collection totals within the user’s authorized scope.',
        parameters: { type: 'OBJECT', properties: {} },
      },
      {
        name: 'list_deliveries',
        description:
          'List deliveries within the user’s authorized scope, optionally filtered by status or search text (tracking number, customer name, city).',
        parameters: {
          type: 'OBJECT',
          properties: {
            status: {
              type: 'STRING',
              description:
                'Optional status filter (e.g. "Pending", "Assigned", "Picked Up", "Out for Delivery", "Delivered", "Failed", "unassigned").',
            },
            search: { type: 'STRING', description: 'Optional search term for tracking number, customer name, or city.' },
            limit: { type: 'INTEGER', description: 'Maximum number of deliveries to return (1-30, default 15).' },
          },
        },
      },
    ];

    if (role === 'Admin' || role === 'Manager') {
      tools.push(
        {
          name: 'list_agents',
          description:
            'List delivery agents/riders in the user’s authorized scope, optionally filtered by status or search text.',
          parameters: {
            type: 'OBJECT',
            properties: {
              status: { type: 'STRING', description: 'Optional status filter (Active, On Delivery, Off Duty, Inactive).' },
              search: { type: 'STRING', description: 'Optional search term for agent name, phone, or hub location.' },
            },
          },
        },
        {
          name: 'assign_delivery',
          description:
            'Assign an unassigned delivery or reassign an already-assigned delivery to an agent.',
          parameters: {
            type: 'OBJECT',
            properties: {
              trackingNumber: { type: 'STRING', description: 'Delivery tracking number (e.g. "TRK-...").' },
              deliveryId: { type: 'STRING', description: 'Delivery ID (e.g. "DEL-...").' },
              agentName: { type: 'STRING', description: 'Target agent name.' },
              agentId: { type: 'STRING', description: 'Target agent ID.' },
            },
          },
        },
        {
          name: 'update_agent_status',
          description:
            'Block/deactivate ("Inactive") or activate/update an agent status ("Active", "On Delivery", "Off Duty", "Inactive").',
          parameters: {
            type: 'OBJECT',
            properties: {
              agentName: { type: 'STRING', description: 'Agent name.' },
              agentId: { type: 'STRING', description: 'Agent ID.' },
              status: {
                type: 'STRING',
                description: 'New agent status. Use "Inactive" to block/deactivate an agent.',
                enum: VALID_AGENT_STATUSES,
              },
            },
            required: ['status'],
          },
        },
        {
          name: 'create_agent',
          description:
            'Create a new delivery agent (and optional login account when email + temporaryPassword are provided).',
          parameters: {
            type: 'OBJECT',
            properties: {
              name: { type: 'STRING', description: 'Agent full name.' },
              phone: { type: 'STRING', description: 'Agent phone number.' },
              email: { type: 'STRING', description: 'Optional email for agent login.' },
              temporaryPassword: { type: 'STRING', description: 'Required (min 8 chars) if email is provided.' },
              vehicleType: {
                type: 'STRING',
                description: 'Optional vehicle type: Bike, Scooter, Van, or Truck.',
                enum: ['Bike', 'Scooter', 'Van', 'Truck'],
              },
              hubLocation: { type: 'STRING', description: 'Optional hub location.' },
            },
            required: ['name', 'phone'],
          },
        },
        {
          name: 'send_agent_message',
          description:
            'Send a direct chat message to an agent, automatically translated into the agent\'s preferred language stored in the database.',
          parameters: {
            type: 'OBJECT',
            properties: {
              agentName: { type: 'STRING', description: 'Target agent name (e.g. "Mohan").' },
              agentId: { type: 'STRING', description: 'Target agent ID.' },
              message: { type: 'STRING', description: 'Message content to send to the agent.' },
            },
            required: ['message'],
          },
        }
      );
    }

    return tools;
  }

  return [];
};

const findOrganization = async ({ organizationId, businessCode, businessName }) => {
  const orgs = await platformService.listOrganizations();
  if (organizationId) {
    return orgs.find((o) => o.id === String(organizationId).trim()) || null;
  }
  if (businessCode) {
    const code = String(businessCode).trim().toUpperCase();
    return orgs.find((o) => String(o.code).toUpperCase() === code) || null;
  }
  if (businessName) {
    const q = String(businessName).trim().toLowerCase();
    return orgs.find((o) => String(o.name).toLowerCase().includes(q)) || null;
  }
  return null;
};

const findScopedDelivery = async (user, { deliveryId, trackingNumber }) => {
  if (deliveryId) {
    return deliveryService.getDeliveryById(user, String(deliveryId).trim());
  }
  if (trackingNumber) {
    const clean = String(trackingNumber).trim();
    const res = await deliveryService.listDeliveries(user, { search: clean, page: 1, pageSize: 10 });
    const rows = res.data || [];
    return (
      rows.find((d) => String(d.tracking_number).toLowerCase() === clean.toLowerCase()) ||
      rows[0] ||
      null
    );
  }
  return null;
};

const findScopedAgent = async (user, { agentId, agentName }) => {
  if (agentId) {
    return agentService.getAgentById(user, String(agentId).trim());
  }
  if (agentName) {
    const clean = String(agentName).trim();
    const res = await agentService.listAgents(user, { search: clean, page: 1, pageSize: 10 });
    let rows = res.data || [];

    if (rows.length === 0 && /^agent\s+/i.test(clean)) {
      const withoutPrefix = clean.replace(/^agent\s+/i, '').trim();
      if (withoutPrefix) {
        const retry = await agentService.listAgents(user, { search: withoutPrefix, page: 1, pageSize: 10 });
        rows = retry.data || [];
      }
    }

    return (
      rows.find((a) => String(a.name).toLowerCase() === clean.toLowerCase()) ||
      rows[0] ||
      null
    );
  }
  return null;
};

const executeReadOnlyTool = async (name, args, user) => {
  if (user.role === 'SuperAdmin') {
    if (name === 'get_platform_summary') {
      const orgs = await platformService.listOrganizations();
      return orgs.reduce(
        (acc, org) => {
          acc.totalBusinesses += 1;
          if (org.status === 'Active') acc.activeBusinesses += 1;
          if (org.status === 'Suspended') acc.suspendedBusinesses += 1;
          acc.totalUsers += org.counts?.users || 0;
          acc.totalAgents += org.counts?.agents || 0;
          acc.totalDeliveries += org.counts?.deliveries || 0;
          return acc;
        },
        {
          totalBusinesses: 0,
          activeBusinesses: 0,
          suspendedBusinesses: 0,
          totalUsers: 0,
          totalAgents: 0,
          totalDeliveries: 0,
        }
      );
    }

    if (name === 'list_businesses') {
      const orgs = await platformService.listOrganizations();
      const statusFilter = args?.status;
      const filtered = statusFilter ? orgs.filter((org) => org.status === statusFilter) : orgs;

      return {
        count: filtered.length,
        businesses: filtered.map((org) => ({
          id: org.id,
          name: org.name,
          code: org.code,
          status: org.status,
          createdAt: org.created_at,
          primaryAdmin: org.primaryAdmin,
          counts: org.counts,
        })),
      };
    }
  }

  if (user.role === 'Admin' || user.role === 'Manager' || user.role === 'Agent') {
    if (name === 'get_delivery_summary') {
      const result = await deliveryService.listDeliveries(user, { page: 1, pageSize: 100 });
      const rows = result.data || [];
      const byStatus = {};
      let unassignedCount = 0;
      let pendingCodCount = 0;
      let pendingCodAmount = 0;

      for (const row of rows) {
        const st = row.status || 'Unknown';
        byStatus[st] = (byStatus[st] || 0) + 1;
        if (!row.agent_id) unassignedCount += 1;
        if (
          String(row.payment_method || '').toUpperCase() === 'COD' &&
          String(row.payment_status || '').toLowerCase() === 'pending'
        ) {
          pendingCodCount += 1;
          pendingCodAmount += Number(row.amount || 0);
        }
      }

      return {
        totalDeliveries: result.count ?? rows.length,
        sampledCount: rows.length,
        byStatus,
        unassignedCount,
        pendingCodCount,
        pendingCodAmount,
      };
    }

    if (name === 'list_deliveries') {
      const rawLimit = Number(args?.limit);
      const pageSize = Number.isFinite(rawLimit) ? Math.min(Math.max(Math.trunc(rawLimit), 1), 30) : 15;
      const result = await deliveryService.listDeliveries(user, {
        status: args?.status,
        search: args?.search,
        page: 1,
        pageSize,
      });

      return {
        totalCount: result.count ?? (result.data || []).length,
        deliveries: (result.data || []).map((d) => ({
          id: d.id,
          trackingNumber: d.tracking_number,
          status: d.status,
          customerName: d.customer_name,
          agentName: d.agent_name || null,
          city: d.city || null,
          amount: d.amount,
          paymentMethod: d.payment_method,
          paymentStatus: d.payment_status,
          date: d.date,
        })),
      };
    }

    if (name === 'list_agents' && (user.role === 'Admin' || user.role === 'Manager')) {
      const result = await agentService.listAgents(user, {
        status: args?.status,
        search: args?.search,
        page: 1,
        pageSize: 30,
      });

      return {
        totalCount: result.count ?? (result.data || []).length,
        agents: (result.data || []).map((a) => ({
          id: a.id,
          name: a.name,
          status: a.status,
          phone: a.phone,
          hubLocation: a.hub_location || null,
          vehicleType: a.vehicle_type || null,
        })),
      };
    }
  }

  return { error: `Tool '${name}' is not available for role '${user.role}'.` };
};

/**
 * Validate & resolve targets for a write tool without mutating data yet.
 * Returns either { pendingAction } for user confirmation or { error } for Gemini to clarify.
 */
const preparePendingAction = async (name, args, user) => {
  if (user.role === 'SuperAdmin') {
    if (name === 'set_business_status') {
      const targetStatus = args?.status;
      if (!['Active', 'Suspended'].includes(targetStatus)) {
        return { error: 'Status must be "Active" or "Suspended".' };
      }
      const org = await findOrganization({
        organizationId: args?.organizationId,
        businessCode: args?.businessCode,
        businessName: args?.businessName,
      });
      if (!org) {
        return { error: 'Business not found. Please provide a valid business name, code, or ID.' };
      }
      if (org.status === targetStatus) {
        return { error: `${org.name} (${org.code}) is already ${targetStatus}.` };
      }

      const verb = targetStatus === 'Suspended' ? 'Suspend' : 'Activate';
      return {
        pendingAction: {
          tool: 'set_business_status',
          title: `${verb} Business`,
          summary: `${verb} ${org.name} (${org.code})? ${
            targetStatus === 'Suspended'
              ? 'Users in this business will not be able to sign in until reactivated.'
              : 'Users in this business will regain access.'
          }`,
          args: { organizationId: org.id, status: targetStatus },
        },
      };
    }

    if (name === 'create_business') {
      const { value, error } = validateCreateOrganization({
        name: args?.name,
        code: args?.code,
        admin: {
          name: args?.adminName,
          email: args?.adminEmail,
          phone: args?.adminPhone,
          temporaryPassword: args?.temporaryPassword,
        },
      });
      if (error) return { error: error.message };

      const existingOrg = await findOrganization({ businessCode: value.code });
      if (existingOrg) {
        return { error: `A business with code '${value.code}' already exists.` };
      }

      try {
        await profileService.assertUniqueContact({
          email: value.admin.email,
          phone: value.admin.phone,
        });
      } catch (err) {
        if (err?.status === 409) {
          return { error: err.message };
        }
        throw err;
      }

      return {
        pendingAction: {
          tool: 'create_business',
          title: 'Create Business',
          summary: `Create business "${value.name}" (${value.code}) with Admin ${value.admin.name} (${value.admin.email}).`,
          args: value,
        },
      };
    }

    if (name === 'set_demo_shop_business') {
      const hasInput = Boolean(args?.businessName || args?.businessCode || args?.adminEmail);
      if (!hasInput) {
        return { error: 'Please provide a business name, business code, or admin email.' };
      }
      const targetLabel = args?.businessName || args?.businessCode || args?.adminEmail;
      return {
        pendingAction: {
          tool: 'set_demo_shop_business',
          title: 'Switch Demo Shop Business',
          summary: `Route Demo Shop orders to "${targetLabel}".`,
          args: {
            businessName: args?.businessName || null,
            businessCode: args?.businessCode || null,
            adminEmail: args?.adminEmail || null,
          },
        },
      };
    }
  }

  if (user.role === 'Admin' || user.role === 'Manager') {
    if (name === 'assign_delivery') {
      const delivery = await findScopedDelivery(user, {
        deliveryId: args?.deliveryId,
        trackingNumber: args?.trackingNumber,
      });
      if (!delivery) {
        return { error: 'Delivery not found in your scope. Please share a valid tracking number or delivery ID.' };
      }
      const agent = await findScopedAgent(user, {
        agentId: args?.agentId,
        agentName: args?.agentName,
      });
      if (!agent) {
        return { error: 'Agent not found in your scope. Please share a valid agent name or ID.' };
      }

      const previousInfo = delivery.agent_name ? ` (currently assigned to ${delivery.agent_name})` : ' (currently unassigned)';
      return {
        pendingAction: {
          tool: 'assign_delivery',
          title: delivery.agent_id ? 'Reassign Delivery' : 'Assign Delivery',
          summary: `Assign ${delivery.tracking_number || delivery.id} for ${delivery.customer_name}${previousInfo} to ${agent.name}.`,
          args: {
            deliveryId: delivery.id,
            trackingNumber: delivery.tracking_number,
            agentId: agent.id,
            agentName: agent.name,
          },
        },
      };
    }

    if (name === 'update_agent_status') {
      const status = args?.status;
      if (!VALID_AGENT_STATUSES.includes(status)) {
        return { error: `Invalid status. Must be one of: ${VALID_AGENT_STATUSES.join(', ')}.` };
      }
      const agent = await findScopedAgent(user, {
        agentId: args?.agentId,
        agentName: args?.agentName,
      });
      if (!agent) {
        return { error: 'Agent not found in your scope. Please share a valid agent name or ID.' };
      }
      if (agent.status === status) {
        return { error: `${agent.name} already has status "${status}".` };
      }

      const actionLabel = status === 'Inactive' ? 'Block / Deactivate Agent' : 'Update Agent Status';
      return {
        pendingAction: {
          tool: 'update_agent_status',
          title: actionLabel,
          summary: `Change ${agent.name}'s status from "${agent.status}" to "${status}".`,
          args: { agentId: agent.id, agentName: agent.name, status },
        },
      };
    }

    if (name === 'create_agent') {
      const { value, error } = validateCreateAgent({
        name: args?.name,
        phone: args?.phone,
        email: args?.email,
        temporaryPassword: args?.temporaryPassword,
        vehicleType: args?.vehicleType,
        hubLocation: args?.hubLocation,
      });
      if (error) return { error: error.message };

      try {
        await profileService.assertUniqueContact({
          email: value.email,
          phone: value.phone,
        });
      } catch (err) {
        if (err?.status === 409) {
          return { error: err.message };
        }
        throw err;
      }

      return {
        pendingAction: {
          tool: 'create_agent',
          title: 'Create Agent',
          summary: `Create agent "${value.name}" (${value.phone})${value.email ? ` with login ${value.email}` : ''}.`,
          args: value,
        },
      };
    }

    if (name === 'send_agent_message') {
      const rawMessage = typeof args?.message === 'string' ? args.message.trim() : '';
      if (!rawMessage) {
        return { error: 'Message text is required.' };
      }

      const agent = await findScopedAgent(user, {
        agentId: args?.agentId,
        agentName: args?.agentName,
      });
      if (!agent) {
        return { error: 'Agent not found in your scope. Please share a valid agent name or ID.' };
      }
      if (!agent.user_id) {
        return { error: `${agent.name} does not have a CRM login account yet, so chat messages cannot be sent to them.` };
      }

      let targetLanguage = 'en';
      const { data: profile, error: profileErr } = await supabase
        .from('profiles')
        .select('id, preferred_language')
        .eq('id', agent.user_id)
        .maybeSingle();

      if (!profileErr && profile?.preferred_language) {
        targetLanguage = profile.preferred_language;
      }

      const langLabel = SUPPORTED_LANGUAGES[targetLanguage]?.label || 'English';
      const { spokenText } = await ttsService.translateTextForSpeech({
        text: rawMessage,
        targetLanguage,
      });

      return {
        pendingAction: {
          tool: 'send_agent_message',
          title: `Send Message to ${agent.name} (${langLabel})`,
          summary:
            targetLanguage === 'en'
              ? `Send "${spokenText}" to ${agent.name}.`
              : `Send in ${langLabel} to ${agent.name}: "${spokenText}" (from: "${rawMessage}")`,
          args: {
            agentId: agent.id,
            agentName: agent.name,
            targetUserId: agent.user_id,
            targetLanguage,
            originalMessage: rawMessage,
            translatedMessage: spokenText,
          },
        },
      };
    }
  }

  return { error: `Action '${name}' is not available for role '${user.role}'.` };
};

/**
 * Execute a previously confirmed action after re-checking role & permissions.
 */
const executeConfirmedAction = async ({ user, tool, args = {} }) => {
  if (!CONFIRMATION_TOOLS.has(tool)) {
    throw httpError(400, `Unsupported action '${tool}'.`);
  }

  if (user.role === 'SuperAdmin') {
    if (tool === 'set_business_status') {
      if (!args.organizationId || !['Active', 'Suspended'].includes(args.status)) {
        throw httpError(400, 'Invalid business status payload.');
      }
      const updated = await platformService.setOrganizationStatus(args.organizationId, args.status);
      if (!updated) throw httpError(404, 'Business not found.');
      return {
        reply: `${updated.name} (${updated.code}) is now ${updated.status}.`,
        data: updated,
      };
    }

    if (tool === 'create_business') {
      const { value, error } = validateCreateOrganization(args);
      if (error) throw httpError(400, error.message);
      const created = await platformService.createOrganization(value);
      return {
        reply: `Created business ${created.organization.name} (${created.organization.code}) with Admin ${created.admin.email}.`,
        data: created,
      };
    }

    if (tool === 'set_demo_shop_business') {
      const updated = await integrationService.setDemoShopBusiness(args);
      return {
        reply: `Demo Shop orders will now route to ${updated.organization.name} (${updated.organization.code}).`,
        data: updated,
      };
    }
  }

  if (user.role === 'Admin' || user.role === 'Manager') {
    if (tool === 'assign_delivery') {
      if (!args.deliveryId || !args.agentId) {
        throw httpError(400, 'deliveryId and agentId are required.');
      }
      const res = await deliveryService.bulkAssignDeliveries(
        user,
        [args.deliveryId],
        args.agentId,
        user.name || user.role
      );
      if (!res.assignedCount) {
        throw httpError(404, 'Delivery could not be assigned (not found or outside your scope).');
      }
      return {
        reply: `Assigned ${args.trackingNumber || args.deliveryId} to ${res.agentName || args.agentName}.`,
        data: res,
      };
    }

    if (tool === 'update_agent_status') {
      if (!args.agentId || !VALID_AGENT_STATUSES.includes(args.status)) {
        throw httpError(400, 'Invalid agent status payload.');
      }
      const updated = await agentService.updateAgentStatus(user, args.agentId, args.status);
      if (!updated) throw httpError(404, 'Agent not found in your scope.');
      return {
        reply: `Updated ${updated.name}'s status to ${updated.status}.`,
        data: updated,
      };
    }

    if (tool === 'create_agent') {
      const { value, error } = validateCreateAgent(args);
      if (error) throw httpError(400, error.message);
      const created = await agentService.createAgent(user, value);
      return {
        reply: `Created agent ${created.name} (${created.phone}).`,
        data: created,
      };
    }

    if (tool === 'send_agent_message') {
      if (!args.targetUserId || !(args.translatedMessage || args.originalMessage)) {
        throw httpError(400, 'targetUserId and message are required.');
      }
      const { conversation } = await chatService.getOrCreateDirectStaffConversation(
        user,
        args.targetUserId
      );
      const messageText = String(args.translatedMessage || args.originalMessage).trim();
      const sent = await chatService.sendStaffMessage(user, conversation.id, {
        text: messageText,
      });
      const langLabel = SUPPORTED_LANGUAGES[args.targetLanguage]?.label || 'English';
      return {
        reply: `Sent message to ${args.agentName || 'agent'} in ${langLabel}: "${sent.text}"`,
        data: sent,
      };
    }
  }

  throw httpError(403, `Role '${user.role}' is not allowed to run '${tool}'.`);
};

const callGemini = async (payload) => {
  if (!env.GEMINI_API_KEY) {
    throw httpError(503, 'AI Assistant is not configured. Missing GEMINI_API_KEY on server.');
  }

  const candidateModels = [...new Set([env.GEMINI_MODEL, ...FALLBACK_MODELS].filter(Boolean))];
  let lastStatus = 500;
  let lastErrorMsg = 'Failed to reach AI service.';

  for (const model of candidateModels) {
    const url = `${GEMINI_BASE_URL}/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`;

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(GEMINI_REQUEST_TIMEOUT_MS),
      });

      if (response.ok) {
        const json = await response.json();
        return { data: json, model };
      }

      lastStatus = response.status;
      let errJson = null;
      try {
        errJson = await response.json();
      } catch {
        errJson = null;
      }
      lastErrorMsg = errJson?.error?.message || lastErrorMsg;

      if (response.status === 503 || response.status === 429 || response.status === 404) {
        continue;
      }
      break;
    } catch (err) {
      lastStatus = 504;
      lastErrorMsg = err?.name === 'TimeoutError' ? 'AI model request timed out.' : err?.message || lastErrorMsg;
      continue;
    }
  }

  if (lastStatus === 503 || lastStatus === 429 || lastStatus === 504) {
    throw httpError(503, 'AI service is temporarily busy. Please try again in a moment.');
  }
  if (lastStatus === 401 || lastStatus === 403) {
    throw httpError(502, 'AI service authentication failed. Check GEMINI_API_KEY.');
  }
  throw httpError(502, `AI service error: ${lastErrorMsg}`);
};

const normalizeHistory = (history) => {
  if (!Array.isArray(history)) return [];

  const raw = history
    .slice(-MAX_HISTORY_ITEMS)
    .filter((item) => item && typeof item.text === 'string' && item.text.trim())
    .map((item) => ({
      role: item.sender === 'user' ? 'user' : 'model',
      text: item.text.trim().slice(0, 2000),
    }));

  // Gemini generateContent requires history to start with 'user' and strictly alternate user/model.
  const normalized = [];
  for (const item of raw) {
    if (normalized.length === 0 && item.role !== 'user') {
      continue;
    }
    const prev = normalized[normalized.length - 1];
    if (prev && prev.role === item.role) {
      prev.parts[0].text = `${prev.parts[0].text}\n${item.text}`.slice(0, 2000);
    } else {
      normalized.push({
        role: item.role,
        parts: [{ text: item.text }],
      });
    }
  }

  // Ensure the last item in history is 'model' because we append a 'user' message right after.
  if (normalized.length > 0 && normalized[normalized.length - 1].role === 'user') {
    normalized.pop();
  }

  return normalized;
};

const chat = async ({ user, message, history = [] }) => {
  const toolDeclarations = getToolDeclarations(user.role);
  const contents = [
    ...normalizeHistory(history),
    { role: 'user', parts: [{ text: message }] },
  ];

  const systemInstruction = {
    parts: [{ text: getSystemInstruction(user) }],
  };

  for (let round = 0; round < MAX_TOOL_ROUNDS; round += 1) {
    const payload = {
      system_instruction: systemInstruction,
      contents,
      ...(toolDeclarations.length > 0 ? { tools: [{ functionDeclarations: toolDeclarations }] } : {}),
      generationConfig: {
        temperature: 0.3,
        maxOutputTokens: 1024,
      },
    };

    const { data, model } = await callGemini(payload);
    const candidate = data?.candidates?.[0];
    const parts = candidate?.content?.parts || [];

    const functionCalls = parts.filter((part) => part.functionCall);
    if (functionCalls.length > 0) {
      const confirmationCall = functionCalls.find((part) =>
        CONFIRMATION_TOOLS.has(part.functionCall?.name)
      );

      if (confirmationCall) {
        const { name, args } = confirmationCall.functionCall;
        const prep = await preparePendingAction(name, args || {}, user);
        if (prep.pendingAction) {
          return {
            reply: 'Please confirm if you want me to proceed with this action:',
            pendingAction: prep.pendingAction,
            model,
          };
        }

        // Validation or lookup failed: pass error back to Gemini so it can explain/ask
        contents.push({ role: 'model', parts: [confirmationCall] });
        contents.push({
          role: 'user',
          parts: [{ functionResponse: { name, response: { result: { error: prep.error } } } }],
        });
        continue;
      }

      contents.push({ role: 'model', parts });

      const responseParts = await Promise.all(
        functionCalls.map(async (part) => {
          const { name, args } = part.functionCall;
          const result = await executeReadOnlyTool(name, args || {}, user);
          return {
            functionResponse: {
              name,
              response: { result },
            },
          };
        })
      );

      contents.push({ role: 'user', parts: responseParts });
      continue;
    }

    const replyText = parts
      .map((part) => part.text || '')
      .join('')
      .trim();

    return {
      reply: replyText || 'I could not generate a response for that request. Please try rephrasing.',
      model,
    };
  }

  return {
    reply: 'I needed too many steps to answer that. Please ask a more specific question.',
    model: env.GEMINI_MODEL,
  };
};

module.exports = {
  chat,
  preparePendingAction,
  executeConfirmedAction,
};
