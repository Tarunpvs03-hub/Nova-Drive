const express = require("express");
const router = express.Router();
const driveController = require("../controllers/driveController");
const { ensureAuthenticated } = require("../middleware/auth");

router.get("/", ensureAuthenticated, driveController.getDrive);
router.get("/folders/:folderId", ensureAuthenticated, driveController.getDrive);

module.exports = router;
