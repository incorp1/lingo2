

 
# Карта проекта Lingo Cards


Проверена по коду ветки `feat/multiple-learning-languages` (версия ассетов — файл `VERSION`, на момент проверки **3.20.21**). Код приложения при подготовке документации не изменялся. Карта — указатель, а не замена чтению изменяемой функции. Ищи по **именам функций, DOM-id и заголовкам**, а не по номерам строк: строки смещаются после правок.


**Порядок:** `AGENTS.md` → таблица ниже → только нужный раздел → выбранная функция и ближайшие зависимости. Всю карту при каждой задаче читать не нужно.


## 1. Куда идти по задаче

Ожидание и ошибки сцен: `js/memory-dialog.js` → `waiting`, `problem`, `create` (45 с на запрос, один дополнительный повтор временного сбоя на всю операцию). `ai.js` → `aiFetch` сообщает `onWait`/`onSend`, `callGoogle` собирает текстовые части. Проверки: `tests/memory-dialog.test.js`.

«Не запоминается»: `js/study.js` → `#memoryBtn`, `js/memory-dialog.js` → `MemoryDialog.open`, `afterGrade` после трёх других карточек, без записи оценки; `js/ui.js` → `closed` отменяет запрос; `css/study.css` → `.memory-panel`. Окно `#memoryModal`. Вызовы через `LCAi.chatJson` с выбранным провайдером.

Сцены для запоминания: `js/memory.js` → `LCMemory.generate`, `restore`, `duplicate`; подключать перед `backup.js`. Поле `card.memory` (история, выбранная сцена и ветка, срок проверки) входит в полную копию, сбрасывается при смене слова, перевода или типа basic/cloze. `tests/memory.test.js`.

Отмена оценки действует только для существующей карточки в прежней колоде и том же режиме сессии. При отказе записи `grade` возвращает стек целиком; `bulkMoveTo` считает только перемещённые карточки.


Столбец «Дальше» — условные зависимости: открывай их только если действительно затронуты.


