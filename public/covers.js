function getCoverArtSvg(motif) {
  if (motif === 'morning') {
    return `
      <svg class="cover-art-svg" viewBox="0 0 360 480" fill="none" preserveAspectRatio="xMidYMid slice">
        <!-- Abstract wavy checkerboard -->
        <path d="M0 348 Q90 326 180 352 T360 344 L360 480 L0 480 Z" fill="#ffe900" stroke="#141414" stroke-width="3"/>
        <path d="M0 396 Q90 374 180 400 T360 392 L360 434 Q270 444 180 430 T0 434 Z" fill="#575ff7" stroke="#141414" stroke-width="3"/>
        <path d="M60 348 V480 M120 338 V480 M180 352 V480 M240 348 V480 M300 344 V480" stroke="#141414" stroke-width="2.5"/>
        <!-- Melting Smiley Face -->
        <g transform="translate(196 286) scale(0.84)">
          <path d="M0 -62 C38 -62 66 -34 66 2 C66 26 52 44 48 64 C44 82 28 84 22 62 C16 44 6 58 -2 72 C-10 86 -26 78 -24 54 C-22 34 -42 46 -50 28 C-60 6 -44 -62 0 -62 Z" fill="#ffe900" stroke="#141414" stroke-width="3.5"/>
          <ellipse cx="-20" cy="-16" rx="7" ry="12" fill="#141414"/>
          <ellipse cx="20" cy="-16" rx="7" ry="12" fill="#141414"/>
          <path d="M-28 10 Q0 36 28 10" stroke="#141414" stroke-width="4" stroke-linecap="round"/>
          <circle cx="-48" cy="48" r="8" fill="#aef578" stroke="#141414" stroke-width="2.5"/>
          <circle cx="48" cy="-42" r="10" fill="#ff8326" stroke="#141414" stroke-width="2.5"/>
        </g>
      </svg>
    `;
  }

  if (motif === 'midnight') {
    return `
      <svg class="cover-art-svg" viewBox="0 0 360 480" fill="none" preserveAspectRatio="xMidYMid slice">
        <!-- Bold geometric stars & crescent moon placed in lower cover zone -->
        <g transform="translate(268 232) scale(0.76)">
          <path d="M-12 -52 A56 56 0 1 0 38 36 A42 42 0 1 1 -12 -52 Z" fill="#ffe900" stroke="#141414" stroke-width="3.5"/>
        </g>
        <polygon points="84,218 93,242 118,242 98,257 105,281 84,266 63,281 70,257 50,242 75,242" fill="#aef578" stroke="#141414" stroke-width="3"/>
        <polygon points="282,340 288,356 306,356 292,366 297,382 282,372 267,382 272,366 258,356 276,356" fill="#f51876" stroke="#141414" stroke-width="2.5"/>
        <!-- Squiggly eye doodles -->
        <g transform="translate(158 346) scale(0.9)">
          <path d="M-92 0 Q-46 -42 0 0 Q-46 42 -92 0 Z" fill="#aef578" stroke="#141414" stroke-width="3.5"/>
          <circle cx="-46" cy="0" r="14" fill="#575ff7" stroke="#141414" stroke-width="3"/>
          <circle cx="-46" cy="0" r="6" fill="#141414"/>
          <path d="M12 18 Q58 -24 104 18 Q58 60 12 18 Z" fill="#ffe900" stroke="#141414" stroke-width="3.5"/>
          <circle cx="58" cy="18" r="14" fill="#f51876" stroke="#141414" stroke-width="3"/>
          <circle cx="58" cy="18" r="6" fill="#141414"/>
          <path d="M-95 64 C-50 38 -15 88 26 58 C62 32 95 82 128 52" stroke="#aef578" stroke-width="4" stroke-linecap="round"/>
        </g>
      </svg>
    `;
  }

  if (motif === 'travel') {
    return `
      <svg class="cover-art-svg" viewBox="0 0 360 480" fill="none" preserveAspectRatio="xMidYMid slice">
        <!-- Vintage postage stamp frame safely below title -->
        <rect x="26" y="206" width="308" height="236" rx="6" fill="#ffe900" stroke="#141414" stroke-width="3" stroke-dasharray="10 8"/>
        <!-- Jagged mountain line art in #575ff7 -->
        <path d="M36 422 L95 312 L145 362 L212 276 L278 352 L324 314 L324 432 L36 432 Z" fill="#575ff7" stroke="#141414" stroke-width="3.5" stroke-linejoin="round"/>
        <path d="M95 312 L120 348 L98 356 L72 344 Z" fill="#fffdf7" stroke="#141414" stroke-width="2.5"/>
        <path d="M212 276 L240 318 L210 326 L186 312 Z" fill="#fffdf7" stroke="#141414" stroke-width="2.5"/>
        <!-- Compass Rose -->
        <g transform="translate(268 256) scale(0.86)">
          <circle cx="0" cy="0" r="36" fill="#aef578" stroke="#141414" stroke-width="3"/>
          <polygon points="0,-32 8,-8 32,0 8,8 0,32 -8,8 -32,0 -8,-8" fill="#f51876" stroke="#141414" stroke-width="2.5"/>
          <circle cx="0" cy="0" r="6" fill="#ffe900" stroke="#141414" stroke-width="2"/>
        </g>
      </svg>
    `;
  }

  // Default: Creative Sparks & Sketches (Bauhaus + starbursts + halftone dots)
  return `
    <svg class="cover-art-svg" viewBox="0 0 360 480" fill="none" preserveAspectRatio="xMidYMid slice">
      <!-- Halftone dots pattern -->
      <circle cx="275" cy="215" r="5" fill="#141414"/><circle cx="295" cy="215" r="5" fill="#141414"/><circle cx="315" cy="215" r="5" fill="#141414"/>
      <circle cx="275" cy="235" r="5" fill="#141414"/><circle cx="295" cy="235" r="5" fill="#141414"/><circle cx="315" cy="235" r="5" fill="#141414"/>
      <circle cx="275" cy="255" r="5" fill="#141414"/><circle cx="295" cy="255" r="5" fill="#141414"/><circle cx="315" cy="255" r="5" fill="#141414"/>
      <!-- Overlapping Bauhaus shapes in #f51876 and #ff8326 -->
      <circle cx="118" cy="314" r="66" fill="#f51876" stroke="#141414" stroke-width="3.5"/>
      <rect x="150" y="276" width="116" height="116" fill="#ff8326" stroke="#141414" stroke-width="3.5" transform="rotate(14 208 334)"/>
      <polygon points="84,422 194,274 292,422" fill="#575ff7" stroke="#141414" stroke-width="3.5"/>
      <!-- Starburst -->
      <polygon points="268,266 277,290 302,290 282,304 289,328 268,314 247,328 254,304 234,290 259,290" fill="#aef578" stroke="#141414" stroke-width="3"/>
    </svg>
  `;
}

