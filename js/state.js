// Состояние «Моего списка»: записи в памяти, их изменение, проверка формы, фильтры и сортировка.
// Хранилищем занимается storage.js, к странице этот модуль не обращается.
import {
  loadList, saveList, STATUS_LABELS, RATING_MIN, RATING_MAX, NOTE_MAX, WARNING_WRITE_FAILED
} from './storage.js';
import { countChars } from './utils.js';

// Интерфейсу нужны только эти значения, поэтому он берёт их отсюда, а не из storage.js
export { STATUS_LABELS, RATING_MIN, RATING_MAX, NOTE_MAX };

export const ALL = 'all'; // значение «Все» в фильтрах

let entries = [];       // записи списка
let loadWarning = '';   // предупреждение, если при чтении данные оказались повреждены
let onSaveError = () => {};

// Читает список из хранилища при запуске
export function initState() {
  const loaded = loadList();
  entries = loaded.entries;
  loadWarning = loaded.warning;
}

export function getLoadWarning() {
  return loadWarning;
}

// Обработчик вызывается, когда записать список в хранилище не удалось (показывает предупреждение)
export function setSaveErrorHandler(handler) {
  onSaveError = handler;
}

function persist() {
  if (!saveList(entries)) {
    onSaveError(WARNING_WRITE_FAILED);
  }
}

// ---------- Чтение ----------

export function getEntries() {
  return entries.slice();
}

export function getEntry(id) {
  return entries.find((entry) => entry.id === id) || null;
}

// Сколько просмотрено эпизодов. Процент не превышает 100, даже если данные разошлись
export function getProgress(entry) {
  const done = entry.watched.length;
  const total = Math.max(entry.episodesTotal, done);
  const percent = total === 0 ? 0 : Math.round((done / total) * 100);
  return { done, total, percent };
}

// ---------- Проверка формы ----------

// Проверяет поля формы «Мой список». Возвращает значения и тексты ошибок (ключ - имя поля).
// Пустой объект errors значит, что всё верно
export function validateEntryForm(status, ratingText, noteText) {
  const errors = {};
  const ratingValue = ratingText.trim();
  const note = noteText.trim();
  let myRating = null;

  if (!Object.keys(STATUS_LABELS).includes(status)) {
    errors.status = 'Выберите статус из списка.';
  }

  // оценку можно не ставить, но если она есть, то это целое число от 1 до 10
  if (ratingValue !== '') {
    if (!/^\d+$/.test(ratingValue)) {
      errors.myRating = `Оценка должна быть целым числом от ${RATING_MIN} до ${RATING_MAX}, без букв и знаков.`;
    } else {
      myRating = Number(ratingValue);
      if (myRating < RATING_MIN || myRating > RATING_MAX) {
        errors.myRating = `Оценка должна быть от ${RATING_MIN} до ${RATING_MAX}.`;
      }
    }
  }

  const noteLength = countChars(note);
  if (noteLength > NOTE_MAX) {
    errors.note = `Заметка слишком длинная: максимум ${NOTE_MAX} символов (сейчас ${noteLength}).`;
  }

  return { errors, values: { status, myRating, note } };
}

// ---------- Изменение списка ----------

// Добавляет сериал. Данные сериала копируются в запись, чтобы список открывался без запросов к API
export function addEntry(show, episodes, values) {
  const entry = {
    id: show.id,
    name: show.name,
    image: show.image,
    genres: [...show.genres],
    rating: show.rating,
    status: values.status,
    myRating: values.myRating,
    note: values.note,
    addedAt: Date.now(),
    episodesTotal: episodes.length,
    watched: []
  };
  entries.push(entry);
  persist();
}

// Меняет статус, свою оценку и заметку
export function updateEntry(id, values) {
  const entry = getEntry(id);
  entry.status = values.status;
  entry.myRating = values.myRating;
  entry.note = values.note;
  persist();
}

export function removeEntry(id) {
  entries = entries.filter((entry) => entry.id !== id);
  persist();
}

// Отмечает один эпизод просмотренным или снимает отметку
export function setEpisodeWatched(id, episodeId, isWatched) {
  const entry = getEntry(id);
  const has = entry.watched.includes(episodeId);

  if (isWatched && !has) {
    entry.watched.push(episodeId);
  } else if (!isWatched && has) {
    entry.watched = entry.watched.filter((watchedId) => watchedId !== episodeId);
  }
  persist();
}

// То же для группы эпизодов (например, для целого сезона)
export function setEpisodesWatched(id, episodeIds, isWatched) {
  const entry = getEntry(id);
  const ids = new Set(episodeIds);
  const rest = entry.watched.filter((watchedId) => !ids.has(watchedId));

  entry.watched = isWatched ? [...rest, ...episodeIds] : rest;
  persist();
}

// Обновляет запись свежими данными с сервера при открытии карточки: название, постер, оценку
// и число эпизодов. Отметки у эпизодов, которых больше нет, убираются. Пишет в хранилище, только если что-то изменилось
export function syncEntry(show, episodes) {
  const entry = getEntry(show.id);
  if (!entry) {
    return;
  }
  const before = JSON.stringify(entry);

  entry.name = show.name;
  entry.image = show.image;
  entry.genres = [...show.genres];
  entry.rating = show.rating;

  // пустой список эпизодов считаем сбоем ответа и отметки не трогаем
  if (episodes.length > 0) {
    const known = new Set(episodes.map((episode) => episode.id));
    entry.episodesTotal = episodes.length;
    entry.watched = entry.watched.filter((watchedId) => known.has(watchedId));
  }

  if (JSON.stringify(entry) !== before) {
    persist();
  }
}

// ---------- Фильтры и сортировка ----------

// Числа по убыванию, записи без числа (null) идут в конце
function byNumberDesc(a, b) {
  if (a === null && b === null) {
    return 0;
  }
  if (a === null) {
    return 1;
  }
  if (b === null) {
    return -1;
  }
  return b - a;
}

function byName(a, b) {
  return a.name.localeCompare(b.name, 'ru');
}

// Способы сортировки: подпись для списка выбора и функция сравнения. При равенстве записи идут по названию
export const SORTS = {
  added: { label: 'Дата добавления (сначала новые)', compare: (a, b) => b.addedAt - a.addedAt || byName(a, b) },
  title: { label: 'Название (от А до Я)', compare: byName },
  rating: { label: 'Рейтинг TVMaze (сначала высокие)', compare: (a, b) => byNumberDesc(a.rating, b.rating) || byName(a, b) },
  myRating: { label: 'Моя оценка (сначала высокие)', compare: (a, b) => byNumberDesc(a.myRating, b.myRating) || byName(a, b) }
};

// Записи для показа: сначала фильтры по статусу и жанру (работают вместе), потом сортировка.
// filter создаёт новый массив, поэтому сам список и порядок добавления не меняются
export function getVisibleEntries({ status, genre, sort }) {
  return entries
    .filter((entry) => (status === ALL || entry.status === status) && (genre === ALL || entry.genres.includes(genre)))
    .sort(SORTS[sort].compare);
}

// Жанры всех сериалов списка без повторов, по алфавиту
export function getGenres() {
  const genres = new Set(entries.flatMap((entry) => entry.genres));
  return [...genres].sort((a, b) => a.localeCompare(b, 'ru'));
}

// Сколько записей с каждым статусом (для счётчиков на кнопках фильтра)
export function countByStatus() {
  const counts = { [ALL]: entries.length };
  Object.keys(STATUS_LABELS).forEach((status) => {
    counts[status] = entries.filter((entry) => entry.status === status).length;
  });
  return counts;
}
