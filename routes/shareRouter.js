const express = require("express");
const router = express.Router();
const shareController = require("../controllers/shareController");
const { ensureAuthenticated } = require("../middleware/auth");

// Authenticated user actions
router.post("/create", ensureAuthenticated, shareController.createShareLink);
router.post("/:id/revoke", ensureAuthenticated, shareController.revokeShareLink);

// Public access routes (No auth required)
router.get("/:token", shareController.viewSharedLink);
router.get("/:token/download", shareController.publicDownload);
router.get("/:token/download/:fileId", shareController.publicDownload);
router.get("/:token/preview/:fileId", shareController.publicPreview);

module.exports = router;
