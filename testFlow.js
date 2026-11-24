const http = require("http");
const fs = require("fs");
const path = require("path");
const app = require("./app");
const { prisma, pool } = require("./config/db");

let server;
const PORT = 3999;
const BASE_URL = `http://localhost:${PORT}`;

// Helper to make HTTP requests with cookie and multipart support
function makeRequest(method, reqPath, options = {}) {
  const { body = null, cookies = "", contentType = null } = options;

  return new Promise((resolve, reject) => {
    const url = new URL(reqPath, BASE_URL);
    const headers = {};

    if (cookies) {
      headers["Cookie"] = cookies;
    }

    let postData = "";
    if (body) {
      if (Buffer.isBuffer(body)) {
        postData = body;
        headers["Content-Type"] = contentType || "application/octet-stream";
        headers["Content-Length"] = body.length;
      } else if (typeof body === "object") {
        postData = new URLSearchParams(body).toString();
        headers["Content-Type"] = "application/x-www-form-urlencoded";
        headers["Content-Length"] = Buffer.byteLength(postData);
      } else {
        postData = body;
        headers["Content-Length"] = Buffer.byteLength(postData);
      }
    }

    const req = http.request(
      url,
      {
        method,
        headers,
      },
      (res) => {
        const chunks = [];
        res.on("data", (chunk) => chunks.push(chunk));
        res.on("end", () => {
          const buffer = Buffer.concat(chunks);
          const data = buffer.toString("utf-8");
          const setCookie = res.headers["set-cookie"];
          let newCookies = cookies;

          if (setCookie) {
            const parsed = setCookie
              .map((c) => c.split(";")[0])
              .join("; ");
            newCookies = parsed;
          }

          resolve({
            statusCode: res.statusCode,
            headers: res.headers,
            body: data,
            buffer,
            cookies: newCookies,
          });
        });
      }
    );

    req.on("error", reject);

    if (postData) {
      req.write(postData);
    }
    req.end();
  });
}

// Multipart builder helper
function buildMultipart(fields, files) {
  const boundary = `----NovaDriveTestBoundary${Date.now()}`;
  const chunks = [];

  for (const [key, val] of Object.entries(fields)) {
    chunks.push(
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="${key}"\r\n\r\n${val}\r\n`
      )
    );
  }

  for (const file of files) {
    chunks.push(
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="${file.field}"; filename="${file.filename}"\r\nContent-Type: ${file.mimeType || "application/octet-stream"}\r\n\r\n`
      )
    );
    chunks.push(Buffer.isBuffer(file.content) ? file.content : Buffer.from(file.content));
    chunks.push(Buffer.from("\r\n"));
  }

  chunks.push(Buffer.from(`--${boundary}--\r\n`));
  const fullBuffer = Buffer.concat(chunks);

  return {
    buffer: fullBuffer,
    contentType: `multipart/form-data; boundary=${boundary}`,
  };
}

