const express = require("express");
const router = express.Router();
const authController = require("../controllers/authController");
const { ensureGuest } = require("../middleware/auth");

router.get("/login", ensureGuest, authController.getLogin);
router.post("/login", ensureGuest, authController.postLogin);

router.get("/register", ensureGuest, authController.getRegister);
router.post("/register", ensureGuest, authController.postRegister);

router.post("/demo-login", authController.postDemoLogin);
router.post("/logout", authController.postLogout);

module.exports = router;
