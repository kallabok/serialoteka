// Работа с API TVMaze: запросы, кэш в памяти, отмена устаревших запросов и понятные ошибки.
// Ключ не нужен. У TVMaze лимит 20 запросов за 10 секунд, поэтому повторные запросы берутся из кэша.
import { safeUrl } from './utils.js';

const BASE_URL = 'https://api.tvmaze.com';
const SCHEDULE_TTL = 10 * 60 * 1000; // расписание в кэше живёт 10 минут

// Тексты ошибок для пользователя
const MESSAGES = {
  network: 'Нет связи с сервером TVMaze. Проверьте интернет и повторите попытку.',
  limit: 'TVMaze ограничивает число запросов. Подождите несколько секунд и повторите попытку.',
  badData: 'Сервер TVMaze вернул данные в неожиданном виде. Повторите попытку позже.'
};

// Ошибка запроса. status = 0, если ответа от сервера не было совсем
export class ApiError extends Error {
  constructor(message, status = 0) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

// Текст ошибки по коду ответа
function describeStatus(status) {
  if (status === 404) {
    return 'Ничего не найдено (код 404).';
  }
  if (status === 429) {
    return MESSAGES.limit;
  }
  if (status >= 500) {
    return `Сервер TVMaze временно недоступен (код ${status}). Повторите попытку позже.`;
  }
  return `Сервер TVMaze ответил ошибкой (код ${status}).`;
}

// Один запрос к API. Возвращает разобранный JSON или бросает ApiError.
// AbortError (запрос отменён нами) пробрасывается как есть: это не ошибка для пользователя
async function request(path, signal) {
  let response;
  try {
    response = await fetch(BASE_URL + path, { signal });
  } catch (error) {
    if (error.name === 'AbortError') {
      throw error;
    }
    throw new ApiError(MESSAGES.network);
  }

  if (!response.ok) {
    throw new ApiError(describeStatus(response.status), response.status);
  }

  try {
    return await response.json();
  } catch (error) {
    if (error.name === 'AbortError') {
      throw error;
    }
    throw new ApiError(MESSAGES.badData, response.status);
  }
}

// ---------- Приведение данных API к нужному виду ----------

// Оставляет только нужные поля и проверяет их типы. Ссылки пропускаются только http и https.
// Описание остаётся HTML-строкой: в текст его превращает htmlToText перед показом
function normalizeShow(raw) {
  if (typeof raw !== 'object' || raw === null || !Number.isInteger(raw.id) || typeof raw.name !== 'string') {
    return null;
  }
  const network = raw.network || raw.webChannel;

  return {
    id: raw.id,
    name: raw.name,
    genres: Array.isArray(raw.genres) ? raw.genres.filter((genre) => typeof genre === 'string') : [],
    status: typeof raw.status === 'string' ? raw.status : '',
    rating: raw.rating && typeof raw.rating.average === 'number' ? raw.rating.average : null,
    premiered: typeof raw.premiered === 'string' ? raw.premiered : '',
    channel: network && typeof network.name === 'string' ? network.name : '',
    image: safeUrl(raw.image && raw.image.medium),
    summaryHtml: typeof raw.summary === 'string' ? raw.summary : '',
    url: safeUrl(raw.url),
    officialSite: safeUrl(raw.officialSite)
  };
}

function normalizeEpisode(raw) {
  if (typeof raw !== 'object' || raw === null || !Number.isInteger(raw.id)) {
    return null;
  }
  return {
    id: raw.id,
    season: Number.isInteger(raw.season) ? raw.season : 0,
    number: Number.isInteger(raw.number) ? raw.number : null,
    name: typeof raw.name === 'string' ? raw.name : '',
    airdate: typeof raw.airdate === 'string' ? raw.airdate : '',
    airtime: typeof raw.airtime === 'string' ? raw.airtime : ''
  };
}

// Эпизод из расписания вместе с сериалом. В /schedule сериал лежит в поле show
function normalizeScheduleItem(raw) {
  const episode = normalizeEpisode(raw);
  const show = normalizeShow(raw && (raw.show || (raw._embedded && raw._embedded.show)));
  return episode && show ? { ...episode, show } : null;
}

// ---------- Поиск ----------

const searchCache = new Map(); // запрос в нижнем регистре -> найденные сериалы
let searchController = null;   // контроллер последнего запроса поиска

// Отменяет запрос поиска, который ещё не завершился
export function cancelSearch() {
  if (searchController) {
    searchController.abort();
    searchController = null;
  }
}

// Ищет сериалы. Одинаковые запросы берутся из кэша, а устаревший запрос отменяется
export async function searchShows(query) {
  cancelSearch();

  const text = query.trim();
  const key = text.toLowerCase();
  if (searchCache.has(key)) {
    return searchCache.get(key);
  }

  const controller = new AbortController();
  searchController = controller;
  try {
    const data = await request(`/search/shows?q=${encodeURIComponent(text)}`, controller.signal);
    if (!Array.isArray(data)) {
      throw new ApiError(MESSAGES.badData);
    }
    const shows = data.map((item) => normalizeShow(item && item.show)).filter(Boolean);
    searchCache.set(key, shows);
    return shows;
  } finally {
    if (searchController === controller) {
      searchController = null;
    }
  }
}

// ---------- Сериал и эпизоды ----------

const showCache = new Map(); // id -> { show, episodes }

// Один запрос возвращает и сериал, и список его эпизодов (embed[]=episodes)
export async function getShow(id) {
  if (showCache.has(id)) {
    return showCache.get(id);
  }

  const data = await request(`/shows/${id}?embed[]=episodes`);
  const show = normalizeShow(data);
  if (!show) {
    throw new ApiError(MESSAGES.badData);
  }
  const rawEpisodes = data._embedded && Array.isArray(data._embedded.episodes) ? data._embedded.episodes : [];
  const result = { show, episodes: rawEpisodes.map(normalizeEpisode).filter(Boolean) };

  showCache.set(id, result);
  return result;
}

// ---------- Расписание ----------

const scheduleCache = new Map(); // код страны -> { time, items }

// Эпизоды, которые выходят сегодня в выбранной стране
export async function getSchedule(country) {
  const cached = scheduleCache.get(country);
  if (cached && Date.now() - cached.time < SCHEDULE_TTL) {
    return cached.items;
  }

  const data = await request(`/schedule?country=${encodeURIComponent(country)}`);
  if (!Array.isArray(data)) {
    throw new ApiError(MESSAGES.badData);
  }
  const items = data.map(normalizeScheduleItem).filter(Boolean);

  scheduleCache.set(country, { time: Date.now(), items });
  return items;
}
