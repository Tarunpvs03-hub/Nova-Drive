const crypto = require("crypto");
const path = require("path");
const fs = require("fs");
const { prisma } = require("../config/db");
const { formatBytes, getFileCategory } = require("../config/multer");

// Create a new share link
async function createShareLink(req, res, next) {
  try {
    const userId = req.user.id;
    const { folderId, fileId, duration } = req.body;

    const parsedFolderId = folderId ? parseInt(folderId, 10) : null;
    const parsedFileId = fileId ? parseInt(fileId, 10) : null;

    if (!parsedFolderId && !parsedFileId) {
      req.flash("error", "No folder or file specified to share.");
      return res.redirect("back");
    }

    // Verify ownership
    if (parsedFolderId) {
      const folder = await prisma.folder.findFirst({
        where: { id: parsedFolderId, userId },
      });
      if (!folder) {
        req.flash("error", "Folder not found.");
        return res.redirect("/drive");
      }
    }

    if (parsedFileId) {
      const file = await prisma.file.findFirst({
        where: { id: parsedFileId, userId },
      });
      if (!file) {
        req.flash("error", "File not found.");
        return res.redirect("/drive");
      }
    }

    // Calculate expiration
    let expiresAt = null;
    const now = Date.now();
    switch (duration) {
      case "1h":
        expiresAt = new Date(now + 60 * 60 * 1000);
        break;
      case "1d":
        expiresAt = new Date(now + 24 * 60 * 60 * 1000);
        break;
      case "7d":
        expiresAt = new Date(now + 7 * 24 * 60 * 60 * 1000);
        break;
      case "30d":
        expiresAt = new Date(now + 30 * 24 * 60 * 60 * 1000);
        break;
      case "never":
      default:
        expiresAt = null;
        break;
    }

    const token = crypto.randomBytes(16).toString("hex");

    await prisma.shareLink.create({
      data: {
        token,
        userId,
        folderId: parsedFolderId,
        fileId: parsedFileId,
        expiresAt,
      },
    });

    req.flash("success", "Shareable link generated! Anyone with this link can view and download.");
    return res.redirect("back");
  } catch (err) {
    next(err);
  }
}

// Public view for shared folder or file
async function viewSharedLink(req, res, next) {
  try {
    const { token } = req.params;

    const shareLink = await prisma.shareLink.findUnique({
      where: { token },
      include: {
        user: { select: { username: true, firstName: true } },
        folder: {
          include: {
            files: { orderBy: { createdAt: "desc" } },
            subfolders: { orderBy: { name: "asc" } },
          },
        },
        file: true,
      },
    });

    if (!shareLink) {
      return res.status(404).render("share/not-found", {
        title: "Link Not Found - NovaDrive",
      });
    }

    // Check expiration
    if (shareLink.expiresAt && new Date(shareLink.expiresAt) < new Date()) {
      return res.status(410).render("share/expired", {
        title: "Link Expired - NovaDrive",
        shareLink,
      });
    }

    // Increment view count
    await prisma.shareLink.update({
      where: { id: shareLink.id },
      data: { viewsCount: { increment: 1 } },
    });

    res.render("share/view", {
      title: shareLink.folder ? `Shared Folder: ${shareLink.folder.name}` : `Shared File: ${shareLink.file.originalName}`,
      shareLink,
      formatBytes,
      getFileCategory,
    });
  } catch (err) {
    next(err);
  }
}

// Public download handler
async function publicDownload(req, res, next) {
  try {
    const { token, fileId } = req.params;

    const shareLink = await prisma.shareLink.findUnique({
      where: { token },
      include: { folder: true, file: true },
    });

    if (!shareLink) {
      return res.status(404).send("Share link not found.");
    }

    if (shareLink.expiresAt && new Date(shareLink.expiresAt) < new Date()) {
      return res.status(410).send("This share link has expired.");
    }

    let targetFile = null;

    if (shareLink.file) {
      targetFile = shareLink.file;
    } else if (shareLink.folder && fileId) {
      const parsedId = parseInt(fileId, 10);
      targetFile = await prisma.file.findFirst({
        where: { id: parsedId, folderId: shareLink.folder.id },
      });
    }

    if (!targetFile) {
      return res.status(404).send("File not found in this shared folder.");
    }

    const absolutePath = path.resolve(targetFile.storagePath);
    if (!fs.existsSync(absolutePath)) {
      return res.status(404).send("Physical file is missing.");
    }

    res.download(absolutePath, targetFile.originalName);
  } catch (err) {
    next(err);
  }
}

// Public preview handler for shared files
async function publicPreview(req, res, next) {
  try {
    const { token, fileId } = req.params;

    const shareLink = await prisma.shareLink.findUnique({
      where: { token },
      include: { folder: true, file: true },
    });

    if (!shareLink || (shareLink.expiresAt && new Date(shareLink.expiresAt) < new Date())) {
      return res.status(404).send("Link not available or expired.");
    }

    let targetFile = null;
    if (shareLink.file) {
      targetFile = shareLink.file;
    } else if (shareLink.folder && fileId) {
      targetFile = await prisma.file.findFirst({
        where: { id: parseInt(fileId, 10), folderId: shareLink.folder.id },
      });
    }

    if (!targetFile) {
      return res.status(404).send("File not found.");
    }

    const absolutePath = path.resolve(targetFile.storagePath);
    if (!fs.existsSync(absolutePath)) {
      return res.status(404).send("File missing.");
    }

    res.setHeader("Content-Type", targetFile.mimeType || "application/octet-stream");
    res.setHeader("Content-Disposition", `inline; filename="${encodeURIComponent(targetFile.originalName)}"`);

    const stream = fs.createReadStream(absolutePath);
    stream.pipe(res);
  } catch (err) {
    next(err);
  }
}

// Revoke a share link
async function revokeShareLink(req, res, next) {
  try {
    const linkId = parseInt(req.params.id, 10);
    const userId = req.user.id;

    const shareLink = await prisma.shareLink.findFirst({
      where: { id: linkId, userId },
    });

    if (!shareLink) {
      req.flash("error", "Share link not found.");
      return res.redirect("back");
    }

    await prisma.shareLink.delete({
      where: { id: linkId },
    });

    req.flash("success", "Share link has been revoked.");
    return res.redirect("back");
  } catch (err) {
    next(err);
  }
}

module.exports = {
  createShareLink,
  viewSharedLink,
  publicDownload,
  publicPreview,
  revokeShareLink,
};
