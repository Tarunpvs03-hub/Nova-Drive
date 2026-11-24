const { PrismaClient } = require("@prisma/client");
const bcrypt = require("bcryptjs");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
require("dotenv").config();

const prisma = new PrismaClient();

const uploadDir = path.resolve(process.env.UPLOAD_DIR || "uploads");
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

// Helper to write a mock file to the uploads directory
function createMockFile(filename, content) {
  const uniqueName = `${Date.now()}-${crypto.randomBytes(4).toString("hex")}-${filename}`;
  const filePath = path.join(uploadDir, uniqueName);
  fs.writeFileSync(filePath, content);
  const stats = fs.statSync(filePath);
  return {
    storedName: uniqueName,
    storagePath: filePath,
    size: stats.size,
  };
}

async function main() {
  console.log("🌱 Starting NovaDrive database seed...");

  // Clear existing data in file_uploader schema
  await prisma.shareLink.deleteMany();
  await prisma.file.deleteMany();
  await prisma.folder.deleteMany();
  await prisma.user.deleteMany();

  // Create demo password hash
  const hashedPassword = await bcrypt.hash("demo12345", 10);

  // 1. Create Demo User
  const demoUser = await prisma.user.create({
    data: {
      username: "demo_user",
      email: "demo@novadrive.io",
      password: hashedPassword,
      firstName: "Alex",
      lastName: "Rivera",
      storageQuota: BigInt(104857600), // 100 MB
    },
  });
  console.log(`👤 Created Demo User: ${demoUser.username} (${demoUser.email})`);

  // 2. Create Folders with Hierarchy
  const folderProjects = await prisma.folder.create({
    data: {
      name: "Project Nebula",
      userId: demoUser.id,
      parentId: null,
    },
  });

  const folderSpecs = await prisma.folder.create({
    data: {
      name: "Architecture & Specs",
      userId: demoUser.id,
      parentId: folderProjects.id, // Nested in Project Nebula!
    },
  });

  const folderDesigns = await prisma.folder.create({
    data: {
      name: "Brand & Design",
      userId: demoUser.id,
      parentId: null,
    },
  });

  console.log(`📁 Created folder hierarchy: Project Nebula -> Architecture & Specs, Brand & Design`);

  // 3. Create sample physical files and database records
  const specContent = `# Project Nebula Architecture Specification\n\n## Overview\nHigh-performance cloud file distribution network with automated replica synchronization.\n\n- Zero-trust authentication via Passport.js\n- Relational tracking via Prisma ORM on PostgreSQL\n- Encrypted stream delivery`;
  const f1 = createMockFile("architecture-spec.md", specContent);
  await prisma.file.create({
    data: {
      originalName: "architecture-spec.md",
      storedName: f1.storedName,
      mimeType: "text/markdown",
      size: f1.size,
      storagePath: f1.storagePath,
      userId: demoUser.id,
      folderId: folderSpecs.id,
    },
  });

  const schemaContent = `-- Database Schema DDL for Nebula\nCREATE TABLE core_events (\n  id SERIAL PRIMARY KEY,\n  event_type VARCHAR(64) NOT NULL,\n  payload JSONB NOT NULL,\n  recorded_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()\n);\n`;
  const f2 = createMockFile("schema-ddl.sql", schemaContent);
  await prisma.file.create({
    data: {
      originalName: "schema-ddl.sql",
      storedName: f2.storedName,
      mimeType: "text/plain",
      size: f2.size,
      storagePath: f2.storagePath,
      userId: demoUser.id,
      folderId: folderSpecs.id,
    },
  });

  const svgContent = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300" viewBox="0 0 400 300"><defs><linearGradient id="g" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#4f46e5"/><stop offset="100%" stop-color="#06b6d4"/></linearGradient></defs><rect width="400" height="300" rx="20" fill="url(#g)"/><circle cx="200" cy="150" r="60" fill="#ffffff" fill-opacity="0.2"/><text x="200" y="155" font-family="sans-serif" font-size="22" font-weight="bold" fill="#ffffff" text-anchor="middle" dominant-baseline="middle">NovaDrive Core</text></svg>`;
  const f3 = createMockFile("nebula-badge.svg", svgContent);
  const fileBadge = await prisma.file.create({
    data: {
      originalName: "nebula-badge.svg",
      storedName: f3.storedName,
      mimeType: "image/svg+xml",
      size: f3.size,
      storagePath: f3.storagePath,
      userId: demoUser.id,
      folderId: folderDesigns.id,
    },
  });

  const jsonContent = JSON.stringify(
    {
      appName: "NovaDrive",
      environment: "production",
      maxUploadBytes: 26214400,
      supportedTypes: ["image/*", "application/pdf", "text/*", "audio/*", "video/*"],
    },
    null,
    2
  );
  const f4 = createMockFile("system-manifest.json", jsonContent);
  await prisma.file.create({
    data: {
      originalName: "system-manifest.json",
      storedName: f4.storedName,
      mimeType: "application/json",
      size: f4.size,
      storagePath: f4.storagePath,
      userId: demoUser.id,
      folderId: null, // Root file
    },
  });

  console.log(`📄 Seeded 4 sample files across root and nested folders.`);

  // 4. Create Active Share Links (Public Links)
  const folderShare = await prisma.shareLink.create({
    data: {
      token: "demo-nebula-folder-token",
      userId: demoUser.id,
      folderId: folderProjects.id,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7 days
    },
  });

  const fileShare = await prisma.shareLink.create({
    data: {
      token: "demo-badge-file-token",
      userId: demoUser.id,
      fileId: fileBadge.id,
      expiresAt: null, // Permanent
    },
  });

  console.log(`🔗 Created public share links:`);
  console.log(`   - Shared Folder: /share/${folderShare.token}`);
  console.log(`   - Shared File:   /share/${fileShare.token}`);

  console.log("✅ NovaDrive database seeding complete!");
}

main()
  .catch((e) => {
    console.error("❌ Seed Error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
