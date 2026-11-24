const express = require("express");
const router = express.Router();
const fileController = require("../controllers/fileController");
const { upload } = require("../config/multer");
const { ensureAuthenticated } = require("../middleware/auth");

// File upload with Multer
router.post(
  "/upload",
  ensureAuthenticated,
  (req, res, next) => {
    upload.array("files", 10)(req, res, (err) => {
      if (err) {
        if (err.code === "LIMIT_FILE_SIZE") {
          req.flash("error", "File too large. Maximum allowed size is 25MB per file.");
        } else if (err.code === "LIMIT_FILE_COUNT") {
          req.flash("error", "Too many files. You can upload up to 10 files at once.");
        } else {
          req.flash("error", `Upload failed: ${err.message}`);
        }
        const folderId = req.body.folderId;
        return res.redirect(folderId ? `/drive/folders/${folderId}` : "/drive");
      }
      next();
    });
  },
  fileController.uploadFiles
);

// File details page
router.get("/:id", ensureAuthenticated, fileController.getFileDetails);

// File download & preview
router.get("/:id/download", ensureAuthenticated, fileController.downloadFile);
router.get("/:id/preview", ensureAuthenticated, fileController.previewFile);

// File actions
router.post("/:id/rename", ensureAuthenticated, fileController.renameFile);
router.post("/:id/move", ensureAuthenticated, fileController.moveFile);
router.post("/:id/delete", ensureAuthenticated, fileController.deleteFile);

module.exports = router;
