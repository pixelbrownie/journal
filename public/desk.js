const DESK_PROMPTS = [
  'Quiet mornings belong on paper before the day asks for anything.',
  'Little notes tucked along the desk wait patiently for your next thought.',
  'Keep scrolling — the desk stretches on for every unfinished list and daydream.',
  'A favorite pen, a fresh sheet of cyan lines, and room to write slowly.',
  'Save small moments here: tea flavors, half-remembered songs, sudden ideas.',
  'Every ruled page starts blank so you can decide what lives on it.',
];

const WASHI_CYCLE = ['peach', 'sage', 'sky', 'butter'];

export function initDeskCalculator() {
  const display = document.getElementById('calc-display');
  const keys = document.getElementById('calc-keys');
  if (!display || !keys) return;

  let expr = '';
  const update = (text) => {
    display.textContent = text || '0';
  };

  keys.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-val]');
    if (!btn) return;
    const val = btn.dataset.val;

    if (val === 'AC') {
      expr = '';
      update('0');
      return;
    }
    if (val === 'DEL') {
      expr = expr.slice(0, -1);
      update(expr || '0');
      return;
    }
    if (val === '%') {
      const n = Number(expr);
      if (Number.isFinite(n)) {
        expr = String(Number((n / 100).toFixed(6)));
        update(expr);
      }
      return;
    }
    if (val === '=') {
      if (!expr) return;
      try {
        if (!/^[0-9+\-*/.() ]+$/.test(expr)) return;
        const result = Function(`"use strict"; return (${expr})`)();
        if (Number.isFinite(result)) {
          expr = String(Number(result.toFixed(6)));
          update(expr);
        }
      } catch {
        expr = '';
        update('Err');
      }
      return;
    }

    if (expr.length < 14) {
      expr += val;
      update(expr);
    }
  });
}

export function initInfiniteDesk({ getPages, onOpenPage }) {
  const stream = document.getElementById('infinite-desk-stream');
  const sentinel = document.getElementById('desk-scroll-sentinel');
  const floating = document.getElementById('floating-desk-controls');
  const hero = document.querySelector('.desk-hero');
  if (!stream || !sentinel) return;

  let chunkIndex = 0;

  function createVignette(idx) {
    const row = document.createElement('div');
    row.className = 'desk-vignette';

    const pages = getPages().filter((p) => p.content.trim() || p.title.trim());
    const matchedPage = pages.length > 0 ? pages[idx % pages.length] : null;

    const card = document.createElement('article');
    const styleKind = idx % 3 === 0 ? 'vignette-sticky' : idx % 3 === 1 ? 'vignette-grid' : '';
    const spanClass =
      idx % 3 === 0
        ? 'vignette-span-left'
        : idx % 3 === 1
          ? 'vignette-span-right'
          : 'vignette-span-center';

    card.className = `vignette-card ${styleKind} ${spanClass}`.trim();

    if (idx % 3 !== 0) {
      const washi = document.createElement('span');
      washi.className = 'vignette-washi';
      washi.dataset.washi = WASHI_CYCLE[idx % WASHI_CYCLE.length];
      card.appendChild(washi);
    }

    const bodyText = document.createElement('p');
    bodyText.className = 'vignette-hand';

    const meta = document.createElement('p');
    meta.className = 'vignette-meta';

    if (matchedPage) {
      const snippet = matchedPage.content.trim().slice(0, 140);
      bodyText.textContent = snippet
        ? `${snippet}${matchedPage.content.trim().length > 140 ? '…' : ''}`
        : matchedPage.title;
      meta.textContent = `From Page ${matchedPage.pageNumber}${matchedPage.dateLabel ? ` · ${matchedPage.dateLabel}` : ''}`;

      const openBtn = document.createElement('button');
      openBtn.type = 'button';
      openBtn.className = 'btn btn-soft btn-sm vignette-action';
      openBtn.textContent = `Open Page ${matchedPage.pageNumber}`;
      openBtn.addEventListener('click', () => onOpenPage(matchedPage.pageNumber));
      card.append(bodyText, meta, openBtn);
    } else {
      bodyText.textContent = DESK_PROMPTS[idx % DESK_PROMPTS.length];
      meta.textContent = `Desk note ${idx + 1}`;
      const openBtn = document.createElement('button');
      openBtn.type = 'button';
      openBtn.className = 'btn btn-soft btn-sm vignette-action';
      openBtn.textContent = 'Write on Page 1';
      openBtn.addEventListener('click', () => onOpenPage(1));
      card.append(bodyText, meta, openBtn);
    }

    row.appendChild(card);

    if (idx % 3 !== 2) {
      const propWrap = document.createElement('div');
      propWrap.className = `vignette-prop ${idx % 3 === 0 ? 'vignette-span-right' : 'vignette-span-left'}`;
      propWrap.setAttribute('aria-hidden', 'true');

      if (idx % 2 === 0) {
        const coaster = document.createElement('div');
        coaster.className = 'desk-coaster';
        coaster.textContent = 'tea & quiet ink';
        propWrap.appendChild(coaster);
      } else {
        const bookmark = document.createElement('div');
        bookmark.className = 'desk-bookmark';
        bookmark.textContent = `page ${idx + 1}`;
        propWrap.appendChild(bookmark);
      }

      if (idx % 3 === 1) {
        row.prepend(propWrap);
      } else {
        row.appendChild(propWrap);
      }
    }

    return row;
  }

  function appendDeskBatch(count = 4) {
    const frag = document.createDocumentFragment();
    for (let i = 0; i < count; i += 1) {
      frag.appendChild(createVignette(chunkIndex));
      chunkIndex += 1;
    }
    stream.appendChild(frag);
  }

  appendDeskBatch(5);

  const observer = new IntersectionObserver(
    (entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        appendDeskBatch(4);
      }
    },
    { rootMargin: '600px 0px' }
  );
  observer.observe(sentinel);

  if (hero && floating) {
    const heroObs = new IntersectionObserver(
      (entries) => {
        const heroVisible = entries[0]?.isIntersecting ?? true;
        floating.hidden = heroVisible;
      },
      { threshold: 0.15 }
    );
    heroObs.observe(hero);
  }

  return {
    refreshExistingSnippets() {
      const currentCount = Math.max(chunkIndex, 5);
      chunkIndex = 0;
      stream.replaceChildren();
      appendDeskBatch(currentCount);
    },
  };
}
