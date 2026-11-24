const express = require("express");
const router = express.Router();
const folderController = require("../controllers/folderController");
const { ensureAuthenticated } = require("../middleware/auth");

router.post("/create", ensureAuthenticated, folderController.createFolder);
router.post("/:id/rename", ensureAuthenticated, folderController.renameFolder);
router.post("/:id/delete", ensureAuthenticated, folderController.deleteFolder);

module.exports = router;