function getStickerColor(label) {
  const upper = String(label || '').toUpperCase();
  if (upper.includes('PRIVATE')) return { bg: '#575ff7', fg: '#aef578' };
  if (upper.includes('2026')) return { bg: '#ffe900', fg: '#575ff7' };
  if (upper.includes('VOL')) return { bg: '#aef578', fg: '#f51876' };
  if (upper.includes('FIELD')) return { bg: '#575ff7', fg: '#ffe900' };
  return { bg: '#f51876', fg: '#ffe900' };
}

function createStickerButton(label, idx) {
  const { bg, fg } = getStickerColor(label);
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = `cover-sticker cover-sticker-${idx}`;
  btn.setAttribute('aria-label', `Die-cut sticker ${label}`);
  btn.innerHTML = `
    <svg width="86" height="44" viewBox="0 0 86 44" fill="none">
      <rect x="3" y="3" width="80" height="38" rx="19" fill="#ffffff" stroke="#ffffff" stroke-width="4"/>
      <rect x="5" y="5" width="76" height="34" rx="17" fill="${bg}" stroke="#141414" stroke-width="2.5"/>
      <text x="43" y="26" text-anchor="middle" fill="${fg}" font-family="JetBrains Mono, monospace" font-weight="700" font-size="12">${label}</text>
    </svg>
  `;
  btn.addEventListener('pointerdown', (e) => e.stopPropagation());
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    btn.classList.toggle('is-popped');
  });
  return btn;
}

export function renderCoverMarkup(journal, indexLabel) {
  const inner = document.createElement('div');
  inner.className = 'cover-inner';

  const spine = document.createElement('div');
  spine.className = 'cover-spine';
  spine.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < 4; i += 1) {
    const rib = document.createElement('span');
    rib.className = 'spine-rib';
    spine.appendChild(rib);
  }

  const artLayer = document.createElement('div');
  artLayer.className = 'cover-art-layer';
  artLayer.innerHTML = getCoverArtSvg(journal.motif);

  const typo = document.createElement('div');
  typo.className = 'cover-typography';

  const issue = document.createElement('span');
  issue.className = 'cover-issue';
  issue.textContent = indexLabel;

  const title = document.createElement('h2');
  title.className = 'cover-title';
  title.textContent = journal.title;

  const subtitle = document.createElement('p');
  subtitle.className = 'cover-subtitle';
  subtitle.textContent = journal.subtitle || 'Handwritten zine';

  typo.append(issue, title, subtitle);

  const bottomBar = document.createElement('div');
  bottomBar.className = 'cover-bottom-bar';

  const pageCount = document.createElement('span');
  pageCount.className = 'cover-page-count';
  const filledCount = (journal.pages || []).filter((p) => p.content?.trim() || p.title?.trim()).length;
  pageCount.textContent = filledCount
    ? `${filledCount} written · ${(journal.pages || []).length} pp`
    : `${(journal.pages || []).length} ${journal.paperStyle || 'ruled'} pp`;

  bottomBar.appendChild(pageCount);
  inner.append(spine, artLayer, typo, bottomBar);

  const stickers = (journal.stickers || []).slice(0, 2).map((lbl, idx) => createStickerButton(lbl, idx));
  return { inner, stickers };
}

export function getThemeArtSvg(motif) {
  return getCoverArtSvg(motif);
}
