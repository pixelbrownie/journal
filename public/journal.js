import { renderCoverMarkup } from './covers.js';

export function createSpreadController({
  getActiveJournal,
  onPageChange,
  onAddTwoPages,
  onPaperStyleChange,
}) {
  const overlay = document.getElementById('open-book-overlay');
  const pagesGrid = document.getElementById('book-pages-grid');
  const titleEl = document.getElementById('open-book-title');
  const rangeLabel = document.getElementById('spread-range-label');
  const ruledBtn = document.getElementById('paper-ruled-btn');
  const dottedBtn = document.getElementById('paper-dotted-btn');
  const prevSpreadBtn = document.getElementById('prev-spread-btn');
  const nextSpreadBtn = document.getElementById('next-spread-btn');
  const stickyTabs = document.getElementById('sticky-tabs');
  const flipCover = document.getElementById('book-flip-cover');

  let spreadIndex = 0;

  function buildSheet(page, paperStyle) {
    const sheet = document.createElement('article');
    sheet.className = 'spread-sheet';

    const num = document.createElement('span');
    num.className = 'sheet-page-num';
    num.textContent = `p.${page.pageNumber}`;

    const head = document.createElement('header');
    head.className = 'spread-sheet-head';

    const titleInput = document.createElement('input');
    titleInput.type = 'text';
    titleInput.className = 'sheet-title-input';
    titleInput.placeholder = page.pageNumber === 1 ? 'Entry heading...' : 'Heading...';
    titleInput.value = page.title || '';
    titleInput.maxLength = 120;
    titleInput.setAttribute('aria-label', `Page ${page.pageNumber} title`);

    const dateInput = document.createElement('input');
    dateInput.type = 'text';
    dateInput.className = 'sheet-date-input';
    dateInput.placeholder = 'Date';
    dateInput.value = page.dateLabel || '';
    dateInput.maxLength = 60;
    dateInput.setAttribute('aria-label', `Page ${page.pageNumber} date`);

    head.append(titleInput, dateInput);

    const body = document.createElement('div');
    body.className = `spread-sheet-body ${paperStyle === 'dotted' ? 'paper-dotted' : 'paper-ruled'}`;

    const textarea = document.createElement('textarea');
    textarea.className = 'sheet-textarea';
    textarea.placeholder =
      page.pageNumber === 1
        ? 'Write your thoughts right here...'
        : 'Continue writing on this page...';
    textarea.value = page.content || '';
    textarea.setAttribute('aria-label', `Page ${page.pageNumber} content`);

    const emit = () => {
      onPageChange(page.pageNumber, {
        title: titleInput.value,
        dateLabel: dateInput.value,
        content: textarea.value,
      });
    };

    titleInput.addEventListener('input', emit);
    dateInput.addEventListener('input', emit);
    textarea.addEventListener('input', emit);

    body.appendChild(textarea);
    sheet.append(num, head, body);
    return sheet;
  }

  function render() {
    const journal = getActiveJournal();
    if (!journal) return;

    titleEl.textContent = journal.title;
    const isDotted = journal.paperStyle === 'dotted';
    ruledBtn.classList.toggle('is-active', !isDotted);
    dottedBtn.classList.toggle('is-active', isDotted);

    const pages = journal.pages;
    const maxSpread = Math.max(0, Math.ceil(pages.length / 2) - 1);
    if (spreadIndex > maxSpread) spreadIndex = maxSpread;

    const leftPage = pages[spreadIndex * 2];
    const rightPage = pages[spreadIndex * 2 + 1];

    pagesGrid.replaceChildren();
    if (leftPage) pagesGrid.appendChild(buildSheet(leftPage, journal.paperStyle));
    if (rightPage) pagesGrid.appendChild(buildSheet(rightPage, journal.paperStyle));

    const startNum = leftPage?.pageNumber || 1;
    const endNum = rightPage?.pageNumber || startNum;
    rangeLabel.textContent = `Pages ${startNum} to ${endNum}`;
    prevSpreadBtn.disabled = spreadIndex === 0;

    stickyTabs.querySelectorAll('.sticky-tab').forEach((tab) => {
      tab.classList.toggle('is-active', Number(tab.dataset.spread) === spreadIndex);
    });
  }

  function open(journal, indexInDeck = 0) {
    spreadIndex = 0;
    flipCover.dataset.theme = journal.themeId;
    flipCover.replaceChildren();
    const { inner } = renderCoverMarkup(journal, `NO. ${String(indexInDeck + 1).padStart(2, '0')}`);
    flipCover.appendChild(inner);

    document.body.classList.add('book-is-open');
    overlay.hidden = false;
    render();

    flipCover.classList.remove('is-animating-close', 'is-animating-open');
    void flipCover.offsetWidth;
    flipCover.classList.add('is-animating-open');
  }

  function close(onDone) {
    const journal = getActiveJournal();
    if (journal) {
      flipCover.dataset.theme = journal.themeId;
    }
    flipCover.classList.remove('is-animating-open', 'is-animating-close');
    void flipCover.offsetWidth;
    flipCover.classList.add('is-animating-close');

    setTimeout(() => {
      flipCover.classList.remove('is-animating-close');
      overlay.hidden = true;
      document.body.classList.remove('book-is-open');
      onDone?.();
    }, 440);
  }

  prevSpreadBtn.addEventListener('click', () => {
    if (spreadIndex > 0) {
      spreadIndex -= 1;
      render();
    }
  });

  nextSpreadBtn.addEventListener('click', () => {
    const journal = getActiveJournal();
    if (!journal) return;
    spreadIndex += 1;
    while (spreadIndex * 2 + 1 >= journal.pages.length) {
      onAddTwoPages();
    }
    render();
  });

  stickyTabs.addEventListener('click', (e) => {
    const tab = e.target.closest('.sticky-tab');
    if (!tab) return;
    const targetSpread = Number(tab.dataset.spread);
    const journal = getActiveJournal();
    if (!journal) return;
    while (targetSpread * 2 + 1 >= journal.pages.length) {
      onAddTwoPages();
    }
    spreadIndex = targetSpread;
    render();
  });

  ruledBtn.addEventListener('click', () => {
    onPaperStyleChange('ruled');
    render();
  });

  dottedBtn.addEventListener('click', () => {
    onPaperStyleChange('dotted');
    render();
  });

  return {
    open,
    close,
    render,
    jumpToLatest() {
      const journal = getActiveJournal();
      if (!journal) return;
      spreadIndex = Math.max(0, Math.ceil(journal.pages.length / 2) - 1);
      render();
    },
  };
}
