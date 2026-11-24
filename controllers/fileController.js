const path = require("path");
const fs = require("fs");
const { prisma } = require("../config/db");
const { deleteStoredFile, formatBytes, getFileCategory } = require("../config/multer");
const { getAllUserFolders, getBreadcrumbs } = require("./driveController");

// Upload files
async function uploadFiles(req, res, next) {
  try {
    const userId = req.user.id;
    const folderIdParam = req.body.folderId ? parseInt(req.body.folderId, 10) : null;
    const redirectUrl = folderIdParam ? `/drive/folders/${folderIdParam}` : "/drive";

    if (!req.files || req.files.length === 0) {
      req.flash("error", "No files were selected for upload.");
      return res.redirect(redirectUrl);
    }

    // Verify folder ownership if folderId is provided
    if (folderIdParam) {
      const folder = await prisma.folder.findFirst({
        where: { id: folderIdParam, userId },
      });
      if (!folder) {
        // Clean up uploaded files
        for (const file of req.files) {
          await deleteStoredFile(file.path);
        }
        req.flash("error", "Destination folder does not exist.");
        return res.redirect("/drive");
      }
    }

    // Check storage quota
    const totalIncomingBytes = req.files.reduce((sum, f) => sum + f.size, 0);
    const existingBytesAgg = await prisma.file.aggregate({
      where: { userId },
      _sum: { size: true },
    });
    const currentUsedBytes = existingBytesAgg._sum.size || 0;
    const userQuotaBytes = Number(req.user.storageQuota || 104857600);

    if (currentUsedBytes + totalIncomingBytes > userQuotaBytes) {
      // Exceeds quota: remove uploaded files from disk
      for (const file of req.files) {
        await deleteStoredFile(file.path);
      }
      req.flash(
        "error",
        `Storage quota exceeded. Free up space or upgrade your account to upload ${formatBytes(totalIncomingBytes)}.`
      );
      return res.redirect(redirectUrl);
    }

    // Save files to database
    const createdFiles = [];
    for (const file of req.files) {
      const newFile = await prisma.file.create({
        data: {
          originalName: file.originalname,
          storedName: file.filename,
          mimeType: file.mimetype || "application/octet-stream",
          size: file.size,
          storagePath: file.path,
          userId,
          folderId: folderIdParam,
        },
      });
      createdFiles.push(newFile);
    }

    const count = createdFiles.length;
    req.flash("success", `${count} file${count > 1 ? "s" : ""} uploaded successfully!`);
    return res.redirect(redirectUrl);
  } catch (err) {
    // On unexpected error, clean up any uploaded files on disk
    if (req.files) {
      for (const file of req.files) {
        await deleteStoredFile(file.path);
      }
    }
    next(err);
  }
}

// Dedicated File Details page
async function getFileDetails(req, res, next) {
  try {
    const fileId = parseInt(req.params.id, 10);
    const userId = req.user.id;

    const file = await prisma.file.findFirst({
      where: { id: fileId, userId },
      include: {
        folder: { select: { id: true, name: true, parentId: true } },
        shareLinks: {
          where: {
            OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
          },
          orderBy: { createdAt: "desc" },
        },
      },
    });

    if (!file) {
      req.flash("error", "File not found or access denied.");
      return res.redirect("/drive");
    }

    const breadcrumbs = await getBreadcrumbs(file.folderId, userId);
    breadcrumbs.push({ name: file.originalName, id: null, isCurrent: true });

    const allFolders = await getAllUserFolders(userId);
    const category = getFileCategory(file.mimeType, file.originalName);

    // Storage calculation
    const totalBytesAggregate = await prisma.file.aggregate({
      where: { userId },
      _sum: { size: true },
    });
    const totalUsedBytes = totalBytesAggregate._sum.size || 0;
    const storageQuotaBytes = Number(req.user.storageQuota || 104857600);
    const usedPercentage = Math.min(100, Math.round((totalUsedBytes / storageQuotaBytes) * 100));

    res.render("drive/file-details", {
      title: `${file.originalName} - Details`,
      file,
      currentFolder: file.folder || null,
      breadcrumbs,
      allFolders,
      category,
      formatBytes,
      storage: {
        usedBytes: totalUsedBytes,
        quotaBytes: storageQuotaBytes,
        usedFormatted: formatBytes(totalUsedBytes),
        quotaFormatted: formatBytes(storageQuotaBytes),
        percentage: usedPercentage,
      },
    });
  } catch (err) {
    next(err);
  }
}

