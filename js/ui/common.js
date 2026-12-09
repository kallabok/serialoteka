// Общие элементы интерфейса: создание узлов, состояния (загрузка, пусто, ошибка), постер, ссылки.
// Весь текст выводится через textContent, поэтому теги в данных не разбираются как HTML.
import { isSafeUrl } from '../utils.js';
import { getEntry, STATUS_LABELS } from '../state.js';

// Создаёт элемент с классом и текстом
export function el(tag, className = '', text = '') {
  const node = document.createElement(tag);
  if (className) {
    node.className = className;
  }
  if (text) {
    node.textContent = text;
  }
  return node;
}

export function createButton(text, className, onClick) {
  const button = el('button', className, text);
  button.type = 'button';
  button.addEventListener('click', onClick);
  return button;
}

// Ссылка на раздел приложения, например #/show/139
export function createLink(text, href, className = '') {
  const link = el('a', className, text);
  link.href = href;
  return link;
}

// Внешняя ссылка в новой вкладке. Если адрес не http(s), ссылки нет вовсе
export function createExternalLink(text, url, className = '') {
  if (!isSafeUrl(url)) {
    return null;
  }
  const link = el('a', className, text);
  link.href = url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  return link;
}

// ---------- Состояния ----------

export function createLoadingState(text) {
  const box = el('div', 'state');
  box.setAttribute('role', 'status');
  box.append(el('div', 'spinner'), el('p', '', text));
  return box;
}

export function createEmptyState(title, text = '') {
  const box = el('div', 'state');
  box.append(el('p', 'state-title', title));
  if (text) {
    box.append(el('p', '', text));
  }
  return box;
}

// Ошибка запроса. Кнопка «Повторить» запускает запрос заново
export function createErrorState(message, onRetry) {
  const box = el('div', 'state state-error');
  box.setAttribute('role', 'alert');
  box.append(el('p', 'state-title', 'Не удалось загрузить данные'), el('p', '', message));
  if (onRetry) {
    box.append(createButton('Повторить', 'btn btn-primary', onRetry));
  }
  return box;
}

// ---------- Постер и метки ----------

function createPosterPlaceholder() {
  return el('div', 'poster poster-empty', 'Нет постера');
}

// Постер сериала. Если картинки нет или она не загрузилась, показывается заглушка.
// decorative = true, когда рядом уже есть название и подпись картинки только мешала бы
export function createPoster(url, name, decorative = false) {
  if (!url) {
    return createPosterPlaceholder();
  }
  const image = el('img', 'poster');
  image.src = url;
  image.alt = decorative ? '' : `Постер сериала «${name}»`;
  image.loading = 'lazy';
  image.addEventListener('error', () => image.replaceWith(createPosterPlaceholder()));
  return image;
}

// Жанры метками. Если жанров нет, возвращается null
export function createGenreChips(genres) {
  if (genres.length === 0) {
    return null;
  }
  const box = el('div', 'chips');
  genres.forEach((genre) => box.append(el('span', 'chip', genre)));
  return box;
}

// Метка статуса записи списка, например «Смотрю». prefix добавляется перед подписью
export function createStatusBadge(status, prefix = '') {
  return el('span', `badge badge-${status}`, prefix + STATUS_LABELS[status]);
}

// Метка «В списке: Смотрю» для сериала, который уже добавлен. Если его в списке нет, возвращается null
export function createListBadge(showId) {
  const entry = getEntry(showId);
  return entry ? createStatusBadge(entry.status, 'В списке: ') : null;
}
