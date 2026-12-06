const { createHmac, randomBytes, scrypt, timingSafeEqual } = require('node:crypto');
const { promisify } = require('node:util');
const { getWelcomeQuote, items } = require('../shop-catalog');

const env = process.env;
const deriveKey = promisify(scrypt);
const prefix = 'domashne:welcome:';
const week = 7 * 86400;
const sessionLifetime = 30 * 86400;
const sessionCookie = '__Host-domashne_account';
const orderPattern = /^[A-F0-9]{20}$/;

function digest(value) {
  return createHmac('sha256', env.WELCOME_OFFER_SECRET).update(value).digest('hex');
}

function redisCredentials() {
  const upstash = { url: env.UPSTASH_REDIS_REST_URL, token: env.UPSTASH_REDIS_REST_TOKEN };
  if (upstash.url && upstash.token) return upstash;
  return { url: env.KV_REST_API_URL, token: env.KV_REST_API_TOKEN };
}

function enabled() {
  const { url, token } = redisCredentials();
  return env.WELCOME_OFFER_ENABLED === 'true' &&
    ['WELCOME_OFFER_SECRET', 'WELCOME_MANAGER_KEY'].every(key => env[key]?.length >= 32) &&
    Boolean(url && token && env.WELCOME_SHOP_URL);
}

async function redis(...command) {
  const { url, token } = redisCredentials();
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + token,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(command),
    signal: AbortSignal.timeout(6000),
  });
  const result = await response.json();
  if (!response.ok || result.error) throw new Error('Redis request failed');
  return result.result;
}

async function rateLimit(key, limit, seconds) {
  return (await redis('EVAL', `
    local count = redis.call('INCR', KEYS[1])
    if count == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
    return count
  `, 1, prefix + 'limit:' + key, seconds)) <= limit;
}

function readSession(req) {
  const value = req.headers.cookie?.split(';').map(part => part.trim())
    .find(part => part.startsWith(sessionCookie + '='))?.slice(sessionCookie.length + 1);
  return /^[a-f0-9]{64}$/.test(value || '') ? prefix + 'session:' + digest(value) : null;
}

function setSessionCookie(res, value, maxAge) {
  res.setHeader('Set-Cookie', sessionCookie + '=' + value +
    '; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=' + maxAge);
}

async function session(req) {
  const key = readSession(req);
  return key ? redis('GET', key) : null;
}

async function accountState(accountId) {
  return {
    signedIn: Boolean(accountId),
    eligible: Boolean(accountId && await redis('GET', prefix + 'first-order:' + accountId) === null),
  };
}

async function passwordHash(password, salt) {
  return deriveKey(password, salt, 32, { N: 2 ** 17, r: 8, p: 1, maxmem: 192 * 1024 * 1024 });
}

async function authenticate(req, res, body) {
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  const registering = body.action === 'register';
  if (email.length > 254 || !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email) ||
      password.length > 128 || password.length < (registering ? 12 : 1)) {
    return res.status(400).json({ error: 'credentials' });
  }
  const accountId = digest('email:' + email);
  if (!await rateLimit('account:' + accountId, 8, 900)) {
    return res.status(429).json({ error: 'limit' });
  }
  const key = prefix + 'account:' + accountId;
  if (registering) {
    const salt = randomBytes(16).toString('hex');
    const hash = (await passwordHash(password, salt)).toString('hex');
    if (!await redis('SET', key, JSON.stringify({ salt, hash }), 'NX')) {
      return res.status(409).json({ error: 'account' });
    }
  } else {
    const raw = await redis('GET', key);
    const record = raw ? JSON.parse(raw) : null;
    const hash = await passwordHash(password, record?.salt || accountId.slice(0, 32));
    const expected = Buffer.from(record?.hash || '0'.repeat(64), 'hex');
    if (!timingSafeEqual(hash, expected) || !record) {
      return res.status(401).json({ error: 'login' });
    }
  }
  const token = randomBytes(32).toString('hex');
  await redis('SET', prefix + 'session:' + digest(token), accountId, 'EX', sessionLifetime);
  const old = readSession(req);
  if (old) await redis('DEL', old);
  setSessionCookie(res, token, sessionLifetime);
  return res.status(200).json(await accountState(accountId));
}

