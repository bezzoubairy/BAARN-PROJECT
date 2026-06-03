#!/usr/bin/env node
const baseUrl = (process.env.MIGRATION_SMOKE_BASE_URL || 'http://localhost:3000').replace(/\/$/, '');

const routes = [
  { path: '/', expected: [200], description: 'Homepage renders' },
  { path: '/shop', expected: [200], description: 'Shop page renders' },
  { path: '/cart', expected: [200], description: 'Cart page renders' },
  { path: '/profile', expected: [200, 307, 308], description: 'Profile page renders or redirects safely' },
  { path: '/order/success', expected: [200], description: 'Order success page renders safely' },
  { path: '/api/chat/suggestions', expected: [200, 401], description: 'Chat suggestions route responds safely' },
  { path: '/api/profile', expected: [401], description: 'Profile API remains protected without auth' },
  { path: '/api/orders', expected: [401], description: 'Orders API remains protected without auth' },
  { path: '/api/refund-requests', expected: [401], description: 'Refund requests API remains protected without auth' },
  { path: '/api/store-credit/balance', expected: [401], description: 'Store-credit balance API remains protected without auth' },
  { path: '/api/admin/dashboard', expected: [401], description: 'Admin dashboard API remains protected without auth' },
  { path: '/api/admin/orders', expected: [401], description: 'Admin orders API remains protected without auth' },
  { path: '/api/admin/refunds', expected: [401], description: 'Admin refunds API remains protected without auth' },
  { path: '/api/admin/support-tickets', expected: [401], description: 'Admin support tickets API remains protected without auth' },
  { path: '/api/images/nonexistent-id', expected: [400], description: 'Invalid image ID is rejected safely' },
  { path: '/api/orders/nonexistent-id', expected: [400, 401], description: 'Invalid or unauthorized order detail request is rejected safely' },
  { path: '/api/orders/by-session/nonexistent-session', expected: [401], description: 'Order-by-session API remains protected without auth' },
];

const results = [];

async function checkRoute(route) {
  const url = `${baseUrl}${route.path}`;
  const started = Date.now();

  try {
    const response = await fetch(url, {
      method: 'GET',
      redirect: 'manual',
      headers: {
        'Accept': 'text/html,application/json',
      },
    });

    const text = await response.text();
    const durationMs = Date.now() - started;
    const passed = route.expected.includes(response.status);

    return {
      path: route.path,
      description: route.description,
      expected: route.expected,
      status: response.status,
      responseBytes: Buffer.byteLength(text),
      durationMs,
      passed,
    };
  } catch (error) {
    return {
      path: route.path,
      description: route.description,
      expected: route.expected,
      status: null,
      responseBytes: 0,
      durationMs: Date.now() - started,
      passed: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

console.log(`Baarn2 migration HTTP smoke checks against ${baseUrl}`);

for (const route of routes) {
  const result = await checkRoute(route);
  results.push(result);

  const expected = result.expected.join('/');
  const actual = result.status ?? 'ERROR';
  const marker = result.passed ? 'PASS' : 'FAIL';
  console.log(`${marker} ${route.path} expected ${expected}, got ${actual}, ${result.responseBytes} bytes, ${result.durationMs}ms`);

  if (result.error) {
    console.log(`  Error: ${result.error}`);
  }
}

const failed = results.filter((result) => !result.passed);

console.log('\nRoute smoke summary:');
console.table(results.map((result) => ({
  route: result.path,
  status: result.status ?? 'ERROR',
  expected: result.expected.join('/'),
  passed: result.passed,
})));

if (failed.length > 0) {
  console.error(`\n${failed.length} HTTP smoke check(s) failed. Do not continue to the next migration phase.`);
  process.exit(1);
}

console.log('\nAll HTTP smoke checks passed.');