| Задача / симптом | Начать здесь: файл → символ | Дальше при необходимости |
|---|---|---|
| Пропуски | `js/study.js` → `parseCloze`, `renderCloze`, `stripCloze` | `saveCardFromEditor` требует непустые невложенные пары, перенос внутри разрешён. При загрузке старые записи не переписываются. При сохранении `saveCardFromEditor` исключает поля другого типа, смена basic ↔ cloze сбрасывает справку; `browseCardLabel` определяет текст списка, поиска и сортировки. |
| Предложение на карточке | `js/study.js` → `findContextSentence(card, reversed)` | Без DOM: оригинал для прямой стороны, перевод для обратной; `null` означает показ слова. `tests/study-context.test.js`. |
| Карточка на экране «Учёба», показ ответа | `js/study.js` → `renderStudy`, `reveal` | `index.html` → `view-study`; `css/study.css`, `css/mobile.css`, `css/polish.css` |
| Учебные клавиши | `js/app-shell.js` → `bindEvents` | За диалогом не оценивать карточку; пробел на контролах не перехватывать. `tests/study-keyboard-dialog.test.js`. |
| Оценка, следующая карточка, повторный тап | `js/study.js` → `grade` | `js/scheduler.js` → `advanceStudyCardVariant`, `scheduleAnswer`, `next` |
| Интервалы / шаги / Again–Easy | `js/scheduler.js` → `scheduleAnswerSM2`, `scheduleAnswer`, `previewIntervals` | `fsrs.js`; схема настроек в `js/state.js` |
| Очередь, перемешивание, возобновление цикла | `js/scheduler.js` → `startSession`, `refillStudyQueue`, `saveCurrentStudyCycle` | `js/state.js` → `normalizeStudyCycles`; `js/study.js` → `grade` |
| Отмена без потери справки | `js/scheduler.js` → `undo`; `js/state.js` → `restoreCardSnapshots` | Для существующей карточки возвращать только поля оценки, переноса (`move`) или приостановки (`suspend`), не заменять `info` и примеры. |
| Undo ответа | `js/scheduler.js` → `pushUndo`, `undo`, `undoReview` | сохранение и reviewEvents в `js/state.js` / `storage.js` |
| Колоды и меню колоды | `js/decks.js` → `renderDecks`, `openDeckActionMenu` | `css/decks.css`, `css/polish.css` |
| Список карточек, поиск, фильтры, сортировка | `js/decks.js` → `filterBrowseCards`, `renderBrowse`, `drawVisibleBrowseRows` | `css/deck-browser-vA.css`; `js/app-shell.js` → `bindEvents` |
| Выделение строк и массовые операции | `js/decks.js` → `beginBrowseLongPress`, `bulkMoveTo`, `bulkDelete` | `bulkSetSuspended`, `css/deck-browser-vA.css` |
| Создание/редактирование карточки | `js/cards.js` → `openCardEditor`, `saveCardFromEditor` | `index.html` → `editorModal`; `css/card-editor.css`; `js/state.js` → `createCard` |
| Создание/редактирование колоды | `js/cards.js` → `openDeckEditor`, `saveDeckFromEditor` | `index.html` → `deckModal`; `js/state.js` → `createDeck` |
| Добавить список слов | `js/decks.js` → `openBulkAdd`, `parseBulkInput`, `commitBulkAdd` | `enrichBulkCard`; `index.html` → `bulkModal`; `ai.js` |
| Цвет сложности слова | `js/state.js` → `calculateDifficultyCache`, `difficultyStyle` | `js/decks.js` → `patchBrowseRow`; `js/ai-practice.js` → `renderPracticeWordPreview` |
| Настройка не сохраняется / новое поле | `js/settings.js` → `bindSettings`, `commitSimpleSetting`, `commitSettingsDrafts` | `js/state.js` → `defaultSettings`, `SETTINGS_SCHEMA`; `backup.js` → `sanitizeSettings` |
| Настройки: разделы, «Назад», история Safari | `js/ui.js` → `navigateAppState`, `switchView`, `settingsEdgeSwipeBack` | `js/settings.js` → `mountSettingsRoutePanels`; `css/settings-responsive.css`, `css/settings-polish.css` |
| Тема и первый кадр до загрузки | `js/ui.js` → `applyTheme`; `theme-init.js` | `css/base.css`; `js/settings.js` |
| Надпись / перевод / подсказка | ключ в `i18n/ru.js`, затем тот же ключ в `uk.js` / `en.js` | `i18n/runtime.js`; `tooltips.js` → `initTooltips` |
| AI-заполнение карточки | `js/ai-practice.js` → `generateCard` | `ai.js` → `generate`, `userPrompt`; `js/ui.js` → `startAiJob` |
| AI-провайдер, модель, проверка ключа | `js/ai-practice.js` → `refreshAiModels`, `testAiKey` | `ai.js` → `PROVIDER_DEFAULTS`, `fetchModelCatalog`, `chatJson`; `_headers` |
| Обновление примеров, очередь и лимиты | `js/study.js` → `refreshExamplesForCards` | `ai.js` → `generateExamplesBatch`, `batchExamplesPrompt`; `css/polish.css` |
| Практика чтения: текст, вопросы, проверка | `js/ai-practice.js` → `openPractice`, `practiceGenerate`, `practiceCheck`. При восстановлении чтения и результата фокус на закрытии, в настройках — на ползунке. `practiceShowStep` сбрасывает прокрутку тела и панели, не списка истории. `openPracticeFromHistory` отменяет генерацию до смены ID при валидной записи. `#practiceSetupStatus`: ожидание снимает владелец генерации синхронно при abort или при завершении, не скрывая ошибку. Ошибка проверки — `#practiceCheckStatus` внутри `#practiceRun`. `generatedPracticePayload` проверяет новые упражнения до смены ID; старой истории разрешён текст без вопросов. | `index.html` → `practiceModal`; `css/features.css`; `ai.js` |
| Перевод/добавление слова долгим нажатием | `js/selection.js` → `bindSelectionLookup`, `translateSelection`, `selectionAddCard` | `ai.js` → `quickTranslate`; `css/features.css` |
| Выпадающие списки | `js/choices.js` → `bindAppChoices`, `css/choices.css` | Поле select хранит значение и варианты. Общее меню поверх модалок отправляет input и change; инициализация в bindEvents. После тапа/клика не фокусировать select (системный picker iOS); возврат фокуса только с клавиатуры. |
| Очистка аудиокэша | `js/chirp.js` → `bindCache`, `cleanup` | Перед удалением `confirmDialog` показывает срок, количество и размер записей. При пустой выборке — сообщение без удаления. `tests/chirp-cache.test.js`. |
| Избранные голоса | `js/chirp.js` → `voiceActions`, `favorites`; `js/choices.js` → `favoriteButton` | `chirpFavoritesEn`, `chirpFavoritesNb` — массивы в настройках и полной копии. Звезда меняет порядок без смены текущего голоса. |
| Голоса Google Chirp 3 HD | `js/chirp.js` → `LCChirp.bind`, `audio`, `reserve` | При первом запуске оба голоса — `Autonoe`; `LCChirp.render` показывает только `.voice-picker` языка обучения, сохраняя отдельный выбор каждого языка. `ttsEngine`, `chirpVoiceEn`, `chirpVoiceNb` и `ttsRate` в настройках и JSON; БД `lingo-chirp` v2 вне общей копии: `mp3`, `usage` по UTC, `meta` (размер и время создания/миграции либо последнего запуска звука через `playChirp` → `markPlayed`). |
| Проба Google Chirp 3 HD | `js/chirp.js` → `LCChirp.bind`, `audio`, `showUsage`; `js/app-shell.js` → `playChirp`, `speechText` | Пробы голоса и скорости используют `LCChirp.sampleText(lang)` и общий кэш по языку, голосу и тексту. `updateSampleIcon` показывает контур без MP3 и заливку при наличии записи для выбранного голоса. Обновление обходит чтение и заменяет MP3 после синтеза; повтор не расходует символы. Предзагрузка и озвучка слов используют одинаковую пунктуацию. `js/settings.js`, `settings.chirpKey`, `backup.js`, `js/import-export.js`, `tests/chirp.test.js`. Домен Google TTS нужен в обоих `connect-src`: в `index.html` и `_headers`. Полная копия содержит ключ TTS. |
| Первый запуск и ожидание звука | `js/app-shell.js` → `prepareCardAudio`, `startCardAudio`, `speechLoading` | HTML Audio → Web Audio → системный голос. `#speechLoading` в index.html, css/study.css, также используется пробами. |
| Чтение и подсветка слов | `js/practice-reader.js` → `practiceReadingHTML`, `bindPracticeReader` | ID в снимке черновика и `backup.js`; локальная отметка `lc:reading:` по языку и ID без префикса history-. Новая генерация получает новый ID. `readingTrack` объединяет абзацы в один текст и MP3. Перемотка по словам: `wordOffset` для системной речи, `readingAudioMarks` привязывает слова к паузам и минимумам громкости MP3, `audioPosition` использует те же доли записи для HTML Audio и Web Audio. Без декодирования — оценка `fraction` по тексту. `bindWordSeek` перетаскивает `.reading-current` с автопрокруткой; остальные слова доступны переводу. Свыше лимита Chirp (5000 байт) — системный голос. |
| Перегенерация слова в Учёбе | `js/study.js` → `#ttsBtn`, `js/speech-choice.js` → `bind`, `play` | Тап — `speak` по настройкам; у cloze до раскрытия кнопка отключена, предзагрузка Chirp не запускается. Удержание 480 мс или ↓ → подтверждение в меню → режим `refresh` только для `cardEnglishTerm` на языке обучения. Общий лимит 19/60 с, без системной подмены при ошибке. `stopSpeech` отменяет воспроизведение, но не общий запрос. `tests/study-word-audio.test.js`, `tests/chirp-cache.test.js`. |
| Выбор озвучки по удержанию | `js/speech-choice.js` → `SpeechChoice.bind/play`, `js/app-shell.js` → `stopSpeech` | Пример и практика по умолчанию системные. Перевод проверяет `LCChirp.cached` без сети. Долгое нажатие (480 мс) или ↓ открывает Chirp. `mark` показывает метку ai для следующего тапа, `indicate`/`silence` управляют циклом фактической речи; `cachedSpeech` учитывает MP3 без точки. |
| Произношение / скорость голоса | `js/app-shell.js` → `speak`, `playChirp`, `stopSpeech`, `speakSystem` | `js/settings.js` → `commitTtsRate`; `js/study.js` → `renderStudy` (предзагрузка, `exampleTtsBtn`), `autoSpeakRevealedCard`. Отмена по поколению при навигации, смене языка, импорте и выходе из практики. |
| Боковой язычок и меню «Учёба» | `js/edge-menu.js` → `bindStudyEdgeMenu`, `openStudyEdgeMenu` | `css/edge-menu.css`; `js/settings.js` → `commitStudyCardModes`, `commitStudyCardFronts` |
| Анимация появления/смены карточки | `js/motion.js` → `transitionStudyCardOut`, `transitionStudyCardIn` | `css/motion.css`; `js/study.js` → `grade` |
| Статистика | `js/stats.js` → `renderStats` (график и удержание по 30 локальным датам из `statsHistory`, включая сегодня), `renderHeatmap`, `forecastDayNumber` и `absWhen` (локальные даты, `tests/forecast-calendar.test.js`) | `css/stats-settings.css`; `state.history` |
| Экспорт, Share Sheet, полный импорт | `js/import-export.js` → `exportData`, `shareExportData`, `importFullBackup` | `backup.js` → `buildFullExport`, `parse`; `storage.js` → snapshot API |
| Экспорт одной колоды | `js/decks.js` → `exportDeck` | `backup.js` → `buildDeckExport` |
| Сброс, удаление всех данных, восстановление | `js/import-export.js` → `resetProgress`, `wipeAll`, `restoreRecentChange` | `commitDestructiveSnapshot`; `storage.js` → recovery API |
| После перезапуска пропадают правки | место изменения → dirty-флаг → `js/state.js` → `saveAndFlush` | `storage.js` читать только после проверки этой цепочки |
| Пустой экран при старте | `js/app-shell.js` → завершающий async-блок, сообщение `Boot failed` | `js/state.js` → `initState`; порядок `<script>` в `index.html`; ошибка консоли |
| Справка о слове (кнопка «i» на карточке) | `js/study.js` → `openWordInfo`, `wordInfoInline`. Для cloze доступна только ранее сохранённая справка без регенерации. | `index.html` → `wordInfoModal`; `css/study.css`, `css/features.css`; `ai.js` |
| Карточка колоды во вкладке «Колоды» (раскладка, чипы, тап по всей карточке) | `js/decks.js` → `createDeckRow`, `patchDeckRow` (`row.onclick`, `.is-zero`) | итоговые стили `#deckList …` в конце `css/deck-browser-vA.css`; поля списка на телефоне — `#decksOverview` в конце `css/polish.css` |
| Межстрочный интервал и отступ абзаца в «Информация о слове» и «Практика чтения» | общие токены `--reading-line-height`, `--reading-paragraph-gap` | `css/study.css` (`:root` рядом с `.word-info-content`); используются в `.practice-story-body` (`css/features.css`) — менять только токены |
| Не приходит обновление / не работает офлайн | `js/stats.js` → `registerSW`, `applyServiceWorkerUpdate` | `sw.js`, `_headers`, раздел 6 этой карты |
| Баннер/оверлей обновления приложения | `js/stats.js` → работа с `#updateNotice`, `#updateOverlay` | `index.html` → `updateNotice`, `updateOverlay`; `css/stats-settings.css` |
| Версия ассетов не обновилась на iPhone | `tools/bump-version.mjs`, `VERSION` | `.githooks/pre-commit`, `.github/workflows/bump-version.yml`, раздел 6 |
| Под открытой модалкой прокручивается/свайпается экран | `js/ui.js` → `bindModalScrollLock`, `syncModalScrollLock` (работает для всех `.modal` автоматически) | `css/stats-settings.css` → `html.modal-scroll-locked`; тест `modal-scroll-lock.test.js` |
| Фон/подсветка кнопки остаётся после тапа | `@media (hover: hover)` вокруг `:hover`; `css/base.css` → `-webkit-tap-highlight-color` | `node tools/fix-hover.mjs`; тест `hover-guard.test.js` |
| Клавиатура перекрывает элементы iPhone | `js/app-shell.js` → `updateAppViewportHeight`, `updateSettingsViewport` | `css/mobile.css`, профильный CSS; события `focusin` / `focusout` |