async function checkout(req, res, body) {
  const accountId = await session(req);
  if (!accountId) return res.status(401).json({ error: 'login' });
  if (!(await accountState(accountId)).eligible) {
    return res.status(409).json({ error: 'used' });
  }
  const cart = body.cart;
  if (!cart || Array.isArray(cart) || typeof cart !== 'object' || !Object.keys(cart).length ||
      Object.values(cart).some(quantity => !Number.isInteger(quantity) || quantity > 999)) {
    return res.status(400).json({ error: 'cart' });
  }
  let amounts;
  try {
    amounts = getWelcomeQuote(cart);
  } catch {
    return res.status(400).json({ error: 'cart' });
  }
  const reference = randomBytes(10).toString('hex').toUpperCase();
  await redis('SET', prefix + 'order:' + reference, JSON.stringify({ accountId, cart, ...amounts }), 'EX', week);
  return res.status(200).json({ reference, ...amounts });
}

async function manage(req, res, body) {
  const supplied = (req.headers.authorization || '').slice(0, 512);
  if (!timingSafeEqual(Buffer.from(digest(supplied)), Buffer.from(digest('Bearer ' + env.WELCOME_MANAGER_KEY)))) {
    return res.status(401).json({ error: 'auth' });
  }
  const reference = typeof body.reference === 'string' ? body.reference.trim().toUpperCase() : '';
  if (!orderPattern.test(reference)) return res.status(400).json({ error: 'order' });
  const raw = await redis('GET', prefix + 'order:' + reference);
  if (!raw) return res.status(404).json({ error: 'order' });
  const { accountId, cart, ...amounts } = JSON.parse(raw);
  if (!accountId) return res.status(404).json({ error: 'order' });
  const firstOrderKey = prefix + 'first-order:' + accountId;
  if (body.action === 'confirm') {
    const accepted = await redis('EVAL', `
      local existing = redis.call('GET', KEYS[1])
      if existing then
        if existing == ARGV[1] then return 1 end
        return 0
      end
      redis.call('SET', KEYS[1], ARGV[1])
      return 1
    `, 1, firstOrderKey, reference);
    if (!accepted) return res.status(409).json({ error: 'used' });
  }
  const firstOrder = await redis('GET', firstOrderKey);
  const products = Object.entries(cart).map(([id, quantity]) => ({
    name: items.find(item => item.id === Number(id))?.name || id, quantity,
  }));
  return res.status(200).json({
    ...amounts, products, confirmed: firstOrder === reference, available: firstOrder === null,
  });
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const ready = Boolean(enabled());
  try {
    if (req.method === 'GET') {
      return res.status(200).json({ enabled: ready, ...await accountState(ready ? await session(req) : null) });
    }
    if (req.method !== 'POST') return res.status(405).end();
    if (!ready) return res.status(503).json({ error: 'disabled' });
    if (req.headers.origin !== new URL(env.WELCOME_SHOP_URL).origin) {
      return res.status(403).json({ error: 'origin' });
    }
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
    if (!body || JSON.stringify(body).length > 4096) return res.status(400).json({ error: 'invalid' });
    const ip = req.headers['x-vercel-forwarded-for'] || req.socket?.remoteAddress || 'local';
    const action = body.action;
    if (['review', 'confirm'].includes(action)) {
      if (!await rateLimit('manage:' + digest(ip), 90, 3600)) return res.status(429).json({ error: 'limit' });
      return await manage(req, res, body);
    }
    if (['register', 'login'].includes(action)) {
      if (!await rateLimit('auth:' + digest(ip), 24, 900)) return res.status(429).json({ error: 'limit' });
      return await authenticate(req, res, body);
    }
    if (action === 'logout') {
      const key = readSession(req);
      if (key) await redis('DEL', key);
      setSessionCookie(res, '', 0);
      return res.status(200).json(await accountState(null));
    }
    if (action === 'checkout') {
      if (!await rateLimit('checkout:' + digest(ip), 90, 3600)) return res.status(429).json({ error: 'limit' });
      return await checkout(req, res, body);
    }
    return res.status(400).json({ error: 'invalid' });
  } catch {
    return res.status(503).json({ error: 'unavailable' });
  }
};
