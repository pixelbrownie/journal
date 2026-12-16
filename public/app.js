import { createCloudAdapter } from './db.js';
import { createDeckController } from './deck.js';
import {
  applyTypographyTokens,
  registerCustomFont,
  renderFontStudio,
} from './fonts.js';
import { createSpreadController } from './journal.js';

const LOCAL_DRAFT_KEY = 'inkzine_guest_deck_v2';

function makeBlankPages(count = 6) {
  const today = new Date().toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  return Array.from({ length: count }, (_, i) => ({
    pageNumber: i + 1,
    title: '',
    dateLabel: i === 0 ? today : '',
    content: '',
  }));
}

function createDefaultJournals() {
  return [
    {
      id: 'local-1',
      title: 'Morning Brain Dumps',
      subtitle: 'Raw caffeine thoughts',
      themeId: 'magenta',
      motif: 'morning',
      paperStyle: 'ruled',
      activeFont: 'Caveat',
      inkColor: '#141414',
      fontSize: 'md',
      stickers: ['VOL. 04', '2026'],
      pages: makeBlankPages(6),
    },
    {
      id: 'local-2',
      title: 'Midnight Overthinking',
      subtitle: '2am notes & constellations',
      themeId: 'periwinkle',
      motif: 'midnight',
      paperStyle: 'dotted',
      activeFont: 'Caveat',
      inkColor: '#141414',
      fontSize: 'md',
      stickers: ['PRIVATE', 'LATE'],
      pages: makeBlankPages(6),
    },
    {
      id: 'local-3',
      title: 'Creative Sparks & Sketches',
      subtitle: 'Ideas, palettes & zines',
      themeId: 'yellow',
      motif: 'sparks',
      paperStyle: 'dotted',
      activeFont: 'Caveat',
      inkColor: '#141414',
      fontSize: 'md',
      stickers: ['ZINE', '2026'],
      pages: makeBlankPages(6),
    },
    {
      id: 'local-4',
      title: 'Travel & Field Notes',
      subtitle: 'Postcards, trails & cafes',
      themeId: 'tangerine',
      motif: 'travel',
      paperStyle: 'ruled',
      activeFont: 'Caveat',
      inkColor: '#141414',
      fontSize: 'md',
      stickers: ['FIELD', 'VOL. 02'],
      pages: makeBlankPages(6),
    },
  ];
}

function loadGuestDeck() {
  try {
    const raw = localStorage.getItem(LOCAL_DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed?.journals) || parsed.journals.length === 0) return null;
    return parsed;
  } catch {
    return null;
  }
}

function saveGuestDeck(state) {
  try {
    localStorage.setItem(
      LOCAL_DRAFT_KEY,
      JSON.stringify({
        journals: state.journals,
        customFonts: state.customFonts,
      })
    );
  } catch {
    // Ignore storage quota errors
  }
}

const initialDraft = loadGuestDeck();

const state = {
  authenticated: false,
  user: null,
  journals: initialDraft?.journals || createDefaultJournals(),
  customFonts: initialDraft?.customFonts || [],
  activeIndex: 0,
  isGridView: false,
  isBookOpen: false,
};

let authMode = 'register';
let cloud = null;
const pendingTimers = new Map();

const savePill = document.getElementById('save-pill');
const openBookSaveState = document.getElementById('open-book-save-state');
const stackView = document.getElementById('stack-view');
const gridView = document.getElementById('grid-view');
const gridToggleBtn = document.getElementById('grid-toggle-btn');

const authOpenBtn = document.getElementById('auth-open-btn');
const userMenuWrap = document.getElementById('user-menu-wrap');
const userMenuBtn = document.getElementById('user-menu-btn');
const userDropdown = document.getElementById('user-dropdown');
const userNameLabel = document.getElementById('user-name-label');
const guestBanner = document.getElementById('guest-save-banner');

const authModal = document.getElementById('auth-modal');
const fontModal = document.getElementById('font-modal');
const newJournalModal = document.getElementById('new-journal-modal');