## 2. Файлы и границы ответственности

Группы настроек: `js/settings.js` → `settingsGroup`, `mountSoundGroups`, `mountDetailGroups`, `setupSettingsDisclosures`. Общие стили в `css/settings-polish.css`. Новые группы помнят положение в DOM до перезапуска, прежние группы обучения и промптов сохраняют `expandedBlocks`. `#audioStats` и процент `showUsage` видны на заголовках. `#aiExtra` содержит группы промптов; провайдер, ключ, модель и статус — в `#group-connection-panel`. Восстановление последнего изменения — в разделе данных вне сворачиваемых групп.


```text
/
├── AGENTS.md                   Правила модели: читать в начале задачи
├── PROJECT_MAP.md              Эта карта: читать выборочно
├── index.html                  Единственная рабочая HTML-страница, экраны и модальные окна
├── app-original.html           Отдельный HTML; рабочая страница/SW на него не ссылаются
├── theme-init.js               Ранняя тема и полифиллы старого WebKit
├── storage.js                  IndexedDB, транзакции, ревизии, retries, snapshots/recovery
├── fsrs.js                     Математика FSRS-4.5
├── ai.js                       Словарь, перевод, LLM-запросы, промпты, retry/timeout
├── backup.js                   Формат копий, валидация/санитайзеры; без DOM
├── languages.js                Реестр языков обучения (en/nb): коды, локали, i18nKey, пустой профиль
├── seed.js                     Начальные колоды для нового локального состояния
├── tooltips.js                 Общие всплывающие подсказки
├── sw.js                       Кэш оболочки и офлайн-ответы Service Worker
├── manifest.webmanifest        Установка PWA, scope/start_url, иконки
├── _headers                    Заголовки Cloudflare: CSP и HTTP-кэширование
├── icon-192.png / icon-512.png  Иконки PWA
├── select-arrow.png            Графика select
├── VERSION                     Единственный источник версии ассетов PWA (?v=, CACHE, SERVICE_WORKER_URL)
├── tools/fix-hover.mjs       Оборачивает :hover в @media (hover: hover)
├── tools/bump-version.mjs      Скрипт синхронного подъёма версии во всех ссылках
├── .githooks/pre-commit        Локальный автоподъём версии при коммите кода приложения
├── .github/workflows/bump-version.yml  Тот же подъём версии на стороне GitHub Actions
├── package.json                Версия пакета и команда test; runtime-зависимостей нет
├── package-lock.json           Зафиксированные npm dev-зависимости и версия пакета
├── pnpm-lock.yaml              Имеющийся альтернативный lock-файл; не переписывать попутно
├── i18n/
│   ├── ru.js / uk.js / en.js   Словари интерфейса
│   └── runtime.js              t(), applyI18N(), запасной перевод en
├── js/
│   ├── state.js               Модель, настройки, нормализация, dirty-флаги, индексы
│   ├── scheduler.js           SM-2/выбор FSRS, очередь, циклы вариантов, undo, streak
│   ├── ui.js                  Диалоги, темы, языки, навигация, управление AI-job
│   ├── study.js               Экран учёбы, grade/reveal, очередь обновления примеров
│   ├── decks.js               Колоды, виртуальный список, фильтры и массовые действия
│   ├── stats.js               Статистика И регистрация/обновление Service Worker
│   ├── settings.js            Отрисовка/commit настроек и сборка их панелей
│   ├── ai-practice.js         UI AI-настроек, заполнение карточки, практика чтения
│   ├── cards.js               Редакторы карточки/колоды, адресное обновление UI
│   ├── import-export.js       Действия пользователя над копиями и опасные операции
│   ├── selection.js           Выделение текста по удержанию, lookup, ширина select
│   ├── learning-language.js   Переключение языка обучения, generation guard, очистка сессии
│   ├── edge-menu.js           Жесты и действия бокового меню учёбы
│   ├── motion.js              Координатор анимаций, window.LCMotion
│   └── app-shell.js           Общий TTS, bindEvents, viewport, финальный запуск
├── css/                       Каскад: см. раздел 5
└── tests/                     node:test; подбор по задаче — раздел 7
```


