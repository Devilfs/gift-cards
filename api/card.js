const crypto = require('crypto');
const URL_ = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
const TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;

async function redis(cmd) {
  const r = await fetch(URL_, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify(cmd),
  });
  if (!r.ok) throw new Error('storage error');
  return (await r.json()).result;
}

module.exports = async (req, res) => {
  if (!URL_ || !TOKEN) return res.status(500).json({ error: 'Storage is not connected' });
  try {
    if (req.method === 'POST') {
      let b = req.body;
      if (typeof b === 'string') b = JSON.parse(b);
      if (!b || !Array.isArray(b.f) || b.f.length > 10) return res.status(400).json({ error: 'Invalid card' });
      const raw = JSON.stringify(b);
      if (raw.length > 800000) return res.status(413).json({ error: 'Card too large' });
      const id = crypto.randomBytes(6).toString('base64url');
      await redis(['SET', 'card:' + id, raw, 'EX', 60 * 60 * 24 * 365]);
      return res.status(200).json({ id });
    }
    if (req.method === 'GET') {
      const id = String(req.query.id || '');
      if (!/^[A-Za-z0-9_-]{4,16}$/.test(id)) return res.status(400).json({ error: 'Bad id' });
      const v = await redis(['GET', 'card:' + id]);
      if (!v) return res.status(404).json({ error: 'Not found' });
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Cache-Control', 'public, max-age=300');
      return res.status(200).send(v);
    }
    return res.status(405).json({ error: 'Method not allowed' });
  } catch (e) {
    return res.status(500).json({ error: 'Server error' });
  }
};
