// Раздел «Эфир»: эпизоды, которые выходят сегодня в выбранной стране. Название сериала ведёт в его карточку.
import { getSchedule } from '../api.js';
import { pluralize } from '../utils.js';
import {
  el, createLink, createPoster, createListBadge, createLoadingState, createEmptyState, createErrorState
} from './common.js';

const COUNTRIES = [
  { code: 'RU', name: 'Россия' },
  { code: 'US', name: 'США' }
];

let selectedCountry = COUNTRIES[0].code; // выбор запоминается, пока открыта вкладка

// Подпись эпизода: «Сезон 3, серия 232. Название»
function describeEpisode(item) {
  const numbers = item.number === null ? `Сезон ${item.season}` : `Сезон ${item.season}, серия ${item.number}`;
  return item.name ? `${numbers}. ${item.name}` : numbers;
}

// Строка расписания: время выхода, постер и название сериала со ссылкой на карточку
function createScheduleRow(item) {
  const row = el('li', 'schedule-row');

  const time = el('span', 'schedule-time', item.airtime || '—');

  const posterLink = createLink('', `#/show/${item.show.id}`, 'schedule-poster');
  posterLink.tabIndex = -1;
  posterLink.setAttribute('aria-hidden', 'true');
  posterLink.append(createPoster(item.show.image, item.show.name, true));

  const body = el('div', 'schedule-body');
  const title = el('h3', 'schedule-title');
  title.append(createLink(item.show.name, `#/show/${item.show.id}`));
  body.append(title, el('p', 'schedule-episode', describeEpisode(item)));

  const meta = el('div', 'schedule-meta');
  if (item.show.channel) {
    meta.append(el('span', 'schedule-channel', item.show.channel));
  }
  const listBadge = createListBadge(item.show.id);
  if (listBadge) {
    meta.append(listBadge);
  }
  if (meta.childElementCount > 0) {
    body.append(meta);
  }

  row.append(time, posterLink, body);
  return row;
}

export function createSchedulePage() {
  const page = el('section', 'page');

  const select = el('select');
  select.id = 'country-select';
  COUNTRIES.forEach((country) => {
    const option = el('option', '', country.name);
    option.value = country.code;
    select.append(option);
  });
  select.value = selectedCountry;

  const label = el('label', '', 'Страна');
  label.htmlFor = select.id;
  const field = el('div', 'field schedule-country');
  field.append(label, select);

  const results = el('div', 'schedule-results');
  results.setAttribute('aria-live', 'polite');

  page.append(
    el('h1', 'page-title', 'Сегодня в эфире'),
    el('p', 'page-lead', 'Эпизоды, которые выходят сегодня. Время указано по часовому поясу телеканала.'),
    field,
    results
  );

  async function load() {
    const country = selectedCountry;
    results.replaceChildren(createLoadingState('Загружаем расписание...'));
    try {
      const items = await getSchedule(country);
      // пока шёл запрос, пользователь мог выбрать другую страну или уйти из раздела
      if (!page.isConnected || country !== selectedCountry) {
        return;
      }
      if (items.length === 0) {
        results.replaceChildren(createEmptyState('На сегодня эфира нет', 'Для этой страны TVMaze не вернул ни одного эпизода.'));
        return;
      }
      const count = el('p', 'result-count', `Эпизодов сегодня: ${items.length}`);
      const list = el('ul', 'schedule-list');
      items.forEach((item) => list.append(createScheduleRow(item)));
      results.replaceChildren(count, list);
    } catch (error) {
      if (!page.isConnected || country !== selectedCountry) {
        return;
      }
      results.replaceChildren(createErrorState(error.message, load));
    }
  }

  select.addEventListener('change', () => {
    selectedCountry = select.value;
    load();
  });

  load();
  return page;
}
