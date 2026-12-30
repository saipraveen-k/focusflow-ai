const jwt = require('jsonwebtoken');

// Sets req.userId from the sign-in token. Routes must use it, never an id sent by the caller.
module.exports = function requireUser(req, res, next) {
  const token = req.headers.authorization?.split(' ')[1];
  try {
    req.userId = jwt.verify(token, process.env.JWT_SECRET).userId;
    next();
  } catch {
    res.status(401).json({ success: false, error: 'Sign in to continue' });
  }
};
