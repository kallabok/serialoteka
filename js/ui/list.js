// Раздел «Мой список»: записи из localStorage, фильтры по статусу и жанру, сортировка.
// Фильтры и сортировка работают вместе. Все данные уже лежат в записях, поэтому запросов к API здесь нет.
import {
  getEntries, getVisibleEntries, getGenres, countByStatus, removeEntry, getProgress,
  STATUS_LABELS, SORTS, ALL
} from '../state.js';
import { formatRating, formatAddedDate } from '../utils.js';
import {
  el, createButton, createLink, createPoster, createGenreChips, createStatusBadge, createEmptyState
} from './common.js';

// Выбранные условия запоминаются, пока открыта вкладка: при возврате в раздел они остаются
const view = { status: ALL, genre: ALL, sort: 'added' };

// Карточка одной записи списка. Название, заметка и жанры выводятся только через textContent
function createEntryCard(entry, onRemove) {
  const item = el('li', 'entry');

  // ссылка на постере дублирует ссылку в названии, поэтому из обхода клавишей Tab она убрана
  const posterLink = createLink('', `#/show/${entry.id}`, 'entry-poster');
  posterLink.tabIndex = -1;
  posterLink.setAttribute('aria-hidden', 'true');
  posterLink.append(createPoster(entry.image, entry.name, true));

  const body = el('div', 'entry-body');
  const title = el('h3', 'entry-title');
  title.append(createLink(entry.name, `#/show/${entry.id}`));

  const meta = el('div', 'entry-meta');
  meta.append(
    createStatusBadge(entry.status),
    el('span', '', `Рейтинг TVMaze: ${formatRating(entry.rating)}`),
    el('span', '', `Моя оценка: ${entry.myRating === null ? 'не поставлена' : entry.myRating}`)
  );

  const { done, total, percent } = getProgress(entry);
  const progress = el('div', 'entry-progress');
  const bar = el('progress', 'progress');
  bar.setAttribute('aria-label', `Прогресс просмотра: ${entry.name}`);
  bar.max = Math.max(total, 1);
  bar.value = done;
  progress.append(bar, el('p', 'progress-text', `Просмотрено ${done} из ${total} (${percent}%)`));

  body.append(title, meta);
  const chips = createGenreChips(entry.genres);
  if (chips) {
    body.append(chips);
  }
  body.append(progress);
  if (entry.note) {
    body.append(el('p', 'entry-note', entry.note));
  }

  const remove = createButton('Удалить', 'btn btn-small btn-danger', () => {
    if (window.confirm(`Удалить «${entry.name}» из списка? Отметки просмотренных эпизодов тоже пропадут.`)) {
      removeEntry(entry.id);
      onRemove();
    }
  });
  remove.setAttribute('aria-label', `Удалить из списка: ${entry.name}`);

  const actions = el('div', 'entry-actions');
  actions.append(createLink('Открыть', `#/show/${entry.id}`, 'btn btn-small'), remove);
  const footer = el('div', 'entry-footer');
  footer.append(el('span', 'entry-date', `Добавлен ${formatAddedDate(entry.addedAt)}`), actions);
  body.append(footer);

  item.append(posterLink, body);
  return item;
}

function createOption(value, text) {
  const option = el('option', '', text);
  option.value = value;
  return option;
}

export function createListPage() {
  const page = el('section', 'page');

  // ---------- Пустой список ----------

  function renderEmpty() {
    page.replaceChildren(
      el('h1', 'page-title', 'Мой список'),
      el('p', 'page-lead', 'Здесь будут сериалы, которые вы добавите на странице сериала.'),
      createEmptyState('В списке пока ничего нет', 'Найдите сериал через поиск и добавьте его в список.'),
      createLink('Перейти к поиску', '#/search', 'btn btn-primary')
    );
  }

  // ---------- Список с фильтрами ----------

  function renderFull() {
    const statusButtons = [];
    const filters = el('div', 'filters');
    filters.setAttribute('role', 'group');
    filters.setAttribute('aria-label', 'Фильтр по статусу');
    [[ALL, 'Все'], ...Object.entries(STATUS_LABELS)].forEach(([status, label]) => {
      const button = createButton('', 'filter', () => {
        view.status = status;
        update();
      });
      statusButtons.push({ button, status, label });
      filters.append(button);
    });

    const genreSelect = el('select');
    genreSelect.id = 'genre-filter';
    genreSelect.addEventListener('change', () => {
      view.genre = genreSelect.value;
      update();
    });

    const sortSelect = el('select');
    sortSelect.id = 'sort-select';
    Object.entries(SORTS).forEach(([key, sort]) => sortSelect.append(createOption(key, sort.label)));
    sortSelect.value = view.sort;
    sortSelect.addEventListener('change', () => {
      view.sort = sortSelect.value;
      update();
    });

    const genreLabel = el('label', '', 'Жанр');
    genreLabel.htmlFor = genreSelect.id;
    const sortLabel = el('label', '', 'Сортировка');
    sortLabel.htmlFor = sortSelect.id;
    const genreField = el('div', 'field');
    genreField.append(genreLabel, genreSelect);
    const sortField = el('div', 'field');
    sortField.append(sortLabel, sortSelect);
    const row = el('div', 'control-row');
    row.append(genreField, sortField);

    const controls = el('div', 'card list-controls');
    controls.append(filters, row);

    const summary = el('p', 'result-count');
    summary.setAttribute('aria-live', 'polite');
    const results = el('div', 'list-results');

    // список жанров собирается из записей; если выбранного жанра больше нет, выбор сбрасывается
    function renderGenreOptions() {
      const genres = getGenres();
      if (view.genre !== ALL && !genres.includes(view.genre)) {
        view.genre = ALL;
      }
      genreSelect.replaceChildren(createOption(ALL, 'Все жанры'), ...genres.map((genre) => createOption(genre, genre)));
      genreSelect.value = view.genre;
    }

    function resetFilters() {
      view.status = ALL;
      view.genre = ALL;
      genreSelect.value = ALL;
      update();
    }

    function afterRemove() {
      if (getEntries().length === 0) {
        renderEmpty();
        return;
      }
      renderGenreOptions();
      update();
    }

    // перерисовывает кнопки статусов, счётчик и список по выбранным условиям
    function update() {
      const counts = countByStatus();
      statusButtons.forEach(({ button, status, label }) => {
        const isActive = view.status === status;
        button.textContent = `${label} (${counts[status]})`;
        button.classList.toggle('active', isActive);
        button.setAttribute('aria-pressed', String(isActive));
      });

      const visible = getVisibleEntries(view);
      summary.textContent = `Показано: ${visible.length} из ${counts[ALL]}`;

      if (visible.length === 0) {
        const empty = createEmptyState('По выбранным условиям ничего нет', 'Измените статус или жанр.');
        empty.append(createButton('Сбросить фильтры', 'btn', resetFilters));
        results.replaceChildren(empty);
        return;
      }
      const list = el('ul', 'entry-list');
      visible.forEach((entry) => list.append(createEntryCard(entry, afterRemove)));
      results.replaceChildren(list);
    }

    page.replaceChildren(
      el('h1', 'page-title', 'Мой список'),
      el('p', 'page-lead', 'Сериалы, которые вы отслеживаете. Данные хранятся в вашем браузере.'),
      controls,
      summary,
      results
    );
    renderGenreOptions();
    update();
  }

  if (getEntries().length === 0) {
    renderEmpty();
  } else {
    renderFull();
  }
  return page;
}
