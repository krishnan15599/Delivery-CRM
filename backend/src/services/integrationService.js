const { supabase } = require('../config/supabase');
const { generateId, generateTrackingNumber } = require('../utils/idGenerator');
const { httpError } = require('../utils/access');
const { hashApiKey } = require('./merchantService');

const resolveIntegrationTeamId = async (organizationId, requestedTeamId, merchantDefaultTeamId) => {
  const candidate = requestedTeamId || merchantDefaultTeamId;
  if (candidate) {
    const { data, error } = await supabase
      .from('teams')
      .select('id, status')
      .eq('organization_id', organizationId)
      .eq('id', candidate)
      .maybeSingle();
    if (error) throw error;
    if (!data || data.status !== 'Active') {
      throw httpError(400, `Hub/Team '${candidate}' is not available or inactive.`);
    }
    return data.id;
  }

  const { data: teams, error } = await supabase
    .from('teams')
    .select('id, is_default')
    .eq('organization_id', organizationId)
    .eq('status', 'Active')
    .order('is_default', { ascending: false })
    .limit(1);

  if (error) throw error;
  if (!teams || teams.length === 0) {
    throw httpError(400, 'No active Hub/Team found for this organization.');
  }
  return teams[0].id;
};

const formatOrderSummary = (delivery, deduplicated = false) => ({
  id: delivery.id,
  trackingNumber: delivery.tracking_number,
  trackingToken: delivery.tracking_token,
  trackingUrl: delivery.tracking_token ? `/track/${delivery.tracking_token}` : null,
  externalOrderId: delivery.external_order_id || null,
  status: delivery.status,
  paymentStatus: delivery.payment_status,
  teamId: delivery.team_id,
  createdAt: delivery.created_at,
  deduplicated,
});

const createOrderFromMerchant = async (integration, input) => {
  const { organizationId, merchant } = integration;

  // Idempotency: return existing delivery if externalOrderId already exists for this merchant
  if (input.externalOrderId) {
    const { data: existing, error: exErr } = await supabase
      .from('deliveries')
      .select('*')
      .eq('organization_id', organizationId)
      .eq('merchant_id', merchant.id)
      .eq('external_order_id', input.externalOrderId)
      .maybeSingle();

    if (exErr) throw exErr;
    if (existing) {
      return formatOrderSummary(existing, true);
    }
  }

  const teamId = await resolveIntegrationTeamId(
    organizationId,
    input.teamId,
    merchant.default_team_id
  );

  const deliveryId = generateId('DEL');
  const trackingNumber = generateTrackingNumber();

  const payload = {
    id: deliveryId,
    trackingNumber,
    teamId,
    merchantId: merchant.id,
    externalOrderId: input.externalOrderId || null,
    customerId: null,
    customerName: input.customerName,
    customerPhone: input.customerPhone || null,
    pickupAddress: input.pickupAddress || merchant.pickup_address,
    deliveryAddress: input.deliveryAddress,
    city: input.city || merchant.city || 'Chennai',
    pincode: input.pincode || null,
    packageType: input.packageType || 'Standard',
    itemDescription: input.itemDescription || null,
    amount: input.amount || 0,
    codAmount: input.codAmount !== undefined ? input.codAmount : (input.amount || 0),
    agentId: null,
    paymentStatus: input.paymentStatus || null,
    notes: input.notes || null,
    scheduledDate: input.scheduledDate || null,
  };

  const { data: rpcData, error: rpcError } = await supabase.rpc('create_delivery', {
    p_organization_id: organizationId,
    p_delivery: payload,
    p_user_id: null,
    p_user_name: merchant.name,
  });

  if (rpcError) throw rpcError;
  return formatOrderSummary(rpcData, false);
};

const getOrderByTrackingNumber = async (integration, trackingNumber) => {
  const { organizationId, merchant } = integration;
  const { data, error } = await supabase
    .from('deliveries')
    .select('id, tracking_number, tracking_token, external_order_id, status, payment_status, timeline, scheduled_date, team_id, created_at, updated_at')
    .eq('organization_id', organizationId)
    .eq('merchant_id', merchant.id)
    .eq('tracking_number', trackingNumber)
    .maybeSingle();

  if (error) throw error;
  if (!data) return null;

  return {
    ...formatOrderSummary(data, false),
    scheduledDate: data.scheduled_date,
    timeline: data.timeline || [],
    updatedAt: data.updated_at,
  };
};

