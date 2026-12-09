// Раздел «Карточка сериала»: описание, форма «Мой список» и эпизоды по сезонам с отметками просмотра.
// Данные сериала и эпизодов приходят одним запросом, дальше всё перерисовывается без обращений к API.
import { getShow } from '../api.js';
import {
  getEntry, addEntry, updateEntry, removeEntry, syncEntry, setEpisodeWatched, setEpisodesWatched,
  getProgress, validateEntryForm, STATUS_LABELS, RATING_MIN, RATING_MAX, NOTE_MAX
} from '../state.js';
import { htmlToText, formatRating, formatAirdate, pluralize } from '../utils.js';
import {
  el, createButton, createLink, createExternalLink, createPoster, createGenreChips,
  createLoadingState, createEmptyState, createErrorState
} from './common.js';

// Статусы сериала в TVMaze по-русски. Неизвестное значение показывается как есть
const SHOW_STATUS_LABELS = {
  'Running': 'Выходит',
  'Ended': 'Завершён',
  'To Be Determined': 'Судьба не решена',
  'In Development': 'В разработке'
};

const EPISODE_FORMS = ['эпизод', 'эпизода', 'эпизодов'];
const SEASON_FORMS = ['сезон', 'сезона', 'сезонов'];

// ---------- Описание сериала ----------

// Пара «название - значение» в списке фактов
function addFact(list, term, value) {
  if (value) {
    list.append(el('dt', '', term), el('dd', '', value));
  }
}

function createHead(show) {
  const head = el('div', 'card show-head');

  const poster = el('div', 'show-poster');
  poster.append(createPoster(show.image, show.name));

  const title = el('h1', 'page-title show-title', show.name);

  const details = el('div', 'show-details');
  const facts = el('dl', 'facts');
  addFact(facts, 'Статус', SHOW_STATUS_LABELS[show.status] || show.status);
  addFact(facts, 'Премьера', formatAirdate(show.premiered));
  addFact(facts, 'Рейтинг TVMaze', formatRating(show.rating));
  addFact(facts, 'Канал', show.channel);
  details.append(facts);

  const chips = createGenreChips(show.genres);
  if (chips) {
    details.append(chips);
  }

  // обязательная ссылка на источник данных: страница сериала на tvmaze.com
  const links = el('p', 'show-links');
  const tvmaze = createExternalLink('Страница сериала на TVMaze', show.url);
  const official = createExternalLink('Официальный сайт', show.officialSite);
  [tvmaze, official].filter(Boolean).forEach((link) => links.append(link));
  if (links.childElementCount > 0) {
    details.append(links);
  }

  // описание приходит с HTML-тегами, в страницу попадает только очищенный текст
  const summary = el('p', 'show-summary', htmlToText(show.summaryHtml) || 'Описания у этого сериала нет.');

  head.append(poster, title, details, summary);
  return head;
}

// ---------- Форма «Мой список» ----------

// Поле формы: подпись, элемент ввода и место под текст ошибки
function createField(id, labelText, hintText, control) {
  const field = el('div', 'field');
  const label = el('label', '', labelText);
  label.htmlFor = id;
  if (hintText) {
    label.append(' ', el('span', 'label-hint', hintText));
  }
  control.id = id;
  const error = el('p', 'error');
  error.id = `${id}-error`;
  control.setAttribute('aria-describedby', error.id);
  field.append(label, control, error);
  return { field, control, error };
}

function showFieldError(field, message) {
  field.error.textContent = message;
  field.control.classList.add('invalid');
  field.control.setAttribute('aria-invalid', 'true');
}

function clearFieldError(field) {
  field.error.textContent = '';
  field.control.classList.remove('invalid');
  field.control.removeAttribute('aria-invalid');
}

