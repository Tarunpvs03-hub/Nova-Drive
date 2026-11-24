function ensureAuthenticated(req, res, next) {
  if (req.isAuthenticated()) {
    return next();
  }
  req.flash("error", "Please sign in to access your cloud drive.");
  res.redirect("/login");
}

function ensureGuest(req, res, next) {
  if (req.isAuthenticated()) {
    return res.redirect("/drive");
  }
  next();
}

module.exports = {
  ensureAuthenticated,
  ensureGuest,
};