async function runTests() {
  console.log("=================================================");
  console.log("🚀 NovaDrive Automated End-to-End Integration Tests");
  console.log("=================================================\n");

  let passed = 0;
  let failed = 0;

  function assert(condition, testName) {
    if (condition) {
      console.log(`  ✅ PASS: ${testName}`);
      passed++;
    } else {
      console.error(`  ❌ FAIL: ${testName}`);
      failed++;
    }
  }

  // Start test server
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(PORT, resolve));
  console.log(`[Setup] Test server running on http://localhost:${PORT}\n`);

  try {
    // TEST 1: Unauthenticated Guard
    console.log("[Test Suite 1: Authentication & Route Protection]");
    const unauthDriveRes = await makeRequest("GET", "/drive");
    assert(
      unauthDriveRes.statusCode === 302 && unauthDriveRes.headers.location === "/login",
      "GET /drive redirects unauthenticated guest to /login"
    );

    // TEST 2: Demo 1-Click Login
    const demoLoginRes = await makeRequest("POST", "/demo-login");
    assert(
      demoLoginRes.statusCode === 302 && demoLoginRes.headers.location === "/drive",
      "POST /demo-login signs in instantly and redirects to /drive"
    );
    const demoCookies = demoLoginRes.cookies;

    // Verify authenticated access to /drive
    const authDriveRes = await makeRequest("GET", "/drive", { cookies: demoCookies });
    assert(
      authDriveRes.statusCode === 200 && authDriveRes.body.includes("NovaDrive"),
      "GET /drive succeeds with 200 OK for authenticated user"
    );

    // TEST 3: User Registration
    console.log("\n[Test Suite 2: Registration & Custom Accounts]");
    const testUsername = `user_${Date.now()}`;
    const testEmail = `${testUsername}@testflow.io`;
    const regRes = await makeRequest("POST", "/register", {
      body: {
        username: testUsername,
        email: testEmail,
        password: "password123",
        confirmPassword: "password123",
        firstName: "Test",
        lastName: "Architect",
      },
    });

    assert(
      regRes.statusCode === 302 && regRes.headers.location === "/drive",
      "POST /register creates user and auto-logs in to /drive"
    );
    const userCookies = regRes.cookies;

    const userInDb = await prisma.user.findFirst({ where: { username: testUsername } });
    assert(userInDb && userInDb.email === testEmail, "New user saved in PostgreSQL via Prisma");

    // TEST 4: Folder Creation & Hierarchy
    console.log("\n[Test Suite 3: Folder Management & Nested Hierarchy]");
    const createFolderRes = await makeRequest("POST", "/folders/create", {
      body: { name: "Quarterly Reports", parentId: "" },
      cookies: userCookies,
    });
    assert(
      createFolderRes.statusCode === 302,
      "POST /folders/create creates root folder"
    );

    const rootFolder = await prisma.folder.findFirst({
      where: { userId: userInDb.id, name: "Quarterly Reports" },
    });
    assert(rootFolder && rootFolder.parentId === null, "Root folder exists in database");

    // Nested Subfolder
    const createSubfolderRes = await makeRequest("POST", "/folders/create", {
      body: { name: "Q4 Final Audits", parentId: rootFolder.id.toString() },
      cookies: userCookies,
    });
    assert(
      createSubfolderRes.statusCode === 302,
      "POST /folders/create creates nested child folder"
    );

    const subFolder = await prisma.folder.findFirst({
      where: { userId: userInDb.id, name: "Q4 Final Audits" },
    });
    assert(
      subFolder && subFolder.parentId === rootFolder.id,
      "Subfolder correctly references parentId in database"
    );

    // Folder View with Breadcrumbs
    const viewFolderRes = await makeRequest("GET", `/drive/folders/${subFolder.id}`, {
      cookies: userCookies,
    });
    assert(
      viewFolderRes.statusCode === 200 &&
        viewFolderRes.body.includes("Q4 Final Audits") &&
        viewFolderRes.body.includes("Quarterly Reports"),
      "GET /drive/folders/:id renders breadcrumbs and folder view"
    );

    // TEST 5: Multer File Upload
    console.log("\n[Test Suite 4: File Upload, Storage & Details]");
    const fileContent = "NovaDrive Unit Test Payload: Automated Test File 2026";
    const multipart = buildMultipart(
      { folderId: subFolder.id.toString() },
      [
        {
          field: "files",
          filename: "audit-report.txt",
          mimeType: "text/plain",
          content: fileContent,
        },
      ]
    );

    const uploadRes = await makeRequest("POST", "/files/upload", {
      body: multipart.buffer,
      contentType: multipart.contentType,
      cookies: userCookies,
    });

    assert(uploadRes.statusCode === 302, "POST /files/upload succeeds and redirects");

    const uploadedFile = await prisma.file.findFirst({
      where: { userId: userInDb.id, originalName: "audit-report.txt" },
    });

    assert(
      uploadedFile && uploadedFile.folderId === subFolder.id,
      "Uploaded file saved in database with proper folder reference"
    );
    assert(
      fs.existsSync(path.resolve(uploadedFile.storagePath)),
      "Uploaded physical file exists on disk in uploads directory"
    );

    // File Details Page
    const detailsRes = await makeRequest("GET", `/files/${uploadedFile.id}`, {
      cookies: userCookies,
    });
    assert(
      detailsRes.statusCode === 200 &&
        detailsRes.body.includes("audit-report.txt") &&
        detailsRes.body.includes("text/plain"),
      "GET /files/:id displays dedicated file inspection and metadata"
    );

    // File Download
    const downloadRes = await makeRequest("GET", `/files/${uploadedFile.id}/download`, {
      cookies: userCookies,
    });
    assert(
      downloadRes.statusCode === 200 &&
        downloadRes.headers["content-disposition"]?.includes("attachment") &&
        downloadRes.body === fileContent,
      "GET /files/:id/download streams file with Content-Disposition attachment"
    );

    // TEST 6: File Rename & Move
    console.log("\n[Test Suite 5: File Operations (Rename & Move)]");
    const renameRes = await makeRequest("POST", `/files/${uploadedFile.id}/rename`, {
      body: { name: "audit-report-v2.txt" },
      cookies: userCookies,
    });
    assert(renameRes.statusCode === 302, "POST /files/:id/rename redirects");

    const renamedFile = await prisma.file.findUnique({ where: { id: uploadedFile.id } });
    assert(
      renamedFile.originalName === "audit-report-v2.txt",
      "File successfully renamed in database"
    );

    // Move file to root
    const moveRes = await makeRequest("POST", `/files/${uploadedFile.id}/move`, {
      body: { targetFolderId: "root" },
      cookies: userCookies,
    });
    assert(moveRes.statusCode === 302, "POST /files/:id/move redirects");

    const movedFile = await prisma.file.findUnique({ where: { id: uploadedFile.id } });
    assert(movedFile.folderId === null, "File successfully moved to Root folder");

    // TEST 7: Shareable Links (Public Guest Access)
    console.log("\n[Test Suite 6: Public Share Links & Guest Access]");
    const createShareRes = await makeRequest("POST", "/share/create", {
      body: { folderId: rootFolder.id.toString(), duration: "7d" },
      cookies: userCookies,
    });
    assert(createShareRes.statusCode === 302, "POST /share/create generates share link");

    const shareLink = await prisma.shareLink.findFirst({
      where: { folderId: rootFolder.id, userId: userInDb.id },
    });
    assert(
      shareLink && shareLink.token && shareLink.expiresAt !== null,
      "Share link record persisted with token and expiration"
    );

    // Access shared folder WITHOUT any authentication cookies!
    const publicViewRes = await makeRequest("GET", `/share/${shareLink.token}`);
    assert(
      publicViewRes.statusCode === 200 &&
        publicViewRes.body.includes("Quarterly Reports") &&
        publicViewRes.body.includes("Public Shared Link"),
      "GET /share/:token is publicly accessible without login"
    );

    // View count increment verification
    const updatedShareLink = await prisma.shareLink.findUnique({ where: { id: shareLink.id } });
    assert(updatedShareLink.viewsCount >= 1, "Public view count increments automatically");

    // TEST 8: Folder Deletion with Recursive Disk Cleanup
    console.log("\n[Test Suite 7: Recursive Folder Deletion & Disk Cleanup]");
    // Move file back into subfolder to verify cascade deletion
    await prisma.file.update({
      where: { id: uploadedFile.id },
      data: { folderId: subFolder.id },
    });

    const deleteFolderRes = await makeRequest("POST", `/folders/${rootFolder.id}/delete`, {
      cookies: userCookies,
    });
    assert(deleteFolderRes.statusCode === 302, "POST /folders/:id/delete redirects");

    const folderAfterDelete = await prisma.folder.findUnique({ where: { id: rootFolder.id } });
    const subFolderAfterDelete = await prisma.folder.findUnique({ where: { id: subFolder.id } });
    const fileAfterDelete = await prisma.file.findUnique({ where: { id: uploadedFile.id } });

    assert(
      !folderAfterDelete && !subFolderAfterDelete && !fileAfterDelete,
      "Root folder, subfolders, and child files cascadingly deleted from database"
    );
    assert(
      !fs.existsSync(path.resolve(uploadedFile.storagePath)),
      "Physical file safely deleted from storage disk on folder deletion"
    );
  } catch (err) {
    console.error("Test execution caught error:", err);
    failed++;
  } finally {
    // Teardown
    console.log("\n[Teardown] Cleaning up test artifacts and closing connections...");
    if (server) {
      await new Promise((res) => server.close(res));
    }
    await prisma.$disconnect();
    await pool.end();

    console.log("\n=================================================");
    console.log(`Test Results: ${passed} Passed, ${failed} Failed`);
    console.log("=================================================\n");

    if (failed > 0) {
      process.exit(1);
    } else {
      process.exit(0);
    }
  }
}

runTests();