Не путать пары: `storage.js` — механизм хранения, `js/state.js` — модель приложения; `backup.js` — формат, `js/import-export.js` — пользовательские действия; `ai.js` — API, `js/ai-practice.js` — UI; `js/cards.js` — редактор, `js/decks.js` — список карточек.


## 3. Запуск и связи


### Реальный порядок JavaScript в index.html


В `<head>`: `theme-init.js`. В конце `<body>`:


```text
storage.js → fsrs.js → ai.js → seed.js
→ languages.js
→ i18n/uk.js → i18n/ru.js → i18n/en.js → i18n/runtime.js
→ tooltips.js → backup.js
→ js/state.js → js/scheduler.js → js/ui.js → js/study.js
→ js/decks.js → js/stats.js → js/chirp-archive.js → js/chirp.js → js/speech-choice.js → js/practice-reader.js → js/settings.js → js/ai-practice.js
→ js/cards.js → js/import-export.js → js/selection.js → js/choices.js
→ js/learning-language.js
→ js/edge-menu.js → js/motion.js → js/app-shell.js
```


Это не ES-import-граф. Скрипты разделяют глобальную среду; некоторые функции вызывают функции из более поздних файлов уже после загрузки страницы. Нельзя механически сортировать подключения по алфавиту. Порядок URL внутри `sw.js / APP_SHELL` не определяет порядок исполнения скриптов.


