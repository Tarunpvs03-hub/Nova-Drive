const passport = require("passport");
const LocalStrategy = require("passport-local").Strategy;
const bcrypt = require("bcryptjs");
const { prisma } = require("./db");

passport.use(
  new LocalStrategy(
    {
      usernameField: "identifier", // allows logging in with username OR email
      passwordField: "password",
    },
    async (identifier, password, done) => {
      try {
        const trimmed = identifier.trim();
        const user = await prisma.user.findFirst({
          where: {
            OR: [
              { username: { equals: trimmed, mode: "insensitive" } },
              { email: { equals: trimmed, mode: "insensitive" } },
            ],
          },
        });

        if (!user) {
          return done(null, false, { message: "No account found with that username or email." });
        }

        const isMatch = await bcrypt.compare(password, user.password);
        if (!isMatch) {
          return done(null, false, { message: "Incorrect password. Please try again." });
        }

        return done(null, user);
      } catch (err) {
        return done(err);
      }
    }
  )
);

passport.serializeUser((user, done) => {
  done(null, user.id);
});

passport.deserializeUser(async (id, done) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        username: true,
        email: true,
        firstName: true,
        lastName: true,
        storageQuota: true,
        createdAt: true,
      },
    });
    done(null, user);
  } catch (err) {
    done(err, null);
  }
});

module.exports = passport;
