document.addEventListener("DOMContentLoaded", () => {
  // Modal handlers
  window.openModal = function (modalId) {
    const modal = document.getElementById(modalId);
    if (modal) {
      modal.classList.add("show");
    }
  };

  window.closeModal = function (modalId) {
    const modal = document.getElementById(modalId);
    if (modal) {
      modal.classList.remove("show");
    }
  };

  // Close modal when clicking outside box or pressing ESC
  document.querySelectorAll(".modal-overlay").forEach((overlay) => {
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) {
        overlay.classList.remove("show");
      }
    });
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      document.querySelectorAll(".modal-overlay.show").forEach((modal) => {
        modal.classList.remove("show");
      });
      closeAllDropdowns();
    }
  });

  // Dropdown context menu handlers
  window.toggleDropdown = function (menuId, event) {
    if (event) event.stopPropagation();
    closeAllDropdowns(menuId);
    const menu = document.getElementById(menuId);
    if (menu) {
      menu.classList.toggle("show");
    }
  };

  function closeAllDropdowns(exceptId = null) {
    document.querySelectorAll(".dropdown-menu.show").forEach((menu) => {
      if (!exceptId || menu.id !== exceptId) {
        menu.classList.remove("show");
      }
    });
  }

  document.addEventListener("click", () => {
    closeAllDropdowns();
  });

  // Drag and Drop Upload Zone
  const dropzone = document.getElementById("dropzoneContainer");
  const fileInput = document.getElementById("dropzoneFileInput");
  const uploadForm = document.getElementById("uploadForm");

  if (dropzone && fileInput && uploadForm) {
    ["dragenter", "dragover"].forEach((eventName) => {
      dropzone.addEventListener(eventName, (e) => {
        e.preventDefault();
        e.stopPropagation();
        dropzone.classList.add("dragover");
      });
    });

    ["dragleave", "drop"].forEach((eventName) => {
      dropzone.addEventListener(eventName, (e) => {
        e.preventDefault();
        e.stopPropagation();
        dropzone.classList.remove("dragover");
      });
    });

    dropzone.addEventListener("drop", (e) => {
      if (e.dataTransfer && e.dataTransfer.files.length > 0) {
        fileInput.files = e.dataTransfer.files;
        uploadForm.submit();
      }
    });

    fileInput.addEventListener("change", () => {
      if (fileInput.files.length > 0) {
        uploadForm.submit();
      }
    });
  }

  // Copy share link to clipboard
  window.copyShareLink = function (url, btnElement) {
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(url).then(() => {
        showCopyFeedback(btnElement);
      });
    } else {
      const textArea = document.createElement("textarea");
      textArea.value = url;
      textArea.style.position = "fixed";
      textArea.style.left = "-999999px";
      document.body.appendChild(textArea);
      textArea.focus();
      textArea.select();
      try {
        document.execCommand("copy");
        showCopyFeedback(btnElement);
      } catch (err) {
        console.error("Copy failed:", err);
      }
      textArea.remove();
    }
  };

  function showCopyFeedback(btnElement) {
    if (!btnElement) return;
    const originalText = btnElement.innerText;
    btnElement.innerText = "Copied!";
    btnElement.style.backgroundColor = "var(--success)";
    btnElement.style.color = "#ffffff";
    setTimeout(() => {
      btnElement.innerText = originalText;
      btnElement.style.backgroundColor = "";
      btnElement.style.color = "";
    }, 2000);
  }

  // View toggle preference (grid vs list)
  window.setViewMode = function (mode) {
    document.cookie = `drive_view=${mode}; path=/; max-age=31536000; SameSite=Lax`;
    const url = new URL(window.location.href);
    url.searchParams.set("view", mode);
    window.location.href = url.toString();
  };
});
