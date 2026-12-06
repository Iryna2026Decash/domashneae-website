const { createHmac, randomBytes, timingSafeEqual } = require('node:crypto');
const { getTotals } = require('../shop-catalog');

const env = process.env;
const codePattern = /^[A-F0-9]{16}$/;
const orderPattern = /^[A-F0-9]{20}$/;
const prefix = 'domashne:welcome:';
const week = 7 * 86400;

function digest(value, secret = env.WELCOME_OFFER_SECRET) {
  return createHmac('sha256', secret).update(value).digest('hex');
}

function enabled() {
  return env.WELCOME_OFFER_ENABLED === 'true' &&
    ['WELCOME_OFFER_SECRET', 'WELCOME_MANAGER_KEY'].every(key => env[key]?.length >= 32) &&
    ['UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN', 'RESEND_API_KEY', 'WELCOME_FROM_EMAIL', 'WELCOME_SHOP_URL']
      .every(key => env[key]);
}

async function redis(...command) {
  const response = await fetch(env.UPSTASH_REDIS_REST_URL, {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + env.UPSTASH_REDIS_REST_TOKEN,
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

const messages = {
  en: ['Your DOMASHNE welcome code', 'Get 15% off your first online order.', 'Shop with 15% off'],
  uk: ['Ваш промокод DOMASHNE', 'Отримайте 15% знижки на перше онлайн-замовлення.', 'Замовити зі знижкою 15%'],
  ru: ['Ваш промокод DOMASHNE', 'Получите скидку 15% на первый онлайн-заказ.', 'Заказать со скидкой 15%'],
};

async function sendCode(email, code, language) {
  const [subject, offer, button] = messages[language] || messages.en;
  const link = new URL('/', env.WELCOME_SHOP_URL);
  link.hash = 'welcome=' + code;
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + env.RESEND_API_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: env.WELCOME_FROM_EMAIL,
      to: [email],
      subject,
      text: [offer, code, link.href].join('\n\n'),
      html: '<p>' + offer + '</p><p><strong>' + code + '</strong></p><p><a href="' +
        link.href + '">' + button + '</a></p>',
    }),
    signal: AbortSignal.timeout(6000),
  });
  if (!response.ok) throw new Error('Email request failed');
}

async function issue(res, body) {
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (email.length > 254 || !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email)) {
    return res.status(400).json({ error: 'email' });
  }
  const code = digest('email:' + email).slice(0, 16).toUpperCase();
  if (!await rateLimit('email:' + code, 1, 120)) return res.status(429).json({ error: 'limit' });
  const key = prefix + 'code:' + code;
  if (await redis('GET', key) === 'used') return res.status(200).json({ ok: true });
  await redis('SET', key, 'active', 'NX', 'EX', 30 * 86400);
  await sendCode(email, code, Object.hasOwn(messages, body.language) ? body.language : 'en');
  return res.status(200).json({ ok: true });
}

function price(cart) {
  if (!cart || Array.isArray(cart) || typeof cart !== 'object' ||
      Object.values(cart).some(quantity => !Number.isInteger(quantity) || quantity > 999)) return null;
  try {
    const { count, subtotal, delivery } = getTotals(cart);
    if (!count) return null;
    const discount = Math.round(subtotal * 15);
    return { subtotal: subtotal * 100, delivery: delivery * 100, discount, total: subtotal * 100 + delivery * 100 - discount };
  } catch {
    return null;
  }
}

async function checkout(res, body) {
  const code = typeof body.code === 'string' ? body.code.trim().toUpperCase() : '';
  if (!codePattern.test(code) || await redis('GET', prefix + 'code:' + code) !== 'active') {
    return res.status(400).json({ error: 'code' });
  }
  if (body.action === 'validate') return res.status(200).json({ ok: true });
  const amounts = price(body.cart);
  if (!amounts) return res.status(400).json({ error: 'cart' });
  const reference = randomBytes(10).toString('hex').toUpperCase();
  await redis('SET', prefix + 'order:' + reference, JSON.stringify({ code, cart: body.cart, ...amounts }), 'EX', week);
  return res.status(200).json({ reference, ...amounts });
}

async function manage(req, res, body) {
  const supplied = (req.headers.authorization || '').slice(0, 512);
  if (!timingSafeEqual(Buffer.from(digest(supplied)), Buffer.from(digest('Bearer ' + env.WELCOME_MANAGER_KEY)))) {
    return res.status(401).json({ error: 'auth' });
  }
  const reference = typeof body.reference === 'string' ? body.reference.trim().toUpperCase() : '';
  if (!orderPattern.test(reference)) return res.status(400).json({ error: 'order' });
  const orderKey = prefix + 'order:' + reference;
  const raw = await redis('GET', orderKey);
  if (!raw) return res.status(404).json({ error: 'order' });
  const { code, cart, ...amounts } = JSON.parse(raw);
  const codeKey = prefix + 'code:' + code;
  const confirmedKey = prefix + 'confirmed:' + reference;
  if (body.action === 'confirm') {
    const accepted = await redis('EVAL', `
      if redis.call('EXISTS', KEYS[2]) == 1 then return 1 end
      if redis.call('GET', KEYS[1]) ~= 'active' then return 0 end
      redis.call('SET', KEYS[1], 'used')
      redis.call('SET', KEYS[2], '1', 'EX', ARGV[1])
      return 1
    `, 2, codeKey, confirmedKey, week);
    if (!accepted) return res.status(409).json({ error: 'used' });
  }
  const { items } = require('../shop-catalog');
  const products = Object.entries(cart).map(([id, quantity]) => ({
    name: items.find(item => item.id === Number(id))?.name || id, quantity,
  }));
  return res.status(200).json({
    ...amounts, products,
    confirmed: Boolean(await redis('GET', confirmedKey)),
    available: await redis('GET', codeKey) === 'active',
  });
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'GET') return res.status(200).json({ enabled: Boolean(enabled()) });
  if (req.method !== 'POST') return res.status(405).end();
  if (!enabled()) return res.status(503).json({ error: 'disabled' });
  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
    if (!body || JSON.stringify(body).length > 4096) return res.status(400).json({ error: 'invalid' });
    if (['review', 'confirm'].includes(body.action)) return await manage(req, res, body);
    const ip = req.headers['x-vercel-forwarded-for'] || req.socket?.remoteAddress || 'local';
    const issueAction = body.action === 'issue';
    if (!await rateLimit((issueAction ? 'issue:' : 'checkout:') + digest(ip), issueAction ? 12 : 90, 3600)) {
      return res.status(429).json({ error: 'limit' });
    }
    if (issueAction) return await issue(res, body);
    if (['validate', 'checkout'].includes(body.action)) return await checkout(res, body);
    return res.status(400).json({ error: 'invalid' });
  } catch {
    return res.status(503).json({ error: 'unavailable' });
  }
};