// Download file (attachment)
async function downloadFile(req, res, next) {
  try {
    const fileId = parseInt(req.params.id, 10);
    const userId = req.user.id;

    const file = await prisma.file.findFirst({
      where: { id: fileId, userId },
    });

    if (!file) {
      req.flash("error", "File not found.");
      return res.redirect("/drive");
    }

    const absolutePath = path.resolve(file.storagePath);
    if (!fs.existsSync(absolutePath)) {
      req.flash("error", "The requested file is no longer available on disk.");
      return res.redirect("back");
    }

    res.download(absolutePath, file.originalName);
  } catch (err) {
    next(err);
  }
}

// Preview file (inline streaming for images, pdfs, audio, video, text)
async function previewFile(req, res, next) {
  try {
    const fileId = parseInt(req.params.id, 10);
    const userId = req.user.id;

    const file = await prisma.file.findFirst({
      where: { id: fileId, userId },
    });

    if (!file) {
      return res.status(404).send("File not found");
    }

    const absolutePath = path.resolve(file.storagePath);
    if (!fs.existsSync(absolutePath)) {
      return res.status(404).send("File not available on disk");
    }

    res.setHeader("Content-Type", file.mimeType || "application/octet-stream");
    res.setHeader("Content-Disposition", `inline; filename="${encodeURIComponent(file.originalName)}"`);

    const readStream = fs.createReadStream(absolutePath);
    readStream.pipe(res);
  } catch (err) {
    next(err);
  }
}

// Rename file
async function renameFile(req, res, next) {
  try {
    const fileId = parseInt(req.params.id, 10);
    const userId = req.user.id;
    const { name } = req.body;

    const trimmed = name?.trim();
    if (!trimmed) {
      req.flash("error", "Filename cannot be empty.");
      return res.redirect("back");
    }

    const file = await prisma.file.findFirst({
      where: { id: fileId, userId },
    });

    if (!file) {
      req.flash("error", "File not found.");
      return res.redirect("/drive");
    }

    // Preserve original extension if user omitted it
    const originalExt = path.extname(file.originalName);
    let newName = trimmed;
    if (originalExt && !path.extname(trimmed)) {
      newName = `${trimmed}${originalExt}`;
    }

    await prisma.file.update({
      where: { id: fileId },
      data: { originalName: newName },
    });

    req.flash("success", `File renamed to "${newName}".`);
    return res.redirect("back");
  } catch (err) {
    next(err);
  }
}

// Move file to another folder
async function moveFile(req, res, next) {
  try {
    const fileId = parseInt(req.params.id, 10);
    const userId = req.user.id;
    const { targetFolderId } = req.body;

    const parsedTargetId =
      targetFolderId && targetFolderId !== "root" && targetFolderId !== ""
        ? parseInt(targetFolderId, 10)
        : null;

    const file = await prisma.file.findFirst({
      where: { id: fileId, userId },
    });

    if (!file) {
      req.flash("error", "File not found.");
      return res.redirect("/drive");
    }

    if (parsedTargetId) {
      const targetFolder = await prisma.folder.findFirst({
        where: { id: parsedTargetId, userId },
      });
      if (!targetFolder) {
        req.flash("error", "Target folder does not exist.");
        return res.redirect("back");
      }
    }

    await prisma.file.update({
      where: { id: fileId },
      data: { folderId: parsedTargetId },
    });

    req.flash("success", `File moved successfully.`);
    return res.redirect("back");
  } catch (err) {
    next(err);
  }
}

// Delete file
async function deleteFile(req, res, next) {
  try {
    const fileId = parseInt(req.params.id, 10);
    const userId = req.user.id;

    const file = await prisma.file.findFirst({
      where: { id: fileId, userId },
    });

    if (!file) {
      req.flash("error", "File not found.");
      return res.redirect("/drive");
    }

    const folderId = file.folderId;

    // Delete stored file from disk
    await deleteStoredFile(file.storagePath);

    // Delete record from DB
    await prisma.file.delete({
      where: { id: fileId },
    });

    req.flash("success", `File "${file.originalName}" was deleted.`);
    return res.redirect(folderId ? `/drive/folders/${folderId}` : "/drive");
  } catch (err) {
    next(err);
  }
}

module.exports = {
  uploadFiles,
  getFileDetails,
  downloadFile,
  previewFile,
  renameFile,
  moveFile,
  deleteFile,
};
