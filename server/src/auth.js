import jwt from 'jsonwebtoken';

export function createToken(user, demoMode = false) {
  return jwt.sign({ sub: String(user.id), name: user.name, email: user.email }, process.env.JWT_SECRET, { expiresIn: demoMode ? '24h' : '7d' });
}

export function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token) return res.status(401).json({ error: 'Please log in to continue.' });
  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET);
    next();
  } catch {
    return res.status(401).json({ error: 'Your session has expired. Please log in again.' });
  }
}