const resolveDemoMerchant = async (storeCode) => {
  const cleanStore = storeCode ? String(storeCode).trim() : '';

  // 1. Explicit ?store=ORG_CODE or MERCHANT_ID (for multi-business / multi-shop routing)
  if (cleanStore) {
    // Check if storeCode matches a Merchant ID directly
    const { data: byMerchant } = await supabase
      .from('merchants')
      .select('*')
      .eq('id', cleanStore)
      .eq('status', 'Active')
      .maybeSingle();

    if (byMerchant) {
      return { organizationId: byMerchant.organization_id, merchant: byMerchant };
    }

    // Check if storeCode matches an Organization code (case-insensitive)
    const { data: orgByCode } = await supabase
      .from('organizations')
      .select('id, name, code, status')
      .ilike('code', cleanStore)
      .eq('status', 'Active')
      .maybeSingle();

    if (!orgByCode) {
      throw httpError(404, `Store '${cleanStore}' not found or inactive.`);
    }

    const { data: orgMerchants } = await supabase
      .from('merchants')
      .select('*')
      .eq('organization_id', orgByCode.id)
      .eq('status', 'Active')
      .order('created_at', { ascending: true })
      .limit(1);

    if (orgMerchants && orgMerchants.length > 0) {
      return { organizationId: orgByCode.id, merchant: orgMerchants[0] };
    }

    return provisionDemoMerchantForOrg(orgByCode.id, `${orgByCode.name} Store`);
  }

  // 2. Explicit env key if configured
  if (process.env.DEMO_MERCHANT_API_KEY) {
    const keyHash = hashApiKey(process.env.DEMO_MERCHANT_API_KEY.trim());
    const { data: keyRow } = await supabase
      .from('api_keys')
      .select('organization_id, merchant_id, status')
      .eq('key_hash', keyHash)
      .eq('status', 'Active')
      .maybeSingle();

    if (keyRow) {
      const { data: merchant } = await supabase
        .from('merchants')
        .select('*')
        .eq('id', keyRow.merchant_id)
        .eq('status', 'Active')
        .maybeSingle();
      if (merchant) return { organizationId: keyRow.organization_id, merchant };
    }
  }

  // 3. Fallback: most recently selected/updated active merchant
  const { data: merchants } = await supabase
    .from('merchants')
    .select('*')
    .eq('status', 'Active')
    .order('updated_at', { ascending: false })
    .limit(1);

  if (merchants && merchants.length > 0) {
    return { organizationId: merchants[0].organization_id, merchant: merchants[0] };
  }

  // 4. Auto-provision under newest active business (preferring custom org over ORG-DEFAULT)
  const { data: orgs } = await supabase
    .from('organizations')
    .select('id, name')
    .eq('status', 'Active')
    .order('created_at', { ascending: false });

  if (!orgs || orgs.length === 0) {
    throw httpError(400, 'No active organization found to receive demo orders.');
  }

  const targetOrg = orgs.find((o) => o.id !== 'ORG-DEFAULT') || orgs[0];
  return provisionDemoMerchantForOrg(targetOrg.id, `${targetOrg.name} Store`);
};

const provisionDemoMerchantForOrg = async (orgId, storeName = 'FreshKart Demo Store') => {
  const defaultTeamId = await resolveIntegrationTeamId(orgId, null, null);
  const now = new Date().toISOString();

  const { data: createdMerchant, error: mErr } = await supabase
    .from('merchants')
    .insert({
      id: generateId('MER'),
      organization_id: orgId,
      name: storeName,
      contact_name: 'Store Ops',
      phone: '+91 98400 00000',
      pickup_address: '12, Guindy Industrial Estate, Chennai',
      city: 'Chennai',
      pincode: '600032',
      default_team_id: defaultTeamId,
      status: 'Active',
      created_at: now,
      updated_at: now,
    })
    .select('*')
    .single();

  if (mErr) throw mErr;
  return { organizationId: orgId, merchant: createdMerchant };
};

const createDemoShopOrder = async (input, storeCode) => {
  const integration = await resolveDemoMerchant(storeCode);
  return createOrderFromMerchant(integration, input);
};

/**
 * Switch the default business that receives Demo Shop orders (by business name, code, or admin email).
 */
const setDemoShopBusiness = async ({ businessName, businessCode, adminEmail } = {}) => {
  let org = null;

  if (businessCode && String(businessCode).trim()) {
    const code = String(businessCode).trim().toUpperCase();
    const { data, error } = await supabase
      .from('organizations')
      .select('id, name, code, status')
      .ilike('code', code)
      .maybeSingle();
    if (error) throw error;
    org = data;
  } else if (businessName && String(businessName).trim()) {
    const name = String(businessName).trim();
    const { data, error } = await supabase
      .from('organizations')
      .select('id, name, code, status')
      .ilike('name', `%${name}%`)
      .order('created_at', { ascending: true })
      .limit(1)
      .maybeSingle();
    if (error) throw error;
    org = data;
  } else if (adminEmail && String(adminEmail).trim()) {
    const email = String(adminEmail).trim().toLowerCase();
    const { data: profile, error: pErr } = await supabase
      .from('profiles')
      .select('organization_id')
      .ilike('email', email)
      .maybeSingle();
    if (pErr) throw pErr;

    if (profile?.organization_id) {
      const { data, error } = await supabase
        .from('organizations')
        .select('id, name, code, status')
        .eq('id', profile.organization_id)
        .maybeSingle();
      if (error) throw error;
      org = data;
    }
  } else {
    throw httpError(400, 'Provide a businessName, businessCode, or adminEmail.');
  }

  if (!org) {
    throw httpError(404, 'Matching business was not found.');
  }
  if (org.status !== 'Active') {
    throw httpError(400, `Business '${org.name}' is currently ${org.status}. Activate it first.`);
  }

  const { data: existingMerchants, error: mErr } = await supabase
    .from('merchants')
    .select('*')
    .eq('organization_id', org.id)
    .eq('status', 'Active')
    .order('created_at', { ascending: true })
    .limit(1);
  if (mErr) throw mErr;

  if (existingMerchants && existingMerchants.length > 0) {
    const targetMerchant = existingMerchants[0];
    const { data: updatedMerchant, error: uErr } = await supabase
      .from('merchants')
      .update({ updated_at: new Date().toISOString() })
      .eq('id', targetMerchant.id)
      .select('*')
      .single();
    if (uErr) throw uErr;
    return { organization: org, merchant: updatedMerchant };
  }

  const provisioned = await provisionDemoMerchantForOrg(org.id, `${org.name} Store`);
  return { organization: org, merchant: provisioned.merchant };
};

module.exports = {
  createOrderFromMerchant,
  getOrderByTrackingNumber,
  createDemoShopOrder,
  setDemoShopBusiness,
};
