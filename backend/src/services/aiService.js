const env = require('../config/env');
const { httpError } = require('../utils/access');
const { validateCreateOrganization } = require('../validators/platformValidator');
const platformService = require('./platformService');
const deliveryService = require('./deliveryService');
const agentService = require('./agentService');
const integrationService = require('./integrationService');

const GEMINI_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta/models';
const MAX_TOOL_ROUNDS = 3;
const MAX_HISTORY_ITEMS = 12;
const GEMINI_REQUEST_TIMEOUT_MS = 15000;
const FALLBACK_MODELS = ['gemini-flash-lite-latest', 'gemini-3.5-flash-lite'];

const getSystemInstruction = (user) => {
  const base = [
    'You are the Delivery CRM AI Assistant.',
    `Current user: ${user.name || 'User'} (Role: ${user.role}).`,
    'Be concise, helpful, and accurate.',
    'Always use the provided tools when the user asks about live CRM data or counts. Never invent numbers, businesses, or records.',
    'If a requested capability is not available via your tools, explain what you can help with instead.',
  ];

  if (user.role === 'SuperAdmin') {
    base.push(
      'As SuperAdmin assistant, you help the platform owner monitor businesses (organizations), their active/suspended status, primary admins, high-level counts, create new businesses, and switch which business receives Demo Shop orders.',
      'Before calling create_business, make sure you have all required details from the user: business name, business code (2-20 uppercase letters/numbers/dashes), first admin name, first admin email, and temporary password (at least 8 characters). Never invent or guess missing credentials or emails — ask the user for any missing fields first.',
      'When the user asks to change/switch Demo Shop orders to a business by giving a business name, code, or admin email, call set_demo_shop_business.'
    );
  } else if (user.role === 'Admin' || user.role === 'Manager') {
    base.push(
      `You are assisting a business ${user.role}. All tools automatically return only data within their authorized scope (${user.role === 'Admin' ? 'their entire business' : 'their managed teams'}).`,
      'Help them check delivery summaries, search orders, inspect pending COD collections, and check rider/agent availability.'
    );
  } else if (user.role === 'Agent') {
    base.push(
      'You are assisting a delivery rider (Agent). All tools automatically return only deliveries assigned to this rider.',
      'Help them check their assigned/pending deliveries, COD amounts to collect, and guide them on updating delivery status or proof of delivery.'
    );
  }

  return base.join('\n');
};

/**
 * Tool declarations per role so new roles can be added cleanly later.
 */
const getToolDeclarations = (role) => {
  if (role === 'SuperAdmin') {
    return [
      {
        name: 'get_platform_summary',
        description:
          'Get overall Delivery CRM platform totals: total businesses, active count, suspended count, total users, total agents, and total deliveries.',
        parameters: {
          type: 'OBJECT',
          properties: {},
        },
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
              description: 'Optional status filter: "Active" or "Suspended". Omit to return all businesses.',
              enum: ['Active', 'Suspended'],
            },
          },
        },
      },
      {
        name: 'create_business',
        description:
          'Create a new business (organization) with its default Main Team and first Admin account. Only call after collecting all required fields from the user.',
        parameters: {
          type: 'OBJECT',
          properties: {
            name: {
              type: 'STRING',
              description: 'Business name (2-100 characters), e.g. "Quick Kart Logistics".',
            },
            code: {
              type: 'STRING',
              description: 'Unique uppercase business code (2-20 letters, numbers, or dashes), e.g. "QUICKKART".',
            },
            adminName: {
              type: 'STRING',
              description: 'Full name of the first Admin user.',
            },
            adminEmail: {
              type: 'STRING',
              description: 'Valid email address of the first Admin user.',
            },
            adminPhone: {
              type: 'STRING',
              description: 'Optional phone number of the first Admin user.',
            },
            temporaryPassword: {
              type: 'STRING',
              description: 'Temporary password for the first Admin (minimum 8 characters).',
            },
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
            businessName: {
              type: 'STRING',
              description: 'Business name to switch Demo Shop orders to (e.g. "Flipkart", "Quick Kart").',
            },
            businessCode: {
              type: 'STRING',
              description: 'Business code to switch Demo Shop orders to (e.g. "DEFAULT", "QUICKKART").',
            },
            adminEmail: {
              type: 'STRING',
              description: 'Admin/user email belonging to the target business (e.g. "krish@gmail.com").',
            },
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
        parameters: {
          type: 'OBJECT',
          properties: {},
        },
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
            search: {
              type: 'STRING',
              description: 'Optional search term for tracking number, customer name, or city.',
            },
            limit: {
              type: 'INTEGER',
              description: 'Maximum number of deliveries to return (1-30, default 15).',
            },
          },
        },
      },
    ];

    if (role === 'Admin' || role === 'Manager') {
      tools.push({
        name: 'list_agents',
        description:
          'List delivery agents/riders in the user’s authorized scope, optionally filtered by status or search text.',
        parameters: {
          type: 'OBJECT',
          properties: {
            status: {
              type: 'STRING',
              description: 'Optional agent status filter (e.g. "Active", "Available", "Busy", "Offline").',
            },
            search: {
              type: 'STRING',
              description: 'Optional search term for agent name, phone, or hub location.',
            },
          },
        },
      });
    }

    return tools;
  }

  return [];
};

const executeTool = async (name, args, user) => {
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
      const filtered = statusFilter
        ? orgs.filter((org) => org.status === statusFilter)
        : orgs;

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
      if (error) {
        return { error: error.message };
      }

      try {
        const created = await platformService.createOrganization(value);
        return {
          created: true,
          organization: created.organization,
          admin: created.admin,
        };
      } catch (err) {
        return { error: err?.message || 'Could not create business.' };
      }
    }

    if (name === 'set_demo_shop_business') {
      try {
        const updated = await integrationService.setDemoShopBusiness({
          businessName: args?.businessName,
          businessCode: args?.businessCode,
          adminEmail: args?.adminEmail,
        });
        return {
          switched: true,
          organization: updated.organization,
          merchant: {
            id: updated.merchant.id,
            name: updated.merchant.name,
          },
          demoShopUrl: `/demo-shop?store=${updated.organization.code}`,
        };
      } catch (err) {
        return { error: err?.message || 'Could not switch Demo Shop business.' };
      }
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

      // Try next fallback model on transient overload or unavailable model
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
  return history
    .slice(-MAX_HISTORY_ITEMS)
    .filter((item) => item && typeof item.text === 'string' && item.text.trim())
    .map((item) => ({
      role: item.sender === 'user' ? 'user' : 'model',
      parts: [{ text: item.text.trim().slice(0, 2000) }],
    }));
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
      contents.push({ role: 'model', parts });

      const responseParts = await Promise.all(
        functionCalls.map(async (part) => {
          const { name, args } = part.functionCall;
          const result = await executeTool(name, args || {}, user);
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
};