`js/app-shell.js` запускает: `initState()` → тема/язык → storage events → `bindEvents()` → recovery action → edge menu → навигация → fallback `:has` → обновление очереди по времени → wake lock → `registerSW()`.


### Экран — не отдельная HTML-страница


`index.html` содержит `view-study`, `view-decks`, `view-stats`, `view-settings`. Переключение — `switchView()` в `js/ui.js`, активный экран отражается в `body[data-view]`.


Навигация использует query-параметры `view` и `section`, а не `/settings/...`. Разделы настроек: `home`, `learning`, `generation`, `card-sound`, `appearance`, `data`. `mountSettingsRoutePanels()` перемещает существующие DOM-блоки: не создавать параллельную мобильную копию формы.


Общие API библиотечных файлов: `window.LCStorage`, `window.FSRS`, `window.LCAi`, `window.LCBackup`, `window.LCMotion`, `window.I18N`, `window.t`.


## 4. Данные и важные контракты

`LCAi.generate` возвращает source: ai, dictionary или fallback. Источник не записывается в карточку.

`applyEditorFields` сбрасывает info только при смене front. `editorWordChanged` блокирует запрос до сохранения.

`undo` и `undoReview` асинхронны. После предварительного flush отмена выполняет `saveAndFlush({isolatedUndo:true})`; её неуспешная дельта не повторяется автоматически.

`nextDueAt` применяется только в Учёбе с фильтрами активной очереди.

`scheduleAnswer` обновляет `sessionReviewedIds` после `pushUndo`; отмена повторной оценки сохраняет слово в практике.

`refillStudyQueue` выбирает срочные карточки до случайной выборки остальных.

`normalizePracticeResult` отклоняет неизвестные оценки и несовпадающее количество ответов.

`wordInfoAiReady` управляет доступностью генерации и обновления, не закрывая сохранённую справку. В `requestWordInfo` язык примеров задаёт `learningLangName`, язык пояснений и переводов — `targetLang` из `aiTargetLangName()`. Смена интерфейса не запускает генерацию.

`generateCard` сравнивает `dataset.editRevision` с началом запроса. Ручное редактирование примера очищает `editorGeneratedExample`.

`studyCardInScope` проверяет актуальную колоду и язык очереди; после переноса очередь обновляется только после записи.


### Где что хранится

Настройки → Звук → Аудиокэш: `js/chirp.js` (`cacheStats`, `cleanup`, `bindCache`). Строго старше срока, перепроверка после подтверждения, удаление `meta` и `mp3` одной транзакцией. Предзагрузка существующих MP3 не меняет дату. `js/chirp-archive.js` читает курсором все MP3 и добавляет `index.json` с языком, голосом и текстом в ZIP32 без ключей. Это не полная копия данных. Проверки: `tests/chirp-cache.test.js`.


- IndexedDB: БД `lingo-cards`, версия схемы **3**. Хранилища: `kv`, `cards`, `decks`, `settings`, `reviewEvents`, `practiceHistory`, `recoverySnapshots`.
- `STORAGE_KEY = "lingo-cards-v1"` — логический/исторический ключ; это **не версия релиза**. Есть миграция из localStorage.
- localStorage также используется для отдельных UI-предпочтений, например темы `lingo-theme` и положения меню `lingo-cards-edge-anchor`. Это не основное хранилище карточек.
- `state`: `decks`, `cards`, `activeDeckId`, `settings`, `history`, `streak`, `sessionReviewedIds`, `studyCycles`, а также языковая модель — `activeLearningLanguage`, `languageProfiles`, `dataModelVersion`; механизм хранения поддерживает `revision` / `updatedAt`.
- Колода и карточка содержат `learningLanguage`; активные выборки (`activeCards()`, `getDeckCards`) ограничены текущим языком обучения. Профиль языка (`languageProfiles[code]`) канонически хранит `history`, `streak`, `sessionReviewedIds`, `activeDeckId`, `practiceDraft`, `studyResume`; одноимённые поля `state` — зеркало активного профиля.
- `reviewEvents` и `practiceHistory` помечены `learningLanguage`; лимит истории практики независим для каждого языка.
- `session` и `undoStack` — временные структуры. Не предполагать, что перезагрузка восстанавливает их целиком.
- Карточка: идентификаторы `id`/`deckId`; контент `front`, `back`, `example`, `exampleSentence`, `exampleTranslation`, `exampleTargetTerm`, `hint`, `cloze`; учебные поля `state`, `step`, `ease`, `interval`, `due`, `reps`, `lapses`, `lastReview`; дополнительно `fsrs`, `difficultyCache` и другие поддерживаемые поля. Полный контракт — в `createCard`, нормализации и `sanitizeCard`, а не в этом сокращённом списке.
- `cardById`, `deckById`, `cardsByDeck` — индексы памяти. При замене состояния нужен `rebuildEntityIndexes()`; при обычной операции используй существующие помощники.


### Изменение и запись


```text
действие → изменение state + соответствующий mark...Dirty
→ save() → LCStorage.setAppState(...) → flush() → IndexedDB
→ успешный UI; при ошибке — существующий rollback/сообщение
```


`mutateAndFlush()` возвращает `true`/`false`; не игнорировать результат. `saveAndFlush()` не помечает сущности грязными автоматически. История практики имеет отдельные `markPracticeHistoryDirty` / `markPracticeHistoryDeleted`. Review events добавляются через `recordReviewEvent` / `LCStorage.appendReviewEvent`.


### Учёба