function getActiveJournal() {
  return state.journals[state.activeIndex] || state.journals[0];
}

function setSaveStatus(text) {
  if (savePill) savePill.textContent = text;
  if (openBookSaveState) openBookSaveState.textContent = text;
}

function syncAuthUI() {
  if (state.authenticated && state.user) {
    authOpenBtn.hidden = true;
    userMenuWrap.hidden = false;
    userNameLabel.textContent = state.user.displayName || state.user.email || state.user.username;
    guestBanner.hidden = true;
    setSaveStatus(cloud ? 'Synced to Supabase' : 'Saved to account');
  } else {
    authOpenBtn.hidden = false;
    userMenuWrap.hidden = true;
    userDropdown.hidden = true;
    guestBanner.hidden = false;
    setSaveStatus('Local draft');
  }
}

async function apiJson(url, options = {}) {
  const res = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Request failed');
  return data;
}

function persistJournalMeta(journal) {
  applyTypographyTokens(journal, state.customFonts);

  if (!state.authenticated || typeof journal.id !== 'number') {
    saveGuestDeck(state);
    setSaveStatus('Saved locally');
    return;
  }

  setSaveStatus('Saving...');
  const promise = cloud
    ? cloud.updateJournalMeta(journal)
    : apiJson(`/api/journals/${journal.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          title: journal.title,
          subtitle: journal.subtitle,
          themeId: journal.themeId,
          motif: journal.motif,
          paperStyle: journal.paperStyle,
          activeFont: journal.activeFont,
          inkColor: journal.inkColor,
          fontSize: journal.fontSize,
          stickers: journal.stickers,
        }),
      });

  promise
    .then(() => setSaveStatus(cloud ? 'Synced' : 'Saved'))
    .catch(() => setSaveStatus('Save failed'));
}

function persistPage(journal, pageNumber) {
  const page = journal.pages.find((p) => p.pageNumber === pageNumber);
  if (!page) return;

  if (!state.authenticated || typeof journal.id !== 'number') {
    saveGuestDeck(state);
    setSaveStatus('Saved locally');
    return;
  }

  const key = `${journal.id}:${pageNumber}`;
  const existingTimer = pendingTimers.get(key);
  if (existingTimer) clearTimeout(existingTimer);

  setSaveStatus('Saving...');
  const timer = setTimeout(async () => {
    pendingTimers.delete(key);
    try {
      if (cloud) {
        await cloud.upsertPage(journal.id, page);
      } else {
        await apiJson(`/api/journals/${journal.id}/pages/${pageNumber}`, {
          method: 'PUT',
          body: JSON.stringify({
            title: page.title,
            dateLabel: page.dateLabel,
            content: page.content,
          }),
        });
      }
      setSaveStatus(cloud ? 'Synced' : 'Saved');
      deck.renderGrid();
    } catch {
      setSaveStatus('Save error');
    }
  }, 360);

  pendingTimers.set(key, timer);
}

const spread = createSpreadController({
  getActiveJournal,
  onPageChange(pageNumber, fields) {
    const journal = getActiveJournal();
    if (!journal) return;
    let page = journal.pages.find((p) => p.pageNumber === pageNumber);
    if (!page) {
      page = { pageNumber, title: '', dateLabel: '', content: '' };
      journal.pages.push(page);
    }
    Object.assign(page, fields);
    persistPage(journal, pageNumber);
  },
  onAddTwoPages() {
    const journal = getActiveJournal();
    if (!journal) return;
    const nextNum = journal.pages.length
      ? Math.max(...journal.pages.map((p) => p.pageNumber)) + 1
      : 1;
    const added = [
      { pageNumber: nextNum, title: '', dateLabel: '', content: '' },
      { pageNumber: nextNum + 1, title: '', dateLabel: '', content: '' },
    ];
    journal.pages.push(...added);

    if (!state.authenticated || typeof journal.id !== 'number') {
      saveGuestDeck(state);
    } else if (cloud) {
      cloud.upsertPagesBatch(journal.id, added).catch(() => {});
    } else {
      apiJson(`/api/journals/${journal.id}/pages/batch`, {
        method: 'POST',
        body: JSON.stringify({ pages: added }),
      }).catch(() => {});
    }
  },
  onPaperStyleChange(style) {
    const journal = getActiveJournal();
    if (!journal) return;
    journal.paperStyle = style;
    persistJournalMeta(journal);
  },
});

const deck = createDeckController({
  getJournals: () => state.journals,
  getActiveIndex: () => state.activeIndex,
  setActiveIndex: (idx) => {
    state.activeIndex = idx;
  },
  onOpenJournal(journal) {
    state.isBookOpen = true;
    applyTypographyTokens(journal, state.customFonts);
    spread.open(journal, state.activeIndex);
  },
});

async function applyServerPayload(payload) {
  state.authenticated = Boolean(payload.authenticated);
  if (state.authenticated) {
    state.user = payload.user;
    state.journals = payload.journals?.length ? payload.journals : createDefaultJournals();
    state.customFonts = payload.customFonts || [];
    state.activeIndex = 0;
    localStorage.removeItem(LOCAL_DRAFT_KEY);
  } else {
    state.user = null;
  }

  for (const font of state.customFonts) {
    await registerCustomFont(font);
  }

  applyTypographyTokens(getActiveJournal(), state.customFonts);
  syncAuthUI();
  deck.renderStack();
  if (state.isBookOpen) spread.render();
}

function configureAuthInputsForBackend() {
  const googleWrap = document.getElementById('google-auth-wrap');
  const label = document.getElementById('auth-identity-label');
  const input = document.getElementById('auth-username');
  const passInput = document.getElementById('auth-password');
  if (cloud) {
    if (googleWrap) googleWrap.hidden = false;
    label.textContent = 'Email address';
    input.type = 'email';
    input.placeholder = 'e.g. maya@example.com';
    input.autocomplete = 'email';
    input.removeAttribute('minlength');
    passInput.minLength = 6;
    passInput.placeholder = 'At least 6 characters';
  } else {
    if (googleWrap) googleWrap.hidden = true;
    label.textContent = 'Username';
    input.type = 'text';
    input.placeholder = 'e.g. maya_zine';
    input.autocomplete = 'username';
    input.minLength = 3;
    passInput.minLength = 4;
    passInput.placeholder = 'At least 4 characters';
  }
}

function openAuthModal(mode = 'register') {
  configureAuthInputsForBackend();
  authMode = mode;
  const isReg = mode === 'register';
  document.getElementById('tab-register-btn').classList.toggle('is-active', isReg);
  document.getElementById('tab-login-btn').classList.toggle('is-active', !isReg);
  document.getElementById('tab-register-btn').setAttribute('aria-selected', String(isReg));
  document.getElementById('tab-login-btn').setAttribute('aria-selected', String(!isReg));
  document.getElementById('register-name-field').hidden = !isReg;
  document.getElementById('auth-display-name').required = isReg;
  document.getElementById('auth-submit-btn').textContent = isReg
    ? 'Create user & save stack'
    : 'Sign in';
  document.getElementById('auth-error').hidden = true;
  authModal.showModal();
}

function openFontModal() {
  const journal = getActiveJournal();
  renderFontStudio({
    journal,
    customFonts: state.customFonts,
    onSelectFont(fontFamily) {
      journal.activeFont = fontFamily;
      persistJournalMeta(journal);
      openFontModal();
    },
    onSelectInk(color) {
      journal.inkColor = color;
      persistJournalMeta(journal);
      openFontModal();
    },
    onSelectSize(size) {
      journal.fontSize = size;
      persistJournalMeta(journal);
      openFontModal();
    },
    async onUploadFont(file, displayName) {
      const statusEl = document.getElementById('font-upload-status');
      statusEl.hidden = false;
      statusEl.textContent = 'Loading font file...';

      const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });

      if (state.authenticated) {
        try {
          const uploadedFont = cloud
            ? await cloud.uploadFont({
                fileName: file.name,
                displayName,
                mimeType: file.type,
                dataUrl,
              })
            : (
                await apiJson('/api/fonts', {
                  method: 'POST',
                  body: JSON.stringify({
                    fileName: file.name,
                    displayName,
                    mimeType: file.type,
                    fontDataBase64: dataUrl,
                  }),
                })
              ).font;

          await registerCustomFont(uploadedFont);
          state.customFonts.unshift(uploadedFont);
          journal.activeFont = uploadedFont.familyName;
          persistJournalMeta(journal);
          statusEl.textContent = `Uploaded "${displayName}" to your account.`;
          openFontModal();
        } catch (err) {
          statusEl.textContent = err.message;
        }
      } else {
        const familyName = `GuestFont_${Date.now()}`;
        const localFont = {
          id: `local-${Date.now()}`,
          familyName,
          displayName,
          fileName: file.name,
          mimeType: file.type,
          dataUrl,
        };
        await registerCustomFont(localFont);
        state.customFonts.unshift(localFont);
        journal.activeFont = familyName;
        saveGuestDeck(state);
        applyTypographyTokens(journal, state.customFonts);
        statusEl.textContent = `Loaded "${displayName}" locally. Sign in to save it permanently.`;
        openFontModal();
      }
    },
    async onDeleteFont(font) {
      if (state.authenticated && typeof font.id === 'number') {
        if (cloud) {
          await cloud.deleteFont(font.id).catch(() => {});
        } else {
          await apiJson(`/api/fonts/${font.id}`, { method: 'DELETE' }).catch(() => {});
        }
      }
      state.customFonts = state.customFonts.filter((f) => f.familyName !== font.familyName);
      if (journal.activeFont === font.familyName) {
        journal.activeFont = 'Caveat';
        persistJournalMeta(journal);
      } else if (!state.authenticated) {
        saveGuestDeck(state);
      }
      openFontModal();
    },
  });

  if (!fontModal.open) fontModal.showModal();
}

function toggleGridView(forceGrid) {
  state.isGridView = typeof forceGrid === 'boolean' ? forceGrid : !state.isGridView;
  stackView.hidden = state.isGridView;
  gridView.hidden = !state.isGridView;
  gridToggleBtn.textContent = state.isGridView ? 'Stack View' : 'Grid View';
  if (state.isGridView) deck.renderGrid();
}

function downloadJsonBackup() {
  const payload = {
    exportedAt: new Date().toISOString(),
    version: 2,
    user: state.user,
    journals: state.journals,
    customFonts: state.customFonts,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'inkzine-journals-backup.json';
  a.click();
  URL.revokeObjectURL(url);
}

function wireEvents() {
  document.getElementById('prev-card-btn').addEventListener('click', () => deck.swipePrev());
  document.getElementById('next-card-btn').addEventListener('click', () => deck.swipeNext());
  document.getElementById('open-active-btn').addEventListener('click', () => deck.openCurrent());

  document.getElementById('close-book-btn').addEventListener('click', () => {
    spread.close(() => {
      state.isBookOpen = false;
      deck.renderStack();
    });
  });

  document.getElementById('brand-wordmark-btn').addEventListener('click', () => {
    if (state.isBookOpen) {
      spread.close(() => {
        state.isBookOpen = false;
        toggleGridView(false);
        deck.renderStack();
      });
    } else {
      toggleGridView(false);
    }
  });

  gridToggleBtn.addEventListener('click', () => toggleGridView());

  document.getElementById('spread-add-page-btn').addEventListener('click', () => {
    const journal = getActiveJournal();
    if (!journal) return;
    const nextNum = journal.pages.length
      ? Math.max(...journal.pages.map((p) => p.pageNumber)) + 1
      : 1;
    const added = [
      { pageNumber: nextNum, title: '', dateLabel: '', content: '' },
      { pageNumber: nextNum + 1, title: '', dateLabel: '', content: '' },
    ];
    journal.pages.push(...added);
    if (!state.authenticated || typeof journal.id !== 'number') {
      saveGuestDeck(state);
    } else if (cloud) {
      cloud.upsertPagesBatch(journal.id, added).catch(() => {});
    } else {
      apiJson(`/api/journals/${journal.id}/pages/batch`, {
        method: 'POST',
        body: JSON.stringify({ pages: added }),
      }).catch(() => {});
    }
    spread.jumpToLatest();
  });

  document.getElementById('spread-fonts-btn').addEventListener('click', openFontModal);
  document.getElementById('menu-fonts-btn').addEventListener('click', () => {
    userDropdown.hidden = true;
    openFontModal();
  });

  document.getElementById('new-journal-btn').addEventListener('click', () => {
    document.getElementById('new-journal-form').reset();
    newJournalModal.showModal();
  });

  document.getElementById('nj-theme-row').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-theme]');
    if (!btn) return;
    document.querySelectorAll('#nj-theme-row .theme-chip').forEach((c) => {
      c.classList.toggle('is-active', c === btn);
    });
  });

  document.getElementById('nj-paper-row').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-paper]');
    if (!btn) return;
    document.querySelectorAll('#nj-paper-row .seg-btn').forEach((b) => {
      b.classList.toggle('is-active', b === btn);
    });
  });

  document.getElementById('new-journal-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const title = document.getElementById('nj-title').value.trim();
    const subtitle = document.getElementById('nj-subtitle').value.trim() || 'Fresh zine';
    const themeId =
      document.querySelector('#nj-theme-row .theme-chip.is-active')?.dataset.theme || 'magenta';
    const paperStyle =
      document.querySelector('#nj-paper-row .seg-btn.is-active')?.dataset.paper || 'ruled';

    const motifMap = {
      magenta: 'morning',
      periwinkle: 'midnight',
      yellow: 'sparks',
      tangerine: 'travel',
    };

    const newJournal = {
      id: `local-${Date.now()}`,
      title,
      subtitle,
      themeId,
      motif: motifMap[themeId] || 'sparks',
      paperStyle,
      activeFont: 'Caveat',
      inkColor: '#141414',
      fontSize: 'md',
      stickers: ['NEW', '2026'],
      pages: makeBlankPages(6),
    };

    if (state.authenticated) {
      if (cloud) {
        const saved = await cloud.createJournal(newJournal, state.journals.length);
        state.journals.unshift(saved);
      } else {
        const res = await apiJson('/api/journals', {
          method: 'POST',
          body: JSON.stringify(newJournal),
        });
        state.journals.unshift(res.journal);
      }
    } else {
      state.journals.unshift(newJournal);
      saveGuestDeck(state);
    }

    state.activeIndex = 0;
    newJournalModal.close();
    toggleGridView(false);
    deck.renderStack();
  });

  authOpenBtn.addEventListener('click', () => openAuthModal('register'));
  document.getElementById('banner-signin-btn').addEventListener('click', () => openAuthModal('register'));
  document.getElementById('tab-register-btn').addEventListener('click', () => openAuthModal('register'));
  document.getElementById('tab-login-btn').addEventListener('click', () => openAuthModal('login'));

  document.getElementById('google-signin-btn')?.addEventListener('click', async () => {
    const errEl = document.getElementById('auth-error');
    errEl.hidden = true;
    if (!cloud) {
      errEl.textContent = 'Google Sign-In requires Supabase configuration.';
      errEl.hidden = false;
      return;
    }
    try {
      saveGuestDeck(state);
      await cloud.signInWithGoogle();
    } catch (err) {
      errEl.textContent = err.message || 'Could not start Google Sign-In.';
      errEl.hidden = false;
    }
  });

  document.getElementById('auth-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const errEl = document.getElementById('auth-error');
    errEl.hidden = true;

    const identifier = document.getElementById('auth-username').value.trim();
    const password = document.getElementById('auth-password').value;
    const displayName = document.getElementById('auth-display-name').value.trim();

    try {
      let payload;
      if (cloud) {
        if (authMode === 'register') {
          const res = await cloud.register({
            email: identifier,
            password,
            displayName,
            draftJournals: state.journals,
          });
          if (res.needsEmailConfirmation) {
            errEl.textContent = res.message;
            errEl.hidden = false;
            return;
          }
          payload = res;
        } else {
          payload = await cloud.login({
            email: identifier,
            password,
            fallbackSeedJournals: state.journals,
          });
        }
      } else if (authMode === 'register') {
        payload = await apiJson('/api/auth/register', {
          method: 'POST',
          body: JSON.stringify({
            username: identifier,
            displayName,
            password,
            draftJournals: state.journals,
          }),
        });
      } else {
        payload = await apiJson('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ username: identifier, password }),
        });
      }

      authModal.close();
      await applyServerPayload(payload);
    } catch (err) {
      errEl.textContent = err.message;
      errEl.hidden = false;
    }
  });

  userMenuBtn.addEventListener('click', () => {
    const isHidden = userDropdown.hidden;
    userDropdown.hidden = !isHidden;
    userMenuBtn.setAttribute('aria-expanded', String(isHidden));
  });

  document.addEventListener('click', (e) => {
    if (!userMenuWrap.contains(e.target)) {
      userDropdown.hidden = true;
      userMenuBtn.setAttribute('aria-expanded', 'false');
    }
  });

  document.getElementById('menu-backup-btn').addEventListener('click', () => {
    userDropdown.hidden = true;
    if (cloud) {
      downloadJsonBackup();
    } else {
      window.location.href = '/api/backup';
    }
  });

  document.getElementById('menu-logout-btn').addEventListener('click', async () => {
    if (cloud) {
      await cloud.logout().catch(() => {});
    } else {
      await apiJson('/api/auth/logout', { method: 'POST' }).catch(() => {});
    }
    state.authenticated = false;
    state.user = null;
    state.journals = createDefaultJournals();
    state.customFonts = [];
    state.activeIndex = 0;
    applyTypographyTokens(getActiveJournal(), state.customFonts);
    syncAuthUI();
    deck.renderStack();
    if (state.isBookOpen) spread.render();
  });

  document.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.getElementById(btn.dataset.closeModal)?.close();
    });
  });

  document.addEventListener('keydown', (e) => {
    if (state.isBookOpen || state.isGridView) return;
    if (authModal.open || fontModal.open || newJournalModal.open) return;
    if (e.target.matches('input, textarea')) return;

    if (e.key === 'ArrowRight') {
      e.preventDefault();
      deck.swipeNext();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      deck.swipePrev();
    } else if (e.key === 'Enter') {
      if (document.activeElement?.classList.contains('journal-card')) {
        e.preventDefault();
        deck.openCurrent();
      }
    }
  });
}

async function init() {
  wireEvents();

  for (const font of state.customFonts) {
    await registerCustomFont(font);
  }
  applyTypographyTokens(getActiveJournal(), state.customFonts);
  syncAuthUI();
  deck.renderStack();

  try {
    const cfg = await apiJson('/api/config');
    if (cfg.supabaseUrl && cfg.supabaseKey) {
      cloud = createCloudAdapter(cfg.supabaseUrl, cfg.supabaseKey);
      const sessionPayload = await cloud.getSessionData(state.journals);
      if (sessionPayload.authenticated) {
        if (window.location.hash.includes('access_token') || window.location.search.includes('code=')) {
          window.history.replaceState({}, document.title, window.location.pathname);
        }
        await applyServerPayload(sessionPayload);
      }
      return;
    }
  } catch {
    // Fall back to local SQLite backend if /api/config is unavailable
  }

  try {
    const me = await apiJson('/api/me');
    if (me.authenticated) {
      await applyServerPayload(me);
    }
  } catch {
    // Keep guest deck
  }
}

init();
