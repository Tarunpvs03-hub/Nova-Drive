const { prisma } = require("../config/db");
const { formatBytes, getFileCategory } = require("../config/multer");

// Helper: recursively build breadcrumbs array
async function getBreadcrumbs(folderId, userId) {
  const crumbs = [{ name: "My Drive", id: null }];
  if (!folderId) return crumbs;

  const path = [];
  let currentId = parseInt(folderId, 10);

  while (currentId) {
    const folder = await prisma.folder.findFirst({
      where: { id: currentId, userId },
      select: { id: true, name: true, parentId: true },
    });

    if (!folder) break;
    path.unshift({ id: folder.id, name: folder.name });
    currentId = folder.parentId;
  }

  return [...crumbs, ...path];
}

// Helper: fetch all user folders flattened for destination dropdowns
async function getAllUserFolders(userId, excludeFolderId = null) {
  const folders = await prisma.folder.findMany({
    where: {
      userId,
      ...(excludeFolderId ? { NOT: { id: parseInt(excludeFolderId, 10) } } : {}),
    },
    orderBy: { name: "asc" },
  });
  return folders;
}

// Main Drive dashboard (root or folder view)
async function getDrive(req, res, next) {
  try {
    const userId = req.user.id;
    const folderIdParam = req.params.folderId ? parseInt(req.params.folderId, 10) : null;
    const searchQuery = req.query.q?.trim() || "";
    const filterType = req.query.filter?.trim() || "";
    const viewMode = req.query.view || req.cookies?.drive_view || "grid";

    let currentFolder = null;
    if (folderIdParam) {
      currentFolder = await prisma.folder.findFirst({
        where: { id: folderIdParam, userId },
        include: {
          shareLinks: {
            where: {
              OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
            },
            orderBy: { createdAt: "desc" },
          },
        },
      });

      if (!currentFolder) {
        req.flash("error", "Folder not found or you don't have access.");
        return res.redirect("/drive");
      }
    }

    // Build breadcrumbs
    const breadcrumbs = await getBreadcrumbs(folderIdParam, userId);

    // Fetch subfolders
    let folders = [];
    if (!searchQuery) {
      folders = await prisma.folder.findMany({
        where: {
          userId,
          parentId: folderIdParam,
        },
        include: {
          _count: {
            select: { files: true, subfolders: true },
          },
        },
        orderBy: { name: "asc" },
      });
    } else {
      // Search mode: find folders matching query
      folders = await prisma.folder.findMany({
        where: {
          userId,
          name: { contains: searchQuery, mode: "insensitive" },
        },
        include: {
          _count: {
            select: { files: true, subfolders: true },
          },
        },
        orderBy: { name: "asc" },
      });
    }

    // Fetch files
    let fileWhere = { userId };
    if (!searchQuery) {
      fileWhere.folderId = folderIdParam;
    } else {
      fileWhere.originalName = { contains: searchQuery, mode: "insensitive" };
    }

    let files = await prisma.file.findMany({
      where: fileWhere,
      include: {
        folder: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: "desc" },
    });

    // Apply category filter if requested
    if (filterType && filterType !== "all") {
      files = files.filter((f) => getFileCategory(f.mimeType, f.originalName) === filterType);
    }

    // Storage calculation
    const totalBytesAggregate = await prisma.file.aggregate({
      where: { userId },
      _sum: { size: true },
    });
    const totalUsedBytes = totalBytesAggregate._sum.size || 0;
    const storageQuotaBytes = Number(req.user.storageQuota || 104857600);
    const usedPercentage = Math.min(100, Math.round((totalUsedBytes / storageQuotaBytes) * 100));

    // File categories breakdown for stats
    const allUserFiles = await prisma.file.findMany({
      where: { userId },
      select: { mimeType: true, size: true, originalName: true },
    });

    const categoryStats = {
      image: 0,
      document: 0,
      code: 0,
      archive: 0,
      other: 0,
    };

    allUserFiles.forEach((f) => {
      const cat = getFileCategory(f.mimeType, f.originalName);
      if (categoryStats[cat] !== undefined) {
        categoryStats[cat] += f.size;
      } else {
        categoryStats.other += f.size;
      }
    });

    // All folders for Move modal
    const allFolders = await getAllUserFolders(userId, folderIdParam);

    res.render("drive/index", {
      title: currentFolder ? `${currentFolder.name} - NovaDrive` : "My Drive - NovaDrive",
      currentFolder,
      breadcrumbs,
      folders,
      files,
      allFolders,
      searchQuery,
      filterType,
      viewMode,
      storage: {
        usedBytes: totalUsedBytes,
        quotaBytes: storageQuotaBytes,
        usedFormatted: formatBytes(totalUsedBytes),
        quotaFormatted: formatBytes(storageQuotaBytes),
        percentage: usedPercentage,
        categoryStats,
      },
      formatBytes,
      getFileCategory,
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getDrive,
  getBreadcrumbs,
  getAllUserFolders,
};
