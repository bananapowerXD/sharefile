// Password File Share - Frontend

const API = ""; // 同じオリジン

// ---------- Tabs ----------
document.querySelectorAll(".tab").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach((t) => t.classList.remove("active"));
    document.querySelectorAll(".tab-content").forEach((c) => c.classList.remove("active"));
    btn.classList.add("active");
    document.getElementById(btn.dataset.tab).classList.add("active");
  });
});

// ---------- Helpers ----------
function showStatus(el, message, type = "info") {
  el.textContent = message;
  el.className = `status show ${type}`;
}

function hideStatus(el) {
  el.className = "status";
  el.textContent = "";
}

function formatSize(bytes) {
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
  return (bytes / (1024 * 1024)).toFixed(2) + " MB";
}

// ---------- Upload side ----------
const uploadPassword = document.getElementById("upload-password");
const checkBtn = document.getElementById("check-btn");
const passwordStatus = document.getElementById("password-status");
const uploadDrop = document.getElementById("upload-drop");
const uploadFilesInput = document.getElementById("upload-files");
const fileListEl = document.getElementById("file-list");
const uploadBtn = document.getElementById("upload-btn");
const uploadStatus = document.getElementById("upload-status");

let selectedFiles = [];
let passwordOk = false;

function updateUploadBtn() {
  uploadBtn.disabled = !(selectedFiles.length > 0 && passwordOk && uploadPassword.value.trim().length >= 4);
}

async function checkPassword() {
  const pw = uploadPassword.value.trim();
  if (pw.length < 4) {
    passwordStatus.textContent = "4文字以上にしてください";
    passwordStatus.className = "status-text ng";
    passwordOk = false;
    updateUploadBtn();
    return;
  }

  try {
    const res = await fetch(`${API}/api/check-password?password=${encodeURIComponent(pw)}`);
    const data = await res.json();
    passwordStatus.textContent = data.message;
    passwordStatus.className = `status-text ${data.available ? "ok" : "ng"}`;
    passwordOk = data.available;
  } catch (err) {
    passwordStatus.textContent = "チェックに失敗しました";
    passwordStatus.className = "status-text ng";
    passwordOk = false;
  }
  updateUploadBtn();
}

checkBtn.addEventListener("click", checkPassword);
uploadPassword.addEventListener("input", () => {
  passwordOk = false;
  passwordStatus.textContent = "";
  passwordStatus.className = "status-text";
  updateUploadBtn();
});

function updateFileList() {
  fileListEl.innerHTML = "";
  selectedFiles.forEach((file, idx) => {
    const li = document.createElement("li");
    li.innerHTML = `
      <span class="name">${file.name}</span>
      <span class="size">${formatSize(file.size)}</span>
      <button class="remove" data-idx="${idx}" title="削除">×</button>
    `;
    fileListEl.appendChild(li);
  });

  fileListEl.querySelectorAll(".remove").forEach((btn) => {
    btn.addEventListener("click", () => {
      selectedFiles.splice(Number(btn.dataset.idx), 1);
      updateFileList();
      updateUploadBtn();
    });
  });
  updateUploadBtn();
}

uploadDrop.addEventListener("click", () => uploadFilesInput.click());
uploadDrop.addEventListener("dragover", (e) => {
  e.preventDefault();
  uploadDrop.classList.add("dragover");
});
uploadDrop.addEventListener("dragleave", () => uploadDrop.classList.remove("dragover"));
uploadDrop.addEventListener("drop", (e) => {
  e.preventDefault();
  uploadDrop.classList.remove("dragover");
  selectedFiles.push(...Array.from(e.dataTransfer.files));
  updateFileList();
});

uploadFilesInput.addEventListener("change", () => {
  selectedFiles.push(...Array.from(uploadFilesInput.files));
  uploadFilesInput.value = "";
  updateFileList();
});

uploadBtn.addEventListener("click", async () => {
  const password = uploadPassword.value.trim();
  if (!password || selectedFiles.length === 0) return;

  // 最終チェック
  await checkPassword();
  if (!passwordOk) {
    showStatus(uploadStatus, "パスワードが使用できません。別のパスワードを選んでください。", "error");
    return;
  }

  uploadBtn.disabled = true;
  showStatus(uploadStatus, "アップロード中...", "info");

  const formData = new FormData();
  formData.append("password", password);
  selectedFiles.forEach((f) => formData.append("files", f));

  try {
    const res = await fetch(`${API}/api/upload`, {
      method: "POST",
      body: formData,
    });
    const data = await res.json();

    if (!res.ok) {
      showStatus(uploadStatus, data.error || "アップロードに失敗しました", "error");
      return;
    }

    showStatus(
      uploadStatus,
      `${data.message}\n\nパスワード「${password}」を相手に伝えてください。`,
      "success"
    );

    // リセット
    selectedFiles = [];
    updateFileList();
    uploadPassword.value = "";
    passwordOk = false;
    passwordStatus.textContent = "";
  } catch (err) {
    console.error(err);
    showStatus(uploadStatus, "通信エラーが発生しました", "error");
  } finally {
    updateUploadBtn();
  }
});

// ---------- Download side ----------
const downloadPassword = document.getElementById("download-password");
const listBtn = document.getElementById("list-btn");
const downloadArea = document.getElementById("download-area");
const downloadList = document.getElementById("download-list");
const downloadStatus = document.getElementById("download-status");

listBtn.addEventListener("click", async () => {
  const password = downloadPassword.value.trim();
  if (!password) {
    showStatus(downloadStatus, "パスワードを入力してください", "error");
    return;
  }

  listBtn.disabled = true;
  hideStatus(downloadStatus);
  downloadArea.classList.add("hidden");
  downloadList.innerHTML = "";

  try {
    const res = await fetch(`${API}/api/list`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    });
    const data = await res.json();

    if (!res.ok) {
      showStatus(downloadStatus, data.error || "取得に失敗しました", "error");
      return;
    }

    if (!data.files || data.files.length === 0) {
      showStatus(downloadStatus, "ファイルがありません", "error");
      return;
    }

    data.files.forEach((f) => {
      const li = document.createElement("li");
      const url = `${API}/api/download/${encodeURIComponent(password)}/${encodeURIComponent(f.id)}`;
      li.innerHTML = `
        <div class="info">
          <span class="name">${f.name}</span>
          <span class="meta">${formatSize(f.size)}</span>
        </div>
        <a href="${url}" download>ダウンロード</a>
      `;
      downloadList.appendChild(li);
    });

    downloadArea.classList.remove("hidden");
    showStatus(downloadStatus, `${data.files.length}個のファイルが見つかりました`, "success");
  } catch (err) {
    console.error(err);
    showStatus(downloadStatus, "通信エラーが発生しました", "error");
  } finally {
    listBtn.disabled = false;
  }
});

// Enterキーでも検索
downloadPassword.addEventListener("keydown", (e) => {
  if (e.key === "Enter") listBtn.click();
});