// Форма добавления сериала в список или изменения записи. context: { show, episodes, renderPanel, renderEpisodes }
function createEntryForm(context, message) {
  const { show, episodes, renderPanel, renderEpisodes } = context;
  const entry = getEntry(show.id);

  const form = el('form', 'entry-form');
  form.noValidate = true;

  const statusSelect = el('select');
  Object.entries(STATUS_LABELS).forEach(([value, text]) => {
    const option = el('option', '', text);
    option.value = value;
    statusSelect.append(option);
  });
  statusSelect.value = entry ? entry.status : 'want';

  const ratingInput = el('input');
  ratingInput.type = 'text';
  ratingInput.inputMode = 'numeric';
  ratingInput.autocomplete = 'off';
  ratingInput.value = entry && entry.myRating !== null ? String(entry.myRating) : '';

  const noteInput = el('textarea');
  noteInput.rows = 3;
  noteInput.value = entry ? entry.note : '';

  const fields = {
    status: createField('entry-status', 'Статус', '', statusSelect),
    myRating: createField('entry-rating', 'Моя оценка', `от ${RATING_MIN} до ${RATING_MAX}, можно не ставить`, ratingInput),
    note: createField('entry-note', 'Заметка', `до ${NOTE_MAX} символов`, noteInput)
  };
  fields.note.field.classList.add('field-wide');

  const info = el('p', 'form-message', message);
  info.setAttribute('role', 'status');

  const actions = el('div', 'form-actions');
  const submit = el('button', 'btn btn-primary', entry ? 'Сохранить изменения' : 'Добавить в список');
  submit.type = 'submit';
  actions.append(submit);

  if (entry) {
    actions.append(createButton('Удалить из списка', 'btn btn-danger', () => {
      if (!window.confirm(`Удалить «${show.name}» из списка? Отметки просмотренных эпизодов тоже пропадут.`)) {
        return;
      }
      removeEntry(show.id);
      renderPanel('Сериал удалён из списка.');
      renderEpisodes();
    }));
  }

  form.append(fields.status.field, fields.myRating.field, fields.note.field, actions, info);

  form.addEventListener('submit', (event) => {
    event.preventDefault(); // страница не должна перезагружаться

    const { errors, values } = validateEntryForm(statusSelect.value, ratingInput.value, noteInput.value);
    const invalidKeys = Object.keys(errors);

    // сначала убираем старые сообщения, потом показываем актуальные
    Object.values(fields).forEach(clearFieldError);
    if (invalidKeys.length > 0) {
      invalidKeys.forEach((key) => showFieldError(fields[key], errors[key]));
      fields[invalidKeys[0]].control.focus();
      return;
    }

    if (entry) {
      updateEntry(show.id, values);
      renderPanel('Изменения сохранены.');
    } else {
      addEntry(show, episodes, values);
      renderPanel('Сериал добавлен в список.');
      renderEpisodes(); // у эпизодов появляются отметки просмотра
    }
  });

  // когда пользователь меняет поле, его сообщение об ошибке и прежнее уведомление убираются
  Object.values(fields).forEach((field) => {
    const reset = () => {
      clearFieldError(field);
      info.textContent = '';
    };
    field.control.addEventListener('input', reset);
    field.control.addEventListener('change', reset);
  });

  return form;
}

// ---------- Эпизоды ----------

// Эпизоды по сезонам, сезоны по возрастанию номера
function groupBySeason(episodes) {
  const groups = new Map();
  episodes.forEach((episode) => {
    if (!groups.has(episode.season)) {
      groups.set(episode.season, []);
    }
    groups.get(episode.season).push(episode);
  });
  return new Map([...groups].sort((a, b) => a[0] - b[0]));
}

// Сезон, который раскрыт при открытии: первый, где ещё есть непросмотренные эпизоды (иначе первый)
function pickOpenSeason(seasons, watchedIds) {
  for (const [number, list] of seasons) {
    if (list.some((episode) => !watchedIds.has(episode.id))) {
      return number;
    }
  }
  return seasons.keys().next().value;
}

// Строка эпизода. С флажком, если сериал уже в списке
function createEpisodeRow(episode, tracked, onToggle) {
  const row = el('li', 'episode');
  const label = el(tracked ? 'label' : 'div', 'episode-label');
  let checkbox = null;

  if (tracked) {
    checkbox = el('input');
    checkbox.type = 'checkbox';
    checkbox.addEventListener('change', () => onToggle(checkbox.checked));
    label.append(checkbox);
  }
  label.append(
    el('span', 'episode-number', episode.number === null ? '-' : String(episode.number)),
    el('span', 'episode-name', episode.name || 'Без названия'),
    el('span', 'episode-date', formatAirdate(episode.airdate))
  );
  row.append(label);
  return { row, checkbox };
}

// Один сезон. Строки эпизодов создаются при первом раскрытии, чтобы не рисовать тысячи узлов сразу.
// Возвращает элемент и функцию update(watchedIds), которая обновляет счётчик, кнопку и флажки
function createSeason(show, number, list, tracked, isOpen, onChange) {
  const details = el('details', 'season');
  const summary = el('summary', 'season-summary');
  const count = el('span', 'season-count');
  summary.append(el('span', 'season-title', `Сезон ${number}`), count);
  const body = el('div', 'season-body');
  details.append(summary, body);

  const rows = [];      // { episode, row, checkbox } для уже созданных строк
  let toggleButton = null;
  let isRendered = false;
  let lastWatched = new Set();

  function update(watchedIds) {
    lastWatched = watchedIds;
    const done = list.filter((episode) => watchedIds.has(episode.id)).length;
    const total = `${list.length} ${pluralize(list.length, EPISODE_FORMS)}`;
    count.textContent = tracked ? `${total}, просмотрено ${done}` : total;

    if (toggleButton) {
      toggleButton.textContent = done === list.length ? 'Снять отметки сезона' : 'Отметить весь сезон';
    }
    rows.forEach(({ episode, row, checkbox }) => {
      const isWatched = watchedIds.has(episode.id);
      checkbox.checked = isWatched;
      row.classList.toggle('episode-watched', isWatched);
    });
  }

  function renderRows() {
    if (isRendered) {
      return;
    }
    isRendered = true;

    if (tracked) {
      toggleButton = createButton('', 'btn btn-small', () => {
        const watchedNow = new Set(getEntry(show.id).watched);
        const allWatched = list.every((episode) => watchedNow.has(episode.id));
        setEpisodesWatched(show.id, list.map((episode) => episode.id), !allWatched);
        onChange();
      });
      const tools = el('div', 'season-tools');
      tools.append(toggleButton);
      body.append(tools);
    }

    const ul = el('ul', 'episode-list');
    list.forEach((episode) => {
      const { row, checkbox } = createEpisodeRow(episode, tracked, (checked) => {
        setEpisodeWatched(show.id, episode.id, checked);
        onChange();
      });
      if (tracked) {
        rows.push({ episode, row, checkbox });
      }
      ul.append(row);
    });
    body.append(ul);
    update(lastWatched);
  }

  details.addEventListener('toggle', () => {
    if (details.open) {
      renderRows();
    }
  });
  details.open = isOpen;
  if (isOpen) {
    renderRows();
  }
  return { element: details, update };
}

