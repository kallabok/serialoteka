// Запуск приложения и маршрутизация по хэшу адреса:
// #/search, #/list, #/schedule, #/show/123. Кнопки «назад» и обновление страницы работают,
// потому что раздел всегда определяется по адресу.
import { initState, getLoadWarning, setSaveErrorHandler } from './state.js';
import { el, createLink, createEmptyState } from './ui/common.js';
import { createSearchPage } from './ui/search.js';
import { createShowPage } from './ui/show.js';
import { createListPage } from './ui/list.js';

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

// Пока разделы не готовы, вместо них показывается заглушка
function createPlaceholderPage(title) {
  const page = el('section', 'page');
  page.append(el('h1', 'page-title', title), el('p', 'page-lead', 'Раздел в разработке.'));
  return page;
}

function createPage(route) {
  if (route.name === 'search') {
    return createSearchPage();
  }
  if (route.name === 'show') {
    return createShowPage(route.id);
  }
  if (route.name === 'list') {
    return createListPage();
  }
  if (route.name === 'notFound') {
    return createNotFoundPage();
  }
  return createPlaceholderPage(TITLES[route.name]);
}

function renderRoute() {
  // пустой адрес заменяем на адрес поиска, не добавляя запись в историю
  if (location.hash === '' || location.hash === '#') {
    history.replaceState(null, '', '#/search');
  }

  const route = parseRoute(location.hash);
  document.title = `${TITLES[route.name]} | Сериалотека`;
  highlightNav(route.name);
  view.replaceChildren(createPage(route));
  window.scrollTo(0, 0);
}

// ---------- Запуск ----------

initState();
setSaveErrorHandler(showWarning);
if (getLoadWarning() !== '') {
  showWarning(getLoadWarning());
}

window.addEventListener('hashchange', renderRoute);
renderRoute();
