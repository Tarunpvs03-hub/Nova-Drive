const { body, validationResult } = require("express-validator");
const bcrypt = require("bcryptjs");
const passport = require("passport");
const { prisma } = require("../config/db");

// Registration validation rules
const registerValidationRules = [
  body("username")
    .trim()
    .isLength({ min: 3, max: 30 })
    .withMessage("Username must be between 3 and 30 characters.")
    .matches(/^[a-zA-Z0-9_-]+$/)
    .withMessage("Username may only contain letters, numbers, underscores, and dashes.")
    .custom(async (value) => {
      const existingUser = await prisma.user.findFirst({
        where: { username: { equals: value, mode: "insensitive" } },
      });
      if (existingUser) {
        throw new Error("Username is already taken.");
      }
      return true;
    }),
  body("email")
    .trim()
    .isEmail()
    .withMessage("Please enter a valid email address.")
    .normalizeEmail()
    .custom(async (value) => {
      const existingUser = await prisma.user.findFirst({
        where: { email: { equals: value, mode: "insensitive" } },
      });
      if (existingUser) {
        throw new Error("An account with this email already exists.");
      }
      return true;
    }),
  body("firstName")
    .optional({ checkFalsy: true })
    .trim()
    .isLength({ max: 50 })
    .withMessage("First name must not exceed 50 characters."),
  body("lastName")
    .optional({ checkFalsy: true })
    .trim()
    .isLength({ max: 50 })
    .withMessage("Last name must not exceed 50 characters."),
  body("password")
    .isLength({ min: 6 })
    .withMessage("Password must be at least 6 characters long."),
  body("confirmPassword").custom((value, { req }) => {
    if (value !== req.body.password) {
      throw new Error("Passwords do not match.");
    }
    return true;
  }),
];

function getLogin(req, res) {
  res.render("auth/login", {
    title: "Sign In - NovaDrive",
    errors: [],
    formData: {},
  });
}

function postLogin(req, res, next) {
  passport.authenticate("local", (err, user, info) => {
    if (err) return next(err);
    if (!user) {
      req.flash("error", info?.message || "Invalid credentials.");
      return res.redirect("/login");
    }
    req.logIn(user, (loginErr) => {
      if (loginErr) return next(loginErr);
      req.flash("success", `Welcome back, ${user.firstName || user.username}!`);
      const redirectUrl = req.session.returnTo || "/drive";
      delete req.session.returnTo;
      return res.redirect(redirectUrl);
    });
  })(req, res, next);
}

function getRegister(req, res) {
  res.render("auth/register", {
    title: "Create an Account - NovaDrive",
    errors: [],
    formData: {},
  });
}

const postRegister = [
  ...registerValidationRules,
  async (req, res, next) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).render("auth/register", {
        title: "Create an Account - NovaDrive",
        errors: errors.array(),
        formData: req.body,
      });
    }

    try {
      const { username, email, password, firstName, lastName } = req.body;
      const hashedPassword = await bcrypt.hash(password, 10);

      const user = await prisma.user.create({
        data: {
          username: username.toLowerCase().trim(),
          email: email.toLowerCase().trim(),
          password: hashedPassword,
          firstName: firstName?.trim() || null,
          lastName: lastName?.trim() || null,
        },
      });

      // Automatically log the user in after successful registration
      req.logIn(user, (err) => {
        if (err) return next(err);
        req.flash("success", "Account created successfully! Welcome to NovaDrive.");
        return res.redirect("/drive");
      });
    } catch (err) {
      next(err);
    }
  },
];

// One-click demo login for portfolio reviewers
async function postDemoLogin(req, res, next) {
  try {
    let demoUser = await prisma.user.findFirst({
      where: { username: "demo_user" },
    });

    if (!demoUser) {
      const hashedPassword = await bcrypt.hash("demo12345", 10);
      demoUser = await prisma.user.create({
        data: {
          username: "demo_user",
          email: "demo@novadrive.io",
          password: hashedPassword,
          firstName: "Demo",
          lastName: "Reviewer",
        },
      });
    }

    req.logIn(demoUser, (err) => {
      if (err) return next(err);
      req.flash("success", "Signed in as Demo Reviewer. Explore folders and upload files!");
      return res.redirect("/drive");
    });
  } catch (err) {
    next(err);
  }
}

function postLogout(req, res, next) {
  req.logout((err) => {
    if (err) return next(err);
    req.flash("success", "You have been logged out successfully.");
    res.redirect("/login");
  });
}

module.exports = {
  getLogin,
  postLogin,
  getRegister,
  postRegister,
  postDemoLogin,
  postLogout,
};
