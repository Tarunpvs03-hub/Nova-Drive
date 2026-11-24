# NovaDrive ⚡ // Cloud Storage & File Management Platform

A modern, production-grade cloud drive and file management web application engineered with **Node.js**, **Express**, **Prisma ORM**, **PostgreSQL**, **Passport.js**, and **Multer**. NovaDrive goes far beyond typical tutorial demos, offering a complete cloud storage suite featuring recursive folder hierarchies, inline file previews, drag-and-drop batch uploads, dynamic storage quota analytics, and time-expiring public share links.

Built as a capstone-grade implementation for [The Odin Project's Node.js Curriculum](https://www.theodinproject.com/lessons/nodejs-file-uploader).

---

## 🌟 Key Features & Capabilities

- **Modern SaaS Interface:** Designed with a refined Slate/Zinc aesthetic inspired by Linear and Vercel, featuring dark mode glassmorphism, responsive navigation, and micro-interactions.
- **True Nested Folder Hierarchy:** Full multi-level directory nesting with recursive path resolution and dynamic breadcrumb navigation (`My Drive / Projects / Mobile App / Specs`).
- **Drag-and-Drop File Uploads:** Interactive dropzone supporting instant multi-file batch uploads (up to 25MB per file, 10 files per batch) with MIME detection.
- **Dedicated File Details & Inline Previews:**
  - **Images:** High-resolution responsive image preview (`PNG`, `JPG`, `SVG`, `WebP`).
  - **PDF Documents:** Embedded native PDF viewer.
  - **Audio & Video:** Embedded HTML5 audio player and video player.
  - **Code & Documents:** Formatted code / document viewer.
  - **Metadata:** Inspect original filename, MIME type, disk location, file size, upload timestamp, and share status.
- **Time-Expiring Public Share Links (Extra Credit):**
  - Generate cryptographically secure share tokens for any folder or individual file.
  - Configurable expiration periods: **1 Hour**, **24 Hours**, **7 Days**, **30 Days**, or **Permanent**.
  - Unauthenticated guest access portal displaying folder contents, live view counter, and instant downloads.
  - Automated expiration enforcement (expired links return an informative status state).
- **Storage Quota & Category Breakdown:** Real-time quota monitoring with an animated progress bar and byte-level breakdown across Images, Documents, Code, Archives, and Media.
- **Recursive Deletion with Disk Cleanup:** When a folder is deleted, Prisma cascades through child directories and files, while the storage engine safely unlinks physical files from disk.
- **Grid vs. Table View:** Toggle between rich card grid preview and compact sorted tabular list with persistent client preferences.
- **One-Click Recruiter / Demo Access:** Instant guest login button enabling portfolio reviewers to explore the live application immediately without filling out registration forms.
- **Zero-Dependency Integration Test Suite:** Comprehensive test harness (`npm test`) covering 26 end-to-end assertions with real HTTP requests, session cookies, and database transactions.

---

## 🏗️ Architecture & Database Model

NovaDrive uses **Prisma ORM** targeting **PostgreSQL** with a dedicated schema namespace.

```mermaid
erDiagram
    User ||--o{ Folder : "owns"
    User ||--o{ File : "owns"
    User ||--o{ ShareLink : "generates"
    Folder ||--o{ Folder : "subfolders"
    Folder ||--o{ File : "contains"
    Folder ||--o{ ShareLink : "shared via"
    File ||--o{ ShareLink : "shared via"

    User {
        int id PK
        string username UK
        string email UK
        string password
        string firstName
        string lastName
        bigint storageQuota
        datetime createdAt
        datetime updatedAt
    }

    Folder {
        int id PK
        string name
        int userId FK
        int parentId FK "nullable (null = Root)"
        datetime createdAt
        datetime updatedAt
    }

    File {
        int id PK
        string originalName
        string storedName UK
        string mimeType
        int size "bytes"
        string storagePath
        int userId FK
        int folderId FK "nullable (null = Root)"
        datetime createdAt
        datetime updatedAt
    }

    ShareLink {
        int id PK
        string token UK
        int userId FK
        int folderId FK "nullable"
        int fileId FK "nullable"
        datetime expiresAt "nullable"
        int viewsCount
        datetime createdAt
    }

    Session {
        string sid PK
        json sess
        datetime expire
    }
```

---

## 🔐 Permissions & Access Control

| Action | Unauthenticated Guest | Logged-in User | File / Folder Owner |
| :--- | :---: | :---: | :---: |
| **View Landing / Sign In** | ✅ Allowed | 🔄 Redirects to `/drive` | 🔄 Redirects to `/drive` |
| **Access `/drive` Root** | ❌ (Redirects to Login) | ✅ Allowed | ✅ Allowed |
| **Create / Rename / Delete Folders** | ❌ Denied | ❌ (Owner Only) | ✅ Allowed |
| **Upload Files & Manage Storage** | ❌ Denied | ❌ (Own Drive Only) | ✅ Allowed |
| **View Dedicated File Details** | ❌ Denied | ❌ (Owner Only) | ✅ Allowed |
| **Download Files** | ❌ Denied | ❌ (Owner Only) | ✅ Allowed |
| **Generate & Revoke Share Links** | ❌ Denied | ❌ (Owner Only) | ✅ Allowed |
| **Access Shared Link (`/share/:token`)** | ✅ Allowed | ✅ Allowed | ✅ Allowed |
| **Download Shared Link Files** | ✅ Allowed | ✅ Allowed | ✅ Allowed |

---

## 🚀 Getting Started

### Prerequisites

- **Node.js** (v18.0.0 or higher, tested on v24.12.0)
- **PostgreSQL** (v14 or higher)

### Installation

1. Clone or navigate to the project directory:
   ```bash
   cd file-uploader
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Configure environment variables in `.env`:
   ```env
   PORT=3000
   DATABASE_URL="postgresql://inventory_user:Tarunkiran1327@localhost:5432/inventory_app?schema=file_uploader"
   SESSION_SECRET="supersecret_cloudvault_session_key_2026_odin"
   UPLOAD_DIR="uploads"
   MAX_FILE_SIZE_MB=25
   ```

4. Push schema and generate Prisma Client:
   ```bash
   npm run prisma:push
   npm run prisma:generate
   ```

5. Seed demo data:
   ```bash
   npm run seed
   ```

6. Start development server:
   ```bash
   npm run dev
   ```
   Open your browser at `http://localhost:3000`.

---

## 🧪 Automated Testing

NovaDrive includes a self-contained integration test suite verifying authentication guards, recursive folders, multer file streaming, download headers, share links, and cascading disk cleanup:

```bash
npm test
```

### Test Coverage Highlights:
- ✅ Route protection & session authentication
- ✅ 1-Click demo authentication & user registration
- ✅ Recursive folder creation with nested parent IDs
- ✅ Multipart file upload via Multer & file system storage
- ✅ Dedicated file inspection & inline previews
- ✅ Binary attachment downloads with Content-Disposition
- ✅ In-place file renaming and folder moving
- ✅ Public guest share link generation and expiration handling
- ✅ Automatic view-count incrementing
- ✅ Cascading deletion of folder subtrees and physical disk files

---

## 👤 Preconfigured Demo Accounts

Running `npm run seed` provisions the following sandbox environment:

| Account | Username | Password | Storage Quota | Notes |
| :--- | :--- | :--- | :--- | :--- |
| **Primary Demo** | `demo_user` | `demo12345` | 100 MB | Pre-loaded with nested folders, mock files, and active share links |

*(Or click the **Instant Demo Access** button on the login screen for 1-click access!)*

---

## 📁 Project Structure

```
file-uploader/
├── config/
│   ├── db.js             # Prisma client & PostgreSQL pool connection
│   ├── multer.js         # Multer disk storage, file sanitization & format utilities
│   └── passport.js       # LocalStrategy authentication & bcrypt password verification
├── controllers/
│   ├── authController.js   # Login, registration, 1-click demo login, logout
│   ├── driveController.js  # Main drive dashboard, search, filters & breadcrumbs
│   ├── fileController.js   # Uploads, file details, downloads, previews, rename, move, delete
│   ├── folderController.js # Folder CRUD & recursive tree traversal
│   └── shareController.js  # Tokenized public links, expiration checks & downloads
├── middleware/
│   └── auth.js             # Route protection guards (ensureAuthenticated, ensureGuest)
├── prisma/
│   ├── schema.prisma       # Prisma ORM data contracts
│   └── seed.js             # Database seeding with realistic mock data & disk files
├── public/
│   ├── css/
│   │   └── style.css       # Production design system (Slate/Zinc, responsive)
│   └── js/
│       └── main.js         # Drag-and-drop uploader, modals, clipboard copy & view toggles
├── routes/
│   ├── authRouter.js       # /login, /register, /demo-login, /logout
│   ├── driveRouter.js      # /drive, /drive/folders/:folderId
│   ├── fileRouter.js       # /files/*
│   ├── folderRouter.js     # /folders/*
│   └── shareRouter.js      # /share/*
├── views/
│   ├── auth/               # login.ejs, register.ejs
│   ├── drive/              # index.ejs, file-details.ejs
│   ├── partials/           # head, navbar, sidebar, modals, flash, footer
│   ├── share/              # view.ejs, expired.ejs, not-found.ejs
│   ├── 404.ejs
│   └── error.ejs
├── uploads/                # Local physical storage for uploaded files (gitignored)
├── app.js                  # Application entry point & middleware pipeline
├── package.json
└── testFlow.js             # Automated end-to-end integration test runner
```
