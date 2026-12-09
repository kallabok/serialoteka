// Раздел «Поиск»: ввод с задержкой, состояния загрузки, пустого результата и ошибки, карточки найденных сериалов.
import { searchShows, cancelSearch } from '../api.js';
import { debounce, getYear, formatRating, pluralize } from '../utils.js';
import {
  el, createLink, createPoster, createGenreChips, createListBadge,
  createLoadingState, createEmptyState, createErrorState
} from './common.js';

const SEARCH_DELAY = 450;   // пауза после последнего символа перед запросом, мс
const MIN_QUERY_LENGTH = 2; // более короткие запросы не отправляются
const MIN_QUERY_TEXT = `${MIN_QUERY_LENGTH} ${pluralize(MIN_QUERY_LENGTH, ['символ', 'символа', 'символов'])}`;

let lastText = ''; // текст поля сохраняется, чтобы при возврате к поиску результаты были на месте

// Карточка найденного сериала: вся целиком ссылка на страницу сериала
function createShowCard(show) {
  const link = createLink('', `#/show/${show.id}`, 'show-card-link');

  const body = el('div', 'show-card-body');
  body.append(el('h3', 'show-card-title', show.name));

  const year = getYear(show.premiered);
  const rating = show.rating === null ? '' : `рейтинг ${formatRating(show.rating)}`;
  const meta = [year, rating].filter(Boolean).join(' · ');
  if (meta) {
    body.append(el('p', 'show-card-meta', meta));
  }

  const chips = createGenreChips(show.genres.slice(0, 3));
  if (chips) {
    body.append(chips);
  }
  const listBadge = createListBadge(show.id);
  if (listBadge) {
    body.append(listBadge);
  }

  link.append(createPoster(show.image, show.name, true), body);
  const item = el('li', 'show-card');
  item.append(link);
  return item;
}

export function createSearchPage() {
  const page = el('section', 'page');

  const form = el('form', 'search-form');
  form.noValidate = true;
  const label = el('label', '', 'Название сериала');
  label.htmlFor = 'search-input';
  const input = el('input');
  input.type = 'search';
  input.id = 'search-input';
  input.autocomplete = 'off';
  input.placeholder = 'Например, Breaking Bad';
  input.value = lastText;
  const submit = el('button', 'btn btn-primary', 'Найти');
  submit.type = 'submit';
  const row = el('div', 'search-row');
  row.append(input, submit);
  form.append(label, row, el('p', 'hint', `Минимум ${MIN_QUERY_TEXT}. Поиск запускается сам, когда вы закончили вводить.`));

  const results = el('div', 'search-results');
  results.setAttribute('aria-live', 'polite');

  page.append(el('h1', 'page-title', 'Поиск сериалов'), el('p', 'page-lead', 'База сериалов TVMaze: найдите сериал и откройте его карточку.'), form, results);

  // ---------- Состояния результатов ----------

  function showStartHint() {
    results.replaceChildren(createEmptyState(
      'Начните с названия',
      'Например, «Breaking Bad», «Friends» или «Sherlock». Результаты появятся после небольшой паузы в наборе.'
    ));
  }

  function showShortHint() {
    results.replaceChildren(createEmptyState(
      'Слишком короткий запрос',
      `Введите хотя бы ${MIN_QUERY_TEXT}, чтобы начать поиск.`
    ));
  }

  // подсветка поля при слишком коротком запросе после нажатия «Найти»
  function setInvalid(isInvalid) {
    input.classList.toggle('invalid', isInvalid);
    if (isInvalid) {
      input.setAttribute('aria-invalid', 'true');
    } else {
      input.removeAttribute('aria-invalid');
    }
  }

  function renderResults(query, shows) {
    if (shows.length === 0) {
      results.replaceChildren(createEmptyState(
        'Ничего не найдено',
        `По запросу «${query}» сериалов нет. Проверьте написание или попробуйте другое название.`
      ));
      return;
    }
    const count = el('p', 'result-count', `Найдено: ${shows.length} ${pluralize(shows.length, ['сериал', 'сериала', 'сериалов'])}`);
    const grid = el('ul', 'show-grid');
    shows.forEach((show) => grid.append(createShowCard(show)));
    results.replaceChildren(count, grid);
  }

  // ---------- Поиск ----------

  async function search(text) {
    const query = text.trim();
    if (query.length < MIN_QUERY_LENGTH) {
      showShortHint();
      return;
    }

    results.replaceChildren(createLoadingState('Ищем сериалы...'));
    try {
      const shows = await searchShows(query);
      // пока шёл запрос, пользователь мог уйти с раздела или изменить текст
      if (!page.isConnected || input.value.trim() !== query) {
        return;
      }
      renderResults(query, shows);
    } catch (error) {
      // AbortError: запрос заменён новым, это не ошибка. Ошибку запроса по уже изменённому тексту тоже не показываем
      if (error.name === 'AbortError' || !page.isConnected || input.value.trim() !== query) {
        return;
      }
      results.replaceChildren(createErrorState(error.message, () => search(query)));
    }
  }

  // отложенный вызов мог сработать уже после ухода со страницы: тогда запрос не нужен
  const searchWithDelay = debounce(() => {
    if (page.isConnected) {
      search(input.value);
    }
  }, SEARCH_DELAY);

  // при каждом вводе запрос откладывается; слишком короткий текст ничего не запускает и отменяет идущий поиск
  input.addEventListener('input', () => {
    lastText = input.value;
    setInvalid(false);

    if (input.value.trim().length < MIN_QUERY_LENGTH) {
      searchWithDelay.cancel();
      cancelSearch();
      if (input.value.trim() === '') {
        showStartHint();
      } else {
        showShortHint();
      }
      return;
    }
    searchWithDelay();
  });

  // Enter и кнопка «Найти» запускают поиск сразу, не дожидаясь паузы
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    searchWithDelay.cancel();
    const tooShort = input.value.trim().length < MIN_QUERY_LENGTH;
    setInvalid(tooShort);
    if (tooShort) {
      input.focus();
    }
    search(input.value);
  });

  if (input.value.trim().length >= MIN_QUERY_LENGTH) {
    search(input.value);
  } else {
    showStartHint();
  }
  return page;
}
