// Запуск приложения и маршрутизация по хэшу адреса:
// #/search, #/list, #/schedule, #/show/123. Кнопки «назад» и обновление страницы работают,
// потому что раздел всегда определяется по адресу.
import { initState, getLoadWarning, setSaveErrorHandler } from './state.js';
import { el, createLink, createEmptyState } from './ui/common.js';
import { createSearchPage } from './ui/search.js';
import { createShowPage } from './ui/show.js';
import { createListPage } from './ui/list.js';
import { createSchedulePage } from './ui/schedule.js';
import { initTheme } from './ui/theme.js';
import { WARNING_WRITE_FAILED } from './storage.js';

const view = document.getElementById('view');
const navLinks = document.querySelectorAll('.nav-link');
const warningBox = document.getElementById('warning');
const warningText = document.getElementById('warning-text');

const TITLES = {
  search: 'Поиск сериалов',
  list: 'Мой список',
  schedule: 'Сегодня в эфире',
  show: 'Сериал',
  notFound: 'Страница не найдена'
};

// ---------- Предупреждения о хранилище ----------

function showWarning(text) {
  warningText.textContent = text;
  warningBox.hidden = false;
}

document.getElementById('warning-close').addEventListener('click', () => {
  warningBox.hidden = true;
});

// Ссылка «Перейти к содержимому»: хэш адреса менять нельзя (по нему определяется раздел), поэтому фокус ставится кодом
document.querySelector('.skip-link').addEventListener('click', (event) => {
  event.preventDefault();
  view.focus();
});

// ---------- Маршруты ----------

// Адрес -> маршрут. Номер сериала берём только из цифр, чтобы в запрос не попало ничего лишнего
function parseRoute(hash) {
  const path = hash.replace(/^#\/?/, '');

  if (path === '' || path === 'search') {
    return { name: 'search' };
  }
  if (path === 'list') {
    return { name: 'list' };
  }
  if (path === 'schedule') {
    return { name: 'schedule' };
  }
  const match = /^show\/(\d{1,9})$/.exec(path);
  if (match) {
    return { name: 'show', id: Number(match[1]) };
  }
  return { name: 'notFound' };
}

// Подсвечивает пункт меню текущего раздела
function highlightNav(routeName) {
  navLinks.forEach((link) => {
    if (link.dataset.route === routeName) {
      link.setAttribute('aria-current', 'page');
    } else {
      link.removeAttribute('aria-current');
    }
  });
}

function createNotFoundPage() {
  const page = el('section', 'page');
  page.append(
    createEmptyState('Такой страницы нет', 'Проверьте адрес или вернитесь к поиску сериалов.'),
    createLink('Перейти к поиску', '#/search', 'btn btn-primary')
  );
  return page;
}

// Какой функцией создаётся страница каждого маршрута
const pageCreators = {
  search: () => createSearchPage(),
  list: () => createListPage(),
  schedule: () => createSchedulePage(),
  show: (route) => createShowPage(route.id),
  notFound: () => createNotFoundPage()
};

function renderRoute() {
  // пустой адрес заменяем на адрес поиска, не добавляя запись в историю
  if (location.hash === '' || location.hash === '#') {
    history.replaceState(null, '', '#/search');
  }

  const route = parseRoute(location.hash);
  document.title = `${TITLES[route.name]} | Сериалотека`;
  highlightNav(route.name);
  view.replaceChildren(pageCreators[route.name](route));
  window.scrollTo(0, 0);
}

// ---------- Запуск ----------

initState();
setSaveErrorHandler(showWarning);
if (getLoadWarning() !== '') {
  showWarning(getLoadWarning());
}
initTheme(document.getElementById('theme-toggle'), () => showWarning(WARNING_WRITE_FAILED));

window.addEventListener('hashchange', renderRoute);
renderRoute();
