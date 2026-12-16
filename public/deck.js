import { renderCoverMarkup } from './covers.js';

export function createDeckController({ getJournals, getActiveIndex, setActiveIndex, onOpenJournal }) {
  const stackEl = document.getElementById('journal-stack');
  const counterEl = document.getElementById('deck-counter');
  const gridEl = document.getElementById('journal-grid');
  const gridCountEl = document.getElementById('grid-count-label');

  let isAnimating = false;

  function formatNum(n) {
    return String(n).padStart(2, '0');
  }

  function updateCounter() {
    const journals = getJournals();
    const idx = getActiveIndex();
    counterEl.textContent = `${formatNum(idx + 1)} / ${formatNum(journals.length)}`;
  }

  function renderGrid() {
    const journals = getJournals();
    gridEl.replaceChildren();
    gridCountEl.textContent = `${journals.length} journals`;

    journals.forEach((journal, idx) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'grid-cover-card';
      card.dataset.theme = journal.themeId;
      card.setAttribute('aria-label', `Open ${journal.title}`);

      const { inner, stickers } = renderCoverMarkup(journal, `NO. ${formatNum(idx + 1)}`);
      card.appendChild(inner);
      stickers.forEach((s) => {
        s.tabIndex = -1;
        card.appendChild(s);
      });

      card.addEventListener('click', () => {
        setActiveIndex(idx);
        onOpenJournal(journal, null);
      });
      gridEl.appendChild(card);
    });
  }

  function attachTopCardPhysics(card, journal) {
    const nextStamp = document.createElement('div');
    nextStamp.className = 'swipe-stamp stamp-next';
    nextStamp.textContent = 'NEXT';

    const skipStamp = document.createElement('div');
    skipStamp.className = 'swipe-stamp stamp-skip';
    skipStamp.textContent = 'SKIP';

    card.append(nextStamp, skipStamp);

    let startX = 0;
    let startY = 0;
    let dx = 0;
    let dy = 0;
    let startTime = 0;
    let dragging = false;

    const onPointerDown = (e) => {
      if (isAnimating || e.button > 0) return;
      if (e.target.closest('.cover-sticker')) return;
      dragging = true;
      startX = e.clientX;
      startY = e.clientY;
      dx = 0;
      dy = 0;
      startTime = performance.now();
      card.classList.add('is-dragging');
      card.setPointerCapture(e.pointerId);
    };

    const onPointerMove = (e) => {
      if (!dragging) return;
      dx = e.clientX - startX;
      dy = e.clientY - startY;
      const rot = dx * 0.05;
      card.style.transform = `translate3d(${dx}px, ${dy * 0.22}px, 0) rotate(${rot}deg)`;

      const progress = Math.min(1, Math.max(0, (Math.abs(dx) - 36) / 76));
      if (dx > 0) {
        nextStamp.style.opacity = String(progress);
        skipStamp.style.opacity = '0';
      } else {
        skipStamp.style.opacity = String(progress);
        nextStamp.style.opacity = '0';
      }
    };

    const finishDrag = (e) => {
      if (!dragging) return;
      dragging = false;
      card.classList.remove('is-dragging');
      try {
        card.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore if not captured
      }

      const elapsed = Math.max(1, performance.now() - startTime);
      const velocity = Math.abs(dx) / elapsed;
      const passedThreshold = Math.abs(dx) > 110 || (velocity > 0.55 && Math.abs(dx) > 36);

      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) {
        nextStamp.style.opacity = '0';
        skipStamp.style.opacity = '0';
        card.style.transform = '';
        triggerOpenAnimation(card, journal);
        return;
      }

      if (passedThreshold) {
        const dir = dx >= 0 ? 1 : -1;
        flingAndAdvance(card, dir);
      } else {
        nextStamp.style.opacity = '0';
        skipStamp.style.opacity = '0';
        card.style.transform = '';
      }
    };

    card.addEventListener('pointerdown', onPointerDown);
    card.addEventListener('pointermove', onPointerMove);
    card.addEventListener('pointerup', finishDrag);
    card.addEventListener('pointercancel', finishDrag);
  }

  function flingAndAdvance(card, dir = 1) {
    if (isAnimating) return;
    isAnimating = true;
    const journals = getJournals();
    const len = journals.length;
    if (len === 0) {
      isAnimating = false;
      return;
    }

    card.classList.add('is-flinging');
    card.style.transform = `translate3d(${dir * 640}px, 34px, 0) rotate(${dir * 26}deg)`;
    card.style.opacity = '0';

    const nextIdx = dir >= 0 ? (getActiveIndex() + 1) % len : (getActiveIndex() - 1 + len) % len;
    setActiveIndex(nextIdx);

    const underneath = stackEl.querySelector('.journal-card[data-depth="1"]');
    if (underneath) {
      underneath.dataset.depth = '0';
      underneath.classList.add('is-top');
    }

    setTimeout(() => {
      isAnimating = false;
      renderStack();
    }, 280);
  }

  function triggerOpenAnimation(card, journal) {
    if (isAnimating) return;
    isAnimating = true;
    card.classList.add('is-opening-3d');
    setTimeout(() => {
      isAnimating = false;
      onOpenJournal(journal, card);
    }, 340);
  }

  function renderStack() {
    const journals = getJournals();
    const activeIndex = getActiveIndex();
    const len = journals.length;
    stackEl.replaceChildren();
    if (!len) return;

    const visibleDepths = Math.min(len, 4);
    for (let d = visibleDepths - 1; d >= 0; d -= 1) {
      const journalIdx = (activeIndex + d) % len;
      const journal = journals[journalIdx];
      const card = document.createElement('article');
      card.className = `journal-card${d === 0 ? ' is-top' : ''}`;
      card.dataset.theme = journal.themeId;
      card.dataset.depth = String(d);
      if (d === 0) {
        card.tabIndex = 0;
        card.setAttribute('aria-label', `${journal.title}. Click to open or swipe left and right.`);
      }

      const { inner, stickers } = renderCoverMarkup(journal, `NO. ${formatNum(journalIdx + 1)}`);
      card.appendChild(inner);
      stickers.forEach((s) => card.appendChild(s));

      if (d === 0) {
        attachTopCardPhysics(card, journal);
      }

      stackEl.appendChild(card);
    }

    updateCounter();
    renderGrid();
  }

  function swipeNext() {
    const topCard = stackEl.querySelector('.journal-card[data-depth="0"]');
    if (!topCard) return;
    const stamp = topCard.querySelector('.stamp-next');
    if (stamp) stamp.style.opacity = '1';
    flingAndAdvance(topCard, 1);
  }

  function swipePrev() {
    const topCard = stackEl.querySelector('.journal-card[data-depth="0"]');
    if (!topCard) return;
    const stamp = topCard.querySelector('.stamp-skip');
    if (stamp) stamp.style.opacity = '1';
    flingAndAdvance(topCard, -1);
  }

  function openCurrent() {
    const journals = getJournals();
    const journal = journals[getActiveIndex()];
    const topCard = stackEl.querySelector('.journal-card[data-depth="0"]');
    if (journal && topCard) {
      triggerOpenAnimation(topCard, journal);
    }
  }

  return {
    renderStack,
    renderGrid,
    swipeNext,
    swipePrev,
    openCurrent,
  };
}
