// Хранилище браузера: «Мой список» и тема лежат в localStorage.
// При чтении данные проверяются: если формат нарушен, открывается пустой список и показывается предупреждение.
// Все обращения к localStorage стоят в try/catch: хранилище может быть запрещено или переполнено.
import { isSafeUrl, countChars } from './utils.js';

const LIST_KEY = 'serialoteka.list';   // JSON-массив записей списка
const THEME_KEY = 'serialoteka.theme'; // 'light' или 'dark'

// ---------- Формат записи списка ----------
// { id, name, image, genres, rating, status, myRating, note, addedAt, episodesTotal, watched }

export const STATUS_LABELS = {
  want: 'Хочу посмотреть',
  watching: 'Смотрю',
  done: 'Досмотрел'
};
export const RATING_MIN = 1;
export const RATING_MAX = 10;
export const NOTE_MAX = 300;

export const WARNING_BROKEN = 'Сохранённый список повреждён, поэтому открыт пустой список. ' +
  'Новые сериалы будут сохраняться заново.';
export const WARNING_READ_FAILED = 'Не удалось прочитать сохранённые данные: хранилище браузера недоступно. ' +
  'Открыт пустой список.';
export const WARNING_WRITE_FAILED = 'Не удалось сохранить данные в хранилище браузера. ' +
  'Список работает в памяти страницы, после обновления изменения пропадут.';

// ---------- Проверка данных ----------

function isObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

// Оценка TVMaze: число от 0 до 10 или null, если оценки нет
function isSiteRating(value) {
  return value === null || (typeof value === 'number' && value >= 0 && value <= 10);
}

// Своя оценка: целое число от 1 до 10 или null
function isMyRating(value) {
  return value === null || (Number.isInteger(value) && value >= RATING_MIN && value <= RATING_MAX);
}

// Одна запись: объект с полями нужных типов и безопасной ссылкой на постер
function isValidEntry(entry) {
  return isObject(entry) &&
    Number.isInteger(entry.id) && entry.id > 0 &&
    typeof entry.name === 'string' && entry.name.trim() !== '' &&
    typeof entry.image === 'string' && (entry.image === '' || isSafeUrl(entry.image)) &&
    Array.isArray(entry.genres) && entry.genres.every((genre) => typeof genre === 'string') &&
    isSiteRating(entry.rating) &&
    Object.keys(STATUS_LABELS).includes(entry.status) &&
    isMyRating(entry.myRating) &&
    typeof entry.note === 'string' && countChars(entry.note) <= NOTE_MAX &&
    Number.isInteger(entry.addedAt) && entry.addedAt > 0 &&
    Number.isInteger(entry.episodesTotal) && entry.episodesTotal >= 0 &&
    Array.isArray(entry.watched) && entry.watched.every(Number.isInteger) &&
    new Set(entry.watched).size === entry.watched.length;
}

// Весь список: массив, у каждой записи верные поля, id сериалов не повторяются
function isValidList(data) {
  if (!Array.isArray(data) || !data.every(isValidEntry)) {
    return false;
  }
  return new Set(data.map((entry) => entry.id)).size === data.length;
}

// ---------- Список ----------

// Читает список. Возвращает записи и текст предупреждения (пустой, если всё в порядке)
export function loadList() {
  let raw;
  try {
    raw = localStorage.getItem(LIST_KEY);
  } catch (error) {
    // хранилище недоступно (например, запрещено в настройках браузера)
    return { entries: [], warning: WARNING_READ_FAILED };
  }

  // ключа ещё нет: обычный первый запуск, предупреждение не нужно
  if (raw === null) {
    return { entries: [], warning: '' };
  }

  let data;
  try {
    data = JSON.parse(raw);
  } catch (error) {
    // строка не разбирается как JSON
    return { entries: [], warning: WARNING_BROKEN };
  }

  // JSON разобран, но это должен быть массив нормальных записей
  if (!isValidList(data)) {
    return { entries: [], warning: WARNING_BROKEN };
  }
  return { entries: data, warning: '' };
}

// Записывает список. Возвращает false, если сохранить не удалось
export function saveList(entries) {
  try {
    localStorage.setItem(LIST_KEY, JSON.stringify(entries));
    return true;
  } catch (error) {
    return false;
  }
}

// ---------- Тема ----------

// Сохранённая тема. Если значения нет или оно неизвестное, возвращается null
export function loadTheme() {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    return saved === 'light' || saved === 'dark' ? saved : null;
  } catch (error) {
    return null;
  }
}

export function saveTheme(theme) {
  try {
    localStorage.setItem(THEME_KEY, theme);
    return true;
  } catch (error) {
    return false;
  }
}