UI-оценка: `0=Again`, `1=Hard`, `2=Good`, `3=Easy`; `FSRS.schedule` получает **1–4** через `grade + 1`. Новые и learning-карточки проходят `scheduleAnswerSM2` даже при выбранном FSRS; FSRS применяется в другой ветке `scheduleAnswer`.

Автопауза в `scheduleAnswer` требует роста `lapses` на текущем ответе и достижения положительного `leechThreshold`. Ручной возврат сохраняет счётчик.


Цикл вариантов word/sentence × english/local сохраняется в `studyCycles`. `buildStudyCardVariants` до перемешивания оставляет один вариант cloze и исключает предложение, повторяющее включённое слово на той же стороне. Старые циклы из очереди, undo и хранилища завершаются по сохранённому списку (возможны повторы до конца этого цикла), без потери оценок или автоматического завершения. До окончания вариантов не выполняется полноценное планирование ответа; итог — средняя оценка `averageStudyGrade(grades)` (округление к ближайшей, при ничье x.5 — в худшую сторону: [0,1,1,2]→1, [1,1,0,0]→0). Отложенный вариант слова вставляется не ближе `STUDY_VARIANT_MIN_GAP` (5) карточек от начала очереди (в короткой очереди — в конец). Смена карточки в `grade()` происходит после `saveAndFlush()`.


Очередь пополняется порциями по 50 (`STUDY_QUEUE_BATCH_SIZE`); это **не дневной лимит**. В каждой порции срочные learning-карточки идут в начало, а новые равномерно распределяются между повторениями (`interleaveNewStudyCards` в `refillStudyQueue`). Баланс: после `STUDY_URGENT_STREAK_LIMIT` (4) срочных подряд (`session.urgentStreak`) `promoteNewCardAfterUrgentStreak` в `next()` ставит в начало новую карточку (из очереди или колоды); если новых нет — порядок прежний. Тесты: `tests/study-queue-balance.test.js`.

Лимит AI-запросов: все запросы с ключом пользователя (`callOpenAICompatible`, `callGoogle`, `fetchModelCatalog` → `aiFetch` в `ai.js`) проходят общий ограничитель `acquireAiSlot`: старт не чаще раза в `AI_REQUEST_INTERVAL_MS` (6 с, ≤10/мин при лимите ключа 15/мин) для любого провайдера; слот общий для вкладок (localStorage `lingo-ai-next-slot-at`); 429 сдвигает следующий слот на Retry-After; ожидание в очереди не съедает таймаут запроса. «Обновление примеров» — `EXAMPLE_REQUEST_INTERVAL_MS` 6 с; обогащение при импорте с AI — 1 поток (`concurrency = aiBusy ? 1 : 4`). Бесплатные словарь/переводчик лимитом не ограничены. Цвет сложности вычисляется отдельным `difficultyCache` по reviewEvents и не равен параметру `D` в FSRS.


### Копии и опасные операции

До выдачи полной копии `validateFormat3` проверяет связи и сбрасывает устаревшую позицию занятия. История привязана к текущей колоде по ID карточки, без усечения по числу событий. Общий предел импорта и экспорта — `MAX_BACKUP_CHARS`; сверх него файл не выдаётся.

`confirmBackupSaved` после скачивания или отправки полной копии обновляет локальную дату `lastConfirmedBackupAt` только по явному подтверждению пользователя. Отмена не меняет дату. Старый `lastSuccessfulBackupAt` не подтверждал запись файла.


Актуальный формат `backup.js / CONFIG.format` — **3** (копия включает языковые профили и `learningLanguage` колод/карточек; форматы 1–2 читаются как legacy). `buildFullExport` сохраняет состояние, reviewEvents и practiceDraft; рабочий экспорт вызывает его с `{ includeSecrets: true }`. Копия может содержать AI-ключ.


`sanitizeSettings` переносит темы, ситуации, стили и температуру примеров и практики. `buildDeckExport` экспортирует содержимое одной колоды с языком и `info`, без её учебного прогресса, идентичности и настроек. Не заменять им полную резервную копию.


`#deckImportFile` → `importDeckBackup`: отдельное добавление `deck` и старых `decks`. Сначала выбор языка для всех колод, затем одна транзакция `appendDeck` с проверкой ревизии. `#importFile` — исключительно полное восстановление.

`parse()` возвращает различаемые результаты `full`, `deck`, `decks`, `error`; есть поддержка старых форматов и подтверждение старого секрета. Комментарий API в начале `backup.js` неполон относительно текущей реализации — проверяй сам `parse()`.


`replaceAppSnapshot` / `appendDeck` используют ревизии; recovery snapshots имеют TTL 10 минут. Не обходить эти функции прямой очисткой stores. Новое поле обязательно провести через санитайзеры и round-trip копии.


### AI


Реально объявленные провайдеры: `openai`, `google`, `xai`; расширенный список доменов в CSP не доказывает поддержку остальных в UI. Ключ — пользовательский, запросы выполняются непосредственно браузером. Внешние API для подготовки этой карты не вызывались.


Отмена и устаревшие ответы контролируются AI-job / snapshot-проверками; сетевые таймауты и retry находятся в `ai.js`. Массовое обновление примеров живёт в `js/study.js`, а не в редакторе: пакеты по 20, ограничение темпа Gemini, повтор пропусков и сохранение успешных результатов.


## 5. Карта CSS

Заполненные основные кнопки: `--primary-fill`, `--primary-hover`, `--primary-ink` в `css/base.css`, общие стили `css/study.css` и мобильный футер `css/polish.css`. Контраст обычного текста ≥ 4,5:1.


**Порядок подключения в index.html** — сверху вниз; поздние файлы могут переопределять ранние при соответствующей специфичности:


| № | Файл в css/ | Основная область |
|---|---|---|
| 1 | `base.css` | Переменные тем, базовые стили и оболочка |
| 2 | `study.css` | Учебная карточка, reveal, оценки, общие кнопки |
| 3 | `decks.css` | Колоды, список карточек, базовые стили связанных модалок |
| 4 | `stats-settings.css` | Статистика, настройки, базовые диалоги/toast |
| 5 | `mobile.css` | Мобильная раскладка, учебная область, навигация |
| 6 | `features.css` | Массовые действия, AI, практика, выделение, подсказки |
| 7 | `polish.css` | Поздние компактные переопределения и прогресс обновления примеров |
| 8 | `edge-menu.css` | Мобильное боковое меню |
| 9 | `settings-responsive.css` | Адаптивная раскладка настроек |
| 10 | `settings-polish.css` | Поздние компактные стили настроек |
| 11 | `deck-browser-vA.css` | Рабочий актуальный слой списка карточек, несмотря на vA в имени |
| 12 | `card-editor.css` | Рабочий актуальный слой редактора карточки |
| 13 | `motion.css` | Анимации и reduced-motion |
| 14 | `choices.css` | Общее меню выпадающих списков |


Алгоритм CSS-правки: найти DOM-класс → все его определения → определить применимые media/supports и победителя каскада → изменить правило-владелец → проверить соседние состояния. Не переносить `mobile.css` в конец: это изменит существующий каскад.


Порог настроек — 900 px; в других компонентах используются другие breakpoints. Не «унифицировать» их в рамках локальной правки. Для виртуального списка высота строки в CSS должна согласовываться с `ROW_HEIGHT = 44` в `js/decks.js`; иначе ломаются расчёты прокрутки.


## 6. Выпуск PWA

Cloudflare Workers Static Assets: `npx wrangler deploy` читает `wrangler.jsonc` (eng0002). Встроенная команда копирует файлы PWA в `.wrangler/site` без сборщика и серверного кода. Новые типы ресурсов в корне добавлять в команду копирования. Не удалять конфигурацию: автонастройка Wrangler 4.177.0 создаёт несовместимый с pnpm 9 workspace. Проверка в чистой копии: `pnpm install --frozen-lockfile`, `npx wrangler deploy --dry-run`.


**Только при выпуске изменений приложения, не для правки Markdown.**


1. Версия ассетов поднимается **автоматически**, вручную её не правь:
   - источник истины — файл `VERSION` (на момент проверки `3.20.21`);
   - скрипт `node tools/bump-version.mjs [X.Y.Z]` проставляет версию во все `?v=` ссылки `index.html`, `sw.js`, `js/stats.js`, в `const CACHE = "lingo-cards-vX.Y.Z"` и в видимую метку `<span class="app-build-version">`;
   - локально это делает git-хук `.githooks/pre-commit` (включить один раз: `git config core.hooksPath .githooks`), на сервере — workflow `.github/workflows/bump-version.yml`;
   - подъём срабатывает только когда в коммите есть `.js/.css/.html/.webmanifest`; коммит с `[skip bump]` в сообщении workflow пропускает.
2. `package.json` / `package-lock.json` содержат версию npm-пакета (`3.20.8`) и **намеренно не синхронизированы** с `VERSION`. Не «выравнивай» их попутно. Версии формата БД и формата копий — отдельные сущности.
3. Тесты больше не хардкодят номер релиза: они выводят ожидаемую версию из `package.json`/`VERSION`. Не возвращай в них литеральные версии; согласованность ссылок проверяет `tests/p46-p60-regression.test.js`, применение обновления — `tests/pwa-update-apply.test.js`.
4. Каждый новый локальный JS/CSS, подключённый в HTML, добавь с **точно таким же URL** в `APP_SHELL`. Сам файл должен существовать. `cache.addAll()` может сорвать установку SW из-за отсутствующего ресурса.
5. Не ослабляй `_headers`: CSP разрешает внешние скрипты только с собственного origin; встроенные `<script>` и HTML `onclick` не являются допустимым способом добавить обработчик. Новому сетевому домену требуется осознанное изменение `connect-src`.
6. Сохрани порядок обновления: commit черновиков → flush хранилища → активация/перезагрузка. Он реализован в `js/stats.js`, не только в `sw.js`. Пользователю новое обновление показывается баннером `#updateNotice` и блокирующим оверлеем `#updateOverlay`, а не молчаливой перезагрузкой.
7. Для публикации исходного статического приложения сборка не предусмотрена: в корне публикуемых файлов должен быть `index.html` рядом с JS/CSS, manifest, иконками, `_headers` и `sw.js`. Не добавляй лишнюю вложенную папку вокруг них.
8. Проверка на устройстве: онлайн загрузить новую версию → дождаться обновления → убедиться, что данные сохранились → закрыть и открыть PWA → повторить запуск без сети. Офлайн-тест касается оболочки и локального обучения, не внешних AI/переводческих API.


SW использует network-first для корня области PWA и `index.html`: успешный ответ обновляет кэш, при обрыве сети или 5xx используется сохранённый `INDEX_URL`. Без кэша возвращается исходный HTTP-ответ либо сетевая ошибка. 4xx, API и ресурсы не подменяются HTML. Проверка: `tests/offline-startup.test.js`. Не предлагай пользователю удаление данных/переустановку как обычный способ обновления.


## 7. Какие тесты читать и запускать

