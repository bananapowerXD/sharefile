const express = require("express");
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const { v4: uuidv4 } = require("uuid");
const cors = require("cors");

const app = express();
const PORT = process.env.PORT || 3000;

// データ保存先
const DATA_DIR = path.join(__dirname, "data");
const UPLOADS_DIR = path.join(DATA_DIR, "uploads");
const DB_FILE = path.join(DATA_DIR, "db.json");

// 初期化
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });
if (!fs.existsSync(DB_FILE)) fs.writeFileSync(DB_FILE, JSON.stringify({ entries: {} }, null, 2));

// DB読み書き
function readDB() {
  return JSON.parse(fs.readFileSync(DB_FILE, "utf8"));
}
function writeDB(db) {
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
}

// Multer設定（ファイル名をUUIDにする）
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOADS_DIR),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `${uuidv4()}${ext}`);
  },
});
const upload = multer({
  storage,
  limits: { fileSize: 50 * 1024 * 1024 }, // 1ファイル50MBまで
});

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

// ---------- API ----------

// パスワードの重複チェック
app.get("/api/check-password", (req, res) => {
  const password = (req.query.password || "").trim();
  if (!password) return res.json({ available: false, message: "パスワードを入力してください" });
  if (password.length < 4) return res.json({ available: false, message: "4文字以上にしてください" });

  const db = readDB();
  const exists = Object.prototype.hasOwnProperty.call(db.entries, password);
  res.json({
    available: !exists,
    message: exists ? "このパスワードは既に使われています" : "使用可能です",
  });
});

// ファイルアップロード（公開）
app.post("/api/upload", upload.array("files", 20), (req, res) => {
  try {
    const password = (req.body.password || "").trim();

    if (!password || password.length < 4) {
      // アップロードしたファイルを削除
      (req.files || []).forEach((f) => fs.unlinkSync(f.path));
      return res.status(400).json({ error: "パスワードは4文字以上で入力してください" });
    }

    const db = readDB();
    if (Object.prototype.hasOwnProperty.call(db.entries, password)) {
      (req.files || []).forEach((f) => fs.unlinkSync(f.path));
      return res.status(409).json({ error: "このパスワードは既に使われています。別のパスワードを選んでください。" });
    }

    if (!req.files || req.files.length === 0) {
      return res.status(400).json({ error: "ファイルを1つ以上選択してください" });
    }

    const files = req.files.map((f) => ({
      id: path.basename(f.filename),
      originalName: f.originalname,
      size: f.size,
      storedName: f.filename,
    }));

    db.entries[password] = {
      createdAt: new Date().toISOString(),
      files,
    };
    writeDB(db);

    res.json({
      success: true,
      message: "アップロード完了！同じパスワードを入力するとダウンロードできます。",
      fileCount: files.length,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "サーバーエラーが発生しました" });
  }
});

// パスワードでファイル一覧を取得
app.post("/api/list", (req, res) => {
  const password = (req.body.password || "").trim();
  if (!password) return res.status(400).json({ error: "パスワードを入力してください" });

  const db = readDB();
  const entry = db.entries[password];
  if (!entry) {
    return res.status(404).json({ error: "パスワードが違うか、ファイルが存在しません" });
  }

  res.json({
    files: entry.files.map((f) => ({
      id: f.id,
      name: f.originalName,
      size: f.size,
    })),
    createdAt: entry.createdAt,
  });
});

// ファイルダウンロード
app.get("/api/download/:password/:fileId", (req, res) => {
  const password = req.params.password;
  const fileId = req.params.fileId;

  const db = readDB();
  const entry = db.entries[password];
  if (!entry) {
    return res.status(404).json({ error: "見つかりません" });
  }

  const file = entry.files.find((f) => f.id === fileId || f.storedName === fileId);
  if (!file) {
    return res.status(404).json({ error: "ファイルが見つかりません" });
  }

  const filePath = path.join(UPLOADS_DIR, file.storedName);
  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ error: "ファイルがサーバー上に存在しません" });
  }

  res.download(filePath, file.originalName);
});

// 簡単な統計（任意）
app.get("/api/stats", (req, res) => {
  const db = readDB();
  const count = Object.keys(db.entries).length;
  res.json({ entryCount: count });
});

// SPA fallback
app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.listen(PORT, () => {
  console.log(`Password File Share running on http://localhost:${PORT}`);
});
