export const BUILTIN_FONTS = [
  { id: 'Caveat', name: 'Caveat', sample: 'Soft everyday pen' },
  { id: 'Patrick Hand', name: 'Patrick Hand', sample: 'Neat journal print' },
  { id: 'Indie Flower', name: 'Indie Flower', sample: 'Airy rounded notes' },
  { id: 'Kalam', name: 'Kalam', sample: 'Expressive ballpoint' },
  { id: 'Homemade Apple', name: 'Homemade Apple', sample: 'Organic cursive ink' },
];

const SIZE_MAP = {
  sm: '1.3rem',
  md: '1.55rem',
  lg: '1.85rem',
};

const registeredFontFamilies = new Set();

export async function registerCustomFont(font) {
  if (!font || !font.familyName || registeredFontFamilies.has(font.familyName)) return;
  try {
    const source = font.url ? `url(${font.url})` : font.dataUrl ? `url(${font.dataUrl})` : null;
    if (!source) return;
    const face = new FontFace(font.familyName, source);
    await face.load();
    document.fonts.add(face);
    registeredFontFamilies.add(font.familyName);
  } catch (err) {
    console.error('Could not load custom font:', font.displayName, err);
  }
}

export function applyTypographyTokens(journal, customFonts = []) {
  const root = document.documentElement;
  const activeFont = journal?.activeFont || 'Caveat';
  const isCustom = customFonts.some((f) => f.familyName === activeFont);
  const fallback = isCustom ? 'cursive' : '"Caveat", cursive';
  root.style.setProperty('--font-hand', `"${activeFont}", ${fallback}`);
  root.style.setProperty('--ink-hand', journal?.inkColor || '#141414');
  root.style.setProperty('--font-hand-size', SIZE_MAP[journal?.fontSize] || SIZE_MAP.md);
}

export function renderFontStudio({
  journal,
  customFonts,
  onSelectFont,
  onSelectInk,
  onSelectSize,
  onUploadFont,
  onDeleteFont,
}) {
  const builtinGrid = document.getElementById('builtin-font-grid');
  const customGrid = document.getElementById('custom-font-grid');
  const activeFont = journal?.activeFont || 'Caveat';

  builtinGrid.replaceChildren();
  for (const font of BUILTIN_FONTS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `font-option${activeFont === font.id ? ' is-active' : ''}`;
    btn.innerHTML = `
      <span class="font-option-sample" style="font-family: '${font.id}', cursive;">Dear zine</span>
      <span class="font-option-name">${font.name} · ${font.sample}</span>
    `;
    btn.addEventListener('click', () => onSelectFont(font.id));
    builtinGrid.appendChild(btn);
  }

  customGrid.replaceChildren();
  if (customFonts.length === 0) {
    const note = document.createElement('p');
    note.className = 'mono-note';
    note.textContent = 'No custom fonts uploaded yet.';
    customGrid.appendChild(note);
  } else {
    for (const font of customFonts) {
      const card = document.createElement('div');
      card.className = `font-option${activeFont === font.familyName ? ' is-active' : ''}`;
      card.tabIndex = 0;
      card.setAttribute('role', 'button');

      const sample = document.createElement('span');
      sample.className = 'font-option-sample';
      sample.style.fontFamily = `"${font.familyName}", cursive`;
      sample.textContent = 'Dear zine';

      const name = document.createElement('span');
      name.className = 'font-option-name';
      name.textContent = font.displayName;

      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'font-delete-btn';
      del.setAttribute('aria-label', `Delete ${font.displayName}`);
      del.textContent = '×';
      del.addEventListener('click', (e) => {
        e.stopPropagation();
        onDeleteFont(font);
      });

      card.addEventListener('click', () => onSelectFont(font.familyName));
      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelectFont(font.familyName);
        }
      });

      card.append(sample, name, del);
      customGrid.appendChild(card);
    }
  }

  document.querySelectorAll('#ink-swatches .ink-swatch').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.color === (journal?.inkColor || '#141414'));
    btn.onclick = () => onSelectInk(btn.dataset.color);
  });

  document.querySelectorAll('#font-size-group [data-size]').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.size === (journal?.fontSize || 'md'));
    btn.onclick = () => onSelectSize(btn.dataset.size);
  });

  const fileInput = document.getElementById('custom-font-file');
  const nameInput = document.getElementById('custom-font-name');
  fileInput.onchange = async () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    const baseName = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ');
    const displayName = nameInput.value.trim() || baseName || 'My Font';
    await onUploadFont(file, displayName);
    fileInput.value = '';
    nameInput.value = '';
  };
}