GitHub Actions → «Lingo Cards — проверки dec» (`.github/workflows/dec-tests.yml`): при каждом push в dec на Node 22 независимо выполняются `npm test` и группы 01–05. Сверять SHA коммита и результаты каждой группы: падения открытых пунктов не отменяют остальные проверки. После переименования приоритетного файла workflow автоматически выберет `.test.js`. Метка `[skip bump]` не отключает проверки.

Группы 01–05 входят в `npm test`: `node --test tests/priority-regressions.test.js`. Отдельно: `node --test --test-name-pattern="^03 " tests/priority-regressions.test.js`.


Все пути ниже относительно `tests/`. Запуск одного: `node --test tests/quick-backup.test.js`. Несколько — перечислить через пробел. Полный набор: `npm test`. Для установки имеющихся dev-зависимостей — `npm ci`; `fake-indexeddb` / `happy-dom` не являются runtime-зависимостями сайта.


| Область | Профильные файлы тестов |
|---|---|
| Шаги и интервалы SM-2 | `scheduler-anki-alignment.test.js` |
| Очередь, отсутствие дневной квоты | `unlimited-study-queue.test.js` |
| Незавершённый цикл и копия | `study-cycle-persistence.test.js` |
| Смена карточки после подтверждения записи и отказ записи для обоих вариантов оценки, анимации, WebKit | `study-card-transition.test.js` |
| Цвет сложности | `difficulty-cache.test.js` |
| Редактор карточки и включение в SW | `card-editor-variant-c.test.js` |
| Список/фильтры/выбор строк | `deck-browser-variant-a.test.js`, `deck-browser-selection.test.js` |
| Настройки, копии, storage-контракты | `settings-redesign.test.js`, `p46-p60-regression.test.js` |
| Подсказки, заголовки, навигация и компактные списки вне настроек | `settings-tooltips-header.test.js` |
| Общая сетка и размеры полей настроек (специальные правила панелей — до блока «Единая сетка строк») | `settings-rows-layout.test.js` |
| Быстрая копия / Share Sheet | `quick-backup.test.js` |
| Офлайн-оболочка | `offline-startup.test.js` |
| Обновление примеров | `example-refresh-queue.test.js` |
| Выделение по удержанию | `selection-long-press.test.js`, `ios-selection-compat.test.js` |
| iPhone zoom / поля | `ios-no-zoom.test.js` |
| Стиль вопросов практики | `practice-question-editor-style.test.js` |
| Скорость озвучивания | `tts-speed.test.js` |
| Режимы бокового меню | `edge-mode-picker.test.js` |
| Языковая модель и миграция данных | `language-model-migration.test.js`, `legacy-language-fixture.test.js` |
| Изоляция колод, карточек и учёбы по языку | `language-deck-isolation.test.js`, `language-study-isolation.test.js` |
| Переключение языка обучения | `language-switch.test.js` |
| AI, словарь и перевод по языку | `language-ai-dictionary.test.js` |
| Практика и её история по языку | `language-practice-isolation.test.js`, `language-practice-history-writer.test.js` |
| TTS и выделение по языку | `language-tts-selection.test.js`, `language-practice-tts-locale.test.js` |
| Review events по языку | `language-review-events.test.js` |
| Локализация названий языков | `language-label-i18n.test.js` |
| Копия формата 3 и импорт колод | `backup-format-3.test.js`, `deck-import-language.test.js`, `import-backup-language-sync.test.js` |
| Сбой записи при переключении языка | `language-switch-write-failure.test.js` |
| Счётчики языков в настройках, история статистики | `language-settings-counts.test.js`, `language-stats-history.test.js` |
| Сброс прогресса и история практики | `reset-progress-practice-history.test.js` |
| Справка о слове (модалка `wordInfoModal`) | `word-info.test.js` |
| Применение обновления PWA и версия ассетов | `pwa-update-apply.test.js` |
| Направление перевода выделения, юникод-буквы | `selection-translate-direction.test.js`, `selection-unicode-letters.test.js` |
| Таб-бар при открытом select | `select-keeps-tabbar.test.js` |
| Блокировка прокрутки под модалками | `modal-scroll-lock.test.js` |
| Hover только для мыши, без фона при тапе | `hover-guard.test.js` |
| Сводные исправления по анализу | `analysis-fixes.test.js` |

Файлы `language-storage-harness.cjs` и `legacy-language-fixture.cjs` — вспомогательные хелперы, а не самостоятельные тесты.


Многие тесты — статические проверки исходников; часть выполняет выбранную логику через VM. Наличие теста не доказывает реальную работу touch-жеста, IndexedDB на iPhone, API-провайдера или обновления установленной PWA. Эти сценарии проверяются отдельно. В рамках подготовки документации приложение и его тесты не запускались: проверены структура, символы и контракты по коду.


## 8. Три примера минимального маршрута


**Изменить подпись быстрой копии:** ключ `settings.backup...` найти по текущей подписи в `i18n/ru.js` → тот же ключ в `uk.js` / `en.js` → `quick-backup.test.js`. Не читать планировщик или IndexedDB.


**Изменить отступ поля редактора:** `index.html / editorModal` → класс поля → совпадения в CSS → правило в `css/card-editor.css` с учётом каскада → тест редактора и ручная проверка мобильного поля. Не менять `saveCardFromEditor`, если поведение не затронуто.


**Исправить потерю изменения карточки:** `saveCardFromEditor` → `markCardDirty` и `mutateAndFlush` → поддержка индексов при переносе → `saveAndFlush`. Только если цепочка исправна, идти в конкретный метод `LCStorage`. Проверить изменение → перезагрузка → полный экспорт/импорт, не переписывая всю систему хранения.

