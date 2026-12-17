import fs from 'fs';
import path from 'path';

export default function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return res.status(405).end();
  const file = fs.readFileSync(path.join(process.cwd(), 'public/icons/spacesignals-official.webp'), 'utf8');
  const image = file;
  const type = 'image/webp';
  res.setHeader('Content-Type', type);
  res.setHeader('Content-Length', image.length);
  res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=604800');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (req.method === 'HEAD') return res.status(200).end();
  return res.status(200).send(image);
}
