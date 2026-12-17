/**
 * Unit tests for duplicate email/phone protection across profileService & aiService.
 * Uses an in-memory Supabase query stub (no network or live DB needed).
 */
const assert = require('assert');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-only-secret';
process.env.SUPABASE_URL = process.env.SUPABASE_URL || 'https://test-placeholder.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || 'test-placeholder-service-role-key';

const supabaseCfg = require('../src/config/supabase');
const { phonesMatch } = require('../src/utils/sanitize');

const dbState = {
  profiles: [
    { id: 'USR-1', name: 'Existing Admin', email: 'admin@acme.test', phone: '+91 98450 12345', role: 'Admin', organization_id: 'ORG-1', created_at: '2026-01-01T00:00:00Z' },
    { id: 'USR-2', name: 'Existing Agent Login', email: 'rider1@acme.test', phone: '+91 98765 11001', role: 'Agent', organization_id: 'ORG-1', created_at: '2026-01-02T00:00:00Z' },
  ],
  agents: [
    { id: 'AG-1', user_id: 'USR-2', name: 'Rider One', email: 'rider1@acme.test', phone: '+91 98765 11001', organization_id: 'ORG-1' },
    { id: 'AG-2', user_id: null, name: 'Phone Only Rider', email: 'phoneonly@acme.test', phone: '+91 91234 56789', organization_id: 'ORG-1' },
  ],
  organizations: [
    { id: 'ORG-1', name: 'Acme Delivery', code: 'ACME', status: 'Active', created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z' },
  ],
};

function makeQuery(table) {
  let rows = [...(dbState[table] || [])];
  const chain = {
    select() { return chain; },
    eq(col, val) {
      rows = rows.filter((r) => r[col] === val);
      return chain;
    },
    ilike(col, val) {
      const target = String(val || '').toLowerCase();
      rows = rows.filter((r) => String(r[col] || '').toLowerCase() === target);
      return chain;
    },
    not(col, op, val) {
      if (op === 'is' && val === null) {
        rows = rows.filter((r) => r[col] !== null && r[col] !== undefined && r[col] !== '');
      }
      return chain;
    },
    order() { return chain; },
    limit(n) {
      rows = rows.slice(0, n);
      return chain;
    },
    maybeSingle() {
      return Promise.resolve({ data: rows[0] || null, error: null });
    },
    then(resolve, reject) {
      return Promise.resolve({ data: rows, count: rows.length, error: null }).then(resolve, reject);
    },
  };
  return chain;
}

supabaseCfg.supabase.from = (table) => makeQuery(table);

const profileService = require('../src/services/profileService');
const aiService = require('../src/services/aiService');

let failures = 0;
async function test(label, fn) {
  try {
    await fn();
    console.log(`   ✅ ${label}`);
  } catch (err) {
    console.error(`   ❌ ${label}\n      ${err.message}`);
    failures++;
  }
}

const adminActor = { id: 'USR-1', name: 'Existing Admin', role: 'Admin', organizationId: 'ORG-1', teamIds: [] };
const superAdminActor = { id: 'SA-1', name: 'Platform Owner', role: 'SuperAdmin', organizationId: null, teamIds: [] };

(async () => {
  console.log('\n==================================================');
  console.log('🧪 Phone matching, duplicate checks & AI pre-checks');
  console.log('==================================================\n');

  console.log('1. phonesMatch utility:');
  await test('matches identical, spaced, and +91 vs 10-digit numbers', async () => {
    assert.ok(phonesMatch('+91 98765 11001', '+919876511001'));
    assert.ok(phonesMatch('+91 98765 11001', '9876511001'));
    assert.ok(phonesMatch('98765-11001', '+91 98765 11001'));
    assert.ok(!phonesMatch('+91 98765 11001', '+91 98765 11002'));
    assert.ok(!phonesMatch('+44 98765 11001', '+91 98765 11001'));
  });

  console.log('\n2. profileService.assertUniqueContact:');
  await test('rejects existing email in profiles or agents', async () => {
    await assert.rejects(
      () => profileService.assertUniqueContact({ email: 'ADMIN@ACME.TEST', phone: '+91 90000 00001' }),
      (err) => err.status === 409 && err.message.includes('email')
    );
    await assert.rejects(
      () => profileService.assertUniqueContact({ email: 'phoneonly@acme.test', phone: '+91 90000 00001' }),
      (err) => err.status === 409 && err.message.includes('email')
    );
  });

  await test('rejects existing phone in profiles or agents (even formatted differently)', async () => {
    await assert.rejects(
      () => profileService.assertUniqueContact({ email: 'new@acme.test', phone: '9845012345' }),
      (err) => err.status === 409 && err.message.includes('phone')
    );
    await assert.rejects(
      () => profileService.assertUniqueContact({ phone: '9123456789' }),
      (err) => err.status === 409 && err.message.includes('phone')
    );
  });

  await test('allows updating own record when excluding own IDs', async () => {
    await profileService.assertUniqueContact({
      email: 'rider1@acme.test',
      phone: '+91 98765 11001',
      excludeProfileId: 'USR-2',
      excludeAgentId: 'AG-1',
    });
  });

  console.log('\n3. aiService.preparePendingAction:');
  await test('AI create_agent rejects existing email before confirmation card', async () => {
    const res = await aiService.preparePendingAction(
      'create_agent',
      {
        name: 'Duplicate Email Agent',
        phone: '+91 90000 11111',
        email: 'admin@acme.test',
        temporaryPassword: 'password123',
      },
      adminActor
    );
    assert.ok(res.error && res.error.includes('email'), `Expected email error, got ${JSON.stringify(res)}`);
    assert.strictEqual(res.pendingAction, undefined);
  });

  await test('AI create_agent rejects existing phone before confirmation card', async () => {
    const res = await aiService.preparePendingAction(
      'create_agent',
      {
        name: 'Duplicate Phone Agent',
        phone: '9876511001',
      },
      adminActor
    );
    assert.ok(res.error && res.error.includes('phone'), `Expected phone error, got ${JSON.stringify(res)}`);
    assert.strictEqual(res.pendingAction, undefined);
  });

  await test('AI create_agent returns pendingAction when email and phone are unique', async () => {
    const res = await aiService.preparePendingAction(
      'create_agent',
      {
        name: 'Brand New Rider',
        phone: '+91 99999 88888',
        email: 'brandnew@acme.test',
        temporaryPassword: 'password123',
      },
      adminActor
    );
    assert.strictEqual(res.error, undefined);
    assert.ok(res.pendingAction && res.pendingAction.tool === 'create_agent');
  });

  await test('AI create_business rejects duplicate code, admin email, or admin phone before confirmation', async () => {
    const dupCode = await aiService.preparePendingAction(
      'create_business',
      {
        name: 'Acme Two',
        code: 'ACME',
        adminName: 'New Admin',
        adminEmail: 'newadmin@acmetwo.test',
        adminPhone: '+91 90000 22222',
        temporaryPassword: 'password123',
      },
      superAdminActor
    );
    assert.ok(dupCode.error && dupCode.error.includes('code'), `Expected code error, got ${JSON.stringify(dupCode)}`);

    const dupEmail = await aiService.preparePendingAction(
      'create_business',
      {
        name: 'Beta Logistics',
        code: 'BETA',
        adminName: 'Beta Admin',
        adminEmail: 'admin@acme.test',
        adminPhone: '+91 90000 33333',
        temporaryPassword: 'password123',
      },
      superAdminActor
    );
    assert.ok(dupEmail.error && dupEmail.error.includes('email'), `Expected email error, got ${JSON.stringify(dupEmail)}`);

    const dupPhone = await aiService.preparePendingAction(
      'create_business',
      {
        name: 'Beta Logistics',
        code: 'BETA',
        adminName: 'Beta Admin',
        adminEmail: 'beta@beta.test',
        adminPhone: '9845012345',
        temporaryPassword: 'password123',
      },
      superAdminActor
    );
    assert.ok(dupPhone.error && dupPhone.error.includes('phone'), `Expected phone error, got ${JSON.stringify(dupPhone)}`);
  });

  await test('AI create_business returns pendingAction when code, email, and phone are unique', async () => {
    const res = await aiService.preparePendingAction(
      'create_business',
      {
        name: 'Beta Logistics',
        code: 'BETA',
        adminName: 'Beta Admin',
        adminEmail: 'beta@beta.test',
        adminPhone: '+91 90000 44444',
        temporaryPassword: 'password123',
      },
      superAdminActor
    );
    assert.strictEqual(res.error, undefined);
    assert.ok(res.pendingAction && res.pendingAction.tool === 'create_business');
  });

  console.log('\n==================================================');
  if (failures > 0) {
    console.error(`❌ ${failures} test(s) FAILED.`);
    process.exit(1);
  }
  console.log('🎉 ALL AI & CONTACT UNIQUENESS TESTS PASSED!');
  console.log('==================================================\n');
})();