// Блок «Эпизоды»: общий прогресс и список сезонов
function createEpisodesView(show, episodes) {
  const entry = getEntry(show.id);
  const tracked = entry !== null;
  const box = el('div');
  box.append(el('h2', 'card-title', 'Эпизоды'));

  if (episodes.length === 0) {
    box.append(el('p', 'muted', 'Список эпизодов пока пуст.'));
    return box;
  }

  const seasons = groupBySeason(episodes);
  box.append(el('p', 'episodes-summary',
    `${seasons.size} ${pluralize(seasons.size, SEASON_FORMS)}, ${episodes.length} ${pluralize(episodes.length, EPISODE_FORMS)}`));

  const progressBar = el('progress', 'progress');
  progressBar.setAttribute('aria-label', 'Прогресс просмотра');
  const progressText = el('p', 'progress-text');
  const seasonViews = [];

  // пересчитывает прогресс и счётчики сезонов после любого изменения отметок
  function refresh() {
    const current = getEntry(show.id);
    const watchedIds = new Set(current.watched);
    const { done, total, percent } = getProgress(current);

    progressBar.max = Math.max(total, 1);
    progressBar.value = done;
    progressText.textContent = `Просмотрено ${done} из ${total} ${pluralize(total, EPISODE_FORMS)} (${percent}%)`;
    seasonViews.forEach((view) => view.update(watchedIds));
  }

  if (tracked) {
    box.append(progressBar, progressText);
  } else {
    box.append(el('p', 'hint', 'Добавьте сериал в мой список, чтобы отмечать просмотренные эпизоды.'));
  }

  const initialWatched = new Set(tracked ? entry.watched : []);
  const openNumber = pickOpenSeason(seasons, initialWatched);
  const seasonList = el('div', 'seasons');
  seasons.forEach((list, number) => {
    const view = createSeason(show, number, list, tracked, number === openNumber, refresh);
    seasonViews.push(view);
    seasonList.append(view.element);
  });
  box.append(seasonList);

  if (tracked) {
    refresh();
  } else {
    seasonViews.forEach((view) => view.update(initialWatched));
  }
  return box;
}

// ---------- Страница ----------

function renderShow(page, show, episodes) {
  document.title = `${show.name} | Сериалотека`;
  syncEntry(show, episodes); // если сериал уже в списке, его данные обновляются свежими

  const panel = el('section', 'card list-panel');
  const episodesBox = el('section', 'card');

  const context = {
    show,
    episodes,
    renderPanel(message = '') {
      panel.replaceChildren(el('h2', 'card-title', 'Мой список'), createEntryForm(context, message));
    },
    renderEpisodes() {
      episodesBox.replaceChildren(createEpisodesView(show, episodes));
    }
  };

  page.replaceChildren(createHead(show), panel, episodesBox);
  context.renderPanel();
  context.renderEpisodes();
}

export function createShowPage(id) {
  const page = el('section', 'page show-page');

  async function load() {
    page.replaceChildren(createLoadingState('Загружаем сериал...'));
    try {
      const { show, episodes } = await getShow(id);
      // пользователь мог уйти со страницы, пока шёл запрос
      if (page.isConnected) {
        renderShow(page, show, episodes);
      }
    } catch (error) {
      if (!page.isConnected) {
        return;
      }
      if (error.status === 404) {
        page.replaceChildren(
          createEmptyState('Сериал не найден', 'В базе TVMaze нет сериала с таким номером.'),
          createLink('Перейти к поиску', '#/search', 'btn btn-primary')
        );
      } else {
        page.replaceChildren(createErrorState(error.message, load));
      }
    }
  }

  load();
  return page;
}
