import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, 'public');
const DATA_DIR = path.join(__dirname, 'data');
const DB_PATH = path.join(DATA_DIR, 'journal.db');

fs.mkdirSync(DATA_DIR, { recursive: true });

const db = new DatabaseSync(DB_PATH);
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE COLLATE NOCASE,
    display_name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL,
    expires_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS user_journals (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    subtitle TEXT NOT NULL DEFAULT '',
    theme_id TEXT NOT NULL DEFAULT 'magenta',
    motif TEXT NOT NULL DEFAULT 'morning',
    paper_style TEXT NOT NULL DEFAULT 'ruled',
    active_font TEXT NOT NULL DEFAULT 'Caveat',
    ink_color TEXT NOT NULL DEFAULT '#141414',
    font_size TEXT NOT NULL DEFAULT 'md',
    stickers_json TEXT NOT NULL DEFAULT '[]',
    sort_order INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS journal_pages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    journal_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    page_number INTEGER NOT NULL,
    title TEXT NOT NULL DEFAULT '',
    date_label TEXT NOT NULL DEFAULT '',
    content TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL,
    UNIQUE(journal_id, page_number),
    FOREIGN KEY (journal_id) REFERENCES user_journals(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS custom_fonts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    family_name TEXT NOT NULL,
    display_name TEXT NOT NULL,
    file_name TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    font_data_base64 TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );
`);

const DEFAULT_DECK_SEED = [
  {
    title: 'Morning Brain Dumps',
    subtitle: 'Raw caffeine thoughts',
    themeId: 'magenta',
    motif: 'morning',
    paperStyle: 'ruled',
    stickers: ['VOL. 04', '2026'],
  },
  {
    title: 'Midnight Overthinking',
    subtitle: '2am notes & constellations',
    themeId: 'periwinkle',
    motif: 'midnight',
    paperStyle: 'dotted',
    stickers: ['PRIVATE', 'LATE'],
  },
  {
    title: 'Creative Sparks & Sketches',
    subtitle: 'Ideas, palettes & zines',
    themeId: 'yellow',
    motif: 'sparks',
    paperStyle: 'dotted',
    stickers: ['ZINE', '2026'],
  },
  {
    title: 'Travel & Field Notes',
    subtitle: 'Postcards, trails & cafes',
    themeId: 'tangerine',
    motif: 'travel',
    paperStyle: 'ruled',
    stickers: ['FIELD', 'VOL. 02'],
  },
];

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
};

const ALLOWED_FONT_MIMES = new Set([
  'font/ttf',
  'font/otf',
  'font/woff',
  'font/woff2',
  'application/font-woff',
  'application/font-woff2',
  'application/x-font-ttf',
  'application/x-font-opentype',
  'application/vnd.ms-opentype',
  'application/octet-stream',
]);

function nowIso() {
  return new Date().toISOString();
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password, storedHash) {
  const [salt, keyHex] = String(storedHash).split(':');
  if (!salt || !keyHex) return false;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

function parseCookies(req) {
  const header = req.headers.cookie || '';
  const cookies = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        cookies[key] = decodeURIComponent(val);
      } catch {
        cookies[key] = val;
      }
    }
  }
  return cookies;
}

function setSessionCookie(res, token) {
  const maxAge = 60 * 60 * 24 * 30;
  res.setHeader(
    'Set-Cookie',
    `journal_sid=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}`
  );
}

function clearSessionCookie(res) {
  res.setHeader('Set-Cookie', 'journal_sid=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0');
}

function sendJson(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(JSON.stringify(data));
}

function readJsonBody(req, maxBytes = 8 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf-8');
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error('Invalid JSON payload'));
      }
    });
    req.on('error', reject);
  });
}

function getAuthenticatedUser(req) {
  const cookies = parseCookies(req);
  const token = cookies.journal_sid;
  if (!token) return null;

  const row = db
    .prepare(
      `SELECT u.id, u.username, u.display_name, u.created_at, s.expires_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token = ?`
    )
    .get(token);

  if (!row) return null;
  if (new Date(row.expires_at).getTime() <= Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    return null;
  }

  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    createdAt: row.created_at,
    token,
  };
}

function seedDeckForUser(userId, displayName, draftJournals = []) {
  const timestamp = nowIso();
  const todayLabel = new Date().toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  const insertJournal = db.prepare(
    `INSERT INTO user_journals (
       user_id, title, subtitle, theme_id, motif, paper_style,
       active_font, ink_color, font_size, stickers_json, sort_order, updated_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  const insertPage = db.prepare(
    `INSERT INTO journal_pages (journal_id, user_id, page_number, title, date_label, content, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  );

  const sourceList =
    Array.isArray(draftJournals) && draftJournals.length > 0
      ? draftJournals
      : DEFAULT_DECK_SEED;

  sourceList.forEach((item, index) => {
    const res = insertJournal.run(
      userId,
      String(item.title || `Journal ${index + 1}`).slice(0, 64),
      String(item.subtitle || `by ${displayName}`).slice(0, 80),
      ['magenta', 'periwinkle', 'yellow', 'tangerine', 'lime'].includes(item.themeId)
        ? item.themeId
        : 'magenta',
      ['morning', 'midnight', 'sparks', 'travel'].includes(item.motif) ? item.motif : 'sparks',
      item.paperStyle === 'dotted' ? 'dotted' : 'ruled',
      String(item.activeFont || 'Caveat').slice(0, 80),
      /^#[0-9a-fA-F]{6}$/.test(String(item.inkColor || '')) ? item.inkColor : '#141414',
      ['sm', 'md', 'lg'].includes(item.fontSize) ? item.fontSize : 'md',
      JSON.stringify(Array.isArray(item.stickers) ? item.stickers.slice(0, 6) : []),
      index,
      timestamp
    );

    const journalId = Number(res.lastInsertRowid);
    const pages = Array.isArray(item.pages) && item.pages.length >= 6 ? item.pages : null;
    if (pages) {
      for (const p of pages) {
        const num = Number(p.pageNumber);
        if (!Number.isInteger(num) || num < 1 || num > 500) continue;
        insertPage.run(
          journalId,
          userId,
          num,
          String(p.title || '').slice(0, 120),
          String(p.dateLabel || '').slice(0, 60),
          String(p.content || ''),
          timestamp
        );
      }
    } else {
      for (let p = 1; p <= 6; p += 1) {
        insertPage.run(journalId, userId, p, '', p === 1 ? todayLabel : '', '', timestamp);
      }
    }
  });
}

function getUserPayload(user) {
  const journalRows = db
    .prepare(
      `SELECT id, title, subtitle, theme_id, motif, paper_style,
              active_font, ink_color, font_size, stickers_json, sort_order, updated_at
       FROM user_journals WHERE user_id = ? ORDER BY sort_order ASC, id ASC`
    )
    .all(user.id);

  const pageStmt = db.prepare(
    `SELECT page_number, title, date_label, content, updated_at
     FROM journal_pages WHERE journal_id = ? AND user_id = ? ORDER BY page_number ASC`
  );

  const journals = journalRows.map((j) => {
    let stickers = [];
    try {
      stickers = JSON.parse(j.stickers_json || '[]');
    } catch {
      stickers = [];
    }
    const pages = pageStmt.all(j.id, user.id).map((p) => ({
      pageNumber: p.page_number,
      title: p.title,
      dateLabel: p.date_label,
      content: p.content,
      updatedAt: p.updated_at,
    }));
    return {
      id: j.id,
      title: j.title,
      subtitle: j.subtitle,
      themeId: j.theme_id,
      motif: j.motif,
      paperStyle: j.paper_style,
      activeFont: j.active_font,
      inkColor: j.ink_color,
      fontSize: j.font_size,
      stickers,
      sortOrder: j.sort_order,
      updatedAt: j.updated_at,
      pages,
    };
  });

  const fontRows = db
    .prepare(
      `SELECT id, family_name, display_name, file_name, mime_type, created_at
       FROM custom_fonts WHERE user_id = ? ORDER BY created_at DESC`
    )
    .all(user.id);

  return {
    user: {
      id: user.id,
      username: user.username,
      displayName: user.displayName,
    },
    journals,
    customFonts: fontRows.map((f) => ({
      id: f.id,
      familyName: f.family_name,
      displayName: f.display_name,
      fileName: f.file_name,
      mimeType: f.mime_type,
      url: `/api/fonts/${f.id}`,
      createdAt: f.created_at,
    })),
  };
}

function createSession(userId) {
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + 1000 * 60 * 60 * 24 * 30).toISOString();
  db.prepare('INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)').run(
    token,
    userId,
    expiresAt
  );
  return token;
}

function inferFontMime(fileName, providedMime) {
  const ext = path.extname(fileName).toLowerCase();
  if (ext === '.woff2') return 'font/woff2';
  if (ext === '.woff') return 'font/woff';
  if (ext === '.otf') return 'font/otf';
  if (ext === '.ttf') return 'font/ttf';
  if (ALLOWED_FONT_MIMES.has(providedMime)) return providedMime;
  return null;
}

async function handleApi(req, res, urlObj) {
  const pathname = urlObj.pathname;
  const method = req.method || 'GET';

  if (method === 'GET' && pathname === '/api/health') {
    return sendJson(res, 200, { ok: true });
  }

  if (method === 'GET' && pathname === '/api/config') {
    return sendJson(res, 200, {
      supabaseUrl: process.env.SUPABASE_URL || '',
      supabaseKey: process.env.SUPABASE_PUBLISHABLE_KEY || '',
    });
  }

  if (method === 'GET' && pathname === '/api/me') {
    const user = getAuthenticatedUser(req);
    if (!user) return sendJson(res, 200, { authenticated: false });
    return sendJson(res, 200, { authenticated: true, ...getUserPayload(user) });
  }

  if (method === 'POST' && pathname === '/api/auth/register') {
    const body = await readJsonBody(req);
    const username = String(body.username || '').trim().toLowerCase();
    const displayName = String(body.displayName || '').trim();
    const password = String(body.password || '');

    if (!/^[a-z0-9_.-]{3,28}$/.test(username)) {
      return sendJson(res, 400, {
        error: 'Username must be 3 to 28 characters using letters, numbers, dots, dashes, or underscores.',
      });
    }
    if (displayName.length < 1 || displayName.length > 40) {
      return sendJson(res, 400, { error: 'Please enter your name (1 to 40 characters).' });
    }
    if (password.length < 4 || password.length > 128) {
      return sendJson(res, 400, { error: 'Password must be at least 4 characters.' });
    }

    const existing = db.prepare('SELECT id FROM users WHERE username = ?').get(username);
    if (existing) {
      return sendJson(res, 409, { error: 'That username is already taken. Sign in instead.' });
    }

    const passwordHash = hashPassword(password);
    const createdAt = nowIso();
    const result = db
      .prepare('INSERT INTO users (username, display_name, password_hash, created_at) VALUES (?, ?, ?, ?)')
      .run(username, displayName, passwordHash, createdAt);

    const userId = Number(result.lastInsertRowid);
    seedDeckForUser(userId, displayName, body.draftJournals);

    const token = createSession(userId);
    setSessionCookie(res, token);

    return sendJson(res, 201, {
      authenticated: true,
      ...getUserPayload({ id: userId, username, displayName, createdAt }),
    });
  }

  if (method === 'POST' && pathname === '/api/auth/login') {
    const body = await readJsonBody(req);
    const username = String(body.username || '').trim().toLowerCase();
    const password = String(body.password || '');

    const row = db
      .prepare('SELECT id, username, display_name, password_hash, created_at FROM users WHERE username = ?')
      .get(username);

    if (!row || !verifyPassword(password, row.password_hash)) {
      return sendJson(res, 401, { error: 'Incorrect username or password.' });
    }

    const token = createSession(row.id);
    setSessionCookie(res, token);

    return sendJson(res, 200, {
      authenticated: true,
      ...getUserPayload({
        id: row.id,
        username: row.username,
        displayName: row.display_name,
        createdAt: row.created_at,
      }),
    });
  }

  if (method === 'POST' && pathname === '/api/auth/logout') {
    const user = getAuthenticatedUser(req);
    if (user?.token) db.prepare('DELETE FROM sessions WHERE token = ?').run(user.token);
    clearSessionCookie(res);
    return sendJson(res, 200, { ok: true });
  }

  const user = getAuthenticatedUser(req);
  if (!user) {
    return sendJson(res, 401, { error: 'Please sign in to save to your account.' });
  }

  if (method === 'POST' && pathname === '/api/journals') {
    const body = await readJsonBody(req);
    const timestamp = nowIso();
    const count = db.prepare('SELECT COUNT(*) AS cnt FROM user_journals WHERE user_id = ?').get(user.id).cnt;
    const title = String(body.title || 'Untitled Zine').trim().slice(0, 64) || 'Untitled Zine';
    const subtitle = String(body.subtitle || `by ${user.displayName}`).trim().slice(0, 80);
    const themeId = ['magenta', 'periwinkle', 'yellow', 'tangerine', 'lime'].includes(body.themeId)
      ? body.themeId
      : 'magenta';
    const motif = ['morning', 'midnight', 'sparks', 'travel'].includes(body.motif) ? body.motif : 'sparks';
    const paperStyle = body.paperStyle === 'dotted' ? 'dotted' : 'ruled';
    const stickers = Array.isArray(body.stickers) ? body.stickers.slice(0, 6) : ['NEW', '2026'];

    const resInsert = db
      .prepare(
        `INSERT INTO user_journals (
           user_id, title, subtitle, theme_id, motif, paper_style,
           active_font, ink_color, font_size, stickers_json, sort_order, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, 'Caveat', '#141414', 'md', ?, ?, ?)`
      )
      .run(user.id, title, subtitle, themeId, motif, paperStyle, JSON.stringify(stickers), count, timestamp);

    const journalId = Number(resInsert.lastInsertRowid);
    const todayLabel = new Date().toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
    const insertPage = db.prepare(
      'INSERT INTO journal_pages (journal_id, user_id, page_number, title, date_label, content, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
    );
    const pages = [];
    for (let p = 1; p <= 6; p += 1) {
      const dl = p === 1 ? todayLabel : '';
      insertPage.run(journalId, user.id, p, '', dl, '', timestamp);
      pages.push({ pageNumber: p, title: '', dateLabel: dl, content: '', updatedAt: timestamp });
    }

    return sendJson(res, 201, {
      journal: {
        id: journalId,
        title,
        subtitle,
        themeId,
        motif,
        paperStyle,
        activeFont: 'Caveat',
        inkColor: '#141414',
        fontSize: 'md',
        stickers,
        sortOrder: count,
        updatedAt: timestamp,
        pages,
      },
    });
  }

  const journalMatch = pathname.match(/^\/api\/journals\/(\d+)$/);
  if (method === 'PUT' && journalMatch) {
    const journalId = Number(journalMatch[1]);
    const current = db
      .prepare('SELECT * FROM user_journals WHERE id = ? AND user_id = ?')
      .get(journalId, user.id);
    if (!current) return sendJson(res, 404, { error: 'Journal not found.' });

    const body = await readJsonBody(req);
    const title = String(body.title ?? current.title).slice(0, 64);
    const subtitle = String(body.subtitle ?? current.subtitle).slice(0, 80);
    const themeId = ['magenta', 'periwinkle', 'yellow', 'tangerine', 'lime'].includes(body.themeId)
      ? body.themeId
      : current.theme_id;
    const motif = ['morning', 'midnight', 'sparks', 'travel'].includes(body.motif)
      ? body.motif
      : current.motif;
    const paperStyle = ['ruled', 'dotted'].includes(body.paperStyle) ? body.paperStyle : current.paper_style;
    const activeFont = String(body.activeFont ?? current.active_font).slice(0, 80);
    const inkColor = /^#[0-9a-fA-F]{6}$/.test(String(body.inkColor || ''))
      ? body.inkColor
      : current.ink_color;
    const fontSize = ['sm', 'md', 'lg'].includes(body.fontSize) ? body.fontSize : current.font_size;
    const stickersJson = Array.isArray(body.stickers)
      ? JSON.stringify(body.stickers.slice(0, 8))
      : current.stickers_json;

    const updatedAt = nowIso();
    db.prepare(
      `UPDATE user_journals SET
         title = ?, subtitle = ?, theme_id = ?, motif = ?, paper_style = ?,
         active_font = ?, ink_color = ?, font_size = ?, stickers_json = ?, updated_at = ?
       WHERE id = ? AND user_id = ?`
    ).run(
      title,
      subtitle,
      themeId,
      motif,
      paperStyle,
      activeFont,
      inkColor,
      fontSize,
      stickersJson,
      updatedAt,
      journalId,
      user.id
    );

    return sendJson(res, 200, { ok: true, updatedAt });
  }

  const pageMatch = pathname.match(/^\/api\/journals\/(\d+)\/pages\/(\d+)$/);
  if (method === 'PUT' && pageMatch) {
    const journalId = Number(pageMatch[1]);
    const pageNumber = Number(pageMatch[2]);
    const owned = db
      .prepare('SELECT id FROM user_journals WHERE id = ? AND user_id = ?')
      .get(journalId, user.id);
    if (!owned) return sendJson(res, 404, { error: 'Journal not found.' });
    if (!Number.isInteger(pageNumber) || pageNumber < 1 || pageNumber > 2000) {
      return sendJson(res, 400, { error: 'Invalid page number.' });
    }

    const body = await readJsonBody(req);
    const updatedAt = nowIso();
    db.prepare(
      `INSERT INTO journal_pages (journal_id, user_id, page_number, title, date_label, content, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(journal_id, page_number) DO UPDATE SET
         title = excluded.title,
         date_label = excluded.date_label,
         content = excluded.content,
         updated_at = excluded.updated_at`
    ).run(
      journalId,
      user.id,
      pageNumber,
      String(body.title ?? '').slice(0, 120),
      String(body.dateLabel ?? '').slice(0, 60),
      String(body.content ?? ''),
      updatedAt
    );

    return sendJson(res, 200, { ok: true, pageNumber, updatedAt });
  }

  const batchMatch = pathname.match(/^\/api\/journals\/(\d+)\/pages\/batch$/);
  if (method === 'POST' && batchMatch) {
    const journalId = Number(batchMatch[1]);
    const owned = db
      .prepare('SELECT id FROM user_journals WHERE id = ? AND user_id = ?')
      .get(journalId, user.id);
    if (!owned) return sendJson(res, 404, { error: 'Journal not found.' });

    const body = await readJsonBody(req);
    const pages = Array.isArray(body.pages) ? body.pages : [];
    const updatedAt = nowIso();
    const stmt = db.prepare(
      `INSERT INTO journal_pages (journal_id, user_id, page_number, title, date_label, content, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(journal_id, page_number) DO UPDATE SET
         title = excluded.title,
         date_label = excluded.date_label,
         content = excluded.content,
         updated_at = excluded.updated_at`
    );

    db.exec('BEGIN');
    try {
      for (const p of pages) {
        const pageNumber = Number(p?.pageNumber);
        if (!Number.isInteger(pageNumber) || pageNumber < 1 || pageNumber > 2000) continue;
        stmt.run(
          journalId,
          user.id,
          pageNumber,
          String(p.title ?? '').slice(0, 120),
          String(p.dateLabel ?? '').slice(0, 60),
          String(p.content ?? ''),
          updatedAt
        );
      }
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    return sendJson(res, 200, { ok: true, updatedAt });
  }

  if (method === 'POST' && pathname === '/api/fonts') {
    const body = await readJsonBody(req, 7 * 1024 * 1024);
    const fileName = String(body.fileName || 'custom-font.ttf').slice(0, 120);
    const displayName = String(body.displayName || '').trim().slice(0, 48);
    const base64Data = String(body.fontDataBase64 || '').replace(/^data:[^;]+;base64,/, '');
    const mimeType = inferFontMime(fileName, String(body.mimeType || ''));

    if (!mimeType) {
      return sendJson(res, 400, { error: 'Please upload a .ttf, .otf, .woff, or .woff2 font file.' });
    }
    if (!displayName) return sendJson(res, 400, { error: 'Please name your handwriting font.' });
    if (!base64Data || base64Data.length > 6_500_000) {
      return sendJson(res, 400, { error: 'Font file is empty or exceeds the 4.5 MB limit.' });
    }

    const familyName = `UserFont_${user.id}_${crypto.randomBytes(4).toString('hex')}`;
    const createdAt = nowIso();
    const resInsert = db
      .prepare(
        `INSERT INTO custom_fonts (user_id, family_name, display_name, file_name, mime_type, font_data_base64, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(user.id, familyName, displayName, fileName, mimeType, base64Data, createdAt);

    const fontId = Number(resInsert.lastInsertRowid);
    return sendJson(res, 201, {
      font: {
        id: fontId,
        familyName,
        displayName,
        fileName,
        mimeType,
        url: `/api/fonts/${fontId}`,
        createdAt,
      },
    });
  }

  const fontMatch = pathname.match(/^\/api\/fonts\/(\d+)$/);
  if (fontMatch) {
    const fontId = Number(fontMatch[1]);
    if (method === 'GET') {
      const row = db
        .prepare('SELECT mime_type, font_data_base64 FROM custom_fonts WHERE id = ? AND user_id = ?')
        .get(fontId, user.id);
      if (!row) return sendJson(res, 404, { error: 'Font not found.' });
      const buf = Buffer.from(row.font_data_base64, 'base64');
      res.writeHead(200, {
        'Content-Type': row.mime_type,
        'Cache-Control': 'private, max-age=31536000',
      });
      res.end(buf);
      return;
    }
    if (method === 'DELETE') {
      db.prepare('DELETE FROM custom_fonts WHERE id = ? AND user_id = ?').run(fontId, user.id);
      return sendJson(res, 200, { ok: true });
    }
  }

  if (method === 'GET' && pathname === '/api/backup') {
    const payload = getUserPayload(user);
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="${user.username}-zine-journals-backup.json"`,
    });
    res.end(JSON.stringify({ exportedAt: nowIso(), version: 2, ...payload }, null, 2));
    return;
  }

  return sendJson(res, 404, { error: 'Not found' });
}

function serveStatic(req, res, pathname) {
  let targetPath = pathname === '/' ? '/index.html' : pathname;
  try {
    targetPath = decodeURIComponent(targetPath);
  } catch {
    res.writeHead(400);
    res.end('Bad request');
    return;
  }

  const resolved = path.resolve(PUBLIC_DIR, `.${targetPath}`);
  if (!resolved.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  fs.stat(resolved, (err, stats) => {
    if (err || !stats.isFile()) {
      const indexFile = path.join(PUBLIC_DIR, 'index.html');
      fs.readFile(indexFile, (idxErr, data) => {
        if (idxErr) {
          res.writeHead(404);
          res.end('Not found');
          return;
        }
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(data);
      });
      return;
    }

    const ext = path.extname(resolved).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
    fs.createReadStream(resolved).pipe(res);
  });
}

const server = http.createServer(async (req, res) => {
  try {
    const urlObj = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    if (urlObj.pathname.startsWith('/api/')) {
      await handleApi(req, res, urlObj);
      return;
    }
    serveStatic(req, res, urlObj.pathname);
  } catch (err) {
    console.error('Server error:', err);
    if (!res.headersSent) {
      sendJson(res, 500, { error: err?.message || 'Internal server error' });
    } else {
      res.end();
    }
  }
});

const PORT = Number(process.env.PORT || 3456);
const HOST = process.env.HOST || '127.0.0.1';
server.listen(PORT, HOST, () => {
  console.log(`Zine Journal server running at http://${HOST}:${PORT}`);
});
