const { prisma } = require("../config/db");
const { deleteStoredFile } = require("../config/multer");

// Helper to recursively get all file IDs and storage paths in a folder tree
async function getAllFilesInFolderTree(folderId, userId) {
  let files = await prisma.file.findMany({
    where: { folderId, userId },
    select: { id: true, storagePath: true },
  });

  const subfolders = await prisma.folder.findMany({
    where: { parentId: folderId, userId },
    select: { id: true },
  });

  for (const sub of subfolders) {
    const subFiles = await getAllFilesInFolderTree(sub.id, userId);
    files = files.concat(subFiles);
  }

  return files;
}

// Create new folder
async function createFolder(req, res, next) {
  try {
    const { name, parentId } = req.body;
    const userId = req.user.id;

    const trimmedName = name?.trim();
    if (!trimmedName || trimmedName.length === 0) {
      req.flash("error", "Folder name cannot be empty.");
      return res.redirect(parentId ? `/drive/folders/${parentId}` : "/drive");
    }

    if (trimmedName.length > 100) {
      req.flash("error", "Folder name cannot exceed 100 characters.");
      return res.redirect(parentId ? `/drive/folders/${parentId}` : "/drive");
    }

    const parsedParentId = parentId && parentId !== "" ? parseInt(parentId, 10) : null;

    if (parsedParentId) {
      const parentFolder = await prisma.folder.findFirst({
        where: { id: parsedParentId, userId },
      });
      if (!parentFolder) {
        req.flash("error", "Parent folder not found.");
        return res.redirect("/drive");
      }
    }

    // Check duplicate
    const existing = await prisma.folder.findFirst({
      where: {
        userId,
        name: { equals: trimmedName, mode: "insensitive" },
        parentId: parsedParentId,
      },
    });

    if (existing) {
      req.flash("error", `A folder named "${trimmedName}" already exists in this location.`);
      return res.redirect(parsedParentId ? `/drive/folders/${parsedParentId}` : "/drive");
    }

    await prisma.folder.create({
      data: {
        name: trimmedName,
        userId,
        parentId: parsedParentId,
      },
    });

    req.flash("success", `Folder "${trimmedName}" created.`);
    return res.redirect(parsedParentId ? `/drive/folders/${parsedParentId}` : "/drive");
  } catch (err) {
    next(err);
  }
}

// Rename folder
async function renameFolder(req, res, next) {
  try {
    const folderId = parseInt(req.params.id, 10);
    const { name } = req.body;
    const userId = req.user.id;

    const trimmedName = name?.trim();
    if (!trimmedName) {
      req.flash("error", "Folder name cannot be empty.");
      return res.redirect("back");
    }

    const folder = await prisma.folder.findFirst({
      where: { id: folderId, userId },
    });

    if (!folder) {
      req.flash("error", "Folder not found.");
      return res.redirect("/drive");
    }

    // Check duplicate in the same parent
    const existing = await prisma.folder.findFirst({
      where: {
        userId,
        parentId: folder.parentId,
        name: { equals: trimmedName, mode: "insensitive" },
        NOT: { id: folderId },
      },
    });

    if (existing) {
      req.flash("error", `Another folder named "${trimmedName}" already exists here.`);
      return res.redirect(folder.parentId ? `/drive/folders/${folder.parentId}` : "/drive");
    }

    await prisma.folder.update({
      where: { id: folderId },
      data: { name: trimmedName },
    });

    req.flash("success", `Folder renamed to "${trimmedName}".`);
    return res.redirect(folder.parentId ? `/drive/folders/${folder.parentId}` : "/drive");
  } catch (err) {
    next(err);
  }
}

// Delete folder and all contents
async function deleteFolder(req, res, next) {
  try {
    const folderId = parseInt(req.params.id, 10);
    const userId = req.user.id;

    const folder = await prisma.folder.findFirst({
      where: { id: folderId, userId },
    });

    if (!folder) {
      req.flash("error", "Folder not found.");
      return res.redirect("/drive");
    }

    const parentId = folder.parentId;

    // 1. Gather all files in this folder & subfolders to delete physical files from disk
    const filesToDelete = await getAllFilesInFolderTree(folderId, userId);
    for (const f of filesToDelete) {
      await deleteStoredFile(f.storagePath);
    }

    // 2. Delete folder in DB (cascade deletes nested folders, files, and share links)
    await prisma.folder.delete({
      where: { id: folderId },
    });

    req.flash("success", `Folder "${folder.name}" and its contents were deleted.`);
    return res.redirect(parentId ? `/drive/folders/${parentId}` : "/drive");
  } catch (err) {
    next(err);
  }
}

module.exports = {
  createFolder,
  renameFolder,
  deleteFolder,
  getAllFilesInFolderTree,
};
