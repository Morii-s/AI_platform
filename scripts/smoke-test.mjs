const BASE_URL = process.env.BASE_URL || 'http://localhost:5173';

async function json(path, options) {
  const res = await fetch(`${BASE_URL}${path}`, options);
  const data = await res.json().catch(() => ({}));
  if (!res.ok && !data.ok) {
    throw new Error(`${path} -> ${res.status} ${data.error || res.statusText}`);
  }
  return data;
}

function check(name, condition) {
  if (!condition) throw new Error(`${name} 校验失败`);
  console.log(`PASS ${name}`);
}

const health = await json('/api/health');
check('health', health.ok && ['demo', 'core'].includes(health.mode));

const settings = await json('/api/settings');
check('settings', settings.mode && 'applied' in settings);

const sessions = await json('/api/sessions');
check('sessions', Array.isArray(sessions.sessions) && sessions.sessions.length > 0);

const tasks = await json('/api/tasks');
check('tasks', Array.isArray(tasks.tasks));

const dag = await json('/api/dag/runs');
check('dag runs', Array.isArray(dag.runs));

const mcp = await json('/api/mcp');
check('mcp', Array.isArray(mcp.servers));

const agents = await json('/api/agents/config');
check('agents config', Array.isArray(agents.agents));

const permission = await json('/api/settings/permission');
check('permission', ['Ask', 'AutoEdit', 'AutoRun', 'Bypass'].includes(permission.level));

if (health.mode === 'core') {
  await json('/api/settings/permission', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ level: 'Ask' }),
  });
  check('permission set', true);
} else {
  console.log('SKIP permission set (demo mode)');
}

const created = await json('/api/sessions', { method: 'POST' });
check('session create', Boolean(created.session?.sessionId));
await json(`/api/sessions/${encodeURIComponent(created.session.sessionId)}`, { method: 'DELETE' });
check('session delete', true);

console.log('SMOKE OK');
