const STORAGE_KEY = 'wordmark.words.v1';
const ACCOUNTS_KEY = 'wordmark.accounts.v1';
const ACTIVE_ACCOUNT_KEY = 'wordmark.activeAccount.v1';
const LEGACY_ACCOUNT_ID = 'default';
const MAX_ACCOUNTS = 10;
const TRANSLATION_CACHE_KEY = 'wordmark.translations.v1';
const AI_SETTINGS_KEY = 'wordmark.ai.v1';
const AI_CACHE_KEY = 'wordmark.ai-cache.v1';
const AI_TTS_CACHE = 'wordmark-tts-v1';
const DICTATION_KEY = 'wordmark.dictation.v1';
const CHINESE_KEY = 'wordmark.chinese.v1';
const SUBJECT_KEY = 'wordmark.subject.v1';
const EN_ROUTES = ['today', 'review', 'scan', 'library', 'stats'];
const CN_ROUTES = ['cn-home', 'cn-dictation', 'cn-relations', 'cn-book', 'cn-poems', 'cn-progress'];
const NAV_ITEMS = {
  en: [
    { route: 'today', icon: 'i-home', label: '今日' },
    { route: 'review', icon: 'i-review', label: '复习', badge: 'due' },
    { route: 'scan', icon: 'i-plus', label: '添加', center: true },
    { route: 'library', icon: 'i-book', label: '词库' },
    { route: 'stats', icon: 'i-user', label: '我的' },
  ],
  cn: [
    { route: 'cn-home', icon: 'i-home', label: '首页' },
    { route: 'cn-dictation', icon: 'i-volume', label: '听写', badge: 'cnDue' },
    { route: 'cn-relations', icon: 'i-swap', label: '近反义词' },
    { route: 'cn-book', icon: 'i-book', label: '课本' },
    { route: 'cn-poems', icon: 'i-review', label: '古诗' },
    { route: 'cn-progress', icon: 'i-chart', label: '进度' },
  ],
};
const MEANING_PIPELINE_VERSION = 2;
const DAY = 24 * 60 * 60 * 1000;
const INTERVALS = [20 * 60 * 1000, 60 * 60 * 1000, 8 * 60 * 60 * 1000, 2 * DAY, 4 * DAY, 7 * DAY, 15 * DAY, 30 * DAY];
const STATUS_LABELS = { learning: '学习中', familiar: '熟悉', mastered: '熟练' };
const MEANING_ERROR_LABELS = {
  offline: '当前离线，恢复网络后可重试',
  limited: '在线释义请求过于频繁，请稍后重试',
  unavailable: '在线释义暂时不可用，请稍后重试',
  notfound: '未找到中文释义，可以手动补充',
};
const SYLLABLE_OVERRIDES = {
  resilient: 're·sil·ient',
  deliberate: 'de·lib·er·ate',
  ambiguous: 'am·big·u·ous',
  thrive: 'thrive',
  subtle: 'sub·tle',
  curiosity: 'cu·ri·os·i·ty',
  venture: 'ven·ture',
  vivid: 'viv·id',
  nurture: 'nur·ture',
  obstacle: 'ob·sta·cle',
};
const syllableHyphenator = window.Hypher && window.EN_US_HYPHENATION
  ? new window.Hypher(window.EN_US_HYPHENATION)
  : null;
const STOP_WORDS = new Set(('a an and are as at be been but by can could did do does for from had has have he her hers him his how i if in into is it its may me might more most my no not of on or our ours she should so some such than that the their theirs them then there these they this those to too us was we were what when where which while who will with would you your yours about after again against all am any because before below between both down during each few further here how just once only other same through under until up very also across along among around away back become became become behind beside besides beyond beyond every itself many much neither often over own perhaps rather since still together toward towards upon within without').split(' '));

const state = {
  words: [],
  accounts: [],
  accountId: LEGACY_ACCOUNT_ID,
  route: 'today',
  subject: 'en',
  search: '',
  libraryFilter: 'all',
  reviewSession: null,
  reviewSummary: null,
  lastRenderedRoute: null,
  ai: null,
  ocrSource: '',
  voiceLang: 'en',
  voicePurpose: 'en',
  voiceRecording: false,
  voiceEngine: 'auto',
  voiceStatus: '',
  voiceRecorder: null,
  voiceRecognizer: null,
  voiceChunks: [],
  voiceStartedAt: 0,
  voiceTimerId: null,
  voiceFinals: [],
  voiceSilenceId: null,
  voiceMaxId: null,
  cnVoiceDraft: null,
  cnVoiceBusy: false,
  viewEnterTimer: null,
  reviewMode: 'en',
  calendarMonth: new Date(new Date().getFullYear(), new Date().getMonth(), 1),
  textbookGrade: 'g1',
  textbookVolume: 'g1u',
  textbookUnit: 1,
  selectedWords: new Set(),
  ocrWords: [],
  ocrStatus: '',
  ocrBusy: false,
  imageData: null,
  cameraStream: null,
  deferredInstall: null,
  meaningPending: new Set(),
  meaningErrors: new Map(),
  examplePending: new Set(),
  activeDetailId: null,
  detailList: [],
  detailPending: new Set(),
  lastSpokenReviewKey: null,
  choiceAdvanceTimer: null,
  reviewFinishTimer: null,
  dictationSource: 'day',
  dictationDays: new Set(),
  dictationWords: new Set(),
  dictationInterval: 5,
  dictationLang: 'en',
  dictationTimer: null,
  chineseBook: 'cn4u',
  chineseUnit: 1,
  cnSession: null,
  cnDictationScope: 'unit',
  cnDictationTimer: null,
  cnPoemFilter: 'all',
  cnRelationFilter: 'all',
  cnRelationQuery: '',
  cnBookTab: 'chars',
  cnPlanFold: true,
};
const enrichmentQueue = [];
let enrichmentRunning = false;
let translationCache = {};

const main = document.getElementById('appMain');
const toastElement = document.getElementById('toast');
let toastTimer;
let pdfDownloadUrl = '';
let pdfFile = null;

function uid() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
}

function escapeHtml(value = '') {
  return String(value).replace(/[&<>'"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[char]));
}

function hasChineseText(value = '') {
  return /[\u3400-\u9fff]/.test(String(value));
}

function normalizeLookupKey(value = '') {
  return String(value).trim().toLowerCase().replace(/[‘’]/g, "'").replace(/\s+/g, ' ');
}

function buildTextbookMeaningIndex() {
  const index = {};
  const volumes = window.WORDMARK_TEXTBOOKS?.volumes || {};
  for (const volume of Object.values(volumes)) {
    for (const unit of volume.units || []) {
      for (const [word, meaning] of unit.words || []) {
        const key = normalizeLookupKey(word);
        const translation = String(meaning || '').trim();
        if (key && hasChineseText(translation) && !index[key]) index[key] = translation;
      }
    }
  }
  return index;
}

const textbookMeaningIndex = buildTextbookMeaningIndex();

function normalizeWord(word) {
  const meaning = String(word.meaning || '').trim();
  const meaningZh = String(word.meaningZh || '').trim();
  const definitionEn = String(word.definitionEn || word.meaningEn || '').trim();
  const normalizedMeaning = hasChineseText(meaning) ? meaning : hasChineseText(meaningZh) ? meaningZh : '';
  const source = word.source || 'library';
  const inferredMeaningSource = word.meaningSource || (normalizedMeaning
    ? ['textbook', 'manual', 'demo'].includes(source) ? source : 'legacy-auto'
    : '');
  return {
    ...word,
    source,
    meaning: normalizedMeaning,
    definitionEn: definitionEn || (meaning && !hasChineseText(meaning) ? meaning : ''),
    meaningSource: inferredMeaningSource,
    meaningVersion: Number(word.meaningVersion || 0),
  };
}

function loadTranslationCache() {
  try {
    const cached = JSON.parse(localStorage.getItem(TRANSLATION_CACHE_KEY) || '{}');
    return cached && typeof cached === 'object' && !Array.isArray(cached) ? cached : {};
  } catch (error) {
    return {};
  }
}

function cacheTranslation(source, translation) {
  translationCache[source] = translation;
  try {
    localStorage.setItem(TRANSLATION_CACHE_KEY, JSON.stringify(translationCache));
  } catch (error) {
    console.warn('保存中文释义缓存失败', error);
  }
}

function canAutoRefreshMeaning(word) {
  return Boolean(word) && !word.meaningEdited && word.meaningSource !== 'manual'
    && !['textbook', 'manual', 'demo'].includes(word.source);
}

function canAutoFetchMeaning(word) {
  return Boolean(word) && !word.meaningEdited && word.meaningSource !== 'manual';
}

function shouldAutoRefreshMeaning(word) {
  return Boolean(word?.meaning) && canAutoRefreshMeaning(word)
    && Number(word.meaningVersion || 0) < MEANING_PIPELINE_VERSION;
}

function setMeaning(word, meaning, meaningSource) {
  const translation = String(meaning || '').trim();
  if (!hasChineseText(translation)) return false;
  if (word.meaning === translation && word.meaningSource === meaningSource
    && Number(word.meaningVersion || 0) === MEANING_PIPELINE_VERSION) return false;
  word.meaning = translation;
  word.meaningSource = meaningSource;
  word.meaningVersion = MEANING_PIPELINE_VERSION;
  word.meaningUpdatedAt = Date.now();
  return true;
}

function applyKnownDictionary(target, { force = false, overrideLock = false } = {}) {
  const key = normalizeLookupKey(target.word);
  const dictionaryEntry = key ? window.WORDMARK_ZH_DICT?.[key] : null;
  const canReplaceMeaning = !target.meaning
    || ((force || overrideLock) && (overrideLock || canAutoRefreshMeaning(target)));
  let changed = false;
  if (canReplaceMeaning) {
    const textbookMeaning = textbookMeaningIndex[key];
    const localMeaning = Array.isArray(dictionaryEntry) ? dictionaryEntry[0] : dictionaryEntry;
    if (textbookMeaning) changed = setMeaning(target, textbookMeaning, 'textbook-dict') || changed;
    else if (hasChineseText(localMeaning)) changed = setMeaning(target, localMeaning, 'local-dict') || changed;
  }
  if (Array.isArray(dictionaryEntry)) {
    if (!target.phonetic && dictionaryEntry[1]) { target.phonetic = dictionaryEntry[1]; changed = true; }
    if (!target.pos && dictionaryEntry[2]) { target.pos = dictionaryEntry[2]; changed = true; }
  }
  return changed;
}

function meaningStatus(word) {
  if (word.meaning) return word.meaning;
  if (state.meaningPending.has(word.id)) return '正在补充中文释义…';
  const code = state.meaningErrors.get(word.id);
  return code ? MEANING_ERROR_LABELS[code] || MEANING_ERROR_LABELS.unavailable : '暂未记录中文释义';
}

function meaningFailure(code) {
  const error = new Error(code);
  error.code = code;
  return error;
}

function startOfDay(date = new Date()) {
  const result = new Date(date);
  result.setHours(0, 0, 0, 0);
  return result;
}

function dayKey(value) {
  const date = new Date(value);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function isToday(value) {
  return dayKey(value) === dayKey(new Date());
}

function isSentenceEntry(text) {
  const value = String(text || '').trim();
  if (!value) return false;
  if (/[.!?]$/.test(value)) return true;
  return value.split(/\s+/).length >= 3 && /^[A-Z]/.test(value);
}

function dueWords(options = {}) {
  const includeSentences = Boolean(options.includeSentences);
  const now = Date.now();
  return state.words
    .filter(word => word.status !== 'mastered' && Number(word.nextReview) <= now)
    .filter(word => includeSentences || !isSentenceEntry(word.word))
    .sort((a, b) => Number(a.nextReview) - Number(b.nextReview));
}

function nextReviewLabel(value) {
  const diff = Number(value) - Date.now();
  if (diff <= 0) return '待复习';
  if (diff < 60 * 60 * 1000) return `${Math.max(1, Math.ceil(diff / 60000))} 分钟后`;
  if (diff < DAY) return `${Math.ceil(diff / 3600000)} 小时后`;
  if (diff < 2 * DAY) return '明天';
  return `${Math.ceil(diff / DAY)} 天后`;
}

function accountWordsKey(accountId = state.accountId) {
  return accountId === LEGACY_ACCOUNT_ID ? STORAGE_KEY : `${STORAGE_KEY}.${accountId}`;
}

function loadWords() {
  const key = accountWordsKey(state.accountId);
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const words = parsed.filter(word => word && word.id && word.word).map(normalizeWord);
        if (JSON.stringify(words) !== JSON.stringify(parsed)) localStorage.setItem(key, JSON.stringify(words));
        return words;
      }
    }
  } catch (error) {
    console.warn('读取本地词库失败', error);
  }
  if (state.accountId !== LEGACY_ACCOUNT_ID) return [];
  const seeded = seedWords();
  localStorage.setItem(key, JSON.stringify(seeded));
  return seeded;
}

function saveWords() {
  try {
    localStorage.setItem(accountWordsKey(state.accountId), JSON.stringify(state.words));
  } catch (error) {
    showToast('本地保存失败，可能是存储空间不足');
  }
}

function buildDefaultAccount() {
  return { id: LEGACY_ACCOUNT_ID, name: '默认账号', createdAt: Date.now() };
}

function loadAccounts() {
  try {
    const raw = localStorage.getItem(ACCOUNTS_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    if (Array.isArray(parsed)) {
      const accounts = parsed
        .filter(account => account && account.id && typeof account.name === 'string' && account.name.trim())
        .map(account => ({ ...account, name: account.name.trim().slice(0, 12) }));
      if (accounts.length) {
        if (!accounts.some(account => account.id === LEGACY_ACCOUNT_ID)) accounts.unshift(buildDefaultAccount());
        return accounts;
      }
    }
  } catch (error) {
    console.warn('读取账号列表失败', error);
  }
  return [buildDefaultAccount()];
}

function saveAccounts() {
  try {
    localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(state.accounts));
  } catch (error) {
    showToast('账号保存失败，可能是存储空间不足');
  }
}

function currentAccount() {
  return state.accounts.find(account => account.id === state.accountId) || state.accounts[0] || buildDefaultAccount();
}

function accountWordCount(accountId) {
  if (accountId === state.accountId) return state.words.length;
  try {
    const raw = localStorage.getItem(accountWordsKey(accountId));
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.length : 0;
  } catch (error) {
    return 0;
  }
}

function resetAccountRuntime() {
  stopCamera();
  clearDictationTimer();
  clearChoiceAdvanceTimer();
  clearTimeout(state.reviewFinishTimer);
  state.reviewFinishTimer = null;
  ['wordModal', 'wordDetailModal', 'dayDetailModal', 'textbookModal', 'pasteModal', 'exportModal', 'pdfReadyModal', 'accountModal'].forEach(id => {
    const modal = document.getElementById(id);
    if (modal) modal.hidden = true;
  });
  document.body.style.overflow = '';
  state.reviewSession = null;
  state.lastSpokenReviewKey = null;
  state.search = '';
  state.selectedWords.clear();
  state.ocrWords = [];
  state.ocrStatus = '';
  state.ocrBusy = false;
  state.imageData = null;
  state.meaningPending.clear();
  state.meaningErrors.clear();
  state.examplePending.clear();
  state.detailPending.clear();
  state.activeDetailId = null;
  state.detailList = [];
  state.dictationWords.clear();
  state.dictationDays.clear();
  enrichmentQueue.length = 0;
  state.route = 'today';
  const now = new Date();
  state.calendarMonth = new Date(now.getFullYear(), now.getMonth(), 1);
}

function switchAccount(id, { save = true } = {}) {
  if (!state.accounts.some(account => account.id === id)) return;
  const accountModal = document.getElementById('accountModal');
  if (id === state.accountId) {
    accountModal.hidden = true;
    document.body.style.overflow = '';
    return;
  }
  if (save) saveWords();
  state.accountId = id;
  localStorage.setItem(ACTIVE_ACCOUNT_KEY, id);
  const todayKey = dayKey(Date.now());
  state.words = loadWords();
  resetAccountRuntime();
  if (state.words.some(word => dayKey(word.learnedAt) === todayKey)) state.dictationDays.add(todayKey);
  migrateExamples();
  queueMeaningMaintenance();
  render();
}

function openAiModal() {
  const settings = state.ai || defaultAiSettings();
  const provider = normalizeAiProvider(settings.provider);
  document.getElementById('aiProvider').value = provider;
  fillAiForm(provider);
  document.getElementById('aiOcrToggle').checked = Boolean(settings.enabled.ocr);
  document.getElementById('aiExamplesToggle').checked = Boolean(settings.enabled.examples);
  document.getElementById('aiTtsToggle').checked = Boolean(settings.enabled.tts);
  document.getElementById('aiAsrToggle').checked = Boolean(settings.enabled.asr);
  document.getElementById('aiModal').hidden = false;
  document.body.style.overflow = 'hidden';
}

function closeAiModal() {
  document.getElementById('aiModal').hidden = true;
  document.body.style.overflow = '';
}

function syncAiProviderFields(provider) {
  const target = normalizeAiProvider(provider);
  const minimax = target === 'minimax';
  const dashscope = target === 'dashscope';
  const setList = (id, list) => {
    const field = document.getElementById(id);
    if (!field) return;
    if (list) field.setAttribute('list', list);
    else field.removeAttribute('list');
  };
  document.getElementById('aiVoiceEnField').hidden = !minimax;
  document.getElementById('aiVoiceLabelText').textContent = minimax ? '中文音色' : '音色';
  setList('aiOcrModel', minimax ? 'minimaxChatModels' : '');
  setList('aiTextModel', minimax ? 'minimaxChatModels' : '');
  setList('aiTtsModel', minimax ? 'minimaxSpeechModels' : '');
  setList('aiVoice', minimax ? 'minimaxVoicesZh' : (target === 'deepseek' ? 'deepseekVoices' : ''));
  document.getElementById('aiVoiceEn').setAttribute('list', 'minimaxVoicesEn');
  document.getElementById('aiProxyBaseField').hidden = !dashscope;
  document.getElementById('aiProxyTokenField').hidden = !dashscope;
  document.getElementById('aiPreset').hidden = !dashscope;
  document.getElementById('aiKeyInput').placeholder = minimax ? 'MiniMax 开放平台的 API Key' : 'sk-...';
}

function refreshAiHint(provider) {
  const target = normalizeAiProvider(provider);
  const hint = document.getElementById('aiPlanHint');
  if (!hint) return;
  if (target === 'deepseek') {
    hint.hidden = false;
    hint.textContent = AI_DEEPSEEK_HINT;
  } else if (target === 'minimax') {
    hint.hidden = false;
    hint.textContent = AI_MINIMAX_HINT;
  } else {
    const base = document.getElementById('aiBaseUrl').value.trim();
    hint.hidden = !base.includes('token-plan');
    if (!hint.hidden) hint.textContent = AI_TOKEN_PLAN_HINT;
  }
}

function fillAiForm(provider) {
  const target = normalizeAiProvider(provider);
  const config = aiFormConfig(target);
  document.getElementById('aiKeyInput').value = config.key;
  document.getElementById('aiKeyMask').textContent = maskApiKey(config.key);
  document.getElementById('aiBaseUrl').value = config.baseUrl;
  document.getElementById('aiProxyBase').value = config.proxyBase;
  document.getElementById('aiProxyToken').value = config.proxyToken;
  document.getElementById('aiOcrModel').value = config.ocrModel;
  document.getElementById('aiTextModel').value = config.textModel;
  document.getElementById('aiTtsModel').value = config.ttsModel;
  document.getElementById('aiVoice').value = config.voice;
  document.getElementById('aiVoiceEn').value = target === 'minimax' ? config.voiceEn : '';
  document.getElementById('aiAsrModel').value = config.asrModel;
  syncAiProviderFields(target);
  refreshAiHint(target);
}

function saveAiFromForm() {
  const provider = normalizeAiProvider(document.getElementById('aiProvider').value);
  const defaults = aiProviderDefaults(provider);
  const current = state.ai || defaultAiSettings();
  const providers = { ...(current.providers || {}) };
  providers[provider] = {
    key: document.getElementById('aiKeyInput').value.trim(),
    baseUrl: document.getElementById('aiBaseUrl').value.trim().replace(/\/+$/, '') || defaults.baseUrl,
    ocrModel: document.getElementById('aiOcrModel').value.trim() || defaults.ocrModel,
    textModel: document.getElementById('aiTextModel').value.trim() || defaults.textModel,
    ttsModel: document.getElementById('aiTtsModel').value.trim() || defaults.ttsModel,
    voice: document.getElementById('aiVoice').value.trim() || defaults.voice,
    voiceEn: provider === 'minimax' ? (document.getElementById('aiVoiceEn').value.trim() || defaults.voiceEn) : '',
    asrModel: document.getElementById('aiAsrModel').value.trim() || defaults.asrModel,
    proxyBase: document.getElementById('aiProxyBase').value.trim().replace(/\/+$/, ''),
    proxyToken: document.getElementById('aiProxyToken').value.trim(),
  };
  const settings = {
    ...current,
    provider,
    providers,
    voiceSplit: current.voiceSplit !== false,
    enabled: {
      ocr: document.getElementById('aiOcrToggle').checked,
      examples: document.getElementById('aiExamplesToggle').checked,
      tts: document.getElementById('aiTtsToggle').checked,
      asr: document.getElementById('aiAsrToggle').checked,
    },
  };
  applyActiveAiProvider(settings);
  persistAiSettings(settings);
  syncAiProviderFields(provider);
  refreshAiHint(provider);
  document.getElementById('aiKeyMask').textContent = maskApiKey(settings.key);
  showToast('AI 设置已保存');
}

function applyProviderPreset(provider) {
  fillAiForm(provider);
}

function applyTokenPlanPreset() {
  document.getElementById('aiProvider').value = 'dashscope';
  document.getElementById('aiBaseUrl').value = 'https://token-plan.cn-beijing.maas.aliyuncs.com';
  document.getElementById('aiTextModel').value = 'qwen3.8-flash';
  document.getElementById('aiOcrModel').value = 'qwen3.8-flash';
  document.getElementById('aiAsrModel').value = 'qwen-audio-3.0-asr-flash';
  document.getElementById('aiTtsToggle').checked = false;
  syncAiProviderFields('dashscope');
  const hint = document.getElementById('aiPlanHint');
  if (hint) {
    hint.hidden = false;
    hint.textContent = AI_TOKEN_PLAN_HINT;
  }
  showToast('已填入 Token Plan 预设，请保存');
}

async function testAiConnection() {
  const key = document.getElementById('aiKeyInput').value.trim();
  if (!key) {
    showToast('请先填写 API Key');
    return;
  }
  const provider = normalizeAiProvider(document.getElementById('aiProvider').value);
  const defaults = aiProviderDefaults(provider);
  const base = (document.getElementById('aiBaseUrl').value.trim() || defaults.baseUrl).replace(/\/+$/, '');
  const model = document.getElementById('aiTextModel').value.trim() || defaults.textModel;
  const payload = { model, messages: [{ role: 'user', content: '回复 OK' }], max_tokens: provider === 'minimax' ? 64 : 8 };
  if (provider === 'minimax') payload.reasoning_effort = 'low';
  showToast('正在测试连接…');
  try {
    const response = await fetch(base + aiChatPath(provider), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    showToast('连接成功');
  } catch (error) {
    showToast('连接失败：' + String(error?.message || '网络错误').slice(0, 40));
  }
}

function clearAiKey() {
  if (!confirm('清除本机保存的全部 API Key（阿里百炼 / DeepSeek / MiniMax）？AI 功能将停止使用。')) return;
  const settings = state.ai || defaultAiSettings();
  settings.key = '';
  const providers = settings.providers && typeof settings.providers === 'object' ? settings.providers : {};
  Object.keys(providers).forEach(name => {
    if (providers[name] && typeof providers[name] === 'object') providers[name].key = '';
  });
  persistAiSettings(settings);
  document.getElementById('aiKeyInput').value = '';
  document.getElementById('aiKeyMask').textContent = '未配置';
  showToast('已清除 API Key');
}

function openAccountModal() {
  renderAccountList();
  document.getElementById('accountNameInput').value = '';
  document.getElementById('accountModal').hidden = false;
  document.body.style.overflow = 'hidden';
}

function closeAccountModal() {
  document.getElementById('accountModal').hidden = true;
  document.body.style.overflow = '';
}

function renderAccountList() {
  const list = document.getElementById('accountList');
  if (!list) return;
  list.innerHTML = state.accounts.map(account => {
    const active = account.id === state.accountId;
    return `<div class="account-row${active ? ' is-current' : ''}">
      <button class="account-select" type="button" data-action="account-switch" data-id="${escapeHtml(account.id)}" aria-label="切换到账号 ${escapeHtml(account.name)}">
        <span class="account-avatar">${escapeHtml(account.name.slice(0, 1))}</span>
        <span class="account-meta"><strong>${escapeHtml(account.name)}</strong><small>${accountWordCount(account.id)} 个单词${active ? ' · 正在使用' : ''}</small></span>
        ${active ? '<span class="account-badge">当前</span>' : ''}
      </button>
      <button class="account-icon-button" type="button" data-action="account-rename" data-id="${escapeHtml(account.id)}" aria-label="重命名账号">改名</button>
      <button class="account-icon-button account-delete" type="button" data-action="account-delete" data-id="${escapeHtml(account.id)}" aria-label="删除账号">删除</button>
    </div>`;
  }).join('');
}

function createAccount(rawName) {
  const name = String(rawName || '').trim().slice(0, 12);
  if (!name) {
    showToast('请输入账号名称');
    return;
  }
  if (state.accounts.some(account => account.name === name)) {
    showToast('账号名称已存在');
    return;
  }
  if (state.accounts.length >= MAX_ACCOUNTS) {
    showToast(`最多支持 ${MAX_ACCOUNTS} 个账号`);
    return;
  }
  const account = { id: `acc-${uid()}`, name, createdAt: Date.now() };
  state.accounts.push(account);
  saveAccounts();
  switchAccount(account.id);
  showToast(`已切换到「${name}」，词库是空的，可以导入单词了`);
}

function renameAccount(id) {
  const account = state.accounts.find(item => item.id === id);
  if (!account) return;
  const raw = prompt('新的账号名称（最多 12 个字）', account.name);
  if (raw === null) return;
  const name = raw.trim().slice(0, 12);
  if (!name || name === account.name) return;
  if (state.accounts.some(item => item.id !== id && item.name === name)) {
    showToast('账号名称已存在');
    return;
  }
  account.name = name;
  saveAccounts();
  renderAccountList();
  render();
}

function deleteAccount(id) {
  const account = state.accounts.find(item => item.id === id);
  if (!account) return;
  if (state.accounts.length <= 1) {
    showToast('至少保留一个账号');
    return;
  }
  const count = accountWordCount(id);
  if (!confirm(`删除账号「${account.name}」及其中的 ${count} 个单词？此操作无法撤销，建议先导出备份。`)) return;
  localStorage.removeItem(accountWordsKey(id));
  state.accounts = state.accounts.filter(item => item.id !== id);
  saveAccounts();
  if (state.accountId === id) {
    switchAccount(state.accounts[0].id, { save: false });
  } else {
    renderAccountList();
  }
  showToast('账号已删除');
}

function loadDictationSettings() {
  try {
    const raw = localStorage.getItem(DICTATION_KEY);
    if (!raw) return;
    const settings = JSON.parse(raw);
    const interval = Number(settings.interval);
    if (Number.isFinite(interval) && interval >= 3 && interval <= 15) state.dictationInterval = Math.round(interval);
    if (settings.lang === 'zh') state.dictationLang = 'zh';
  } catch (error) {
    console.warn('读取听写设置失败', error);
  }
}

function saveDictationSettings() {
  try {
    localStorage.setItem(DICTATION_KEY, JSON.stringify({
      interval: state.dictationInterval,
      lang: state.dictationLang,
    }));
  } catch (error) {
    console.warn('保存听写设置失败', error);
  }
}

function seedWords() {
  const now = Date.now();
  const samples = [
    ['resilient', '/rɪˈzɪliənt/', 'adj.', '有韧性的；能复原的', 'She remained resilient through difficulty.', '她在困境中依然坚韧。', 'familiar', 2, now - 3 * DAY],
    ['deliberate', '/dɪˈlɪbərət/', 'adj.', '故意的；深思熟虑的', 'Every deliberate choice shapes your future.', '每一个深思熟虑的选择都在塑造你的未来。', 'learning', 0, now - 2 * DAY],
    ['ambiguous', '/æmˈbɪɡjuəs/', 'adj.', '模棱两可的；含糊的', 'The instructions were ambiguous and confusing.', '这些说明含糊不清，让人困惑。', 'learning', 0, now - DAY],
    ['thrive', '/θraɪv/', 'v.', '茁壮成长；兴旺', 'Plants thrive with enough light and care.', '植物有足够的光照和照料就会茁壮成长。', 'familiar', 3, now - 5 * DAY],
    ['subtle', '/ˈsʌtl/', 'adj.', '微妙的；不易察觉的', 'There was a subtle change in her tone.', '她的语气发生了微妙的变化。', 'learning', 1, now - 4 * DAY],
    ['curiosity', '/ˌkjʊriˈɑːsəti/', 'n.', '好奇心；求知欲', 'Curiosity is the beginning of discovery.', '好奇心是发现的起点。', 'mastered', 7, now - 12 * DAY],
    ['venture', '/ˈventʃər/', 'n./v.', '冒险；企业', 'They decided to venture into unknown territory.', '他们决定踏入未知领域。', 'familiar', 4, now - 8 * DAY],
    ['vivid', '/ˈvɪvɪd/', 'adj.', '生动的；鲜明的', 'The book gives a vivid picture of the city.', '这本书生动地描绘了这座城市。', 'learning', 0, now - 6 * 3600000],
    ['nurture', '/ˈnɜːrtʃər/', 'v.', '养育；培养', 'Good habits are nurtured over time.', '好习惯是长期培养出来的。', 'learning', 0, now - 3 * 3600000],
    ['obstacle', '/ˈɑːbstəkl/', 'n.', '障碍；阻碍', 'Every obstacle is a chance to learn.', '每一个障碍都是学习的机会。', 'learning', 0, now - 3600000],
  ];
  return samples.map((item, index) => ({
    id: `demo-${index + 1}`,
    word: item[0], phonetic: item[1], pos: item[2], meaning: item[3],
    exampleEn: item[4], exampleZh: item[5], status: item[6], reviewStep: item[7],
    learnedAt: item[8], nextReview: item[6] === 'mastered' ? now + 60 * DAY : (index > 2 && index < 7 ? now + (index - 4) * DAY : now - (10 - index) * 60000),
    source: 'demo', notes: '', syllables: SYLLABLE_OVERRIDES[item[0]] || '', history: [],
  }));
}

function showToast(message) {
  clearTimeout(toastTimer);
  toastElement.textContent = message;
  toastElement.classList.add('show');
  toastTimer = setTimeout(() => toastElement.classList.remove('show'), 2600);
}

function statusPill(word) {
  if (word.status === 'mastered') return '<span class="status-pill status-mastered">熟练</span>';
  if (Number(word.nextReview) <= Date.now()) return '<span class="status-pill status-due">待复习</span>';
  return `<span class="status-pill status-${word.status}">${STATUS_LABELS[word.status] || '学习中'}</span>`;
}

function syllableParts(word) {
  const custom = String(word.syllables || '').trim();
  if (custom) {
    const parts = custom.split(/\s*[·|/]\s*|\s+-\s+/).map(part => part.trim()).filter(Boolean);
    if (parts.length) return parts;
  }

  const value = String(word.word || '').trim();
  const override = SYLLABLE_OVERRIDES[value.toLowerCase()];
  if (override) return override.split('·');
  if (!syllableHyphenator || !/^[A-Za-z]+$/.test(value)) return [value];
  const parts = syllableHyphenator.hyphenate(value);
  return parts.length ? parts : [value];
}

function wordCard(word) {
  const parts = syllableParts(word);
  const syllables = parts.map(escapeHtml).join('<span class="syllable-separator">·</span>');
  return `<button class="word-card" type="button" data-action="detail" data-id="${escapeHtml(word.id)}" aria-label="查看单词 ${escapeHtml(word.word)} 的详情">
    <span class="word-card-top"><span class="word-pos">${escapeHtml(word.pos || 'WORD')}</span>${statusPill(word)}</span>
    <span class="word-card-word">${escapeHtml(word.word)}</span>
    <span class="syllable-line" title="音节划分仅供参考">${syllables}</span>
    <span class="word-card-phonetic">${escapeHtml(word.phonetic || '点击查看详情')}</span>
    <span class="word-card-meaning">${escapeHtml(meaningStatus(word))}</span>
  </button>`;
}

function wordRow(word) {
  return `<div class="word-row-wrap">
    <button class="word-row" type="button" data-action="detail" data-id="${escapeHtml(word.id)}" aria-label="查看单词 ${escapeHtml(word.word)} 的详情">
      <span class="word-main">
        <span class="word-line"><span class="word-en">${escapeHtml(word.word)}</span><span class="word-phonetic">${escapeHtml(word.phonetic || '')}</span></span>
        <span class="word-meaning">${escapeHtml(meaningStatus(word))}</span>
      </span>
      ${statusPill(word)}
      <svg class="row-arrow"><use href="#i-arrow"/></svg>
    </button>
    <button class="word-row-delete" type="button" data-action="delete-word" data-id="${escapeHtml(word.id)}" aria-label="删除单词 ${escapeHtml(word.word)}"><svg><use href="#i-trash"/></svg></button>
  </div>`;
}

const EXPORT_MODES = {
  mastery: {
    title: '掌握程度计划',
    description: '按实际复习进度判断今天是否到期，已熟练单词不导出。',
  },
  imported: {
    title: '导入日期计划',
    description: '忽略掌握程度，按导入时间计算固定复习节点。',
  },
};

function reviewSchedule(word, mode) {
  const learnedAt = Number(word.learnedAt) || Date.now();
  if (mode === 'imported') {
    return INTERVALS.filter(offset => offset > 0).map((offset, index) => ({
      at: learnedAt + offset,
      label: offset < DAY ? `导入后${offset < 3600000 ? `${offset / 60000} 分钟` : `${offset / 3600000} 小时`}` : `导入后${offset / DAY} 天`,
      step: index,
    }));
  }
  const step = Math.max(0, Number(word.reviewStep || 0));
  const current = { at: Number(word.nextReview) || learnedAt + INTERVALS[step], label: `当前第 ${step + 1} 阶段`, step };
  const remaining = INTERVALS.slice(step + 1).filter(offset => offset > 0).map((offset, index) => ({
    at: (Number(word.nextReview) || learnedAt) + offset,
    label: `第 ${step + index + 2} 阶段`,
    step: step + index + 1,
  }));
  return [current, ...remaining];
}

function wordsForTodayReview(mode, now = new Date()) {
  const todayEnd = startOfDay(now).getTime() + DAY;
  return state.words
    .filter(word => {
      if (mode === 'mastery' && word.status === 'mastered') return false;
      return reviewSchedule(word, mode).some(schedule => schedule.at < todayEnd);
    })
    .map(word => ({
      word,
      dueAt: Math.min(...reviewSchedule(word, mode).filter(schedule => schedule.at < todayEnd).map(schedule => schedule.at)),
    }))
    .sort((a, b) => a.dueAt - b.dueAt)
    .map(item => item.word);
}

function exportReviewSchedule(word, mode, now = new Date()) {
  const schedules = reviewSchedule(word, mode);
  const todayStart = startOfDay(now).getTime();
  const todayEnd = todayStart + DAY;
  const overdue = schedules.filter(schedule => schedule.at < todayStart);
  const today = schedules.filter(schedule => schedule.at >= todayStart && schedule.at < todayEnd);
  if (!overdue.length) return today;
  const due = today[0] || overdue[overdue.length - 1];
  return [{ at: Math.max(now.getTime(), todayStart), label: `今日补复习 · ${due.label}`, step: due.step }];
}

const PRINT_ROWS_PER_PAGE = 40;

function paginatePrintEntries(groupEntries) {
  const entries = groupEntries.flatMap(([, items]) => items);
  const pages = [];
  for (let offset = 0; offset < entries.length; offset += PRINT_ROWS_PER_PAGE) {
    pages.push(entries.slice(offset, offset + PRINT_ROWS_PER_PAGE));
  }
  return pages;
}

function printWordRow({ word, schedule }, index) {
  const status = STATUS_LABELS[word.status] || '学习中';
  const reviewDate = new Intl.DateTimeFormat('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(schedule.at));
  return `<tr class="print-word-row">
    <td class="print-col-index">${String(index + 1).padStart(2, '0')}</td>
    <td class="print-col-word"><strong>${escapeHtml(word.word)}</strong><span>${escapeHtml(word.phonetic || '暂无音标')}${word.pos ? ` · ${escapeHtml(word.pos)}` : ''}</span></td>
    <td class="print-col-meaning"><span>${escapeHtml(word.meaning || '待补充中文释义')}</span></td>
    <td class="print-col-schedule"><strong>${reviewDate}</strong><span>${escapeHtml(schedule.label)}</span></td>
    <td class="print-col-status"><strong>${escapeHtml(status)}</strong><span>导入 ${escapeHtml(dayKey(word.learnedAt))}</span></td>
  </tr>`;
}

async function exportTodayPdf() {
  const now = new Date();
  const mode = document.querySelector('input[name="exportMode"]:checked')?.value || 'mastery';
  const modeInfo = EXPORT_MODES[mode];
  const words = wordsForTodayReview(mode, now);
  if (!words.length) {
    showToast('今天没有需要复习的单词');
    return;
  }
  const groups = new Map();
  words.forEach(word => {
    exportReviewSchedule(word, mode, now).forEach(schedule => {
      const key = dayKey(schedule.at);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push({ word, schedule });
    });
  });
  const dateText = new Intl.DateTimeFormat('zh-CN', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' }).format(now);
  const sheet = document.getElementById('printSheet');
  const pages = paginatePrintEntries([...groups.entries()].sort(([a], [b]) => a.localeCompare(b)));
  sheet.innerHTML = pages.map((entries, pageIndex) => `<article class="print-page">
    <header class="print-header">
      <div><p class="print-brand">词刻 <span>WordMark</span></p><h1>今日复习清单</h1><p class="print-date">${escapeHtml(dateText)} · ${escapeHtml(modeInfo.title)}</p></div>
      <div class="print-summary"><strong>${words.length}</strong><span>今日待复习</span><small>第 ${pageIndex + 1} / ${pages.length} 页 · 本页 ${entries.length} 词</small></div>
    </header>
    <table class="print-word-table">
      <colgroup><col class="print-col-index"><col class="print-col-word"><col class="print-col-meaning"><col class="print-col-schedule"><col class="print-col-status"></colgroup>
      <thead><tr><th>#</th><th>单词 / 音标</th><th>中文释义</th><th>复习时间 / 阶段</th><th>状态 / 导入日期</th></tr></thead>
      <tbody>${entries.map(printWordRow).join('')}</tbody>
    </table>
    <footer class="print-footer">词刻 WordMark · 每天一点，记住更多 · 每页最多 ${PRINT_ROWS_PER_PAGE} 词</footer>
  </article>`).join('');
  sheet.setAttribute('aria-hidden', 'false');
  closeExportModal();
  if (typeof window.html2pdf !== 'function') {
    showToast('PDF 组件未加载，请刷新页面后重试');
    return;
  }
  const button = document.querySelector('[data-action="export-pdf-confirm"]');
  const originalLabel = button.textContent;
  button.disabled = true;
  button.textContent = '正在生成 PDF…';
  sheet.classList.add('pdf-rendering');
  document.body.style.overflow = 'hidden';
  showToast('正在生成 PDF，请稍候…');
  try {
    await new Promise(resolve => setTimeout(resolve, 100));
    const filename = `词刻-今日复习计划-${modeInfo.title}-${dayKey(now)}.pdf`;
    const blob = await window.html2pdf().set({
      margin: [8, 8, 8, 8],
      image: { type: 'jpeg', quality: 0.98 },
      html2canvas: { scale: 2, useCORS: true, backgroundColor: '#ffffff', windowWidth: 794, scrollX: 0, scrollY: 0 },
      jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
      pagebreak: { mode: ['css', 'legacy'] },
    }).from(sheet).outputPdf('blob');
    if (pdfDownloadUrl) URL.revokeObjectURL(pdfDownloadUrl);
    pdfDownloadUrl = URL.createObjectURL(blob);
    try {
      pdfFile = new File([blob], filename, { type: 'application/pdf' });
    } catch {
      pdfFile = null;
    }
    const downloadLink = document.getElementById('pdfDownloadLink');
    downloadLink.href = pdfDownloadUrl;
    downloadLink.download = filename;
    document.getElementById('pdfShareButton').hidden = !pdfFile || !navigator.canShare?.({ files: [pdfFile] });
    openPdfReadyModal();
    const link = document.createElement('a');
    link.href = pdfDownloadUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    showToast('PDF 已生成；若未自动下载，请点击“下载 PDF”');
  } catch (error) {
    console.warn('PDF 生成失败', error);
    showToast('PDF 生成失败，请重试');
  } finally {
    sheet.classList.remove('pdf-rendering');
    sheet.setAttribute('aria-hidden', 'true');
    if (document.getElementById('pdfReadyModal').hidden) document.body.style.overflow = '';
    button.disabled = false;
    button.textContent = originalLabel;
  }
}

function openExportModal() {
  if (!state.words.length) {
    showToast('词库还是空的，先添加单词吧');
    return;
  }
  document.getElementById('exportModal').hidden = false;
  document.body.style.overflow = 'hidden';
}

function closeExportModal() {
  document.getElementById('exportModal').hidden = true;
  document.body.style.overflow = '';
}

function openPdfReadyModal() {
  document.getElementById('pdfReadyModal').hidden = false;
  document.body.style.overflow = 'hidden';
}

function closePdfReadyModal() {
  document.getElementById('pdfReadyModal').hidden = true;
  document.body.style.overflow = '';
  if (pdfDownloadUrl) URL.revokeObjectURL(pdfDownloadUrl);
  pdfDownloadUrl = '';
  pdfFile = null;
}

async function sharePdf() {
  if (!pdfFile) return;
  try {
    await navigator.share({ files: [pdfFile], title: '词刻今日复习计划' });
  } catch (error) {
    if (error.name !== 'AbortError') showToast('分享失败，请使用“下载 PDF”');
  }
}

function reviewSpeechKey(word) {
  if (!word) return null;
  if (state.reviewMode === 'choiceSpelling' || state.reviewMode === 'choiceLetters') {
    const answered = state.reviewSession?.choiceAnswers.has(choiceQuestionKey(word.id, state.reviewMode));
    return answered ? `${word.id}:${state.reviewMode}-result` : null;
  }
  return `${word.id}:visible`;
}

function renderNav() {
  const nav = document.getElementById('appNav');
  if (!nav) return;
  nav.hidden = state.route === 'subjects';
  const items = NAV_ITEMS[state.subject === 'cn' ? 'cn' : 'en'];
  nav.style.gridTemplateColumns = `repeat(${items.length}, 1fr)`;
  nav.innerHTML = items.map(item => {
    const active = item.route === state.route || (state.route === 'chinese' && item.route === 'cn-home');
    const badge = item.badge === 'due' ? '<b class="due-badge" id="navDueBadge" hidden>0</b>'
      : item.badge === 'cnDue' ? '<b class="due-badge" id="navCnBadge" hidden>0</b>' : '';
    const icon = item.center
      ? `<span class="scan-nav-icon"><svg><use href="#${item.icon}"/></svg></span>`
      : `<svg><use href="#${item.icon}"/></svg>`;
    return `<button class="nav-item${item.center ? ' scan-nav' : ''}${active ? ' active' : ''}" type="button" data-route="${item.route}">${icon}<span>${item.label}</span>${badge}</button>`;
  }).join('');
}

function render() {
  const due = dueWords();
  renderNav();
  const routeChanged = state.route !== state.lastRenderedRoute;
  state.lastRenderedRoute = state.route;
  if (routeChanged) {
    main.classList.remove('route-enter');
    void main.offsetWidth;
    main.classList.add('route-enter');
    clearTimeout(state.viewEnterTimer);
    state.viewEnterTimer = setTimeout(() => main.classList.remove('route-enter'), 400);
  }
  document.body.classList.toggle('review-active', state.route === 'review' || ((state.route === 'chinese' || state.route === 'cn-dictation') && Boolean(state.cnSession)));
  renderVoiceModal();
  document.body.classList.toggle('review-summary-active', state.route === 'review' && Boolean(state.reviewSummary));
  const badge = document.getElementById('navDueBadge');
  if (badge) {
    badge.textContent = due.length;
    badge.hidden = due.length === 0;
  }
  const cnBadge = document.getElementById('navCnBadge');
  if (cnBadge) {
    const cnDue = cnDueEntries().length;
    cnBadge.textContent = cnDue;
    cnBadge.hidden = cnDue === 0;
  }

  if (state.route === 'today') main.innerHTML = todayView(due);
  else if (state.route === 'review') main.innerHTML = reviewView();
  else if (state.route === 'library') main.innerHTML = libraryView();
  else if (state.route === 'stats') main.innerHTML = statsView();
  else if (state.route === 'scan') main.innerHTML = scanView();
  else if (state.route === 'chinese' || state.route === 'cn-home') main.innerHTML = cnHomeView();
  else if (state.route === 'cn-dictation') main.innerHTML = cnDictationRouteView();
  else if (state.route === 'cn-relations') main.innerHTML = cnRelationsView();
  else if (state.route === 'cn-book') main.innerHTML = cnBookView();
  else if (state.route === 'cn-poems') main.innerHTML = cnPoemsView();
  else if (state.route === 'cn-progress') main.innerHTML = cnProgressView();
  else if (state.route === 'subjects') main.innerHTML = subjectsView();

  if (state.route === 'review') {
    if (state.reviewSession?.dictation) {
      state.lastSpokenReviewKey = null;
    } else {
      const word = currentReviewWord();
      const speechKey = reviewSpeechKey(word);
      if (speechKey && speechKey !== state.lastSpokenReviewKey) {
        state.lastSpokenReviewKey = speechKey;
        speak(word.word);
      } else if (!speechKey) {
        state.lastSpokenReviewKey = null;
      }
    }
  }

  if (state.cameraStream && state.route === 'scan') {
    const video = document.getElementById('cameraVideo');
    if (video) {
      video.srcObject = state.cameraStream;
      video.play().catch(() => {});
    }
  }
}

function todayView(due) {
  const cnDue = cnDueEntries().length;
  const todayWords = state.words.filter(word => isToday(word.learnedAt));
  const learnedToday = todayWords.length;
  const goal = 10;
  const progress = Math.min(100, Math.round(learnedToday / goal * 100));
  const mastered = state.words.filter(word => word.status === 'mastered').length;
  const list = learnedToday ? todayWords.slice(-4).reverse() : due.slice(0, 4);
  const now = new Date();
  const learnedByDay = new Map();
  state.words.forEach(word => {
    const key = dayKey(word.learnedAt);
    learnedByDay.set(key, (learnedByDay.get(key) || 0) + 1);
  });
  const calendarDate = state.calendarMonth;
  const monthStart = new Date(calendarDate.getFullYear(), calendarDate.getMonth(), 1);
  const gridStart = new Date(monthStart);
  gridStart.setDate(gridStart.getDate() - ((gridStart.getDay() + 6) % 7));
  const monthDays = new Date(calendarDate.getFullYear(), calendarDate.getMonth() + 1, 0).getDate();
  const cellCount = Math.ceil((((monthStart.getDay() + 6) % 7) + monthDays) / 7) * 7;
  const weekLabels = ['一', '二', '三', '四', '五', '六', '日'];
  const calendar = Array.from({ length: cellCount }, (_, index) => {
    const date = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + index);
    const key = dayKey(date);
    const count = learnedByDay.get(key) || 0;
    const classes = [
      'calendar-day',
      date.getMonth() === calendarDate.getMonth() ? '' : 'outside',
      key === dayKey(now) ? 'today' : '',
      count ? 'has-words' : '',
    ].filter(Boolean).join(' ');
    const label = `${date.getMonth() + 1}月${date.getDate()}日，学习${count}个单词`;
    return `<button type="button" class="${classes}" data-action="day" data-date="${key}" data-count="${count}" aria-label="${label}"><span>${date.getDate()}</span><small>${count} 词</small></button>`;
  }).join('');
  const currentMonth = calendarDate.getFullYear() === now.getFullYear() && calendarDate.getMonth() === now.getMonth();

  return `<section class="view">
    <div class="section-heading"><div><p class="eyebrow">TODAY'S PRACTICE</p><h2>今天，也向前一步</h2><button class="account-chip" type="button" data-action="switch-account" aria-label="切换学习账号"><svg><use href="#i-user"/></svg><span>${escapeHtml(currentAccount().name)}</span><svg class="account-chip-arrow"><use href="#i-chevron-right"/></svg></button></div><button class="text-button" data-action="route" data-route="subjects">切换学科</button></div>
    <article class="hero-card">
      <div class="hero-top">
        <div><p class="hero-label">${due.length ? '今日待复习' : '今日复习已完成'}</p><p class="hero-number">${due.length}<small>个单词</small></p></div>
        <div class="ring-progress" style="--progress:${progress}"><span>${learnedToday}<small> / ${goal}</small></span></div>
      </div>
      <p class="hero-copy">${due.length ? '趁记忆还新鲜，用几分钟完成今天的复习。' : '做得很好。可以扫描新内容，继续扩充你的词库。'}</p>
      <div class="hero-actions">
        <button class="primary-button" data-action="route" data-route="review">${due.length ? '开始复习' : '查看复习'}<svg><use href="#i-arrow"/></svg></button>
        <button class="secondary-button" data-action="route" data-route="scan">添加单词</button>
      </div>
    </article>
    <div class="quick-grid">
      <button class="quick-card" data-action="route" data-route="scan"><span class="quick-icon"><svg><use href="#i-plus"/></svg></span><strong>添加单词</strong><small>拍照 · 语音 · 粘贴</small></button>
      <button class="quick-card" data-action="dictation-entry"><span class="quick-icon"><svg><use href="#i-volume"/></svg></span><strong>听写练习</strong><small>自动报词，写在本子上</small></button>
    </div>
    <button class="cn-entry" type="button" data-action="route" data-route="chinese">
      <span class="cn-entry-icon"><svg><use href="#i-book"/></svg></span>
      <span class="cn-entry-copy"><strong>语文 · 四年级上册</strong><small>古诗文 · 生字 · 词语${cnDue ? ` · 今日到期 ${cnDue} 词` : ''}</small></span>
      <svg class="row-arrow"><use href="#i-chevron-right"/></svg>
    </button>
    <section>
      <div class="section-heading"><div><h2>学习日历</h2><p>每天学过的词，都算数</p></div></div>
      <div class="calendar-card">
        <div class="calendar-toolbar">
          <button type="button" class="calendar-nav" data-action="calendar-month" data-offset="-1" aria-label="上个月"><svg><use href="#i-chevron-left"/></svg></button>
          <div class="calendar-title"><strong>${calendarDate.getFullYear()} 年 ${calendarDate.getMonth() + 1} 月</strong>${currentMonth ? '<span>本月</span>' : '<button type="button" class="text-button" data-action="calendar-today">回到本月</button>'}</div>
          <button type="button" class="calendar-nav" data-action="calendar-month" data-offset="1" aria-label="下个月"><svg><use href="#i-chevron-right"/></svg></button>
        </div>
        <div class="calendar-weekdays">${weekLabels.map(label => `<span>周${label}</span>`).join('')}</div>
        <div class="calendar-grid">${calendar}</div>
        <div class="calendar-legend"><span><i></i>有学习记录</span><small>点击日期查看当天单词</small></div>
      </div>
    </section>
    <section>
      <div class="section-heading"><div><h2>${learnedToday ? '今日新词' : due.length ? '即将复习' : '最近学习'}</h2><p>${learnedToday ? `今天已经记录 ${learnedToday} 个单词` : '点击单词查看详细释义与例句'}</p></div><div class="section-actions"><button class="text-button print-button" type="button" data-action="export-pdf" aria-label="导出今日需要复习单词的 PDF 复习计划"><svg><use href="#i-download"/></svg>导出PDF</button><button class="text-button" data-action="route" data-route="library">全部</button></div></div>
      <div class="word-card-grid">${list.length ? list.map(wordCard).join('') : '<div class="card empty-state" style="grid-column:1/-1"><div class="empty-icon"><svg><use href="#i-book"/></svg></div><h3>词库还是空的</h3><p>拍照、语音或粘贴，先加第一个单词。</p><button class="primary-button" data-action="route" data-route="scan">添加单词</button></div>'}</div>
    </section>
  </section>`;
}

function startReviewSession(mode = state.reviewMode) {
  clearReviewFinishTimer();
  clearDictationTimer();
  stopPronunciation();
  state.reviewMode = normalizeReviewMode(mode);
  state.reviewSession = {
    ids: dueWords().map(word => word.id),
    index: 0,
    rated: new Set(),
    startedAt: Date.now(),
    results: new Map(),
    choiceQuestions: new Map(),
    choiceAnswers: new Map(),
    letterTyped: new Map(),
  };
  state.reviewSummary = null;
  state.lastSpokenReviewKey = null;
}

function clearDictationTimer() {
  if (state.dictationTimer) clearTimeout(state.dictationTimer);
  state.dictationTimer = null;
}

function startDictationSession() {
  const words = dictationPickedWords();
  if (!words.length) return;
  clearDictationTimer();
  clearChoiceAdvanceTimer();
  clearReviewFinishTimer();
  stopPronunciation();
  state.reviewSession = {
    dictation: true,
    ids: words.map(word => word.id),
    index: 0,
    interval: Math.round(state.dictationInterval) * 1000,
    lang: state.dictationLang === 'zh' ? 'zh' : 'en',
    playing: true,
    done: false,
    ratings: new Map(),
    rated: new Set(),
  };
  state.lastSpokenReviewKey = null;
  render();
  dictateSpeakCurrent();
  dictateSchedule();
}

function dictateCurrentWord() {
  const session = state.reviewSession;
  if (!session?.dictation) return null;
  return state.words.find(word => word.id === session.ids[session.index]) || null;
}

function dictateSpeakCurrent() {
  const session = state.reviewSession;
  const word = dictateCurrentWord();
  if (!word) return;
  if (session?.lang === 'zh' && hasChineseText(word.meaning)) {
    speakChinese(word.meaning);
    return;
  }
  speak(word.word);
}

function dictateSchedule() {
  const session = state.reviewSession;
  if (!session?.dictation || session.done || !session.playing) return;
  clearDictationTimer();
  state.dictationTimer = setTimeout(() => {
    state.dictationTimer = null;
    dictateAdvance();
  }, session.interval);
}

function dictateAdvance() {
  const session = state.reviewSession;
  if (!session?.dictation || session.done || !session.playing) return;
  if (session.index >= session.ids.length - 1) {
    session.done = true;
    session.playing = false;
    stopPronunciation();
    render();
    return;
  }
  session.index += 1;
  render();
  dictateSpeakCurrent();
  dictateSchedule();
}

function toggleDictation() {
  const session = state.reviewSession;
  if (!session?.dictation || session.done) return;
  session.playing = !session.playing;
  if (session.playing) {
    render();
    dictateSpeakCurrent();
    dictateSchedule();
  } else {
    clearDictationTimer();
    stopPronunciation();
    render();
  }
}

function repeatDictation() {
  const session = state.reviewSession;
  if (!session?.dictation || session.done) return;
  dictateSpeakCurrent();
  if (session.playing) dictateSchedule();
}

function moveDictation(delta) {
  const session = state.reviewSession;
  if (!session?.dictation || session.done) return;
  const next = Math.max(0, Math.min(session.ids.length - 1, session.index + delta));
  if (next === session.index) return;
  session.index = next;
  render();
  dictateSpeakCurrent();
  if (session.playing) dictateSchedule();
}

function rateDictationAnswer(id, rating) {
  const session = state.reviewSession;
  if (!session?.dictation || !session.done || !['again', 'good'].includes(rating)) return;
  const word = state.words.find(item => item.id === id);
  if (!word) return;
  session.ratings.set(id, rating);
  const list = document.querySelector('.dictation-done-list');
  const scrollTop = list ? list.scrollTop : 0;
  render();
  const nextList = document.querySelector('.dictation-done-list');
  if (nextList && scrollTop) nextList.scrollTop = scrollTop;
}

function finalizeDictationRatings() {
  const session = state.reviewSession;
  if (!session?.dictation) return false;
  let changed = false;
  for (const [id, rating] of session.ratings) {
    if (session.rated.has(id)) continue;
    const word = state.words.find(item => item.id === id);
    if (!word) continue;
    applyReviewRating(word, rating);
    session.rated.add(id);
    changed = true;
  }
  if (changed) saveWords();
  return changed;
}

function stopDictation() {
  const session = state.reviewSession;
  if (!session?.dictation || session.done) return;
  session.done = true;
  session.playing = false;
  clearDictationTimer();
  stopPronunciation();
  render();
}

function currentReviewWord() {
  const session = state.reviewSession;
  if (!session) return null;
  return state.words.find(word => word.id === session.ids[session.index]) || null;
}

function shuffleArray(items) {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [result[index], result[swapIndex]] = [result[swapIndex], result[index]];
  }
  return result;
}

const CHOICE_MODES = new Set(['choiceMeaning', 'choiceSpelling', 'choiceLetters']);

function normalizeReviewMode(mode) {
  if (mode === 'choice') return 'choiceMeaning';
  return ['en', 'zh', 'choiceMeaning', 'choiceSpelling', 'choiceLetters'].includes(mode) ? mode : 'en';
}

function isChoiceMode(mode = state.reviewMode) {
  return CHOICE_MODES.has(mode);
}

function choiceQuestionKey(wordId, mode = state.reviewMode) {
  return `${normalizeReviewMode(mode)}:${wordId}`;
}

function conciseChoiceMeaning(value) {
  const text = String(value || '').split(/[；;]/)[0].trim();
  if (text.length < 2 || text.length > 18) return '';
  if (!/^[一-龥，、·！？]+$/.test(text)) return '';
  return text;
}

function normalizeChoiceSpelling(value) {
  const text = String(value || '').trim().replace(/\s+/g, ' ');
  if (text.length < 2 || text.length > 24) return '';
  const tokens = text.split(' ');
  if (tokens.length > 3) return '';
  if (!tokens.every(token => /^[A-Za-z][A-Za-z'-]*$/.test(token))) return '';
  return text;
}

function createDictionaryDistractors() {
  const values = [];
  for (const entry of Object.values(window.WORDMARK_ZH_DICT || {})) {
    const translation = conciseChoiceMeaning(Array.isArray(entry) ? entry[0] : entry);
    if (translation) values.push(translation);
  }
  return shuffleArray([...new Set(values)]).slice(0, 500);
}

function createDictionaryWordDistractors() {
  const values = Object.keys(window.WORDMARK_ZH_DICT || {}).map(normalizeChoiceSpelling).filter(Boolean);
  return shuffleArray([...new Set(values)]).slice(0, 800);
}

let dictionaryDistractors = null;
let dictionaryWordDistractors = null;

function getMeaningChoiceOptions(word, session) {
  const answer = String(word.meaning || '').trim();
  const key = choiceQuestionKey(word.id, 'choiceMeaning');
  if (!answer) return null;
  const saved = session.choiceQuestions.get(key);
  if (saved && saved.answer === answer && saved.options.includes(answer)) return saved;

  const libraryDistractors = state.words
    .filter(item => item.id !== word.id && item.meaning && item.meaning !== answer)
    .map(item => item.meaning);
  const textbookDistractors = Object.values(textbookMeaningIndex);
  if (!dictionaryDistractors) dictionaryDistractors = createDictionaryDistractors();
  const distractorPool = [...libraryDistractors, ...textbookDistractors, ...dictionaryDistractors]
    .map(conciseChoiceMeaning)
    .filter((value, index, all) => value && value !== answer && all.indexOf(value) === index);
  const distractors = shuffleArray(distractorPool).slice(0, 3);
  const fallbackMeanings = ['学习', '朋友', '动物', '颜色', '食物', '学校', '运动', '天气'];
  for (const candidate of fallbackMeanings) {
    if (distractors.length >= 3) break;
    if (candidate !== answer && !distractors.includes(candidate)) distractors.push(candidate);
  }
  const options = shuffleArray([answer, ...distractors]);
  const question = { answer, options };
  session.choiceQuestions.set(key, question);
  return question;
}

function getSpellingChoiceOptions(word, session) {
  const answer = normalizeChoiceSpelling(word.word);
  const key = choiceQuestionKey(word.id, 'choiceSpelling');
  if (!answer) return null;
  const saved = session.choiceQuestions.get(key);
  if (saved && saved.answer === answer && saved.options.includes(answer)) return saved;

  const libraryDistractors = state.words.filter(item => item.id !== word.id && !isSentenceEntry(item.word)).map(item => item.word);
  const textbookDistractors = Object.keys(textbookMeaningIndex);
  if (!dictionaryWordDistractors) dictionaryWordDistractors = createDictionaryWordDistractors();
  const distractorPool = [...libraryDistractors, ...textbookDistractors, ...dictionaryWordDistractors]
    .map(normalizeChoiceSpelling)
    .filter((value, index, all) => value && value.toLowerCase() !== answer.toLowerCase() && all.indexOf(value) === index);
  const answerWords = answer.split(' ').length;
  const distractors = shuffleArray(distractorPool)
    .sort((a, b) => {
      const shapeGap = Math.abs(a.split(' ').length - answerWords) - Math.abs(b.split(' ').length - answerWords);
      if (shapeGap !== 0) return shapeGap;
      return Math.abs(a.length - answer.length) - Math.abs(b.length - answer.length);
    })
    .slice(0, 3);
  while (distractors.length < 3) {
    const candidate = randomSpellingCandidate(answer);
    if (candidate !== answer.toLowerCase() && !distractors.includes(candidate)) distractors.push(candidate);
  }
  const options = shuffleArray([answer, ...distractors]);
  const question = { answer, options };
  session.choiceQuestions.set(key, question);
  return question;
}

function randomLetterGroup(length) {
  const letters = 'abcdefghijklmnopqrstuvwxyz';
  return Array.from({ length }, () => letters[Math.floor(Math.random() * letters.length)]).join('');
}

function randomSpellingCandidate(answer) {
  return String(answer).split(' ')
    .map(part => randomLetterGroup(Math.min(6, Math.max(2, part.length))))
    .join(' ');
}

function getLetterChoiceOptions(word, session) {
  const display = String(word.word || '').trim();
  const key = choiceQuestionKey(word.id, 'choiceLetters');
  const saved = session.choiceQuestions.get(key);
  if (saved && saved.answer && saved.display) return saved;
  session.letterTyped.delete(key);

  const groups = [...display.matchAll(/[A-Za-z]+/g)]
    .map(match => ({ text: match[0], index: match.index, letters: match[0].toLowerCase() }))
    .filter(group => group.text.length >= 2);
  if (!groups.length) return null;

  const chosen = groups[Math.floor(Math.random() * groups.length)];
  const gapLength = Math.min(4, chosen.text.length);
  const start = Math.floor(Math.random() * (chosen.text.length - gapLength + 1));
  const answer = chosen.letters.slice(start, start + gapLength);
  const maskedGroup = `${chosen.text.slice(0, start)}${'_'.repeat(gapLength)}${chosen.text.slice(start + gapLength)}`;
  const maskedDisplay = `${display.slice(0, chosen.index)}${maskedGroup}${display.slice(chosen.index + chosen.text.length)}`;

  const question = { answer, display: maskedDisplay, gapStart: chosen.index + start, gapLength };
  session.choiceQuestions.set(key, question);
  return question;
}

function getChoiceOptions(word, session, mode = state.reviewMode) {
  if (mode === 'choiceSpelling') return getSpellingChoiceOptions(word, session);
  if (mode === 'choiceLetters') return getLetterChoiceOptions(word, session);
  return getMeaningChoiceOptions(word, session);
}

function reviewCard(word) {
  const englishMode = state.reviewMode === 'en';
  const revealed = Boolean(state.reviewSession?.rated?.has(word.id));
  const meaningText = word.meaning || (state.meaningPending.has(word.id) ? '正在补充中文释义…' : '暂未记录中文释义');
  const errorText = !word.meaning && state.meaningErrors.has(word.id) && !state.meaningPending.has(word.id)
    ? `<p class="meaning-error" role="status">${escapeHtml(MEANING_ERROR_LABELS[state.meaningErrors.get(word.id)] || MEANING_ERROR_LABELS.unavailable)}</p>`
    : '';
  const actions = !word.meaning
    ? `<div class="meaning-actions"><button class="meaning-retry" type="button" data-action="retry-meaning" data-id="${escapeHtml(word.id)}" ${state.meaningPending.has(word.id) ? 'disabled' : ''}>${state.meaningPending.has(word.id) ? '正在获取…' : state.meaningErrors.has(word.id) ? '重试获取' : '获取中文释义'}</button><button class="meaning-edit" type="button" data-action="edit" data-id="${escapeHtml(word.id)}">手动补充</button></div>`
    : '';
  const wordClass = String(word.word).length > 18 ? 'flashcard-word is-long' : 'flashcard-word';
  const wordBlock = `<h3 class="${wordClass}">${escapeHtml(word.word)}</h3><p class="flashcard-phonetic">${escapeHtml(word.phonetic || '')}</p>`;
  let body;
  if (revealed) {
    body = `${wordBlock}<div class="answer-panel revealed-answer">
      <p class="answer-label">中文释义</p>
      <p class="answer-meaning">${escapeHtml(meaningText)}</p>
      ${errorText}
      ${word.definitionEn ? `<p class="answer-definition">${escapeHtml(word.definitionEn)}</p>` : ''}
      ${word.exampleEn || word.exampleZh ? '<p class="answer-label">例句</p>' : ''}
      ${word.exampleEn ? `<p class="answer-example">${escapeHtml(word.exampleEn)}</p>` : ''}
      ${word.exampleZh ? `<p class="answer-example-zh">${escapeHtml(word.exampleZh)}</p>` : ''}
      ${actions}
    </div>`;
  } else if (englishMode) {
    body = wordBlock;
  } else {
    body = `<div class="answer-panel chinese-answer"><p class="answer-meaning">${escapeHtml(meaningText)}</p>${errorText}${actions}</div>`;
  }
  return `<article class="flashcard ${englishMode ? 'english-mode' : 'chinese-mode'} ${word.definitionEn ? 'has-definition' : ''}">
    <div class="flashcard-top"><span>${englishMode ? `ENGLISH · ${escapeHtml(word.pos || 'WORD')}` : '中文释义'}</span>${englishMode ? `<button class="icon-button" data-action="speak" data-word="${escapeHtml(word.word)}" aria-label="朗读单词"><svg><use href="#i-volume"/></svg></button>` : ''}</div>
    <div class="flashcard-body">${body}</div>
  </article>`;
}

const QWERTY_ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];

function letterGapPrompt(choices, typed, answered, isCorrect) {
  const display = Array.from(String(choices.display || ''));
  const gapStart = Number(choices.gapStart || 0);
  const gapLength = Number(choices.gapLength || 0);
  const cells = display.map((char, index) => {
    if (index < gapStart || index >= gapStart + gapLength) {
      return char.trim()
        ? `<span class="letter-fixed">${escapeHtml(char)}</span>`
        : '<span class="letter-space" aria-hidden="true"></span>';
    }
    const position = index - gapStart;
    const letter = answered && isCorrect ? choices.answer[position] : String(typed[position] || '');
    const classes = ['letter-slot'];
    classes.push(letter ? 'is-filled' : 'is-empty');
    if (answered) {
      if (isCorrect) classes.push('is-correct');
      else if (letter && letter.toLowerCase() === choices.answer[position].toLowerCase()) classes.push('is-correct');
      else if (letter) classes.push('is-wrong');
    }
    return `<span class="${classes.join(' ')}">${escapeHtml(letter)}</span>`;
  }).join('');
  return `<h3 class="choice-missing-word letter-slots" role="group" aria-label="单词填空，${gapLength} 个字母待填">${cells}</h3>`;
}

function letterCorrectAnswerLine(choices) {
  const display = String(choices.display || '');
  const gapStart = Number(choices.gapStart || 0);
  const gapLength = Number(choices.gapLength || 0);
  return `<p class="letter-answer">正确拼写 <b class="letter-answer-word">${escapeHtml(display.slice(0, gapStart))}<span class="letter-answer-gap">${escapeHtml(choices.answer)}</span>${escapeHtml(display.slice(gapStart + gapLength))}</b></p>`;
}

function letterKeyboard(disabled) {
  const rows = QWERTY_ROWS.map((row, index) => {
    const keys = Array.from(row).map(letter => `<button class="key" type="button" data-action="letter-key" data-key="${letter}" ${disabled ? 'disabled' : ''}>${letter}</button>`).join('');
    const extra = index === QWERTY_ROWS.length - 1
      ? `<button class="key key-delete" type="button" data-action="letter-backspace" ${disabled ? 'disabled' : ''}>删除</button>`
      : '';
    return `<div class="keyboard-row">${keys}${extra}</div>`;
  }).join('');
  return `<div class="virtual-keyboard" role="group" aria-label="拼写字母键盘">${rows}</div>`;
}

function choiceReviewCard(word) {
  const session = state.reviewSession;
  const mode = normalizeReviewMode(state.reviewMode);
  const spellingLikeMode = mode === 'choiceSpelling' || mode === 'choiceLetters';
  const key = choiceQuestionKey(word.id, mode);
  const choices = getChoiceOptions(word, session, mode);
  const answer = session.choiceAnswers.get(key);
  const answered = answer !== undefined;
  const titles = { choiceMeaning: '选义题', choiceSpelling: '拼写题', choiceLetters: '字母题' };
  const title = titles[mode] || '选择题';
  const speakButton = spellingLikeMode && !answered
    ? '<button class="icon-button" type="button" disabled aria-label="答题后可听发音"><svg><use href="#i-volume"/></svg></button>'
    : `<button class="icon-button" type="button" data-action="speak" data-word="${escapeHtml(word.word)}" aria-label="朗读单词"><svg><use href="#i-volume"/></svg></button>`;

  if (!choices) {
    return `<article class="flashcard choice-card choice-fallback">
      <div class="flashcard-top"><span>${title} · ${escapeHtml(word.pos || 'WORD')}</span>${speakButton}</div>
      <div class="flashcard-body">
        <h3 class="flashcard-word">${escapeHtml(word.word)}</h3>
        <p class="flashcard-phonetic">${escapeHtml(word.phonetic || '')}</p>
        <p class="choice-unready">${escapeHtml(meaningStatus(word))}</p>
        <p class="choice-hint">这道题暂时出不了，可以直接进入下一题</p>
      </div>
    </article>`;
  }

  if (mode === 'choiceLetters') {
    const typed = answered ? String(answer.typed || '') : String(session.letterTyped.get(key) || '');
    const answerLine = answered && !answer.correct ? letterCorrectAnswerLine(choices) : '';
    return `<article class="flashcard choice-card letter-card">
      <div class="flashcard-top"><span>${title} · ${escapeHtml(word.pos || 'WORD')}</span>${speakButton}</div>
      <div class="flashcard-body">
        ${answerLine}
        ${letterGapPrompt(choices, typed, answered, answer && answer.correct)}
        <p class="choice-missing-hint">${escapeHtml(word.meaning || meaningStatus(word))}</p>
      </div>
    </article>
    <div class="keyboard-tray">${letterKeyboard(answered)}</div>`;
  }

  const longestOption = Math.max(...choices.options.map(option => option.length));
  const options = choices.options.map((option, index) => {
    let className = 'choice-option';
    if (mode === 'choiceSpelling') className += ' choice-option-english';
    if (answered) {
      if (option === choices.answer) className += ' is-correct';
      else if (index === answer.selected) className += ' is-wrong';
    }
    return `<button class="${className}" type="button" data-action="choice-answer" data-index="${index}" ${answered ? 'disabled' : ''}>${escapeHtml(option)}</button>`;
  }).join('');
  const prompt = mode === 'choiceSpelling'
    ? `<p class="choice-prompt">${escapeHtml(word.meaning)}</p>`
    : `<h3 class="flashcard-word">${escapeHtml(word.word)}</h3><p class="flashcard-phonetic">${escapeHtml(word.phonetic || '')}</p>`;

  return `<article class="flashcard choice-card">
    <div class="flashcard-top"><span>${title} · ${escapeHtml(word.pos || 'WORD')}</span>${speakButton}</div>
    <div class="flashcard-body">
      ${prompt}
      <div class="choice-options${longestOption > 12 ? ' has-long-option' : ''}">${options}</div>
    </div>
  </article>`;
}

const SETUP_MODES = [
  ['en', '英文', '看英文想中文'],
  ['zh', '中文', '看中文想英文'],
  ['choiceMeaning', '选义', '四选一中文释义'],
  ['choiceSpelling', '拼写', '四选一正确拼写'],
  ['choiceLetters', '字母', '键盘补全缺字母'],
  ['dictation', '听写', '自动报词 · 纸上听写'],
];

function dictationDayEntries() {
  const map = new Map();
  state.words.forEach(word => {
    const key = dayKey(word.learnedAt);
    map.set(key, (map.get(key) || 0) + 1);
  });
  const today = dayKey(Date.now());
  return [...map.entries()]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([key, count]) => {
      const [, month, day] = key.split('-').map(Number);
      return { key, label: key === today ? '今天' : `${month}/${day}`, count };
    });
}

function dictationPickedWords() {
  let words;
  if (state.dictationSource === 'free') {
    words = state.words.filter(word => state.dictationWords.has(word.id));
  } else if (state.dictationSource === 'due') {
    const due = new Set(dueWords({ includeSentences: true }).map(word => word.id));
    words = state.words.filter(word => due.has(word.id));
  } else {
    words = state.words.filter(word => state.dictationDays.has(dayKey(word.learnedAt)));
  }
  return words.slice().sort((a, b) => Number(a.learnedAt) - Number(b.learnedAt));
}

function reviewSetupView() {
  const due = dueWords();
  const selected = state.reviewMode;
  const modes = SETUP_MODES.map(([mode, label, desc]) => `<button class="mode-card ${selected === mode ? 'active' : ''}" type="button" data-action="setup-mode" data-mode="${mode}" aria-pressed="${selected === mode}"><strong>${label}</strong><small>${desc}</small></button>`).join('');
  return `<section class="view review-view review-setup">
    <div class="section-heading"><div><p class="eyebrow">REVIEW QUEUE</p><h2>到期复习</h2></div><span class="review-counter">选择模式</span></div>
    <div class="setup-card">
      <p class="setup-label">复习模式 · 开始后不可切换</p>
      <div class="mode-grid">${modes}</div>
    </div>
    ${selected === 'dictation' ? dictationSetupCard() : `<div class="setup-card">
      <p class="setup-due">本次将复习 <b>${due.length}</b> 个到期单词</p>
      ${due.length ? '' : '<p class="setup-empty">现在没有到期单词，可以切换到听写模式自由选词。</p>'}
      <button class="primary-button setup-start" type="button" data-action="review-start" ${due.length ? '' : 'disabled'}>开始复习</button>
    </div>`}
  </section>`;
}

function dictationSetupCard() {
  const picked = dictationPickedWords();
  const interval = state.dictationInterval;
  const source = state.dictationSource;
  const dayChips = dictationDayEntries().map(({ key, label, count }) => `<button class="day-chip ${state.dictationDays.has(key) ? 'active' : ''}" type="button" data-action="dictation-day" data-day="${key}" aria-pressed="${state.dictationDays.has(key)}"><b>${label}</b><small>${count} 词</small></button>`).join('');
  const wordRows = state.words.slice().sort((a, b) => Number(b.learnedAt) - Number(a.learnedAt)).map(word => `<button class="word-check ${state.dictationWords.has(word.id) ? 'active' : ''}" type="button" data-action="dictation-word" data-id="${escapeHtml(word.id)}" aria-pressed="${state.dictationWords.has(word.id)}"><span class="word-check-mark"></span><span class="word-check-text"><b>${escapeHtml(word.word)}</b><small>${escapeHtml(word.meaning || '')}</small></span></button>`).join('');
  return `<div class="setup-card">
    <div class="dictation-row"><span>间隔时间</span><div class="stepper"><button type="button" data-action="dictation-interval" data-delta="-1" aria-label="减少间隔">−</button><b>${interval} 秒</b><button type="button" data-action="dictation-interval" data-delta="1" aria-label="增加间隔">＋</button></div></div>
    <div class="dictation-row dictation-lang-row"><span>报词语言</span><div class="source-tabs dictation-lang-tabs" role="group" aria-label="听写报词语言"><button class="source-tab ${state.dictationLang === 'en' ? 'active' : ''}" type="button" data-action="dictation-lang" data-lang="en" aria-pressed="${state.dictationLang === 'en'}">英文</button><button class="source-tab ${state.dictationLang === 'zh' ? 'active' : ''}" type="button" data-action="dictation-lang" data-lang="zh" aria-pressed="${state.dictationLang === 'zh'}">中文</button></div></div>
    <div class="source-tabs" role="group" aria-label="听写选词方式"><button class="source-tab ${source === 'day' ? 'active' : ''}" type="button" data-action="dictation-source" data-source="day" aria-pressed="${source === 'day'}">按学习日期</button><button class="source-tab ${source === 'due' ? 'active' : ''}" type="button" data-action="dictation-source" data-source="due" aria-pressed="${source === 'due'}">按到期单词</button><button class="source-tab ${source === 'free' ? 'active' : ''}" type="button" data-action="dictation-source" data-source="free" aria-pressed="${source === 'free'}">自由选择</button></div>
    ${source === 'day'
      ? `<div class="day-grid">${dayChips || '<p class="setup-empty">词库里还没有单词。</p>'}</div>`
      : source === 'due'
        ? `<p class="setup-empty">按复习计划挑选当前到期的单词，共 <b>${picked.length}</b> 个。</p>`
        : `<div class="picker-actions"><button class="text-button" type="button" data-action="dictation-select-all">全选</button><button class="text-button" type="button" data-action="dictation-clear">清空</button></div><div class="word-picker">${wordRows || '<p class="setup-empty">词库里还没有单词。</p>'}</div>`}
    <p class="picker-count">已选 <b>${picked.length}</b> 个单词</p>
    <button class="primary-button setup-start" type="button" data-action="dictation-start" ${picked.length ? '' : 'disabled'}>开始听写（${picked.length} 词）</button>
  </div>`;
}

function dictationView() {
  const session = state.reviewSession;
  const words = session.ids.map(id => state.words.find(word => word.id === id)).filter(Boolean);
  if (session.done) {
    const answerWords = words.slice(0, session.index + 1);
    const ratedCount = answerWords.filter(word => session.ratings.has(word.id)).length;
    const rows = answerWords.map((word, index) => {
      const rating = session.ratings.get(word.id);
      return `<li class="dictation-answer">
        <div class="dictation-answer-main">
          <span>${index + 1}</span>
          <div><b>${escapeHtml(word.word)}</b><small>${escapeHtml(word.meaning || '')}</small></div>
          <button class="icon-button" type="button" data-action="speak" data-word="${escapeHtml(word.word)}" aria-label="朗读单词"><svg><use href="#i-volume"/></svg></button>
        </div>
        <div class="dictation-rating" role="group" aria-label="标注 ${escapeHtml(word.word)} 的掌握情况">
          <button class="dictation-rate-button ${rating === 'again' ? 'is-active is-vague' : ''}" type="button" data-action="dictation-rate" data-id="${escapeHtml(word.id)}" data-rating="again" aria-pressed="${rating === 'again'}">模糊</button>
          <button class="dictation-rate-button ${rating === 'good' ? 'is-active is-familiar' : ''}" type="button" data-action="dictation-rate" data-id="${escapeHtml(word.id)}" data-rating="good" aria-pressed="${rating === 'good'}">熟悉</button>
        </div>
      </li>`;
    }).join('');
    return `<section class="view review-view review-dictation dictation-result-view">
      <div class="section-heading"><div><p class="eyebrow">DICTATION</p><h2>听写答案</h2></div><span class="review-counter">已标注 ${ratedCount} / ${answerWords.length}</span></div>
      <p class="dictation-done-tip">${session.lang === 'zh' ? '对照中文提示检查英文拼写，并为每个词选择“熟悉”或“模糊”。' : '对照本子检查拼写，并为每个词选择“熟悉”或“模糊”。'}</p>
      <ol class="dictation-done-list">${rows}</ol>
      <div class="review-nav review-nav-single"><button class="primary-button" type="button" data-action="dictation-finish">完成并保存标注<svg><use href="#i-chevron-right"/></svg></button></div>
    </section>`;
  }
  const total = session.ids.length;
  const chineseMode = session.lang === 'zh';
  const modeLabel = chineseMode ? '中文报词' : '英文报词';
  return `<section class="view review-view review-dictation">
    <div class="section-heading"><div><p class="eyebrow">DICTATION · 听写</p><h2>纸上听写</h2></div><span class="review-counter">${modeLabel} · ${session.index + 1} / ${total}</span></div>
    <div class="progress-track"><span style="width:${Math.round((session.index + 1) / total * 100)}%"></span></div>
    <article class="flashcard dictation-card">
      <div class="flashcard-top"><span>${session.playing ? '自动播放中' : '已暂停'}</span><span class="dictation-speaker ${session.playing ? 'is-playing' : ''}"><svg><use href="#i-volume"/></svg></span></div>
      <div class="flashcard-body dictation-body">
        <p class="dictation-index">${session.index + 1}<small> / ${total}</small></p>
        <p class="dictation-hint">${chineseMode ? '听中文释义，写出英文单词' : '认真听，写在本子上'}</p>
      </div>
    </article>
    <div class="dictation-row dictation-interval-row"><span>间隔时间</span><div class="stepper"><button type="button" data-action="dictation-interval" data-delta="-1" aria-label="减少间隔">−</button><b>${Math.round(session.interval / 1000)} 秒</b><button type="button" data-action="dictation-interval" data-delta="1" aria-label="增加间隔">＋</button></div></div>
    <div class="dictation-controls">
      <button class="secondary-button" type="button" data-action="dictation-prev" ${session.index === 0 ? 'disabled' : ''}><svg><use href="#i-chevron-left"/></svg>上一个</button>
      <button class="secondary-button" type="button" data-action="dictation-repeat"><svg><use href="#i-volume"/></svg>再听一遍</button>
      <button class="secondary-button" type="button" data-action="dictation-toggle">${session.playing ? '暂停' : '继续播放'}</button>
      <button class="secondary-button" type="button" data-action="dictation-next" ${session.index >= total - 1 ? 'disabled' : ''}>下一个<svg><use href="#i-chevron-right"/></svg></button>
    </div>
    <div class="review-nav review-nav-single"><button class="text-button dictation-stop" type="button" data-action="dictation-stop">结束听写</button></div>
  </section>`;
}

function reviewView() {
  if (state.reviewSummary) return reviewSummaryView(state.reviewSummary);
  const activeSession = state.reviewSession;
  if (!activeSession) return reviewSetupView();
  if (activeSession.dictation) return dictationView();
  const session = activeSession;
  const total = session.ids.length;
  const completed = session.rated.size;
  if (!total) {
    return `<section class="view review-view review-empty">
      <div class="section-heading"><div><p class="eyebrow">REVIEW QUEUE</p><h2>到期复习</h2></div></div>
      <div class="empty-state"><div class="empty-icon"><svg><use href="#i-check"/></svg></div><h3>现在没有到期单词</h3><p>新词会在合适的时间出现，你也可以提前学习或扫描添加。</p><button class="primary-button" data-action="route" data-route="today">回到今日</button></div>
    </section>`;
  }
  const word = state.words.find(item => item.id === session.ids[session.index]);
  if (!word) {
    session.ids.splice(session.index, 1);
    if (session.index >= session.ids.length) session.index = 0;
    return reviewView();
  }
  const rated = session.rated.has(word.id);
  const choiceMode = isChoiceMode();
  const questionReady = !choiceMode || Boolean(getChoiceOptions(word, session, normalizeReviewMode(state.reviewMode)));
  const currentAnswer = session.choiceAnswers.get(choiceQuestionKey(word.id));
  const choiceAnswered = currentAnswer !== undefined;
  const canAdvance = questionReady ? (choiceAnswered ? !currentAnswer.correct : rated) : true;
  const progress = Math.round(completed / total * 100);
  return `<section class="view review-view">
    <div class="section-heading"><div><p class="eyebrow">REVIEW QUEUE</p><h2>到期复习</h2></div><div class="review-toolbar"><span class="review-counter">${session.index + 1} / ${total}</span></div></div>
    <div class="review-summary"><div><strong>${completed}</strong><span> 已完成</span></div><div style="text-align:right"><strong>${total - completed}</strong><span> 待复习</span></div></div>
    <div class="progress-track"><span style="width:${progress}%"></span></div>
    ${choiceMode ? choiceReviewCard(word) : reviewCard(word)}
    ${choiceMode
      ? `<div class="review-nav review-nav-single"><button class="${canAdvance ? 'primary-button' : 'secondary-button'}" type="button" data-action="review-next" ${canAdvance ? '' : 'disabled'}>下一题<svg><use href="#i-chevron-right"/></svg></button></div>`
      : rated
        ? `<div class="review-nav"><button class="secondary-button" type="button" data-action="review-prev" disabled><svg><use href="#i-chevron-left"/></svg>模糊</button><button class="primary-button" type="button" data-action="review-next">下一个<svg><use href="#i-chevron-right"/></svg></button></div>`
        : `<div class="review-nav"><button class="secondary-button" type="button" data-action="review-prev"><svg><use href="#i-chevron-left"/></svg>模糊</button><button class="secondary-button" type="button" data-action="review-next">熟悉<svg><use href="#i-chevron-right"/></svg></button></div>`}
  </section>`;
}

function filteredWords() {
  const query = state.search.trim().toLowerCase();
  return state.words
    .filter(word => {
      if (state.libraryFilter === 'due') return word.status !== 'mastered' && Number(word.nextReview) <= Date.now();
      if (state.libraryFilter !== 'all' && word.status !== state.libraryFilter) return false;
      if (!query) return true;
      return [word.word, word.meaning, word.definitionEn, word.phonetic, word.notes].some(value => String(value || '').toLowerCase().includes(query));
    })
    .sort((a, b) => Number(b.learnedAt) - Number(a.learnedAt));
}

function libraryView() {
  const words = filteredWords();
  const due = dueWords().length;
  const filters = [['all', '全部'], ['due', `待复习 ${due}`], ['learning', '学习中'], ['familiar', '熟悉'], ['mastered', '熟练']];
  return `<section class="view">
    <div class="library-top">
      <div class="section-heading"><div><p class="eyebrow">YOUR COLLECTION</p><h2>我的词库</h2><p>搜索、筛选与逐词查看</p></div><button class="text-button" data-action="route" data-route="scan">添加单词</button></div>
      <label class="search-box"><svg><use href="#i-search"/></svg><input id="librarySearch" type="search" placeholder="搜索单词、释义或笔记" value="${escapeHtml(state.search)}" autocomplete="off"></label>
      <div class="filter-row">${filters.map(([key, label]) => `<button class="filter-chip ${state.libraryFilter === key ? 'active' : ''}" data-action="filter" data-filter="${key}">${label}</button>`).join('')}</div>
    </div>
    <div class="library-meta"><span>${words.length} 个结果</span><span>本地自动保存</span></div>
    <div class="card word-list">${words.length ? words.map(wordRow).join('') : `<div class="empty-state" style="border:0"><div class="empty-icon"><svg><use href="#i-search"/></svg></div><h3>没有找到单词</h3><p>换个关键词，或去添加一个新单词。</p><button class="primary-button" data-action="route" data-route="scan">添加单词</button></div>`}</div>
  </section>`;
}

function currentStreak() {
  const days = new Set(state.words.map(word => dayKey(word.learnedAt)));
  let streak = 0;
  const cursor = startOfDay();
  if (!days.has(dayKey(cursor))) cursor.setDate(cursor.getDate() - 1);
  while (days.has(dayKey(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

function statsView() {
  const total = state.words.length;
  const mastered = state.words.filter(word => word.status === 'mastered').length;
  const familiar = state.words.filter(word => word.status === 'familiar').length;
  const learning = state.words.filter(word => word.status === 'learning').length;
  const todayCount = state.words.filter(word => isToday(word.learnedAt)).length;
  const streak = currentStreak();
  const days = Array.from({ length: 7 }, (_, index) => {
    const date = startOfDay();
    date.setDate(date.getDate() - (6 - index));
    const count = state.words.filter(word => dayKey(word.learnedAt) === dayKey(date)).length;
    return { date, count };
  });
  const max = Math.max(5, ...days.map(day => day.count));
  const bars = days.map((day, index) => `<div class="bar-column"><b>${day.count || ''}</b><div class="bar-track"><div class="bar-fill" style="height:${Math.max(4, day.count / max * 100)}%"></div></div><span>${index === 6 ? '今天' : `${day.date.getMonth() + 1}/${day.date.getDate()}`}</span></div>`).join('');
  const distribution = [['熟练', mastered, 'var(--teal-600)'], ['熟悉', familiar, 'var(--blue-500)'], ['学习中', learning, 'var(--gold-500)']];
  const installVisible = location.protocol !== 'file:' && !window.matchMedia('(display-mode: standalone)').matches;
  const providerLabel = AI_PROVIDER_LABELS[aiProvider()] || AI_PROVIDER_LABELS.dashscope;
  const aiSummary = state.ai?.key ? '已配置 · ' + providerLabel : '未配置 API Key';
  return `<section class="view my-view">
    <div class="section-heading"><div><p class="eyebrow">MY SPACE</p><h2>我的</h2><button class="account-chip" type="button" data-action="switch-account" aria-label="切换学习账号"><svg><use href="#i-user"/></svg><span>${escapeHtml(currentAccount().name)}</span><svg class="account-chip-arrow"><use href="#i-chevron-right"/></svg></button></div></div>
    <section>
      <div class="section-heading"><div><h2>学习报告</h2><p>累计、连续与掌握情况</p></div><button class="text-button" data-action="route" data-route="library">词库</button></div>
      <div class="stat-grid">
        <article class="stat-card"><span>累计单词</span><strong>${total}</strong><small>每一个词都算数</small></article>
        <article class="stat-card"><span>连续学习</span><strong>${streak}<span style="display:inline;font-family:var(--font-sans);font-size:12px"> 天</span></strong><small>保持你的节奏</small></article>
        <article class="stat-card"><span>今日新词</span><strong>${todayCount}</strong><small>每日目标 10 个</small></article>
        <article class="stat-card"><span>掌握率</span><strong>${total ? Math.round(mastered / total * 100) : 0}<span style="display:inline;font-family:var(--font-sans);font-size:12px">%</span></strong><small>${mastered} 个单词已熟练</small></article>
      </div>
      <article class="card chart-card"><div class="chart-head"><h3>最近 7 天</h3><span>新学单词</span></div><div class="bar-chart">${bars}</div></article>
      <article class="card chart-card"><div class="chart-head"><h3>掌握分布</h3><span>${total} 个单词</span></div><div class="distribution">${distribution.map(([label, count, color]) => `<div class="distribution-row"><span>${label}</span><div class="progress-track"><span style="width:${total ? count / total * 100 : 0}%;background:hsl(${color})"></span></div><b>${count}</b></div>`).join('')}</div></article>
    </section>
    <section>
      <div class="section-heading"><div><h2>设置</h2><p>账号、AI 与数据</p></div></div>
      <div class="settings-list">
        <button class="settings-row" type="button" data-action="open-ai"><span class="settings-icon"><svg><use href="#i-spark"/></svg></span><span class="settings-copy"><strong>AI 设置</strong><small>${escapeHtml(aiSummary)}</small></span><svg class="row-arrow"><use href="#i-chevron-right"/></svg></button>
        <button class="settings-row" type="button" data-action="route" data-route="subjects"><span class="settings-icon"><svg><use href="#i-book"/></svg></span><span class="settings-copy"><strong>学习学科</strong><small>英语 / 语文，切换入口</small></span><svg class="row-arrow"><use href="#i-chevron-right"/></svg></button>
      <button class="settings-row" type="button" data-action="switch-account"><span class="settings-icon"><svg><use href="#i-user"/></svg></span><span class="settings-copy"><strong>学习账号</strong><small>当前：${escapeHtml(currentAccount().name)}</small></span><svg class="row-arrow"><use href="#i-chevron-right"/></svg></button>
        <button class="settings-row" type="button" data-action="export"><span class="settings-icon"><svg><use href="#i-download"/></svg></span><span class="settings-copy"><strong>导出备份</strong><small>把当前账号的单词保存为 JSON</small></span><svg class="row-arrow"><use href="#i-chevron-right"/></svg></button>
        <button class="settings-row" type="button" data-action="import"><span class="settings-icon"><svg><use href="#i-upload"/></svg></span><span class="settings-copy"><strong>导入备份</strong><small>从 JSON 合并导入到当前账号</small></span><svg class="row-arrow"><use href="#i-chevron-right"/></svg></button>
        ${installVisible ? `<button class="settings-row" type="button" data-action="install"><span class="settings-icon"><svg><use href="#i-download"/></svg></span><span class="settings-copy"><strong>添加到主屏幕</strong><small>像原生应用一样打开，离线可用</small></span><svg class="row-arrow"><use href="#i-chevron-right"/></svg></button>` : ''}
        <button class="settings-row danger" type="button" data-action="clear"><span class="settings-icon"><svg><use href="#i-trash"/></svg></span><span class="settings-copy"><strong>清空当前账号词库</strong><small>不可撤销，建议先导出备份</small></span><svg class="row-arrow"><use href="#i-chevron-right"/></svg></button>
      </div>
    </section>
    <p class="settings-foot">数据保存在本机浏览器 · 当前账号「${escapeHtml(currentAccount().name)}」</p>
  </section>`;
}
function scanView() {
  const existing = new Set(state.words.map(word => word.word.toLowerCase()));
  const chips = state.ocrWords.map(word => `<button class="word-chip ${state.selectedWords.has(word) ? 'selected' : ''} ${existing.has(word) ? 'existing' : ''}" data-action="toggle-word" data-word="${escapeHtml(word)}" ${existing.has(word) ? 'disabled' : ''}>${escapeHtml(word)}</button>`).join('');
  const resultLabel = state.ocrSource === 'ai' ? 'AI 识图' : state.ocrSource === 'voice' ? '语音识别' : '本地识别';
  return `<section class="view scan-view">
    <div class="section-heading"><div><p class="eyebrow">ADD WORDS</p><h2>添加单词</h2></div><span class="scan-ocr-badge">拍照 · 语音</span></div>
    <div class="scan-actions">
      <button class="scan-tile scan-tile-primary" type="button" data-action="camera">
        <span class="scan-tile-icon"><svg><use href="#i-camera"/></svg></span>
        <span class="scan-tile-copy"><strong>拍照识别</strong><small>对准单词表拍一张</small></span>
      </button>
      <button class="scan-tile" type="button" data-action="upload">
        <span class="scan-tile-icon"><svg><use href="#i-upload"/></svg></span>
        <span class="scan-tile-copy"><strong>相册上传</strong><small>从照片里取词</small></span>
      </button>
      <button class="scan-tile scan-tile-voice" type="button" data-action="open-voice">
        <span class="scan-tile-icon"><svg><use href="#i-mic"/></svg></span>
        <span class="scan-tile-copy"><strong>语音导入</strong><small>读出单词或句子</small></span>
      </button>
    </div>
    ${state.cameraStream || state.imageData ? `<div class="camera-frame">
      <video id="cameraVideo" autoplay playsinline muted ${state.imageData ? 'hidden' : ''}></video>
      ${state.imageData ? `<img src="${state.imageData}" alt="待识别图片">` : ''}
      <span class="scan-corner tl"></span><span class="scan-corner tr"></span><span class="scan-corner bl"></span><span class="scan-corner br"></span>
      <div class="camera-overlay">
        <span class="camera-hint">保持文字清晰、光线充足</span>
        ${state.cameraStream ? `<button class="primary-button camera-shutter" type="button" data-action="capture"><svg><use href="#i-camera"/></svg>拍摄识别</button>` : ''}
      </div>
    </div>` : `<div class="camera-placeholder-card">
      <span class="scan-large"><svg><use href="#i-scan"/></svg></span>
      <strong>对准一页英文</strong>
      <small>拍照或从相册选择，识别结果会先进入下方校对区</small>
      <button class="primary-button" type="button" data-action="camera"><svg><use href="#i-camera"/></svg>开启相机</button>
    </div>`}
    <button class="text-button scan-sample" type="button" data-action="sample">没有文案？试用识别示例</button>
    <section>
      <div class="section-heading"><div><h2>其他添加方式</h2><p>粘贴、教材或手动录入</p></div></div>
      <div class="settings-list">
        <button class="settings-row" type="button" data-action="open-paste"><span class="settings-icon"><svg><use href="#i-upload"/></svg></span><span class="settings-copy"><strong>粘贴导入</strong><small>逗号分隔的单词、短语或句子</small></span><svg class="row-arrow"><use href="#i-chevron-right"/></svg></button>
        <button class="settings-row" type="button" data-action="open-textbook"><span class="settings-icon"><svg><use href="#i-book"/></svg></span><span class="settings-copy"><strong>教材导入</strong><small>人教版英语 · 一年级起点</small></span><svg class="row-arrow"><use href="#i-chevron-right"/></svg></button>
        <button class="settings-row" type="button" data-action="route" data-route="chinese"><span class="settings-icon"><svg><use href="#i-book"/></svg></span><span class="settings-copy"><strong>语文课本</strong><small>统编版四年级上册 · 必背与字词</small></span><svg class="row-arrow"><use href="#i-chevron-right"/></svg></button>
        <button class="settings-row" type="button" data-action="add"><span class="settings-icon"><svg><use href="#i-plus"/></svg></span><span class="settings-copy"><strong>手动添加</strong><small>逐个填写单词与释义</small></span><svg class="row-arrow"><use href="#i-chevron-right"/></svg></button>
      </div>
    </section>
    ${state.ocrBusy ? `<div class="scan-status"><span class="spinner"></span><span>${escapeHtml(state.ocrStatus || '正在识别英文，请稍候…')}</span></div>` : state.ocrStatus ? `<div class="scan-status"><svg><use href="#i-check"/></svg><span>${escapeHtml(state.ocrStatus)}</span></div>` : ''}
    ${state.ocrWords.length ? `<section class="card scan-result-card">
      <div class="ocr-result-head"><div><h3>识别结果</h3><small>${resultLabel} · ${state.ocrWords.length} 个词</small></div><span class="ocr-selected">已选 ${state.selectedWords.size} 个</span></div>
      <label class="ocr-edit"><span>可修改识别结果（逗号分隔）</span><textarea id="ocrText" rows="3">${escapeHtml(state.ocrWords.join(', '))}</textarea></label>
      <div class="word-chips">${chips}</div>
      <div class="result-actions"><button class="ghost-button" data-action="select-all">全选新词</button><button class="primary-button" data-action="add-selected" ${state.selectedWords.size ? '' : 'disabled'}>加入词库 (${state.selectedWords.size})</button></div>
    </section>` : ''}
  </section>`;
}
function navigate(route) {
  if (route === 'chinese') route = 'cn-home';
  if (route === 'cn-chars' || route === 'cn-words') {
    state.cnBookTab = route === 'cn-chars' ? 'chars' : 'words';
    route = 'cn-book';
    if (route === state.route) {
      render();
      return;
    }
  }
  if (route === state.route) return;
  stopCamera();
  if (EN_ROUTES.includes(route)) state.subject = 'en';
  else if (CN_ROUTES.includes(route)) state.subject = 'cn';
  if (route !== 'subjects') {
    try { localStorage.setItem(SUBJECT_KEY, state.subject); } catch (error) {}
  }
  const leavingReview = state.route === 'review';
  if (leavingReview) {
    finalizeDictationRatings();
    clearChoiceAdvanceTimer();
    clearReviewFinishTimer();
    clearDictationTimer();
  }
  state.route = route;
  state.lastSpokenReviewKey = null;
  if (leavingReview && route !== 'review') stopPronunciation();
  if (state.route !== 'chinese') {
    clearCnDictationTimer();
    if (state.cnSession?.playing) state.cnSession.playing = false;
  }
  if (route === 'review') {
    window.scrollTo({ top: 0, behavior: 'instant' });
    state.reviewSession = null;
    state.reviewSummary = null;
  }
  render();
  if (route !== 'review') window.scrollTo(0, 0);
}

function setWordExtrasExpanded(expanded) {
  const extras = document.getElementById('wordExtras');
  const toggle = document.getElementById('toggleWordExtras');
  if (!extras || !toggle) return;
  extras.hidden = !expanded;
  toggle.setAttribute('aria-expanded', String(expanded));
  toggle.textContent = expanded ? '收起更多选项' : '更多选项（音标、释义、例句等）';
}

function openWordModal(id = null) {
  const word = id ? state.words.find(item => item.id === id) : null;
  document.getElementById('wordForm').reset();
  document.getElementById('wordId').value = word?.id || '';
  document.getElementById('inputWord').value = word?.word || '';
  document.getElementById('inputPhonetic').value = word?.phonetic || '';
  document.getElementById('inputSyllables').value = word?.syllables || '';
  document.getElementById('inputPos').value = word?.pos || '';
  document.getElementById('inputMeaning').value = word?.meaning || '';
  document.getElementById('inputDefinitionEn').value = word?.definitionEn || '';
  document.getElementById('inputExampleEn').value = word?.exampleEn || '';
  document.getElementById('inputExampleZh').value = word?.exampleZh || '';
  document.getElementById('inputNotes').value = word?.notes || '';
  document.getElementById('modalTitle').textContent = word ? '编辑单词' : '添加单词';
  document.getElementById('deleteWordButton').hidden = !word;
  setWordExtrasExpanded(Boolean(word));
  const fetchMeaningButton = document.getElementById('fetchMeaningButton');
  fetchMeaningButton.hidden = !word || !!word.meaning;
  fetchMeaningButton.disabled = !!word && state.meaningPending.has(word.id);
  document.getElementById('wordModal').hidden = false;
  document.body.style.overflow = 'hidden';
  const inputWord = document.getElementById('inputWord');
  inputWord.focus({ preventScroll: true });
  setTimeout(() => {
    if (document.activeElement !== inputWord) inputWord.focus({ preventScroll: true });
  }, 120);
}

function closeWordModal() {
  document.getElementById('wordModal').hidden = true;
  document.body.style.overflow = '';
}

function normalizePartOfSpeech(value) {
  const text = String(value || '').trim().toLowerCase();
  const labels = {
    noun: 'n.', verb: 'v.', adjective: 'adj.', adverb: 'adv.', pronoun: 'pron.',
    preposition: 'prep.', conjunction: 'conj.', interjection: 'int.', phrase: 'phrase',
  };
  return labels[text] || text;
}

function detailSourceLabel(source) {
  if (source === 'textbook') return '人教版教材';
  if (source === 'scan') return '拍照识别';
  if (source === 'manual') return '手动添加';
  return '导入词库';
}

function meaningSourceLabel(source) {
  const labels = {
    'textbook': '教材词义',
    'demo': '示例词义',
    'manual': '手动记录',
    'textbook-dict': '教材词典',
    'local-dict': '本地词典',
    'edge-definition': '在线词典',
    'edge-context': '在线词典',
    'edge-word': '在线词典',
    'mymemory-definition': '在线词典',
    'mymemory-context': '在线词典',
    'mymemory-word': '在线词典',
    'legacy-auto': '旧版自动释义',
  };
  return labels[source] || '';
}

function wordDetailNav(word) {
  const list = state.detailList;
  const index = list.indexOf(word.id);
  if (index < 0 || list.length < 2) return '';
  return `<div class="word-detail-nav">
    <button class="ghost-button detail-nav-button" type="button" data-action="detail-prev" aria-label="上一个单词" ${index === 0 ? 'disabled' : ''}><svg><use href="#i-chevron-left"/></svg>上一个</button>
    <span class="detail-nav-count">${index + 1} / ${list.length}</span>
    <button class="ghost-button detail-nav-button" type="button" data-action="detail-next" aria-label="下一个单词" ${index === list.length - 1 ? 'disabled' : ''}>下一个<svg><use href="#i-chevron-right"/></svg></button>
  </div>`;
}

function wordDetailContent(word) {
  const parts = syllableParts(word);
  const syllables = parts.map(escapeHtml).join('<span class="syllable-separator">·</span>');
  const pending = state.detailPending.has(word.id);
  const meaningPending = state.meaningPending.has(word.id);
  const meaning = meaningPending
    ? '<span class="word-detail-empty">正在更新中文释义…</span>'
    : word.meaning ? escapeHtml(word.meaning) : '<span class="word-detail-empty">暂未记录中文释义，可点击下方“编辑单词”补充。</span>';
  const meaningSource = !meaningPending && word.meaning ? meaningSourceLabel(word.meaningSource) : '';
  const definition = word.definitionEn ? escapeHtml(word.definitionEn) : '<span class="word-detail-empty">暂无英文详细释义。</span>';
  const examplePending = state.examplePending.has(word.id);
  const exampleZhPending = examplePending && word.exampleEn && !word.exampleZh;
  const example = word.exampleEn
    ? `<p class="word-detail-example-en">${escapeHtml(word.exampleEn)}</p>${word.exampleZh ? `<p class="word-detail-example-zh">${escapeHtml(word.exampleZh)}</p>` : ''}${exampleZhPending ? '<p class="word-detail-example-hint">中文例句翻译中…</p>' : ''}${word.exampleSource === 'tatoeba' ? '<p class="word-detail-example-hint">例句来自 Tatoeba 语料（CC BY 2.0 FR）。</p>' : ''}${word.exampleSource === 'ai' ? '<p class="word-detail-example-hint">例句由 AI 生成。</p>' : ''}`
    : examplePending
      ? '<span class="word-detail-empty">正在补充例句…</span>'
      : '<span class="word-detail-empty">暂无例句。</span>';
  const nextReview = new Intl.DateTimeFormat('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(word.nextReview || word.learnedAt || Date.now()));
  return `${wordDetailNav(word)}<article class="word-detail-card">
    <div class="word-detail-hero">
      <div class="word-detail-top"><span class="word-pos">${escapeHtml(word.pos || 'WORD')}</span>${statusPill(word)}</div>
      <h3>${escapeHtml(word.word)}</h3>
      <div class="syllable-line" title="音节划分仅供参考">${syllables}</div>
      <div class="word-detail-pronunciation"><span>${escapeHtml(word.phonetic || '暂无音标')}</span><button class="icon-button detail-speak" type="button" data-action="speak" data-word="${escapeHtml(word.word)}" aria-label="朗读单词"><svg><use href="#i-volume"/></svg></button></div>
    </div>
    <section class="word-detail-section">
      <p class="word-detail-label">中文释义</p>
      <p class="word-detail-meaning">${meaning}</p>
      ${meaningSource ? `<p class="word-detail-meaning-source">来源：${escapeHtml(meaningSource)}</p>` : ''}
    </section>
    <section class="word-detail-section">
      <p class="word-detail-label">英文详细释义</p>
      <p class="word-detail-definition">${definition}</p>
    </section>
    <section class="word-detail-section">
      <p class="word-detail-label">例句</p>
      <div class="word-detail-example">${example}</div>
    </section>
    ${word.notes ? `<section class="word-detail-section"><p class="word-detail-label">笔记</p><p class="word-detail-notes">${escapeHtml(word.notes)}</p></section>` : ''}
    <div class="word-detail-meta"><span>${escapeHtml(detailSourceLabel(word.source))}</span><span>下次复习 ${escapeHtml(nextReview)}</span></div>
    ${pending ? '<p class="word-detail-loading"><span class="spinner"></span>正在补充英文释义与例句…</p>' : ''}
    ${meaningPending ? '<p class="word-detail-loading"><span class="spinner"></span>正在更新中文释义…</p>' : ''}
  </article>
  <div class="word-detail-actions">
    ${word.exampleEn && word.exampleZh ? '' : `<button class="ghost-button full-width" type="button" data-action="ai-example" data-id="${escapeHtml(word.id)}">AI 补充例句</button>`}
    <button class="ghost-button full-width" type="button" data-action="refresh-meaning" data-id="${escapeHtml(word.id)}" ${meaningPending ? 'disabled' : ''}>${meaningPending ? '正在更新释义…' : '更新中文释义'}</button>
    <button class="primary-button full-width" type="button" data-action="edit-detail" data-id="${escapeHtml(word.id)}">编辑单词</button>
  </div>`;
}

function renderWordDetail() {
  const body = document.getElementById('wordDetailBody');
  const word = state.words.find(item => item.id === state.activeDetailId);
  if (!body || !word) return;
  body.innerHTML = wordDetailContent(word);
}

function openWordDetail(id) {
  const word = state.words.find(item => item.id === id);
  if (!word) return;
  const visibleIds = filteredWords().map(item => item.id);
  state.detailList = visibleIds.includes(id) ? visibleIds : state.words.map(item => item.id);
  state.activeDetailId = id;
  renderWordDetail();
  document.getElementById('wordDetailModal').hidden = false;
  document.body.style.overflow = 'hidden';
  setTimeout(() => document.querySelector('[data-close-word-detail]')?.focus(), 80);
  maybeEnrichDetail(word);
}

function maybeEnrichDetail(word) {
  if (navigator.onLine && (!word.definitionEn || !word.exampleEn || !word.phonetic || !word.pos) && (!word.detailCheckedAt || Date.now() - Number(word.detailCheckedAt) > 30 * DAY)) {
    enrichWordDetails(word.id);
  }
}

function moveWordDetail(step) {
  const index = state.detailList.indexOf(state.activeDetailId);
  const nextId = state.detailList[index + step];
  if (!nextId) return;
  const word = state.words.find(item => item.id === nextId);
  if (!word) return;
  state.activeDetailId = nextId;
  renderWordDetail();
  const sheet = document.querySelector('#wordDetailModal .sheet-modal');
  if (sheet) sheet.scrollTop = 0;
  maybeEnrichDetail(word);
}

function closeWordDetail() {
  document.getElementById('wordDetailModal').hidden = true;
  state.activeDetailId = null;
  state.detailList = [];
  document.body.style.overflow = '';
}

function editWordDetail(id) {
  closeWordDetail();
  openWordModal(id);
}

async function enrichWordDetails(id) {
  const word = state.words.find(item => item.id === id);
  if (!word || state.detailPending.has(id) || !navigator.onLine) return;
  state.detailPending.add(id);
  if (state.activeDetailId === id) renderWordDetail();
  try {
    const response = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word.word)}`, { signal: AbortSignal.timeout(7000) });
    if (response.status === 404) {
      word.detailCheckedAt = Date.now();
      if (!word.exampleEn) {
        const attached = await tryAttachTatoebaExample(word);
        if (attached === false) word.exampleCheckedAt = word.exampleCheckedAt || Date.now();
      }
      saveWords();
      return;
    }
    if (!response.ok) return;
    const data = await response.json();
    const fields = parseDictionaryApiEntry(Array.isArray(data) ? data[0] : null, word.pos);
    if (!word.phonetic && fields.phonetic) { word.phonetic = fields.phonetic; }
    if (!word.pos && fields.pos) { word.pos = fields.pos; }
    if (!word.definitionEn && fields.definition) { word.definitionEn = fields.definition; }
    if (!word.exampleEn && fields.example) {
      word.exampleEn = fields.example;
      word.exampleSource = 'dictionaryapi';
      word.exampleZh = '';
      word.exampleZhSource = '';
    }
    if (!word.exampleEn) {
      const attached = await tryAttachTatoebaExample(word);
      if (attached === false) word.exampleCheckedAt = word.exampleCheckedAt || Date.now();
    }
    word.detailCheckedAt = Date.now();
    saveWords();
    if (needsExampleWork(word)) enqueueMeaning(word.id, { ensureExample: true });
  } catch (error) {
    console.warn('补充单词详情失败', error.code || 'unavailable');
  } finally {
    state.detailPending.delete(id);
    if (state.activeDetailId === id) renderWordDetail();
    else render();
  }
}

function openDayDetails(dateKey) {
  const [year, month, day] = dateKey.split('-').map(Number);
  const words = state.words.filter(word => dayKey(word.learnedAt) === dateKey).sort((a, b) => Number(a.learnedAt) - Number(b.learnedAt));
  document.getElementById('dayDetailTitle').textContent = `${year} 年 ${month} 月 ${day} 日`;
  document.getElementById('dayDetailSummary').textContent = words.length ? `当天共学习 ${words.length} 个单词，点击可查看或编辑。` : '这一天还没有学习记录。';
  document.getElementById('dayDetailList').innerHTML = words.length ? `<div class="word-list day-word-list">${words.map(word => `<button class="word-row day-word-row" type="button" data-day-word-id="${escapeHtml(word.id)}">
    <span class="word-main"><span class="word-line"><span class="word-en">${escapeHtml(word.word)}</span><span class="word-phonetic">${new Date(word.learnedAt).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false })}</span></span><span class="word-meaning">${escapeHtml(meaningStatus(word))}</span></span>
    ${statusPill(word)}<svg class="row-arrow"><use href="#i-arrow"/></svg>
  </button>`).join('')}</div>` : '<div class="empty-state day-empty"><div class="empty-icon"><svg><use href="#i-book"/></svg></div><h3>暂无单词</h3><p>选择其他日期，或去学习一些新单词。</p></div>';
  document.getElementById('dayDetailModal').hidden = false;
  document.body.style.overflow = 'hidden';
}

function closeDayDetails() {
  document.getElementById('dayDetailModal').hidden = true;
  document.body.style.overflow = '';
}

function openTextbook() {
  const textbooks = window.WORDMARK_TEXTBOOKS;
  if (!textbooks?.volumes[state.textbookVolume]) {
    state.textbookVolume = `${state.textbookGrade || 'g1'}u`;
    state.textbookUnit = 1;
  } else {
    state.textbookGrade = textbooks.volumes[state.textbookVolume].grade;
    state.textbookUnit = 1;
  }
  renderTextbook();
  document.getElementById('textbookModal').hidden = false;
  document.body.style.overflow = 'hidden';
}

function closeTextbook() {
  document.getElementById('textbookModal').hidden = true;
  document.body.style.overflow = '';
}

function textbookContext() {
  return window.WORDMARK_TEXTBOOKS?.volumes[state.textbookVolume];
}

function renderTextbook() {
  const textbooks = window.WORDMARK_TEXTBOOKS;
  const volume = textbookContext();
  const body = document.getElementById('textbookBody');
  if (!body) return;
  if (!textbooks || !volume) {
    body.innerHTML = '<div class="empty-state"><h3>教材词库尚未加载</h3><p>请检查网络后重新打开。</p></div>';
    return;
  }
  state.textbookGrade = volume.grade;
  state.textbookUnit = Math.min(Math.max(1, state.textbookUnit), volume.units.length);
  const grade = textbooks.grades.find(item => item.id === state.textbookGrade);
  const unit = volume.units[state.textbookUnit - 1];
  const existing = new Set(state.words.map(word => word.word.toLowerCase()));
  const rows = unit.words.map(([word, meaning]) => {
    const phonetic = window.WORDMARK_ZH_DICT?.[word.toLowerCase()];
    const ipa = Array.isArray(phonetic) ? phonetic[1] || '' : '';
    const isExisting = existing.has(word.toLowerCase());
    return `<li class="textbook-word ${isExisting ? 'is-existing' : ''}"><span><strong>${escapeHtml(word)}</strong>${ipa ? `<small>${escapeHtml(ipa)}</small>` : ''}</span><span>${escapeHtml(meaning)}${isExisting ? '<i>已在词库</i>' : ''}</span></li>`;
  }).join('');
  body.innerHTML = `<div class="textbook-unit-row textbook-grade-row" role="group" aria-label="选择年级">${textbooks.grades.map(item => `<button type="button" data-action="textbook-grade" data-grade="${item.id}" class="${state.textbookGrade === item.id ? 'active' : ''}" aria-pressed="${state.textbookGrade === item.id}">${escapeHtml(item.label)}</button>`).join('')}</div>
    <div class="textbook-tabs" role="group" aria-label="教材册次">${grade.volumes.map(key => { const item = textbooks.volumes[key]; return `<button type="button" data-action="textbook-volume" data-volume="${key}" class="${state.textbookVolume === key ? 'active' : ''}" aria-pressed="${state.textbookVolume === key}">${escapeHtml(item.label)}</button>`; }).join('')}</div>
    <div class="textbook-unit-row" role="group" aria-label="选择单元">${volume.units.map((item, index) => `<button type="button" data-action="textbook-unit" data-unit="${index + 1}" class="${state.textbookUnit === index + 1 ? 'active' : ''}" aria-pressed="${state.textbookUnit === index + 1}">Unit ${index + 1}<small>${item.words.length} 词</small></button>`).join('')}</div>
    <article class="textbook-unit-card"><div class="textbook-unit-head"><div><p class="eyebrow">${escapeHtml(volume.label)}</p><h3>Unit ${state.textbookUnit} · ${escapeHtml(unit.title)}</h3></div><span>${unit.words.length} 词</span></div><ol class="textbook-word-list">${rows}</ol><button class="primary-button full-width" type="button" data-action="textbook-import">导入本单元新词</button><p class="textbook-hint">已收录的单词会自动跳过，导入后 20 分钟首次复习。</p></article>`;
}

function importTextbookUnit() {
  const volume = textbookContext();
  if (!volume) return;
  const unit = volume.units[state.textbookUnit - 1];
  const existing = new Set(state.words.map(word => word.word.toLowerCase()));
  const now = Date.now();
  const additions = [];
  for (const [word, meaning] of unit.words) {
    const key = word.toLowerCase();
    if (existing.has(key)) continue;
    existing.add(key);
    const target = { id: uid(), word, meaning, phonetic: '', pos: '', learnedAt: now, nextReview: now + INTERVALS[0], status: 'learning', reviewStep: 0, source: 'textbook', notes: `人教版英语（一年级起点）${volume.label} Unit ${state.textbookUnit} ${unit.title}`, history: [] };
    applyKnownDictionary(target);
    additions.push(target);
  }
  if (!additions.length) {
    showToast('本单元单词已全部在词库中');
    return;
  }
  state.words.push(...additions);
  saveWords();
  renderTextbook();
  render();
  showToast(`已导入 ${additions.length} 个新单词，20 分钟后首次复习`);
}

/* ---------- 语文模块 ---------- */

const CHINESE_KEY_PREFIX = { recite: 'r', chars: 'c', writes: 'x', words: 'w' };
const CHINESE_KIND_BY_PREFIX = { r: 'recite', c: 'chars', x: 'writes', w: 'words' };
const CHINESE_KINDS = ['recite', 'chars', 'writes', 'words'];
const CN_KIND_LABELS = { recite: '必背', chars: '识字', writes: '写字', words: '词语', poem: '古诗', relation: '近反义' };
const CN_POEM_FILTERS = [['all', '全部'], ['todo', '未背'], ['recited', '已背'], ['written', '已默写']];
const CN_RELATION_CATEGORIES = { emotion: '心情', quality: '品质', action: '动作', scene: '景物', idiom: '成语', other: '其他' };
const CN_RELATION_FILTERS = [['all', '全部'], ['textbook', '课本'], ['emotion', '心情'], ['quality', '品质'], ['action', '动作'], ['scene', '景物'], ['idiom', '成语']];

let chineseProgressAll = (() => {
  try {
    const raw = JSON.parse(localStorage.getItem(CHINESE_KEY) || '{}');
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  } catch (error) {
    return {};
  }
})();

function chineseBook() {
  const books = window.WORDMARK_CHINESE?.books || [];
  return books.find(book => book.id === state.chineseBook) || books[0] || null;
}

function chineseProgress() {
  const id = state.accountId || LEGACY_ACCOUNT_ID;
  if (!chineseProgressAll[id] || typeof chineseProgressAll[id] !== 'object') chineseProgressAll[id] = {};
  const progress = chineseProgressAll[id];
  if (!progress.srs || typeof progress.srs !== 'object') progress.srs = {};
  if (!progress.poems || typeof progress.poems !== 'object') progress.poems = {};
  if (!progress.custom || typeof progress.custom !== 'object') progress.custom = {};
  if (!Array.isArray(progress.custom.chars)) progress.custom.chars = [];
  if (!Array.isArray(progress.custom.words)) progress.custom.words = [];
  if (!Array.isArray(progress.custom.relations)) progress.custom.relations = [];
  if (!progress.marks || typeof progress.marks !== 'object') progress.marks = {};
  if (progress.poems && typeof progress.poems === 'object') {
    Object.keys(progress.poems).forEach(id => {
      const key = 'p' + id;
      if (!progress.marks[key]) progress.marks[key] = progress.poems[id];
    });
    delete progress.poems;
  }
  return progress;
}

function saveChineseProgress() {
  try {
    localStorage.setItem(CHINESE_KEY, JSON.stringify(chineseProgressAll));
  } catch (error) {
    console.warn('保存语文进度失败', error);
  }
}

function chineseKey(unitId, kind, index) {
  return `u${unitId}${CHINESE_KEY_PREFIX[kind] || 'r'}${index}`;
}

function chineseParseKey(key) {
  const match = /^u(\d+)([rcxw])(\d+)$/.exec(String(key || ''));
  if (match) {
    const kind = CHINESE_KIND_BY_PREFIX[match[2]];
    if (!kind) return null;
    return { unitId: Number(match[1]), kind, index: Number(match[3]) };
  }
  const poem = /^p(\d+)$/.exec(String(key || ''));
  if (poem) return { poemId: Number(poem[1]), kind: 'poem', index: Number(poem[1]) - 1 };
  const custom = /^k([cw])(\d+)$/.exec(String(key || ''));
  if (custom) {
    const kind = custom[1] === 'c' ? 'chars' : 'words';
    return { customKind: kind, customId: Number(custom[2]), kind, index: -1 };
  }
  const customRelation = /^kn(\d+)$/.exec(String(key || ''));
  if (customRelation) return { customRelationId: Number(customRelation[1]), kind: 'relation', index: -1 };
  const relation = /^n(\d+)$/.exec(String(key || ''));
  if (relation) return { relationId: Number(relation[1]), kind: 'relation', index: Number(relation[1]) - 1 };
  return null;
}

function cnCustomList(kind) {
  return chineseProgress().custom[kind] || [];
}

function cnCustomKey(kind, id) {
  return `k${kind === 'chars' ? 'c' : 'w'}${id}`;
}

function cnCustomAdd(kind, text, pinyin) {
  const value = String(text || '').trim();
  if (!['chars', 'words'].includes(kind) || !value) return;
  if (value.length > 12) {
    showToast('内容太长，请控制在 12 个字以内');
    return;
  }
  const list = cnCustomList(kind);
  if (list.some(item => item.text === value)) {
    showToast('已经有相同的条目');
    return;
  }
  list.push({ id: Date.now(), text: value, pinyin: String(pinyin || '').trim() });
  saveChineseProgress();
  render();
  showToast(kind === 'chars' ? '已添加生字' : '已添加词语');
}

function cnCustomRemove(kind, id) {
  const progress = chineseProgress();
  const list = progress.custom[kind];
  if (!Array.isArray(list)) return;
  const index = list.findIndex(item => item.id === Number(id));
  if (index < 0) return;
  list.splice(index, 1);
  delete progress.srs[cnCustomKey(kind, Number(id))];
  saveChineseProgress();
  render();
}

function cnRelationRemove(id) {
  const progress = chineseProgress();
  const index = progress.custom.relations.findIndex(item => item.id === Number(id));
  if (index < 0) return;
  progress.custom.relations.splice(index, 1);
  delete progress.srs['kn' + Number(id)];
  saveChineseProgress();
  render();
  showToast('已删除语音导入的近反义词');
}

function chineseUnitList(unit, kind) {
  if (!unit) return [];
  if (kind === 'recite') return unit.recite;
  if (kind === 'chars') return unit.chars;
  if (kind === 'writes') return unit.writes;
  return unit.words;
}

function poemsData() {
  return window.WORDMARK_POEMS?.poems || [];
}

function poemById(id) {
  return poemsData().find(poem => poem.id === Number(id)) || null;
}

function cnCustomRelationList() {
  return chineseProgress().custom.relations;
}

function cnRelationKey(entry) {
  return entry.custom ? 'kn' + entry.id : 'n' + entry.id;
}

function cnCustomRelationEntries() {
  return cnCustomRelationList().map(item => ({
    id: item.id,
    word: item.word,
    category: item.category || 'other',
    synonyms: Array.isArray(item.synonyms) ? item.synonyms : [],
    antonyms: Array.isArray(item.antonyms) ? item.antonyms : [],
    unit: 0,
    custom: true,
    source: item.source || 'voice',
  }));
}

function cnRelationEntries() {
  return [...cnCustomRelationEntries(), ...(window.WORDMARK_CN_RELATIONS?.entries || [])];
}

function cnResolve(key) {
  const parsed = chineseParseKey(key);
  if (!parsed) return null;
  if (parsed.kind === 'poem') {
    const poem = poemById(parsed.poemId);
    if (!poem) return null;
    return { key, kind: 'poem', text: poem.lines.join(''), title: poem.title, author: poem.author, dynasty: poem.dynasty, poem };
  }
  if (parsed.customKind) {
    const item = cnCustomList(parsed.customKind).find(entry => entry.id === parsed.customId);
    if (!item) return null;
    return { key, kind: parsed.kind, text: item.text, pinyin: item.pinyin || '', custom: true, customId: item.id };
  }
  if (parsed.customRelationId !== undefined) {
    const item = cnCustomRelationList().find(entry => entry.id === parsed.customRelationId);
    if (!item) return null;
    return { key, kind: 'relation', text: item.word, title: item.word, relation: { ...item, custom: true, unit: 0 }, custom: true };
  }
  if (parsed.kind === 'relation') {
    const entry = (window.WORDMARK_CN_RELATIONS?.entries || []).find(item => item.id === parsed.relationId);
    if (!entry) return null;
    return { key, kind: 'relation', text: entry.word, title: entry.word, relation: entry };
  }
  const unit = chineseBook()?.units.find(item => item.id === parsed.unitId);
  const list = chineseUnitList(unit, parsed.kind);
  const item = list[parsed.index];
  if (item === undefined) return null;
  if (parsed.kind === 'recite') {
    return { key, kind: 'recite', text: String(item.text || ''), title: item.title || '', author: item.author || '', unitId: parsed.unitId, item };
  }
  const text = Array.isArray(item) ? item[0] : item;
  const pinyin = Array.isArray(item) ? item[1] : '';
  return { key, kind: parsed.kind, text: String(text || ''), pinyin: pinyin || '', unitId: parsed.unitId, item };
}

function chineseItemText(key) {
  const resolved = cnResolve(key);
  return resolved ? resolved.text : '';
}

/* ---------- 学习计划（艾宾浩斯） ---------- */

function cnSrs() {
  return chineseProgress().srs;
}

function cnPlanEntry(key) {
  const now = Date.now();
  return { status: 'learning', reviewStep: 0, learnedAt: now, nextReview: now, history: [] };
}

function cnPlanToggle(key) {
  if (!cnResolve(key)) return;
  const srs = cnSrs();
  if (srs[key]) delete srs[key];
  else srs[key] = cnPlanEntry(key);
  saveChineseProgress();
  render();
}

function cnPlanAdd(keys) {
  const srs = cnSrs();
  let added = 0;
  keys.forEach(key => {
    if (!cnResolve(key) || srs[key]) return;
    srs[key] = cnPlanEntry(key);
    added += 1;
  });
  saveChineseProgress();
  render();
  showToast(added ? `已加入学习计划 ${added} 项` : '这些内容都已在学习计划里');
}

function cnPlanEntries() {
  const srs = cnSrs();
  return Object.keys(srs).map(cnResolve).filter(Boolean).map(item => ({
    ...item,
    srs: srs[item.key],
    due: Number(srs[item.key].nextReview) <= Date.now(),
  }));
}

function cnDueEntries() {
  return cnPlanEntries().filter(item => item.due);
}

function cnPlanRate(key, rating) {
  cnRateKey(key, rating);
}

function cnMarks() {
  return chineseProgress().marks;
}

function cnMarkOf(key) {
  return cnMarks()[key] || {};
}

function cnPoemMarks() {
  const out = {};
  const marks = cnMarks();
  Object.keys(marks).forEach(key => {
    const match = /^p(\d+)$/.exec(key);
    if (match) out[Number(match[1])] = marks[key];
  });
  return out;
}

function cnSetMark(key, mark, on) {
  if (!cnResolve(key) || !['recited', 'written'].includes(mark)) return;
  const marks = cnMarks();
  const current = marks[key] || {};
  const field = mark === 'recited' ? 'recitedAt' : 'writtenAt';
  if (on) current[field] = Date.now();
  else delete current[field];
  if (Object.keys(current).length) marks[key] = current;
  else delete marks[key];
  const srs = cnSrs();
  if (!srs[key]) srs[key] = cnPlanEntry(key);
  saveChineseProgress();
  render();
}

function cnToggleMark(key, mark) {
  const field = mark === 'recited' ? 'recitedAt' : 'writtenAt';
  cnSetMark(key, mark, !cnMarkOf(key)[field]);
}

function cnRateKey(key, rating) {
  if (!cnResolve(key) || !['good', 'again'].includes(rating)) return;
  const srs = cnSrs();
  if (!srs[key]) srs[key] = cnPlanEntry(key);
  applyReviewRating(srs[key], rating);
  saveChineseProgress();
  render();
}

/* ---------- 视图 ---------- */

function cnHeader(title, subtitle) {
  const book = chineseBook();
  return `<div class="section-heading"><div><p class="eyebrow">语文 · ${escapeHtml(book?.label || '')}</p><h2>${escapeHtml(title)}</h2>${subtitle ? `<p>${escapeHtml(subtitle)}</p>` : ''}</div><button class="text-button" type="button" data-action="route" data-route="subjects">切换学科</button></div>`;
}

function cnNoDataView() {
  return `<section class="view"><div class="empty-state"><div class="empty-icon"><svg><use href="#i-book"/></svg></div><h3>语文数据未加载</h3><p>请关闭后重新打开应用。</p><button class="primary-button" data-action="route" data-route="today">回到今日</button></div></section>`;
}

function cnCurrentUnit() {
  const book = chineseBook();
  if (!book) return null;
  const unit = book.units.find(item => item.id === state.chineseUnit) || book.units[0];
  state.chineseUnit = unit.id;
  return unit;
}

function cnUnitKeys(unit, kind) {
  return chineseUnitList(unit, kind).map((_, index) => chineseKey(unit.id, kind, index));
}

function cnUnitRow(book, unit) {
  const srs = cnSrs();
  const chips = book.units.map(item => {
    const planned = CHINESE_KINDS.reduce((sum, kind) => sum + cnUnitKeys(item, kind).filter(key => srs[key]).length, 0);
    return `<button type="button" class="${item.id === unit.id ? 'active' : ''}" data-action="cn-unit" data-unit="${item.id}" aria-pressed="${item.id === unit.id}">第${item.id}单元<small>${escapeHtml(item.title)}</small>${planned ? `<i class="cn-unit-done">${planned}</i>` : ''}</button>`;
  }).join('');
  return `<div class="textbook-unit-row cn-unit-row" role="group" aria-label="选择单元">${chips}</div>`;
}

function cnUnitTitle(unit) {
  return `<div class="cn-unit-title"><div><h3>第 ${unit.id} 单元 · ${escapeHtml(unit.title)}</h3><p>${unit.lessons.map(escapeHtml).join(' · ')}</p></div></div>`;
}

function cnSummaryCard() {
  const entries = cnPlanEntries();
  const due = entries.filter(item => item.due).length;
  const mastered = entries.filter(item => item.srs.status === 'mastered').length;
  const marks = cnPoemMarks();
  const poems = poemsData();
  const recited = poems.filter(poem => marks[poem.id]?.recitedAt).length;
  const written = poems.filter(poem => marks[poem.id]?.writtenAt).length;
  const relations = cnRelationEntries();
  const relationPlanned = relations.filter(entry => cnSrs()[cnRelationKey(entry)]).length;
  return `<div class="cn-summary">
    <div class="cn-summary-top"><strong>${entries.length}</strong><span>项在学习计划 · 今日到期 ${due}</span></div>
    <div class="cn-summary-meta">
      <span>已熟练 ${mastered}</span>
      <span>古诗背过 ${recited}/${poems.length}</span>
      <span>古诗默写 ${written}/${poems.length}</span>
      <span>近反义 ${relationPlanned}/${relations.length}</span>
    </div>
  </div>`;
}

function cnMarkBadges(key) {
  const mark = cnMarkOf(key);
  const badges = [];
  if (mark.recitedAt) badges.push('<i class="cn-badge is-recited">已背过</i>');
  if (mark.writtenAt) badges.push('<i class="cn-badge is-written">已默写</i>');
  return badges.join('');
}

function cnPlanRow(entry) {
  const key = escapeHtml(entry.key);
  const due = entry.due ? '今日到期' : nextReviewLabel(entry.srs.nextReview);
  const dictation = entry.kind === 'words'
    ? `<button class="ghost-button" type="button" data-action="route" data-route="cn-dictation">去听写</button>`
    : '';
  return `<li class="cn-plan-row">
    <span class="cn-plan-kind">${CN_KIND_LABELS[entry.kind] || ''}</span>
    <span class="cn-plan-text">${escapeHtml(entry.title || entry.text)}${cnMarkBadges(entry.key)}</span>
    <span class="cn-plan-due${entry.due ? ' is-due' : ''}">${escapeHtml(due)}</span>
    <span class="cn-plan-actions">
      ${dictation}
      <button class="secondary-button" type="button" data-action="cn-rate" data-key="${key}" data-rating="good">熟悉</button>
      <button class="secondary-button" type="button" data-action="cn-rate" data-key="${key}" data-rating="again">模糊</button>
      <button class="ghost-button" type="button" data-action="cn-plan" data-key="${key}">移出计划</button>
    </span>
  </li>`;
}

function cnPlanBlock(title) {
  const entries = cnPlanEntries().slice().sort((a, b) => Number(a.srs.nextReview) - Number(b.srs.nextReview));
  const due = entries.filter(item => item.due);
  const rows = (due.length ? due : entries.slice(0, 8)).map(cnPlanRow).join('');
  const folded = state.cnPlanFold !== false;
  const summaryText = due.length ? `今日到期 ${due.length} 项` : `共 ${entries.length} 项，暂无到期`;
  return `<section class="cn-block cn-plan-block${folded ? ' is-folded' : ''}">
    <button class="cn-plan-toggle" type="button" data-action="cn-plan-fold" aria-expanded="${folded ? 'false' : 'true'}">
      <span class="cn-plan-toggle-title">${escapeHtml(title)}</span>
      <span class="cn-plan-toggle-meta">${summaryText}</span>
      <span class="cn-plan-toggle-arrow">${folded ? '展开' : '收起'}</span>
    </button>
    ${folded ? '' : (rows ? `<ul class="cn-plan-list">${rows}</ul>` : '<p class="cn-hint">还没有加入学习计划的内容。在课本、古诗或近反义词页面点「加入计划」。</p>')}
  </section>`;
}

function cnBlockHead(title, kind, unit, planned, total) {
  return `<div class="cn-block-head">
    <div><h3>${escapeHtml(title)}</h3><p>已加入计划 ${planned} / ${total}</p></div>
    <div class="cn-bulk">
      <button type="button" data-action="cn-plan-unit" data-kind="${kind}" data-unit="${unit.id}">整单元加入计划</button>
    </div>
  </div>`;
}

function chineseChip(text, pinyin, key, planned, custom) {
  const remove = custom
    ? `<button class="cn-chip-remove" type="button" data-action="cn-custom-remove" data-kind="${custom.kind}" data-id="${custom.id}" aria-label="删除 ${escapeHtml(text)}">✕</button>`
    : '';
  return `<div class="cn-chip${planned ? ' is-planned' : ''}${custom ? ' has-remove' : ''}">
    <button class="cn-chip-main" type="button" data-action="cn-speak" data-text="${escapeHtml(text)}" aria-label="朗读 ${escapeHtml(text)}">
      <span class="cn-chip-char">${escapeHtml(text)}</span>
      ${pinyin ? `<span class="cn-chip-py">${escapeHtml(pinyin)}</span>` : ''}
      <span class="cn-chip-spk" aria-hidden="true"><svg><use href="#i-volume"/></svg></span>
    </button>
    <button class="cn-chip-plan${planned ? ' is-on' : ''}" type="button" data-action="cn-plan" data-key="${key}" aria-label="${planned ? '移出学习计划' : '加入学习计划'}">${planned ? '✓' : '+'}</button>
    ${remove}
  </div>`;
}

function cnCustomBlock(kind) {
  const isChars = kind === 'chars';
  const list = cnCustomList(kind);
  const srs = cnSrs();
  const chips = list.map(item => chineseChip(item.text, item.pinyin, cnCustomKey(kind, item.id), Boolean(srs[cnCustomKey(kind, item.id)]), { kind, id: item.id })).join('');
  return `<section class="cn-block cn-custom">
    <div class="cn-block-head"><div><h3>${isChars ? '自己添加生字' : '自己添加词语'}</h3><p>课本之外的${isChars ? '生字' : '词语'}，同样可发音、加入学习计划${isChars ? '' : '并参与听写'}</p></div></div>
    <div class="cn-custom-form${isChars ? '' : ' is-words'}" data-kind="${kind}">
      <input class="cn-custom-text" type="text" maxlength="12" placeholder="${isChars ? '生字（如：曦）' : '词语（如：专心致志）'}" autocomplete="off">
      ${isChars ? '<input class="cn-custom-pinyin" type="text" maxlength="16" placeholder="拼音（可选）" autocomplete="off">' : ''}
      <button class="primary-button" type="button" data-action="cn-custom-add">添加</button>
    </div>
    ${list.length ? `<div class="cn-chips cn-custom-chips">${chips}</div>` : '<p class="cn-hint">还没有自己添加的内容。</p>'}
  </section>`;
}

function chineseReciteCard(item, index, unitId) {
  const key = chineseKey(unitId, 'recite', index);
  const mark = cnMarkOf(key);
  const planned = Boolean(cnSrs()[key]);
  const lines = String(item.text || '').split('\n').map(line => `<p>${escapeHtml(line)}</p>`).join('');
  return `<article class="cn-card${planned ? ' is-planned' : ''}">
    <div class="cn-card-head">
      <div>
        <p class="eyebrow">${escapeHtml(item.from || '必背')}</p>
        <h3>${escapeHtml(item.title)}</h3>
        ${item.author ? `<p class="cn-author">${escapeHtml(item.author)}</p>` : ''}
        <div class="cn-card-badges">${cnMarkBadges(key)}</div>
      </div>
      <span class="cn-kind">${escapeHtml(item.kind || '')}</span>
    </div>
    <div class="cn-text">${lines}</div>
    <div class="cn-card-actions cn-poem-actions">
      <button class="ghost-button" type="button" data-action="cn-speak" data-text="${escapeHtml(String(item.text || '').replace(/\n/g, ''))}"><svg><use href="#i-volume"/></svg>朗读</button>
      <button class="${mark.recitedAt ? 'primary-button' : 'secondary-button'}" type="button" data-action="cn-mark" data-key="${key}" data-mark="recited">${mark.recitedAt ? '已背过' : '背过'}</button>
      <button class="${mark.writtenAt ? 'primary-button' : 'secondary-button'}" type="button" data-action="cn-mark" data-key="${key}" data-mark="written">${mark.writtenAt ? '已默写' : '默写过了'}</button>
      <button class="secondary-button" type="button" data-action="cn-rate" data-key="${key}" data-rating="good">熟悉</button>
      <button class="secondary-button" type="button" data-action="cn-rate" data-key="${key}" data-rating="again">模糊</button>
      <button class="${planned ? 'primary-button' : 'ghost-button'}" type="button" data-action="cn-plan" data-key="${key}">${planned ? '移出计划' : '加入计划'}</button>
    </div>
  </article>`;
}

function cnPoemCard(poem) {
  const key = 'p' + poem.id;
  const mark = cnMarkOf(key);
  const entry = cnSrs()[key];
  const planned = Boolean(entry);
  const lines = poem.lines.map(line => `<p>${escapeHtml(line)}</p>`).join('');
  const planMeta = planned ? `<i class="cn-badge is-plan">计划中 · ${escapeHtml(nextReviewLabel(entry.nextReview))}</i>` : '';
  return `<article class="cn-card cn-poem-card${planned ? ' is-planned' : ''}">
    <div class="cn-card-head">
      <div>
        <p class="eyebrow">第 ${poem.id} 首 · ${escapeHtml(poem.dynasty)}</p>
        <h3>${escapeHtml(poem.title)}</h3>
        <p class="cn-author">${escapeHtml(poem.author)}</p>
        <div class="cn-card-badges">${cnMarkBadges(key)}${planMeta}</div>
      </div>
      <span class="cn-kind">古诗</span>
    </div>
    <div class="cn-text">${lines}</div>
    <div class="cn-card-actions cn-poem-actions">
      <button class="ghost-button" type="button" data-action="cn-speak" data-text="${escapeHtml(poem.lines.join(''))}"><svg><use href="#i-volume"/></svg>朗读</button>
      <button class="${mark.recitedAt ? 'primary-button' : 'secondary-button'}" type="button" data-action="cn-mark" data-key="${key}" data-mark="recited">${mark.recitedAt ? '已背过' : '背过'}</button>
      <button class="${mark.writtenAt ? 'primary-button' : 'secondary-button'}" type="button" data-action="cn-mark" data-key="${key}" data-mark="written">${mark.writtenAt ? '已默写' : '默写过了'}</button>
      <button class="secondary-button" type="button" data-action="cn-rate" data-key="${key}" data-rating="good">熟悉</button>
      <button class="secondary-button" type="button" data-action="cn-rate" data-key="${key}" data-rating="again">模糊</button>
      <button class="${planned ? 'primary-button' : 'ghost-button'}" type="button" data-action="cn-plan" data-key="${key}">${planned ? '移出计划' : '加入计划'}</button>
    </div>
  </article>`;
}

function cnHomeView() {
  const book = chineseBook();
  if (!book) return cnNoDataView();
  const due = cnDueEntries().length;
  const unit = cnCurrentUnit();
  return `<section class="view cn-view">
    ${cnHeader('今日概览', book.edition + ' · 学习计划 · 课本 · 古诗 · 近反义词')}
    ${cnSummaryCard()}
    ${cnPlanBlock('学习计划 · 待复习')}
    <div class="grid2 cn-home-tiles">
      <button class="quick-card" type="button" data-action="route" data-route="cn-dictation"><span class="quick-icon"><svg><use href="#i-volume"/></svg></span><strong>听写</strong><small>${due ? '到期 ' + due + ' 项' : 'AI 中文语音报词'}</small></button>
      <button class="quick-card" type="button" data-action="route" data-route="cn-book"><span class="quick-icon"><svg><use href="#i-book"/></svg></span><strong>课本</strong><small>生字 · 词语 · 日积月累</small></button>
      <button class="quick-card" type="button" data-action="route" data-route="cn-poems"><span class="quick-icon"><svg><use href="#i-review"/></svg></span><strong>古诗 75 首</strong><small>背过 · 默写过了</small></button>
      <button class="quick-card" type="button" data-action="route" data-route="cn-progress"><span class="quick-icon"><svg><use href="#i-chart"/></svg></span><strong>进度</strong><small>计划覆盖与记录</small></button>
    </div>
    <button class="cn-entry" type="button" data-action="route" data-route="cn-relations"><span class="cn-entry-icon"><svg><use href="#i-swap"/></svg></span><span class="cn-entry-copy"><strong>近反义词</strong><small>${cnRelationEntries().length} 组常用词 · 近义 / 反义 · 点击朗读</small></span><svg class="row-arrow"><use href="#i-arrow"/></svg></button>
    ${cnUnitRow(book, unit)}
    ${cnUnitTitle(unit)}
  </section>`;
}

function cnBookView() {
  const book = chineseBook();
  if (!book) return cnNoDataView();
  const unit = cnCurrentUnit();
  const srs = cnSrs();
  const tab = ['chars', 'words', 'recite'].includes(state.cnBookTab) ? state.cnBookTab : 'chars';
  const tabs = [['chars', '生字', unit.chars.length + unit.writes.length], ['words', '词语', unit.words.length], ['recite', '日积月累', unit.recite.length]]
    .map(([key, label, count]) => `<button type="button" data-action="cn-book-tab" data-tab="${key}" class="${tab === key ? 'active' : ''}" aria-pressed="${tab === key}">${label}<small>${count}</small></button>`).join('');
  let content = '';
  if (tab === 'chars') {
    const charKeys = cnUnitKeys(unit, 'chars');
    const writeKeys = cnUnitKeys(unit, 'writes');
    const charChips = unit.chars.map((entry, index) => chineseChip(entry[0], entry[1], charKeys[index], Boolean(srs[charKeys[index]]))).join('');
    const writeChips = unit.writes.map((char, index) => chineseChip(char, '', writeKeys[index], Boolean(srs[writeKeys[index]]))).join('');
    content = `${cnCustomBlock('chars')}
    <section class="cn-block">
      ${cnBlockHead('会认 · 识字表', 'chars', unit, charKeys.filter(key => srs[key]).length, charKeys.length)}
      <div class="cn-chips">${charChips}</div>
    </section>
    <section class="cn-block">
      ${cnBlockHead('会写 · 写字表', 'writes', unit, writeKeys.filter(key => srs[key]).length, writeKeys.length)}
      <div class="cn-chips">${writeChips}</div>
    </section>`;
  } else if (tab === 'words') {
    const wordKeys = cnUnitKeys(unit, 'words');
    const chips = unit.words.map((word, index) => chineseChip(word, '', wordKeys[index], Boolean(srs[wordKeys[index]]))).join('');
    const due = cnDueEntries().filter(item => item.kind === 'words').length;
    content = `${cnCustomBlock('words')}
    <section class="cn-block">
      ${cnBlockHead('课本词语表', 'words', unit, wordKeys.filter(key => srs[key]).length, wordKeys.length)}
      <div class="cn-chips">${chips}</div>
      <button class="primary-button full-width cn-words-dictate" type="button" data-action="route" data-route="cn-dictation">去听写${due ? '（到期 ' + due + ' 词）' : ''}</button>
    </section>`;
  } else {
    const reciteKeys = cnUnitKeys(unit, 'recite');
    const cards = unit.recite.length
      ? unit.recite.map((item, index) => chineseReciteCard(item, index, unit.id)).join('')
      : `<div class="card cn-empty"><h3>本单元没有必背篇目</h3><p>${escapeHtml(unit.note || '这个单元的语文园地没有日积月累，可以到生字、词语或古诗里复习。')}</p></div>`;
    content = `<section class="cn-block">
      ${cnBlockHead('必背 · 日积月累', 'recite', unit, reciteKeys.filter(key => srs[key]).length, reciteKeys.length)}
      ${cards}
    </section>`;
  }
  return `<section class="view cn-view">
    ${cnHeader('课本', book.edition + ' · 点一下听读音，「+」加入学习计划')}
    ${cnUnitRow(book, unit)}
    ${cnUnitTitle(unit)}
    <div class="textbook-tabs cn-tabs cn-book-tabs" role="group" aria-label="课本内容">${tabs}</div>
    ${content}
  </section>`;
}

function cnDictationRouteView() {
  const book = chineseBook();
  if (!book) return cnNoDataView();
  if (state.cnSession) return cnDictationSessionView();
  const unit = cnCurrentUnit();
  return `<section class="view cn-view">
    ${cnHeader('听写', book.edition + ' · AI 中文语音报词，听写后标注熟悉或模糊')}
    ${cnUnitRow(book, unit)}
    ${cnUnitTitle(unit)}
    ${cnDictationCard()}
  </section>`;
}

function cnRelationsView() {
  const all = cnRelationEntries();
  if (!all.length) {
    return `<section class="view cn-view">${cnHeader('近反义词', '小学常用词 · 近义 / 反义 / 朗读')}<div class="card cn-empty"><h3>近反义词数据未加载</h3><p>请关闭后重新打开应用。</p></div></section>`;
  }
  const filter = CN_RELATION_FILTERS.some(([key]) => key === state.cnRelationFilter) ? state.cnRelationFilter : 'all';
  const query = String(state.cnRelationQuery || '').trim().toLowerCase();
  const srs = cnSrs();
  const list = all.filter(entry => {
    if (filter === 'textbook' && !entry.unit) return false;
    if (filter !== 'all' && filter !== 'textbook' && entry.category !== filter) return false;
    if (!query) return true;
    return [entry.word, ...entry.synonyms, ...entry.antonyms].some(text => String(text).toLowerCase().includes(query));
  });
  const tabs = CN_RELATION_FILTERS.map(([key, label]) => `<button type="button" data-action="cn-relation-filter" data-filter="${key}" class="${filter === key ? 'active' : ''}" aria-pressed="${filter === key}">${label}</button>`).join('');
  const plannedCount = all.filter(entry => srs[cnRelationKey(entry)]).length;
  const importedCount = all.filter(entry => entry.custom).length;
  const dueCount = cnDueEntries().filter(item => item.kind === 'relation').length;
  return `<section class="view cn-view">
    ${cnHeader('近反义词', '小学常用词 · 点词语听读音，可加入学习计划')}
    <div class="cn-summary">
      <div class="cn-summary-top"><strong>${all.length}</strong><span>组常用词 · 已加入计划 ${plannedCount} 组 · 今日到期 ${dueCount} 组</span></div>
      <div class="cn-summary-meta"><span>点击主词或近反义词即可朗读</span><span>按分类或关键词查找</span><span>语音导入 ${importedCount} 组</span></div>
    </div>
    <button class="cn-entry cn-relation-voice" type="button" data-action="cn-relation-voice"><span class="cn-entry-icon"><svg><use href="#i-mic"/></svg></span><span class="cn-entry-copy"><strong>语音导入</strong><small>说出词语，AI 自动获取近义词和反义词</small></span><svg class="row-arrow"><use href="#i-arrow"/></svg></button>
    <label class="search-box cn-relation-search"><svg><use href="#i-search"/></svg><input id="cnRelationSearch" type="search" placeholder="搜索词语或近反义词，如：高兴、模糊" value="${escapeHtml(String(state.cnRelationQuery || ''))}" autocomplete="off"></label>
    <div class="textbook-tabs cn-tabs cn-relation-tabs" role="group" aria-label="筛选近反义词">${tabs}</div>
    ${list.length ? `<div class="cn-relation-list">${list.map(cnRelationCard).join('')}</div>` : '<div class="card cn-empty"><h3>没有找到匹配的近反义词</h3><p>换一个分类或关键词试试。</p></div>'}
  </section>`;
}

function cnRelationCard(entry) {
  const key = cnRelationKey(entry);
  const planEntry = cnSrs()[key];
  const planned = Boolean(planEntry);
  const categoryLabel = CN_RELATION_CATEGORIES[entry.category] || '';
  const eyebrow = `${entry.unit ? '第' + entry.unit + '单元 · ' : ''}${entry.custom ? '语音导入 · ' : ''}${categoryLabel || '其他'}`;
  const chips = (words, type, label, name) => {
    if (!words.length) {
      return `<div class="cn-relation-row is-empty"><span class="cn-relation-tag is-${type}">${label}</span><span class="cn-relation-none">暂无常见${name}词</span></div>`;
    }
    const buttons = words.map(word => `<button type="button" class="cn-relation-chip" data-action="cn-speak" data-text="${escapeHtml(word)}" aria-label="朗读${name}词 ${escapeHtml(word)}">${escapeHtml(word)}</button>`).join('');
    return `<div class="cn-relation-row"><span class="cn-relation-tag is-${type}">${label}</span><div class="cn-relation-words">${buttons}</div></div>`;
  };
  const planMeta = planned ? `<div class="cn-card-badges"><i class="cn-badge is-plan">计划中 · ${escapeHtml(nextReviewLabel(planEntry.nextReview))}</i></div>` : '';
  const remove = entry.custom
    ? `<button class="cn-relation-remove" type="button" data-action="cn-relation-remove" data-id="${entry.id}" aria-label="删除 ${escapeHtml(entry.word)}"><svg><use href="#i-trash"/></svg></button>`
    : '';
  return `<article class="cn-card cn-relation-card${planned ? ' is-planned' : ''}${entry.custom ? ' is-custom' : ''}" data-relation-id="${entry.id}">
    <div class="cn-relation-head">
      <div class="cn-relation-title">
        <p class="eyebrow">${escapeHtml(eyebrow)}</p>
        <button class="cn-relation-word" type="button" data-action="cn-speak" data-text="${escapeHtml(entry.word)}" aria-label="朗读 ${escapeHtml(entry.word)}"><span>${escapeHtml(entry.word)}</span><svg><use href="#i-volume"/></svg></button>
        ${planMeta}
      </div>
      <div class="cn-relation-actions">
        <button class="cn-relation-plan${planned ? ' is-on' : ''}" type="button" data-action="cn-plan" data-key="${key}" aria-label="${planned ? '移出学习计划' : '加入学习计划'}">${planned ? '✓ 计划中' : '+ 加入计划'}</button>
        ${remove}
      </div>
    </div>
    <div class="cn-relation-rows">${chips(entry.synonyms, 'syn', '近', '近义')}${chips(entry.antonyms, 'ant', '反', '反义')}</div>
  </article>`;
}

function cnPoemsView() {
  const poems = poemsData();
  const marks = cnPoemMarks();
  const filter = CN_POEM_FILTERS.some(([key]) => key === state.cnPoemFilter) ? state.cnPoemFilter : 'all';
  const list = poems.filter(poem => {
    const mark = marks[poem.id] || {};
    if (filter === 'todo') return !mark.recitedAt;
    if (filter === 'recited') return Boolean(mark.recitedAt);
    if (filter === 'written') return Boolean(mark.writtenAt);
    return true;
  });
  const tabs = CN_POEM_FILTERS.map(([key, label]) => `<button type="button" data-action="cn-poem-filter" data-filter="${key}" class="${filter === key ? 'active' : ''}" aria-pressed="${filter === key}">${label}</button>`).join('');
  const recited = poems.filter(poem => marks[poem.id]?.recitedAt).length;
  const written = poems.filter(poem => marks[poem.id]?.writtenAt).length;
  return `<section class="view cn-view">
    ${cnHeader('古诗 75 首', '小学生必背 · 标记背过 / 默写过了，可加入学习计划')}
    <div class="cn-summary">
      <div class="cn-summary-top"><strong>${recited}</strong><span>首已背过 · ${written} 首已默写 · 共 ${poems.length} 首</span></div>
      <div class="cn-summary-meta"><span>学习计划中 ${poems.filter(poem => cnSrs()['p' + poem.id]).length} 首</span></div>
    </div>
    <div class="textbook-tabs cn-tabs cn-poem-tabs" role="group" aria-label="筛选古诗">${tabs}</div>
    <div class="cn-bulk cn-poem-bulk"><button type="button" data-action="cn-plan-poems">全部加入学习计划</button></div>
    ${list.length ? list.map(cnPoemCard).join('') : '<div class="card cn-empty"><h3>没有符合条件的古诗</h3><p>换一个筛选条件看看。</p></div>'}
  </section>`;
}

function cnProgressView() {
  const book = chineseBook();
  if (!book) return cnNoDataView();
  const unit = cnCurrentUnit();
  const srs = cnSrs();
  const rows = book.units.map(item => {
    const keys = CHINESE_KINDS.reduce((all, kind) => all.concat(cnUnitKeys(item, kind)), []);
    const planned = keys.filter(key => srs[key]).length;
    const width = keys.length ? Math.round(planned / keys.length * 100) : 0;
    return `<div class="cn-progress-row"><span>第${item.id}单元</span><div class="progress-track"><i style="width:${width}%"></i></div><b>${planned}/${keys.length}</b></div>`;
  }).join('');
  return `<section class="view cn-view">
    ${cnHeader('进度', book.edition + ' · 学习计划与古诗标记')}
    ${cnSummaryCard()}
    ${cnPlanBlock('学习计划 · 全部')}
    <section class="cn-block">
      <div class="cn-block-head"><div><h3>各单元计划覆盖</h3><p>已加入学习计划的条目占比</p></div></div>
      <div class="card cn-progress-list">${rows}</div>
    </section>
    ${cnUnitRow(book, unit)}
  </section>`;
}

function subjectsView() {
  const book = chineseBook();
  const enDue = dueWords().length;
  const cnDue = cnDueEntries().length;
  const cnWords = book ? book.units.reduce((sum, item) => sum + item.words.length, 0) : 0;
  const poems = poemsData().length;
  const account = currentAccount();
  return `<section class="view subjects-view">
    <div class="section-heading"><div><p class="eyebrow">WORDMARK · 选择学科</p><h2>今天学哪一门？</h2><p>两个学科各自独立：词库、复习计划、听写进度和统计互不影响；账号仍然通用。</p></div></div>
    <div class="subject-portal">
      <button class="subject-card subject-card-en" type="button" data-action="route" data-route="today">
        <i>${escapeHtml(account.name)}</i>
        <b>英语</b>
        <span>单词 · 短语 · 句子</span>
        <span class="subject-stats"><span>今日到期 ${enDue}</span><span>词库 ${state.words.length}</span></span>
      </button>
      <button class="subject-card subject-card-cn" type="button" data-action="route" data-route="cn-home" ${book ? '' : 'disabled'}>
        <i>${escapeHtml(book ? book.label : '未加载')}</i>
        <b>语文</b>
        <span>生字 · 词语 · 必背 · 古诗 · 近反义词</span>
        <span class="subject-stats"><span>今日到期 ${cnDue}</span><span>词语 ${cnWords}</span><span>古诗 ${poems}</span><span>近反义 ${cnRelationEntries().length}</span></span>
      </button>
    </div>
  </section>`;
}

function chineseView() {
  return cnHomeView();
}

const CN_DICTATION_SCOPES = [['due', '到期复习'], ['unit', '本单元新词'], ['all', '全册词语']];

function cnWordEntries() {
  const list = [];
  const book = chineseBook();
  if (book) {
    book.units.forEach(unit => unit.words.forEach((word, index) => {
      list.push({
        key: chineseKey(unit.id, 'words', index),
        unitId: unit.id,
        index,
        word: Array.isArray(word) ? word[0] : word,
      });
    }));
  }
  cnCustomList('words').forEach((item, index) => {
    list.push({ key: cnCustomKey('words', item.id), unitId: 0, index, word: item.text, custom: true });
  });
  return list;
}

function cnPickedEntries() {
  const srs = cnSrs();
  const now = Date.now();
  const entries = cnWordEntries();
  if (state.cnDictationScope === 'due') return entries.filter(item => srs[item.key] && Number(srs[item.key].nextReview) <= now);
  if (state.cnDictationScope === 'all') return entries;
  return entries.filter(item => item.unitId === state.chineseUnit && !srs[item.key]);
}

function clearCnDictationTimer() {
  if (state.cnDictationTimer) clearTimeout(state.cnDictationTimer);
  state.cnDictationTimer = null;
}

function cnCurrentEntry() {
  const session = state.cnSession;
  if (!session) return null;
  return cnWordEntries().find(item => item.key === session.keys[session.index]) || null;
}

function cnSpeakCurrent() {
  const entry = cnCurrentEntry();
  if (entry) speakChinese(entry.word);
}

function cnScheduleNext() {
  const session = state.cnSession;
  if (!session || session.done || !session.playing) return;
  clearCnDictationTimer();
  state.cnDictationTimer = setTimeout(() => {
    state.cnDictationTimer = null;
    cnAdvance();
  }, session.interval);
}

function cnStepForward() {
  const session = state.cnSession;
  if (!session || session.done) return;
  clearCnDictationTimer();
  if (session.index >= session.keys.length - 1) {
    session.done = true;
    session.playing = false;
    render();
    return;
  }
  session.index += 1;
  render();
  if (session.playing) {
    cnSpeakCurrent();
    cnScheduleNext();
  }
}

function cnAdvance() {
  const session = state.cnSession;
  if (!session || session.done || !session.playing) return;
  cnStepForward();
}

function cnStepBack() {
  const session = state.cnSession;
  if (!session || session.done || session.index === 0) return;
  clearCnDictationTimer();
  session.index -= 1;
  render();
  cnSpeakCurrent();
  cnScheduleNext();
}

function cnStartDictation() {
  const picked = cnPickedEntries();
  if (!picked.length) {
    showToast('这个范围里没有需要听写的词语');
    return;
  }
  const srs = cnSrs();
  const now = Date.now();
  picked.forEach(item => {
    if (!srs[item.key]) srs[item.key] = { status: 'learning', reviewStep: 0, learnedAt: now, nextReview: now + INTERVALS[0], history: [] };
  });
  saveChineseProgress();
  clearCnDictationTimer();
  state.cnSession = {
    keys: picked.map(item => item.key),
    index: 0,
    interval: Math.round(state.dictationInterval) * 1000,
    playing: true,
    done: false,
    rated: new Set(),
    results: new Map(),
  };
  render();
  cnSpeakCurrent();
  cnScheduleNext();
}

function cnTogglePlay() {
  const session = state.cnSession;
  if (!session || session.done) return;
  session.playing = !session.playing;
  if (session.playing) {
    cnSpeakCurrent();
    cnScheduleNext();
  } else {
    clearCnDictationTimer();
    stopPronunciation();
  }
  render();
}

function cnSetInterval(delta) {
  const next = Math.min(15, Math.max(3, Math.round(state.dictationInterval) + delta));
  state.dictationInterval = next;
  persistDictationSettings();
  if (state.cnSession && !state.cnSession.done) {
    state.cnSession.interval = next * 1000;
    if (state.cnSession.playing) cnScheduleNext();
  }
  render();
}

function cnRate(key, rating) {
  const session = state.cnSession;
  if (!session || !session.done || session.rated.has(key)) return;
  const entry = cnSrs()[key];
  if (!entry) return;
  applyReviewRating(entry, rating);
  session.rated.add(key);
  session.results.set(key, rating);
  saveChineseProgress();
  render();
}

function cnFinishDictation() {
  clearCnDictationTimer();
  state.cnSession = null;
  render();
  showToast('语文听写结果已保存');
}

function cnDictationCard() {
  const picked = cnPickedEntries();
  const due = cnDueEntries().filter(item => item.kind === 'words').length;
  const scopeTabs = CN_DICTATION_SCOPES.map(([key, label]) => `<button class="source-tab ${state.cnDictationScope === key ? 'active' : ''}" type="button" data-action="cn-dictation-scope" data-scope="${key}" aria-pressed="${state.cnDictationScope === key}">${label}</button>`).join('');
  const interval = state.dictationInterval;
  return `<section class="cn-block">
    <div class="setup-card">
      <div class="dictation-row"><span>间隔时间</span><div class="stepper"><button type="button" data-action="cn-dictation-interval" data-delta="-1" aria-label="减少间隔">−</button><b>${interval} 秒</b><button type="button" data-action="cn-dictation-interval" data-delta="1" aria-label="增加间隔">＋</button></div></div>
      <div class="source-tabs" role="group" aria-label="听写范围">${scopeTabs}</div>
      <p class="setup-due">本次将听写 <b>${picked.length}</b> 个词语${due ? `，全册到期 ${due} 个` : ''}</p>
      ${picked.length ? '' : `<p class="setup-empty">${state.cnDictationScope === 'due' ? '现在没有到期的词语，可以切换到「本单元新词」先听写一遍。' : '这个范围没有需要听写的词语，换一个范围试试。'}</p>`}
      <button class="primary-button setup-start" type="button" data-action="cn-dictation-start" ${picked.length ? '' : 'disabled'}>开始听写（${picked.length} 词）</button>
      <p class="cn-hint">报词用 AI 中文语音（首次合成后走本地缓存），失败自动改用系统语音；孩子在纸上写，写完统一对照标注。</p>
    </div>
  </section>`;
}

function cnDictationSessionView() {
  const session = state.cnSession;
  const entries = session.keys.map(key => cnWordEntries().find(item => item.key === key)).filter(Boolean);
  const total = entries.length;
  if (session.done) {
    const answered = entries.slice(0, session.index + 1);
    const ratedCount = answered.filter(item => session.rated.has(item.key)).length;
    const rows = answered.map((item, index) => {
      const rating = session.results.get(item.key);
      return `<li class="dictation-answer">
        <div class="dictation-answer-main">
          <span>${index + 1}</span>
          <div><b>${escapeHtml(item.word)}</b></div>
          <button class="icon-button" type="button" data-action="cn-dictation-speak" data-word="${escapeHtml(item.word)}" aria-label="朗读词语"><svg><use href="#i-volume"/></svg></button>
        </div>
        <div class="dictation-rating" role="group" aria-label="标注 ${escapeHtml(item.word)} 的掌握情况">
          <button class="dictation-rate-button ${rating === 'again' ? 'is-active is-vague' : ''}" type="button" data-action="cn-dictation-rate" data-key="${escapeHtml(item.key)}" data-rating="again" aria-pressed="${rating === 'again'}">模糊</button>
          <button class="dictation-rate-button ${rating === 'good' ? 'is-active is-familiar' : ''}" type="button" data-action="cn-dictation-rate" data-key="${escapeHtml(item.key)}" data-rating="good" aria-pressed="${rating === 'good'}">熟悉</button>
        </div>
      </li>`;
    }).join('');
    return `<section class="view review-view review-dictation dictation-result-view">
      <div class="section-heading"><div><p class="eyebrow">语文 · 听写</p><h2>听写答案</h2></div><span class="review-counter">已标注 ${ratedCount} / ${answered.length}</span></div>
      <p class="dictation-done-tip">对照本子检查词语，并为每个词选择“熟悉”或“模糊”，按艾宾浩斯安排下次复习。</p>
      <ol class="dictation-done-list">${rows}</ol>
      <div class="review-nav review-nav-single"><button class="primary-button" type="button" data-action="cn-dictation-finish">完成并保存标注<svg><use href="#i-chevron-right"/></svg></button></div>
    </section>`;
  }
  return `<section class="view review-view review-dictation">
    <div class="section-heading"><div><p class="eyebrow">语文 · 听写</p><h2>纸上听写</h2></div><span class="review-counter">${session.playing ? '自动播放中' : '已暂停'} · ${session.index + 1} / ${total}</span></div>
    <div class="progress-track"><span style="width:${Math.round((session.index + 1) / total * 100)}%"></span></div>
    <article class="flashcard dictation-card">
      <div class="flashcard-body dictation-body">
        <p class="dictation-index">${session.index + 1}<small> / ${total}</small></p>
        <p class="dictation-hint">认真听，写在本子上</p>
      </div>
    </article>
    <div class="dictation-row dictation-interval-row"><span>间隔时间</span><div class="stepper"><button type="button" data-action="cn-dictation-interval" data-delta="-1" aria-label="减少间隔">−</button><b>${Math.round(session.interval / 1000)} 秒</b><button type="button" data-action="cn-dictation-interval" data-delta="1" aria-label="增加间隔">＋</button></div></div>
    <div class="dictation-controls">
      <button class="secondary-button" type="button" data-action="cn-dictation-prev" ${session.index === 0 ? 'disabled' : ''}><svg><use href="#i-chevron-left"/></svg>上一个</button>
      <button class="secondary-button" type="button" data-action="cn-dictation-repeat"><svg><use href="#i-volume"/></svg>再听一遍</button>
      <button class="secondary-button" type="button" data-action="cn-dictation-toggle">${session.playing ? '暂停' : '继续播放'}</button>
      <button class="secondary-button" type="button" data-action="cn-dictation-next" ${session.index >= total - 1 ? 'disabled' : ''}>下一个<svg><use href="#i-chevron-right"/></svg></button>
    </div>
  </section>`;
}

/* ---------- 语文模块 end ---------- */

function submitWord(event) {
  event.preventDefault();
  const id = document.getElementById('wordId').value;
  const wordValue = document.getElementById('inputWord').value.trim();
  if (!wordValue) return;
  const duplicate = state.words.find(word => word.word.toLowerCase() === wordValue.toLowerCase() && word.id !== id);
  if (duplicate) {
    showToast('这个词已经在词库里了');
    return;
  }
  const now = Date.now();
  const values = {
    word: wordValue,
    phonetic: document.getElementById('inputPhonetic').value.trim(),
    syllables: document.getElementById('inputSyllables').value.trim().replace(/[|/]/g, '·').replace(/\s*·\s*/g, '·'),
    pos: document.getElementById('inputPos').value,
    meaning: document.getElementById('inputMeaning').value.trim(),
    definitionEn: document.getElementById('inputDefinitionEn').value.trim(),
    exampleEn: document.getElementById('inputExampleEn').value.trim(),
    exampleZh: document.getElementById('inputExampleZh').value.trim(),
    notes: document.getElementById('inputNotes').value.trim(),
  };
  if (values.meaning && !hasChineseText(values.meaning)) {
    showToast('中文释义请填写中文，英文解释请使用“英文释义”');
    return;
  }
  if (id) {
    const word = state.words.find(item => item.id === id);
    const previousMeaning = word.meaning;
    const previousExampleEn = word.exampleEn;
    const previousExampleZh = word.exampleZh;
    Object.assign(word, values);
    if (values.meaning && values.meaning !== previousMeaning) {
      word.meaningEdited = true;
      word.meaningSource = 'manual';
      word.meaningVersion = MEANING_PIPELINE_VERSION;
    }
    if (values.exampleEn && values.exampleEn !== previousExampleEn) {
      word.exampleSource = 'manual';
    }
    if (!values.exampleEn) {
      word.exampleSource = '';
      word.exampleCheckedAt = 0;
    }
    if (values.exampleZh && values.exampleZh !== previousExampleZh) {
      word.exampleZhSource = 'manual';
    }
    if (!values.exampleZh) word.exampleZhSource = '';
    state.meaningErrors.delete(word.id);
    if (!word.meaning && canAutoFetchMeaning(word)) enqueueMeaning(word.id);
    else if (needsExampleWork(word)) enqueueMeaning(word.id, { ensureExample: true });
    showToast('单词已更新');
  } else {
    const word = { id: uid(), ...values, learnedAt: now, status: 'learning', reviewStep: 0, nextReview: now + INTERVALS[0], source: 'manual', history: [] };
    if (word.meaning) {
      word.meaningEdited = true;
      word.meaningSource = 'manual';
      word.meaningVersion = MEANING_PIPELINE_VERSION;
    }
    if (word.exampleEn) word.exampleSource = 'manual';
    if (word.exampleZh) word.exampleZhSource = 'manual';
    state.words.push(word);
    if (!word.meaning) enqueueMeaning(word.id);
    else if (needsExampleWork(word)) enqueueMeaning(word.id, { ensureExample: true });
    showToast('已加入词库，20 分钟后首次复习');
  }
  saveWords();
  closeWordModal();
  render();
}

function retryWordMeaning(id) {
  const word = state.words.find(item => item.id === id);
  if (!word || state.meaningPending.has(id)) return;
  state.meaningErrors.delete(id);
  closeWordModal();
  enqueueMeaning(id, { force: true, overrideLock: true });
  render();
  if (state.activeDetailId === id) renderWordDetail();
  showToast(navigator.onLine ? '正在重新获取中文释义' : '当前离线，可先手动补充释义');
}

function refreshWordMeaning(id) {
  const word = state.words.find(item => item.id === id);
  if (!word || state.meaningPending.has(id)) return;
  state.meaningErrors.delete(id);
  enqueueMeaning(id, { force: true, overrideLock: true });
  renderWordDetail();
  showToast(navigator.onLine ? '正在更新中文释义' : '当前离线，本地词典可用时会先更新');
}

function applyReviewRating(word, rating) {
  const now = Date.now();
  if (rating === 'again') {
    word.status = 'learning';
    word.reviewStep = Math.max(0, Number(word.reviewStep || 0) - 1);
    word.nextReview = now + 10 * 60 * 1000;
  } else {
    const increment = rating === 'easy' ? 2 : 1;
    word.reviewStep = Math.min(7, Number(word.reviewStep || 0) + increment);
    word.status = word.reviewStep >= 7 ? 'mastered' : word.reviewStep >= 2 ? 'familiar' : 'learning';
    word.nextReview = word.status === 'mastered' ? now + 60 * DAY : now + INTERVALS[word.reviewStep];
  }
  word.history = Array.isArray(word.history) ? word.history : [];
  word.history.push({ at: now, rating });
  return true;
}

function clearChoiceAdvanceTimer() {
  if (state.choiceAdvanceTimer) clearTimeout(state.choiceAdvanceTimer);
  state.choiceAdvanceTimer = null;
}

function clearReviewFinishTimer() {
  if (state.reviewFinishTimer) clearTimeout(state.reviewFinishTimer);
  state.reviewFinishTimer = null;
}

function scheduleReviewFinish() {
  const session = state.reviewSession;
  if (state.route !== 'review' || !session || session.dictation || !session.ids.length) return;
  if (session.rated.size < session.ids.length || state.reviewFinishTimer) return;
  state.reviewFinishTimer = setTimeout(() => {
    state.reviewFinishTimer = null;
    if (state.route === 'review') finishReviewSession();
  }, 3000);
}

function finishReviewSession() {
  const session = state.reviewSession;
  if (!session || session.dictation) return;
  const entries = session.ids.map(id => {
    const word = state.words.find(item => item.id === id);
    const result = session.results?.get(id) || {};
    const history = Array.isArray(word?.history) ? word.history : [];
    const lastRating = history.length ? history[history.length - 1].rating : '';
    return {
      id,
      word: word?.word || '',
      meaning: word?.meaning || '',
      rating: result.rating || (lastRating === 'again' ? 'again' : lastRating ? 'good' : ''),
      correct: result.correct,
    };
  });
  state.reviewSummary = {
    mode: state.reviewMode,
    total: session.ids.length,
    good: entries.filter(item => item.rating === 'good').length,
    again: entries.filter(item => item.rating === 'again').length,
    choiceCorrect: entries.filter(item => item.correct === true).length,
    choiceTotal: entries.filter(item => item.correct !== undefined).length,
    duration: Math.max(0, Date.now() - Number(session.startedAt || Date.now())),
    words: entries,
  };
  state.reviewSession = null;
  render();
}

function reviewSummaryView(summary) {
  const modeLabel = (SETUP_MODES.find(([mode]) => mode === summary.mode) || [])[1] || '复习';
  const minutes = Math.floor(summary.duration / 60000);
  const seconds = Math.round((summary.duration % 60000) / 1000);
  const durationText = minutes ? `${minutes} 分 ${seconds} 秒` : `${Math.max(1, seconds)} 秒`;
  const isChoice = summary.choiceTotal > 0;
  const rowOf = item => {
    const tag = item.correct === true ? '答对' : item.correct === false ? '答错' : item.rating === 'good' ? '熟悉' : '模糊';
    return `<div class="review-result-row"><span class="review-result-word">${escapeHtml(item.word)}</span><span class="review-result-meaning">${escapeHtml(item.meaning)}</span><span class="review-result-tag ${item.rating === 'good' ? 'is-good' : 'is-again'}">${tag}</span></div>`;
  };
  const goodItems = summary.words.filter(item => item.rating === 'good');
  const againItems = summary.words.filter(item => item.rating !== 'good');
  const groupOf = (label, items) => items.length
    ? `<p class="review-result-group">${label} · ${items.length}</p><div class="review-result-list">${items.map(rowOf).join('')}</div>`
    : '';
  const groups = groupOf(isChoice ? '答对' : '熟悉', goodItems) + groupOf(isChoice ? '答错' : '模糊', againItems);
  return `<section class="view review-summary-view">
    <div class="section-heading"><div><p class="eyebrow">REVIEW COMPLETE</p><h2>本轮复习完成</h2></div><span class="review-counter">${modeLabel}</span></div>
    <div class="review-summary"><div><strong>${summary.total}</strong><span> 个单词</span></div><div style="text-align:right"><strong>${durationText}</strong><span> 用时</span></div></div>
    <div class="stat-grid">
      <article class="stat-card"><span>熟悉</span><strong>${summary.good}</strong><small>记忆更稳了</small></article>
      <article class="stat-card"><span>模糊</span><strong>${summary.again}</strong><small>10 分钟后复习</small></article>
      ${summary.choiceTotal ? `<article class="stat-card"><span>正确率</span><strong>${Math.round(summary.choiceCorrect / summary.choiceTotal * 100)}<span style="display:inline;font-family:var(--font-sans);font-size:12px">%</span></strong><small>${summary.choiceCorrect} / ${summary.choiceTotal} 题答对</small></article>` : ''}
    </div>
    <article class="card review-result-card"><h3>本轮单词</h3>${groups}</article>
    <div class="review-nav"><button class="secondary-button" type="button" data-action="route" data-route="today">回到今日</button><button class="primary-button" type="button" data-action="route" data-route="stats">查看学习统计</button></div>
  </section>`;
}

function advanceAfterCorrectChoice(wordId) {
  const session = state.reviewSession;
  state.choiceAdvanceTimer = null;
  if (!session || session.ids[session.index] !== wordId) return;
  session.index = Math.min(session.ids.length - 1, session.index + 1);
  render();
}

function commitChoiceAnswer(word, key, payload) {
  const session = state.reviewSession;
  clearChoiceAdvanceTimer();
  session.choiceAnswers.set(key, payload);
  if (!session.rated.has(word.id)) {
    applyReviewRating(word, payload.correct ? 'good' : 'again');
    session.rated.add(word.id);
    session.results?.set(word.id, { rating: payload.correct ? 'good' : 'again', correct: payload.correct });
    saveWords();
    scheduleReviewFinish();
  }
  if (payload.correct) state.choiceAdvanceTimer = setTimeout(() => advanceAfterCorrectChoice(word.id), 2000);
  render();
}

function answerReviewChoice(word, index) {
  const session = state.reviewSession;
  const mode = normalizeReviewMode(state.reviewMode);
  const key = choiceQuestionKey(word.id, mode);
  const choices = getChoiceOptions(word, session, mode);
  if (!session || !choices || index < 0 || index >= choices.options.length || session.choiceAnswers.has(key)) return;
  const correct = choices.options[index].toLowerCase() === choices.answer.toLowerCase();
  commitChoiceAnswer(word, key, { selected: index, correct, wordId: word.id, type: mode });
}

function refreshLetterSlots(word) {
  const session = state.reviewSession;
  const host = document.querySelector('.choice-missing-word');
  if (!session || !host) return;
  const key = choiceQuestionKey(word.id, 'choiceLetters');
  const choices = getChoiceOptions(word, session, 'choiceLetters');
  if (!choices) return;
  host.innerHTML = letterGapPrompt(choices, String(session.letterTyped.get(key) || ''), false, false);
}

function pressLetterKey(letter) {
  const session = state.reviewSession;
  const word = currentReviewWord();
  if (!session || !word || state.reviewMode !== 'choiceLetters') return;
  const key = choiceQuestionKey(word.id, 'choiceLetters');
  if (session.choiceAnswers.has(key)) return;
  const choices = getChoiceOptions(word, session, 'choiceLetters');
  if (!choices) return;
  const gapLength = Number(choices.gapLength) || choices.answer.length;
  const typed = `${String(session.letterTyped.get(key) || '')}${letter}`.slice(0, gapLength);
  if (typed.length === gapLength) {
    submitLetterAnswer(word, typed);
    return;
  }
  session.letterTyped.set(key, typed);
  refreshLetterSlots(word);
}

function eraseLetterKey() {
  const session = state.reviewSession;
  const word = currentReviewWord();
  if (!session || !word || state.reviewMode !== 'choiceLetters') return;
  const key = choiceQuestionKey(word.id, 'choiceLetters');
  if (session.choiceAnswers.has(key)) return;
  const typed = String(session.letterTyped.get(key) || '');
  if (!typed) return;
  session.letterTyped.set(key, typed.slice(0, -1));
  refreshLetterSlots(word);
}

function submitLetterAnswer(word, typed) {
  const session = state.reviewSession;
  const mode = 'choiceLetters';
  const key = choiceQuestionKey(word.id, mode);
  const choices = getChoiceOptions(word, session, mode);
  if (!session || !choices || session.choiceAnswers.has(key)) return;
  const value = String(typed || '');
  session.letterTyped.delete(key);
  commitChoiceAnswer(word, key, {
    selected: null,
    typed: value,
    correct: value.toLowerCase() === choices.answer.toLowerCase(),
    wordId: word.id,
    type: mode,
  });
}

function moveReview(delta) {
  const session = state.reviewSession;
  if (!session) return;
  clearChoiceAdvanceTimer();
  const id = session.ids[session.index];
  if (isChoiceMode()) {
    const currentAnswer = session.choiceAnswers.get(choiceQuestionKey(id));
    const word = state.words.find(item => item.id === id);
    const questionReady = Boolean(word) && Boolean(getChoiceOptions(word, session, normalizeReviewMode(state.reviewMode)));
    if (delta > 0 && !currentAnswer && !session.rated.has(id)) {
      if (questionReady) {
        showToast('先选择一个答案');
        return;
      }
      showToast('这道题暂时无法出题，已跳到下一张');
    }
  } else if (!session.rated.has(id)) {
    const word = state.words.find(item => item.id === id);
    if (word && applyReviewRating(word, delta < 0 ? 'again' : 'good')) {
      session.rated.add(id);
      session.results?.set(id, { rating: delta < 0 ? 'again' : 'good' });
      saveWords();
      scheduleReviewFinish();
    }
  }
  session.index = Math.max(0, Math.min(session.ids.length - 1, session.index + delta));
  if (delta > 0 && !isChoiceMode() && session.rated.size >= session.ids.length) scheduleReviewFinish();
  render();
}

function deleteWord() {
  const id = document.getElementById('wordId').value;
  if (!id || !confirm('确定删除这个单词吗？此操作无法撤销。')) return;
  state.words = state.words.filter(word => word.id !== id);
  saveWords();
  closeWordModal();
  render();
  showToast('单词已删除');
}

function rateCurrent(rating) {
  const session = state.reviewSession;
  const word = state.words.find(item => item.id === session?.ids[session.index]);
  if (!word || session.rated.has(word.id)) return false;
  const changed = applyReviewRating(word, rating);
  session.rated.add(word.id);
  session.results?.set(word.id, { rating });
  saveWords();
  if (rating !== 'again') scheduleReviewFinish();
  render();
  return changed;
}

function removeNetlifyBranding() {
  document.querySelectorAll('#netlify-badge, .netlify-badge, netlify-badge, [data-netlify-badge], [id*="netlify" i], [class*="netlify" i], iframe[src*="netlify" i], iframe[title*="netlify" i], iframe[srcdoc*="nl-narrow" i], iframe[srcdoc*="nl-badge" i], a[href*="netlify.com"]').forEach(element => {
    if (element.tagName === 'A' && !/netlify/i.test(`${element.getAttribute('aria-label') || ''} ${element.textContent || ''}`) && !element.closest('[id*="netlify" i], [class*="netlify" i], netlify-badge')) return;
    element.remove();
  });
}

let pronunciationAudio = null;
let pronunciationFallbackTimer = null;
let pronunciationSequence = 0;

function stopPronunciation() {
  pronunciationSequence += 1;
  if (pronunciationFallbackTimer) {
    clearTimeout(pronunciationFallbackTimer);
    pronunciationFallbackTimer = null;
  }
  if (pronunciationAudio) {
    pronunciationAudio.onplaying = null;
    pronunciationAudio.onended = null;
    pronunciationAudio.onerror = null;
    pronunciationAudio.pause();
  }
  if ('speechSynthesis' in window) speechSynthesis.cancel();
}

function speakWithBrowser(text, lang = 'en-US') {
  if (!('speechSynthesis' in window)) {
    showToast('当前浏览器不支持语音朗读');
    return;
  }
  const chinese = /^zh/i.test(lang);
  speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = lang;
  utterance.rate = chinese ? 0.95 : 0.85;
  const voices = speechSynthesis.getVoices();
  const voice = chinese
    ? voices.find(item => /^zh(-|_)/i.test(item.lang) && /Xiaoxiao|Huihui|Tingting|Google 普通话|普通话|Chinese|Mandarin|Yu-?Ting|Mei-?Jia/i.test(item.name))
      || voices.find(item => /^zh(-|_)/i.test(item.lang))
    : voices.find(item => /^en-US$/i.test(item.lang) && /Google|Microsoft|Samantha|Aria|Jenny/i.test(item.name))
      || voices.find(item => /^en-US$/i.test(item.lang));
  if (voice) utterance.voice = voice;
  speechSynthesis.speak(utterance);
}

function speakChinese(text) {
  const value = String(text || '').trim();
  if (!value) return;
  if (state.ai?.key && !aiTtsUnavailable) {
    stopPronunciation();
    const sequence = pronunciationSequence;
    const fallback = () => {
      aiTtsUnavailable = true;
      if (!aiTtsWarned) {
        aiTtsWarned = true;
        showToast('AI 中文报词不可用，已改用系统语音');
      }
      if (sequence !== pronunciationSequence) return;
      stopPronunciation();
      speakWithBrowser(value, 'zh-CN');
    };
    speakWithAi(value, sequence, 'zh')
      .then(ok => { if (!ok) fallback(); })
      .catch(fallback);
    return;
  }
  stopPronunciation();
  speakWithBrowser(value, 'zh-CN');
}

const AI_PROVIDER_LABELS = { dashscope: '阿里百炼', deepseek: 'DeepSeek', minimax: 'MiniMax' };
const AI_PROVIDER_KEYS = ['dashscope', 'deepseek', 'minimax'];
const AI_TOKEN_PLAN_HINT = 'Token Plan 专属域名不支持浏览器跨域，需在下方填写代理地址后使用（语音可用系统识别兜底）；该套餐的 TTS 暂不可用；如需 AI 朗读，可在服务商中改选 MiniMax 或 DeepSeek。';
const AI_DEEPSEEK_HINT = 'DeepSeek：deepseek-flash 负责例句与识图；朗读走 /v1/tools/tts（stella / tide，wav）；语音识别走 /v1/tools/asr（16k WAV，≤120 秒）。';
const AI_MINIMAX_HINT = 'MiniMax：MiniMax-M3.1-Flash 负责例句与识图；朗读走 T2A v2（中英双音色）；语音识别走 /v1/speech_to_text（asr-1.0，≤500 秒）；接口均支持浏览器直连。';

const AI_PROVIDER_DEFAULTS = {
  dashscope: {
    baseUrl: 'https://dashscope.aliyuncs.com',
    ocrModel: 'qwen-vl-ocr',
    textModel: 'qwen-flash',
    ttsModel: 'qwen-audio-3.1-tts-flash',
    voice: 'longanhuan_v3.1',
    voiceEn: '',
    asrModel: 'qwen-audio-3.0-asr-flash',
    proxyBase: '',
    proxyToken: '',
  },
  deepseek: {
    baseUrl: 'https://api.deepseek.com',
    ocrModel: 'deepseek-flash',
    textModel: 'deepseek-flash',
    ttsModel: 'deepseek-tts',
    voice: 'stella',
    voiceEn: '',
    asrModel: 'deepseek-asr',
    proxyBase: '',
    proxyToken: '',
  },
  minimax: {
    baseUrl: 'https://api.minimax.cn',
    ocrModel: 'MiniMax-M3.1-Flash',
    textModel: 'MiniMax-M3.1-Flash',
    ttsModel: 'speech-2.8-turbo',
    voice: 'Chinese (Mandarin)_Warm_Girl',
    voiceEn: 'English_Graceful_Lady',
    asrModel: 'asr-1.0',
    proxyBase: '',
    proxyToken: '',
  },
};

function normalizeAiProvider(value) {
  return value === 'deepseek' || value === 'minimax' ? value : 'dashscope';
}

function aiProviderDefaults(provider) {
  return AI_PROVIDER_DEFAULTS[normalizeAiProvider(provider)];
}

function defaultAiProviderConfig(provider) {
  return { key: '', ...JSON.parse(JSON.stringify(aiProviderDefaults(provider))) };
}

function defaultAiSettings() {
  const providers = {};
  AI_PROVIDER_KEYS.forEach(name => { providers[name] = defaultAiProviderConfig(name); });
  return {
    provider: 'dashscope',
    providers,
    key: '',
    ...JSON.parse(JSON.stringify(AI_PROVIDER_DEFAULTS.dashscope)),
    voiceSplit: true,
    enabled: { ocr: true, examples: false, tts: false, asr: true },
  };
}

function readAiProviderConfig(source, provider) {
  const defaults = defaultAiProviderConfig(provider);
  const value = source && typeof source === 'object' ? source : {};
  return {
    key: String(value.key || '').trim(),
    baseUrl: String(value.baseUrl || defaults.baseUrl).replace(/\/+$/, ''),
    ocrModel: String(value.ocrModel || defaults.ocrModel),
    textModel: String(value.textModel || defaults.textModel),
    ttsModel: String(value.ttsModel || defaults.ttsModel),
    voice: String(value.voice || defaults.voice),
    voiceEn: String(value.voiceEn || defaults.voiceEn),
    asrModel: String(value.asrModel || defaults.asrModel),
    proxyBase: String(value.proxyBase || '').replace(/\/+$/, ''),
    proxyToken: String(value.proxyToken || ''),
  };
}

function applyActiveAiProvider(settings) {
  const provider = normalizeAiProvider(settings.provider);
  settings.provider = provider;
  const config = readAiProviderConfig(settings.providers?.[provider], provider);
  settings.key = config.key;
  settings.baseUrl = config.baseUrl;
  settings.ocrModel = config.ocrModel;
  settings.textModel = config.textModel;
  settings.ttsModel = config.ttsModel;
  settings.voice = config.voice;
  settings.voiceEn = config.voiceEn;
  settings.asrModel = config.asrModel;
  settings.proxyBase = config.proxyBase;
  settings.proxyToken = config.proxyToken;
  return settings;
}

function aiFormConfig(provider) {
  const settings = state.ai || defaultAiSettings();
  const target = normalizeAiProvider(provider);
  if (normalizeAiProvider(settings.provider) === target) {
    return readAiProviderConfig(settings, target);
  }
  return readAiProviderConfig(settings.providers?.[target], target);
}

function loadAiSettings() {
  const settings = defaultAiSettings();
  try {
    const raw = localStorage.getItem(AI_SETTINGS_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    if (parsed && typeof parsed === 'object') {
      const activeProvider = normalizeAiProvider(parsed.provider);
      if (parsed.providers && typeof parsed.providers === 'object') {
        AI_PROVIDER_KEYS.forEach(name => {
          settings.providers[name] = readAiProviderConfig(parsed.providers[name], name);
        });
      } else {
        settings.providers[activeProvider] = readAiProviderConfig({
          key: parsed.key,
          baseUrl: parsed.baseUrl,
          ocrModel: parsed.ocrModel,
          textModel: parsed.textModel,
          ttsModel: parsed.ttsModel,
          voice: parsed.voice,
          voiceEn: parsed.voiceEn,
          asrModel: parsed.asrModel,
          proxyBase: parsed.proxyBase,
          proxyToken: parsed.proxyToken,
        }, activeProvider);
        if (activeProvider !== 'minimax') {
          // 旧版独立的 MiniMax 语音配置迁移为 MiniMax 服务商配置
          settings.providers.minimax = readAiProviderConfig({
            key: parsed.minimaxKey,
            baseUrl: parsed.minimaxBase,
            ocrModel: parsed.minimaxOcrModel,
            textModel: parsed.minimaxTextModel,
            ttsModel: parsed.minimaxModel,
            voice: parsed.minimaxVoiceZh,
            voiceEn: parsed.minimaxVoiceEn,
            asrModel: parsed.minimaxAsrModel,
          }, 'minimax');
        }
      }
      settings.provider = activeProvider;
      settings.voiceSplit = parsed.voiceSplit !== false;
      settings.enabled = { ...settings.enabled, ...(parsed.enabled || {}) };
      applyActiveAiProvider(settings);
    }
  } catch (error) {
    console.warn('读取 AI 设置失败');
  }
  return settings;
}

function persistAiSettings(settings) {
  state.ai = settings;
  aiTtsUnavailable = false;
  aiTtsWarned = false;
  try {
    localStorage.setItem(AI_SETTINGS_KEY, JSON.stringify(settings));
  } catch (error) {
    showToast('AI 设置保存失败，可能是存储空间不足');
  }
}

function aiReady(kind) {
  const settings = state.ai;
  if (!settings || !settings.enabled || !settings.enabled[kind]) return false;
  return Boolean(settings.key);
}

function minimaxVoice(lang) {
  const chinese = /^zh/i.test(String(lang || ''));
  const defaults = aiProviderDefaults('minimax');
  const value = chinese ? state.ai?.voice : state.ai?.voiceEn;
  return value || (chinese ? defaults.voice : defaults.voiceEn);
}

function hexToBlob(hex, type = 'audio/mpeg') {
  const clean = String(hex || '').replace(/[^0-9a-fA-F]/g, '');
  if (!clean || clean.length % 2) return null;
  const bytes = new Uint8Array(clean.length / 2);
  for (let i = 0; i < bytes.length; i += 1) bytes[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  return new Blob([bytes], { type });
}

async function fetchMinimaxSpeech(text, lang) {
  const settings = state.ai;
  const chinese = /^zh/i.test(String(lang || ''));
  const defaults = aiProviderDefaults('minimax');
  const base = String(settings.baseUrl || defaults.baseUrl).replace(/\/+$/, '').replace(/\/v1$/i, '');
  const response = await fetch(base + '/v1/t2a_v2', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + String(settings.key || '').trim() },
    body: JSON.stringify({
      model: settings.ttsModel || defaults.ttsModel,
      text: String(text || '').slice(0, 300),
      stream: false,
      output_format: 'hex',
      voice_setting: { voice_id: minimaxVoice(lang), speed: 1, vol: 1, pitch: 0 },
      audio_setting: { sample_rate: 32000, bitrate: 128000, format: 'mp3', channel: 1 },
      language_boost: chinese ? 'Chinese' : 'English',
    }),
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) return null;
  const data = await response.json();
  if (data?.base_resp && Number(data.base_resp.status_code) !== 0) return null;
  const blob = hexToBlob(data?.data?.audio, 'audio/mpeg');
  return blob && blob.size ? blob : null;
}

function maskApiKey(key) {
  const value = String(key || '');
  if (!value) return '未配置';
  if (value.length <= 8) return '已配置（' + value.length + ' 位）';
  return value.slice(0, 3) + '…' + value.slice(-4);
}

function aiEndpoint(path) {
  const defaults = aiProviderDefaults(aiProvider());
  const direct = String(state.ai?.baseUrl || defaults.baseUrl).replace(/\/+$/, '');
  const proxy = String(state.ai?.proxyBase || '').replace(/\/+$/, '');
  if (aiProvider() !== 'dashscope' || !proxy) return direct + path;
  return proxy + path;
}

function aiProvider() {
  return normalizeAiProvider(state.ai?.provider);
}

function aiChatPath(provider = aiProvider()) {
  return provider === 'dashscope' ? '/compatible-mode/v1/chat/completions' : '/v1/chat/completions';
}

function aiChatRequest(payload, timeout = 20000, provider = aiProvider()) {
  let body = payload;
  if (provider === 'minimax') {
    // MiniMax 的 OpenAI 兼容接口不支持 response_format / 自定义温度，且默认思考深度为 max
    body = { ...payload, reasoning_effort: 'low' };
    delete body.temperature;
    delete body.top_p;
    delete body.response_format;
  }
  return aiFetch(aiChatPath(provider), body, timeout);
}

function dataUrlToBlob(dataUrl) {
  const match = /^data:([^;,]+)?(;base64)?,/.exec(dataUrl || '');
  const mime = match?.[1] || 'application/octet-stream';
  const body = String(dataUrl || '').split(',').slice(1).join(',');
  const binary = match?.[2] ? atob(body) : decodeURIComponent(body);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

function cleanOcrMarkers(text) {
  return String(text || '')
    .replace(/\[\[[^\]]*\]\]/g, ' ')
    .replace(/[［］]/g, ' ')
    .replace(/[^\x20-\x7E\u4e00-\u9fff\n]/g, ' ')
}

async function deepseekToolsOcr(dataUrl) {
  const form = new FormData();
  form.append('purpose', 'text_recognition');
  form.append('file', dataUrlToBlob(dataUrl), 'wordlist.jpg');
  const response = await fetch(aiEndpoint('/v1/tools/ocr'), {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + state.ai.key },
    body: form,
    signal: AbortSignal.timeout(60000),
  });
  if (!response.ok) throw new Error('tools-ocr-' + response.status);
  const data = await response.json();
  if (data?.error) throw new Error('tools-ocr-error');
  const pages = Array.isArray(data?.pages) ? data.pages : [];
  const cleaned = cleanOcrMarkers(pages.map(page => String(page?.text || '')).join('\n'));
  const tokens = cleaned
    .split(/\n+| {2,}|[,，;；]/)
    .map(token => token.trim())
    .filter(Boolean);
  return tokens.join(', ');
}

function aiFetch(path, body, timeout = 20000) {
  const headers = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + state.ai.key };
  const viaProxy = aiProvider() === 'dashscope' && Boolean(state.ai?.proxyBase);
  if (viaProxy && state.ai.proxyToken) headers['X-Proxy-Token'] = state.ai.proxyToken;
  return fetch(aiEndpoint(path), {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeout),
  });
}

function readAiCache(key) {
  try {
    const cache = JSON.parse(localStorage.getItem(AI_CACHE_KEY) || '{}');
    return cache && typeof cache === 'object' ? cache[key] || null : null;
  } catch (error) {
    return null;
  }
}

function writeAiCache(key, value) {
  try {
    const cache = JSON.parse(localStorage.getItem(AI_CACHE_KEY) || '{}') || {};
    cache[key] = { ...value, at: Date.now() };
    const keys = Object.keys(cache);
    if (keys.length > 240) {
      keys.sort((a, b) => Number(cache[a].at || 0) - Number(cache[b].at || 0));
      keys.slice(0, keys.length - 240).forEach(oldKey => delete cache[oldKey]);
    }
    localStorage.setItem(AI_CACHE_KEY, JSON.stringify(cache));
  } catch (error) {
    console.warn('AI 缓存写入失败');
  }
}

function aiExampleValid(en, zh, wordText) {
  const text = String(wordText || '').toLowerCase();
  const sentence = String(en || '').trim();
  const chinese = String(zh || '').trim();
  if (sentence.length < 10 || sentence.length > 140 || !/^["'A-Z]/.test(sentence) || !/[.!?]$/.test(sentence)) return false;
  const lower = sentence.toLowerCase();
  const stems = [text, text + 's', text + 'es', text + 'ed', text + 'ing', text + 'd'];
  if (!stems.some(stem => lower.includes(stem))) return false;
  if (chinese.length < 4 || chinese.length > 70 || !hasChineseText(chinese)) return false;
  if (EXAMPLE_BANNED_WORDS && lower.split(/[^a-z']+/).some(token => EXAMPLE_BANNED_WORDS.has(token))) return false;
  return true;
}

function applyAiExample(word, example) {
  word.exampleEn = example.en;
  word.exampleZh = example.zh;
  word.exampleSource = 'ai';
  word.exampleZhSource = 'ai';
  word.exampleCheckedAt = Date.now();
  saveWords();
  if (state.activeDetailId === word.id) renderWordDetail();
  else render();
  showToast('已生成 AI 例句');
}

function parseAiJsonContent(content) {
  const raw = String(content || '').replace(/```[a-z]*|```/gi, '').trim();
  try {
    return JSON.parse(raw);
  } catch (error) {
    const start = raw.indexOf('{');
    const end = raw.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try { return JSON.parse(raw.slice(start, end + 1)); } catch (inner) { return null; }
    }
    return null;
  }
}

async function generateAiExample(id, options = {}) {
  const silent = Boolean(options.silent);
  const word = state.words.find(item => item.id === id);
  if (!word) return;
  if (word.exampleEn && word.exampleZh) {
    if (!silent) showToast('已有例句，AI 例句只在缺失时补充');
    return;
  }
  if (!state.ai?.key) {
    if (!silent) showToast('请先在「AI 设置」中配置 API Key');
    return;
  }
  if (!state.ai.enabled?.examples) {
    if (!silent) showToast('已关闭 AI 例句，可在「AI 设置」中开启');
    return;
  }
  const cacheKey = 'ex:v1:' + String(word.word).toLowerCase();
  const cached = readAiCache(cacheKey);
  if (cached && cached.en && cached.zh) {
    applyAiExample(word, cached);
    return;
  }
  if (!silent) showToast('正在用 AI 生成例句…');
  try {
    const minimax = aiProvider() === 'minimax';
    const response = await aiChatRequest({
      model: state.ai.textModel,
      messages: [
        { role: 'system', content: 'You write one simple English example sentence for a 9-year-old Chinese learner. Reply with JSON only, no markdown: {"en":"sentence","zh":"Chinese translation"}' },
        { role: 'user', content: 'Word or phrase: ' + word.word + '\nPOS: ' + (word.pos || '') + '\nMeaning: ' + (word.meaning || '') },
      ],
      response_format: { type: 'json_object' },
      temperature: 0.7,
      max_tokens: minimax ? 600 : 220,
    }, minimax ? 30000 : 20000);
    if (!response.ok) throw new Error('http-' + response.status);
    const data = await response.json();
    const parsed = parseAiJsonContent(data?.choices?.[0]?.message?.content) || {};
    const en = String(parsed.en || '').trim();
    const zh = String(parsed.zh || '').trim();
    if (!aiExampleValid(en, zh, word.word)) throw new Error('invalid-example');
    writeAiCache(cacheKey, { en, zh });
    applyAiExample(word, { en, zh });
    if (silent) showToast('已用 AI 补充例句');
  } catch (error) {
    console.warn('AI 例句失败', String(error?.message || error).slice(0, 80));
    word.aiExampleFailedAt = Date.now();
    if (silent) return;
    showToast('AI 例句生成失败，已改用其他来源补充');
    enqueueMeaning(word.id, { ensureExample: true });
  }
}

function shrinkForAi(dataUrl) {
  return new Promise(resolve => {
    const image = new Image();
    image.onload = () => {
      const max = 1400;
      const scale = Math.min(1, max / Math.max(image.width, image.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      const context = canvas.getContext('2d');
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL('image/jpeg', 0.85));
    };
    image.onerror = () => resolve(dataUrl);
    image.src = dataUrl;
  });
}

const AI_OCR_PROMPT = 'This is a photo of a textbook word list. Extract every English word, phrase and short sentence in natural reading order. Keep multi-word phrases intact: for example "play basketball" and "fly a kite" must each stay as ONE item, never split into separate words. Ignore Chinese text, page numbers, titles and watermark text. Output ONLY a comma-separated list, one item per comma, no explanations, no bullets, no numbering.';

async function aiOcrExtract(imageData) {
  const dataUrl = await shrinkForAi(imageData);
  const provider = aiProvider();
  if (provider === 'deepseek' || provider === 'minimax') {
    const minimax = provider === 'minimax';
    try {
      const response = await aiChatRequest({
        model: state.ai.ocrModel,
        messages: [{
          role: 'user',
          content: [
            { type: 'image_url', image_url: minimax ? { url: dataUrl, detail: 'high' } : { url: dataUrl } },
            { type: 'text', text: AI_OCR_PROMPT },
          ],
        }],
        temperature: 0,
        max_tokens: minimax ? 2000 : 1200,
      }, 30000);
      if (!response.ok) throw new Error('ocr-chat-' + response.status);
      const data = await response.json();
      const content = String(data?.choices?.[0]?.message?.content || '');
      if (content.trim()) return content;
      throw new Error('ocr-empty');
    } catch (error) {
      if (minimax) throw error;
      console.warn('DeepSeek 识图失败，尝试工具 OCR', String(error?.message || error).slice(0, 60));
      return deepseekToolsOcr(dataUrl);
    }
  }
  const response = await aiFetch(aiChatPath(provider), {
    model: state.ai.ocrModel,
    messages: [{
      role: 'user',
      content: [
        { type: 'image_url', image_url: { url: dataUrl } },
        { type: 'text', text: AI_OCR_PROMPT },
      ],
    }],
    temperature: 0,
    max_tokens: 1200,
  }, 25000);
  if (!response.ok) throw new Error('ocr-http-' + response.status);
  const data = await response.json();
  return String(data?.choices?.[0]?.message?.content || '');
}

let pronunciationBlobUrl = '';
const aiTtsMemory = new Map();
let aiTtsUnavailable = false;
let aiTtsWarned = false;

function rememberAiTts(cacheKey, blobUrl) {
  if (!cacheKey || !blobUrl) return;
  aiTtsMemory.set(cacheKey, blobUrl);
  if (aiTtsMemory.size > 120) aiTtsMemory.delete(aiTtsMemory.keys().next().value);
}

function isRememberedAiTts(blobUrl) {
  if (!blobUrl) return false;
  for (const value of aiTtsMemory.values()) if (value === blobUrl) return true;
  return false;
}

async function speakWithAi(text, sequence, lang = 'en') {
  const settings = state.ai;
  const provider = aiProvider();
  const chinese = /^zh/i.test(String(lang || ''));
  const cacheKey = provider === 'minimax'
    ? 'tts:v2:minimax|' + settings.ttsModel + '|' + minimaxVoice(lang) + '|' + (chinese ? 'zh|' : 'en|') + text.toLowerCase()
    : 'tts:v2:' + provider + '|' + settings.ttsModel + '|' + settings.voice + '|' + (chinese ? 'zh|' : '') + text.toLowerCase();
  const cacheUrl = 'https://ai-tts.wordmark.invalid/v1/' + encodeURIComponent(cacheKey);
  let cache = null;
  try { if ('caches' in window) cache = await caches.open(AI_TTS_CACHE); } catch (error) { cache = null; }
  let blobUrl = aiTtsMemory.get(cacheKey) || '';
  let directUrl = '';
  if (!blobUrl && cache) {
    try {
      const hit = await cache.match(cacheUrl);
      if (hit) {
        blobUrl = URL.createObjectURL(await hit.blob());
        rememberAiTts(cacheKey, blobUrl);
      }
    } catch (error) { blobUrl = ''; }
  }
  if (!blobUrl) {
    if (provider === 'minimax') {
      const blob = await fetchMinimaxSpeech(text, chinese ? 'zh' : 'en');
      if (!blob) return false;
      if (cache) {
        try { await cache.put(cacheUrl, new Response(blob, { headers: { 'Content-Type': blob.type || 'audio/mpeg' } })); } catch (error) {}
      }
      blobUrl = URL.createObjectURL(blob);
      rememberAiTts(cacheKey, blobUrl);
    } else if (provider === 'deepseek') {
      const voice = ['stella', 'tide'].includes(settings.voice) ? settings.voice : 'stella';
      const response = await aiFetch('/v1/tools/tts', { text: text.slice(0, 300), voice_id: voice, format: 'wav' }, 8000);
      if (!response.ok) return false;
      const blob = await response.blob();
      if (!blob.size) return false;
      if (cache) {
        try { await cache.put(cacheUrl, new Response(blob, { headers: { 'Content-Type': blob.type || 'audio/wav' } })); } catch (error) {}
      }
      blobUrl = URL.createObjectURL(blob);
      rememberAiTts(cacheKey, blobUrl);
    } else {
      const response = await aiFetch('/api/v1/services/audio/tts/SpeechSynthesizer', {
        model: settings.ttsModel,
        input: { text: text.slice(0, 300), voice: settings.voice, format: 'mp3', sample_rate: 24000 },
      }, 8000);
      if (!response.ok) return false;
      const data = await response.json();
      const audioUrl = String(data?.output?.audio?.url || '');
      if (!audioUrl) return false;
      try {
        const audioResponse = await fetch(audioUrl, { signal: AbortSignal.timeout(8000) });
        if (!audioResponse.ok) throw new Error('audio-' + audioResponse.status);
        const blob = await audioResponse.blob();
        if (cache) {
          try { await cache.put(cacheUrl, new Response(blob, { headers: { 'Content-Type': blob.type || 'audio/mpeg' } })); } catch (error) {}
        }
        blobUrl = URL.createObjectURL(blob);
        rememberAiTts(cacheKey, blobUrl);
      } catch (error) {
        directUrl = audioUrl;
      }
    }
  }
  if (sequence !== pronunciationSequence) {
    if (blobUrl && !isRememberedAiTts(blobUrl)) URL.revokeObjectURL(blobUrl);
    return true;
  }
  if (!pronunciationAudio) pronunciationAudio = new Audio();
  pronunciationAudio.preload = 'auto';
  pronunciationAudio.src = blobUrl || directUrl;
  pronunciationAudio.onerror = null;
  if (blobUrl) {
    if (pronunciationBlobUrl && !isRememberedAiTts(pronunciationBlobUrl)) URL.revokeObjectURL(pronunciationBlobUrl);
    pronunciationBlobUrl = blobUrl;
  }
  try {
    await pronunciationAudio.play();
    return true;
  } catch (error) {
    return false;
  }
}

function speakWithAiThenBrowser(text) {
  if (!aiReady('tts')) {
    stopPronunciation();
    speakWithBrowser(text);
    return;
  }
  stopPronunciation();
  const sequence = pronunciationSequence;
  speakWithAi(text, sequence, 'en')
    .then(ok => { if (!ok && sequence === pronunciationSequence) speakWithBrowser(text); })
    .catch(() => { if (sequence === pronunciationSequence) speakWithBrowser(text); });
}

function speak(word) {
  const text = String(word || '').trim();
  if (!text) return;
  speakWithYoudao(text, () => speakWithAiThenBrowser(text));
}

function speakWithYoudao(word, next) {
  const text = String(word || '').trim();
  if (!text) return;

  stopPronunciation();
  const sequence = pronunciationSequence;
  let fellBack = false;
  const fallback = () => {
    if (sequence !== pronunciationSequence || fellBack) return;
    fellBack = true;
    if (pronunciationFallbackTimer) {
      clearTimeout(pronunciationFallbackTimer);
      pronunciationFallbackTimer = null;
    }
    if (pronunciationAudio) {
      pronunciationAudio.onplaying = null;
      pronunciationAudio.onended = null;
      pronunciationAudio.onerror = null;
      pronunciationAudio.pause();
    }
    if (typeof next === 'function') next();
    else speakWithBrowser(text);
  };

  if (!('Audio' in window)) {
    fallback();
    return;
  }

  if (!pronunciationAudio) pronunciationAudio = new Audio();
  pronunciationAudio.preload = 'auto';
  pronunciationAudio.src = `https://dict.youdao.com/dictvoice?audio=${encodeURIComponent(text)}&type=2`;
  pronunciationAudio.onplaying = () => {
    if (sequence !== pronunciationSequence) return;
    if (pronunciationFallbackTimer) {
      clearTimeout(pronunciationFallbackTimer);
      pronunciationFallbackTimer = null;
    }
  };
  pronunciationAudio.onended = () => {
    if (sequence === pronunciationSequence) pronunciationFallbackTimer = null;
  };
  pronunciationAudio.onerror = fallback;
  pronunciationFallbackTimer = setTimeout(fallback, 4000);

  const playPromise = pronunciationAudio.play();
  if (playPromise && typeof playPromise.catch === 'function') playPromise.catch(fallback);
}

async function startCamera() {
  if (!navigator.mediaDevices?.getUserMedia) {
    showToast('当前环境不支持相机，请使用相册上传');
    return;
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
    state.cameraStream = stream;
    state.imageData = null;
    state.ocrWords = [];
    state.selectedWords.clear();
    state.ocrStatus = '';
    render();
  } catch (error) {
    showToast('无法开启相机，请检查权限或改用相册上传');
  }
}

function stopCamera() {
  if (state.cameraStream) {
    state.cameraStream.getTracks().forEach(track => track.stop());
    state.cameraStream = null;
  }
}

function capturePhoto() {
  const video = document.getElementById('cameraVideo');
  if (!video || !video.videoWidth) {
    showToast('相机还没有准备好，请稍候');
    return;
  }
  const canvas = document.createElement('canvas');
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  canvas.getContext('2d').drawImage(video, 0, 0);
  state.imageData = canvas.toDataURL('image/jpeg', 0.9);
  stopCamera();
  render();
  runOCR(state.imageData);
}

function readImage(file) {
  if (!file || !file.type.startsWith('image/')) {
    showToast('请选择图片文件');
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    stopCamera();
    state.imageData = reader.result;
    state.ocrWords = [];
    state.selectedWords.clear();
    render();
    runOCR(reader.result);
  };
  reader.readAsDataURL(file);
}

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    script.onload = resolve;
    script.onerror = reject;
    document.head.appendChild(script);
  });
}

function voiceLanguage() {
  return state.voiceLang === 'zh' ? 'zh-CN' : 'en-US';
}

function splitSpeechEntries(text) {
  let value = String(text || '')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .trim();
  if (!value) return [];
  const protectedParts = [];
  const protect = match => {
    protectedParts.push(match);
    return `\u0000${protectedParts.length - 1}\u0000`;
  };
  value = value
    .replace(/\b(?:[A-Za-z]\.){2,}/g, protect)
    .replace(/\b(?:Mr|Mrs|Ms|Dr|Prof|St|vs|etc|e\.g|i\.e)\./gi, protect)
    .replace(/\d+\.\d+/g, protect);
  return value
    .split(/(?<=[.!?])\s+|\s*[,，;；、]\s*|\s*\n+\s*/g)
    .map(part => part.replace(/\u0000(\d+)\u0000/g, (_, index) => protectedParts[Number(index)] || ''))
    .map(part => part.replace(/^"+|"+$/g, '').trim())
    .filter(Boolean);
}

function normalizeSpeechEntry(raw) {
  let value = String(raw || '').replace(/\s+/g, ' ').trim();
  if (!value) return '';
  const keepTrailingDot = /\b(?:[A-Za-z]\.){2,}$/.test(value) || /\b(?:Mr|Mrs|Ms|Dr|Prof|St|vs|etc|e\.g|i\.e)\.$/i.test(value);
  if (!keepTrailingDot) value = value.replace(/[.!?]+$/, '').trim();
  if (!value || value.length > 80) return '';
  if (!/[A-Za-z]/.test(value)) return '';
  if (!/^[A-Za-z0-9][A-Za-z0-9' .!?,-]*$/.test(value)) return '';
  return value;
}

const VOICE_SPLIT_PROMPT = 'You split a spoken English transcript into separate study entries. Marker: voice-split. Keep the original words exactly; never rewrite, correct, translate, add or remove words. Split by semantic boundaries. Classify every entry as "sentence" (a complete clause with subject and verb), "phrase" or "word"; imperative expressions such as don\'t be afraid or let\'s go are phrases. Do not split inside contractions such as don\'t or let\'s, abbreviations such as U.S., or decimals such as 3.14. Capitalization: sentences start with a capital letter; words and phrases start lowercase; always capitalize I and proper nouns. Reply with JSON only, no markdown: {"entries":[{"text":"...","kind":"sentence"}]}';

async function aiSplitVoiceText(text) {
  if (!state.ai?.key || state.ai.voiceSplit === false) return null;
  try {
    const minimax = aiProvider() === 'minimax';
    const response = await aiChatRequest({
      model: state.ai.textModel,
      messages: [
        { role: 'system', content: VOICE_SPLIT_PROMPT },
        { role: 'user', content: String(text || '') },
      ],
      response_format: { type: 'json_object' },
      temperature: 0,
      max_tokens: minimax ? 800 : 400,
    }, minimax ? 15000 : 10000);
    if (!response.ok) throw new Error('http-' + response.status);
    const data = await response.json();
    const parsed = parseAiJsonContent(data?.choices?.[0]?.message?.content);
    const list = Array.isArray(parsed?.entries) ? parsed.entries : null;
    if (!list || !list.length) return null;
    const items = [];
    for (const item of list) {
      let rawText = '';
      let kind = '';
      if (typeof item === 'string') {
        rawText = item;
      } else if (item && typeof item.text === 'string') {
        rawText = item.text;
        if (['sentence', 'phrase', 'word'].includes(item.kind)) kind = item.kind;
      }
      const entry = normalizeSpeechEntry(rawText);
      if (entry) items.push({ entry, kind });
    }
    if (!items.length) return null;
    const entries = items.map(({ entry, kind }) => {
      let value = entry;
      const first = /[A-Za-z]/.exec(value);
      if (first) {
        const index = first.index;
        const letter = kind === 'sentence'
          ? value[index].toUpperCase()
          : (kind === 'word' || kind === 'phrase' ? value[index].toLowerCase() : value[index]);
        value = value.slice(0, index) + letter + value.slice(index + 1);
      }
      return value.replace(/(^|\s)i(?=\s|$)/g, '$1I');
    });
    const squash = value => String(value || '').toLowerCase().replace(/[‘’]/g, "'").replace(/[^a-z0-9']/g, '');
    if (squash(entries.join('')) !== squash(text)) return null;
    return entries;
  } catch (error) {
    console.warn('AI 语音拆分失败', String(error?.message || error).slice(0, 60));
    return null;
  }
}

let voiceFinishSeq = 0;
let cnVoiceSeq = 0;

const CN_RELATION_AI_PROMPT = '你是小学语文老师，帮四年级学生整理词语的近义词和反义词。用户会通过语音说出一串中文词语，也可能夹带“查一下、近义词、反义词”等指令词；请提取其中真正需要查询的词语，忽略指令词和语气词。为每个词语给出 1-4 个四年级学生能理解的常用近义词，以及 0-4 个常用反义词；没有常见反义词就返回空数组。近义词和反义词都不能包含主词本身，不能重复。category 必须是 emotion、quality、action、scene、idiom、other 之一。只输出 JSON，不要 markdown：{"entries":[{"word":"高兴","category":"emotion","synonyms":["快乐","开心"],"antonyms":["难过","伤心"]}]}';

function cleanCnRelationWords(value, exclude = '') {
  const list = Array.isArray(value) ? value : [];
  const seen = new Set([exclude]);
  const out = [];
  for (const raw of list) {
    const word = String(raw || '').replace(/[\s\u3000]+/g, '').replace(/^["'“”‘’]+|["'“”‘’]+$/g, '').trim();
    if (!/^[\u4e00-\u9fff]{1,8}$/.test(word) || seen.has(word)) continue;
    seen.add(word);
    out.push(word);
    if (out.length >= 6) break;
  }
  return out;
}

function normalizeCnRelationAiEntry(item) {
  if (!item || typeof item !== 'object') return null;
  const word = String(item.word || '').replace(/[\s\u3000]+/g, '').replace(/^["'“”‘’]+|["'“”‘’]+$/g, '').trim();
  if (!/^[\u4e00-\u9fff]{1,8}$/.test(word)) return null;
  const synonyms = cleanCnRelationWords(item.synonyms, word);
  const antonyms = cleanCnRelationWords(item.antonyms, word).filter(term => !synonyms.includes(term));
  if (!synonyms.length && !antonyms.length) return null;
  const category = Object.prototype.hasOwnProperty.call(CN_RELATION_CATEGORIES, item.category) ? item.category : 'other';
  return { word, category, synonyms, antonyms };
}

async function aiCnRelationEntries(text) {
  const minimax = aiProvider() === 'minimax';
  const response = await aiChatRequest({
    model: state.ai.textModel,
    messages: [
      { role: 'system', content: CN_RELATION_AI_PROMPT },
      { role: 'user', content: '语音转写：' + String(text || '').slice(0, 300) },
    ],
    response_format: { type: 'json_object' },
    temperature: 0,
    max_tokens: minimax ? 2000 : 1200,
  }, minimax ? 30000 : 20000);
  if (!response.ok) throw new Error('http-' + response.status);
  const data = await response.json();
  const parsed = parseAiJsonContent(data?.choices?.[0]?.message?.content);
  const list = Array.isArray(parsed?.entries) ? parsed.entries : [];
  const seen = new Set();
  const entries = [];
  for (const item of list) {
    const entry = normalizeCnRelationAiEntry(item);
    if (!entry || seen.has(entry.word)) continue;
    seen.add(entry.word);
    entries.push(entry);
    if (entries.length >= 8) break;
  }
  return entries;
}

async function finishCnRelationVoiceText(input) {
  const sources = Array.isArray(input) ? input : [input];
  const transcript = sources.map(item => String(item || '').trim()).filter(Boolean).join(' ').replace(/\s+/g, ' ');
  const seq = ++cnVoiceSeq;
  stopVoiceTimer();
  stopVoiceSilenceTimer();
  state.voiceRecording = false;
  state.voiceFinals = [];
  if (!transcript || !/[\u4e00-\u9fff]/.test(transcript)) {
    state.cnVoiceBusy = false;
    state.voiceStatus = '没有识别到中文词语，请再说一次（如：高兴、骄傲）';
    renderVoiceModal();
    return;
  }
  if (!state.ai?.key) {
    state.cnVoiceBusy = false;
    state.voiceStatus = '请先在「AI 设置」中配置 API Key';
    renderVoiceModal();
    return;
  }
  state.cnVoiceDraft = null;
  state.cnVoiceBusy = true;
  state.voiceStatus = '正在用 AI 获取近义词和反义词…';
  renderVoiceModal();
  try {
    const entries = await aiCnRelationEntries(transcript);
    if (seq !== cnVoiceSeq) return;
    if (!entries.length) {
      state.cnVoiceBusy = false;
      state.voiceStatus = 'AI 没有识别出可查询的词语，请再说一次（如：高兴、骄傲）';
      renderVoiceModal();
      return;
    }
    state.cnVoiceDraft = { transcript, entries };
    state.cnVoiceBusy = false;
    state.voiceStatus = '';
    renderVoiceModal();
  } catch (error) {
    if (seq !== cnVoiceSeq) return;
    console.warn('AI 获取近反义词失败', String(error?.message || error).slice(0, 80));
    state.cnVoiceBusy = false;
    state.voiceStatus = 'AI 获取近反义词失败，请检查网络或 Key 后重试';
    renderVoiceModal();
    showToast('AI 获取近反义词失败');
  }
}

function cnVoiceDrop(index) {
  if (!state.cnVoiceDraft) return;
  state.cnVoiceDraft.entries.splice(index, 1);
  if (!state.cnVoiceDraft.entries.length) {
    state.cnVoiceDraft = null;
    state.voiceStatus = '已移除全部词语，请重新说一次';
  }
  renderVoiceModal();
}

function cnVoiceRetry() {
  cnVoiceSeq += 1;
  state.cnVoiceDraft = null;
  state.cnVoiceBusy = false;
  state.voiceStatus = '';
  renderVoiceModal();
  toggleVoiceInput();
}

function importCnVoiceRelations() {
  const draft = state.cnVoiceDraft;
  if (!draft || !draft.entries.length) return;
  const progress = chineseProgress();
  const custom = progress.custom.relations;
  const builtinWords = new Set((window.WORDMARK_CN_RELATIONS?.entries || []).map(entry => entry.word));
  let added = 0;
  let updated = 0;
  let skipped = 0;
  let nextId = Date.now();
  const allocateId = () => {
    while (custom.some(item => item.id === nextId)) nextId += 1;
    return nextId++;
  };
  const now = Date.now();
  draft.entries.forEach(entry => {
    const word = String(entry.word || '').trim();
    if (!word) return;
    if (builtinWords.has(word)) { skipped += 1; return; }
    const synonyms = cleanCnRelationWords(entry.synonyms, word);
    const antonyms = cleanCnRelationWords(entry.antonyms, word).filter(term => !synonyms.includes(term));
    if (!synonyms.length && !antonyms.length) return;
    const record = {
      word,
      category: Object.prototype.hasOwnProperty.call(CN_RELATION_CATEGORIES, entry.category) ? entry.category : 'other',
      synonyms,
      antonyms,
      source: 'voice',
      importedAt: now,
    };
    const existing = custom.find(item => item.word === word);
    if (existing) {
      Object.assign(existing, record);
      updated += 1;
    } else {
      custom.push({ id: allocateId(), ...record });
      added += 1;
    }
  });
  if (!added && !updated) {
    closeVoiceModal();
    showToast(skipped ? '这些词语已在近反义词库中' : '没有可导入的近反义词');
    render();
    return;
  }
  saveChineseProgress();
  state.cnVoiceDraft = null;
  state.cnVoiceBusy = false;
  closeVoiceModal();
  state.cnRelationFilter = 'all';
  state.cnRelationQuery = '';
  render();
  const parts = [];
  if (added) parts.push(`导入 ${added} 组`);
  if (updated) parts.push(`更新 ${updated} 组`);
  if (skipped) parts.push(`跳过 ${skipped} 组已存在`);
  showToast(`近反义词已保存：${parts.join('，')}`);
}

async function finishVoiceText(input) {
  if (state.voicePurpose === 'cn-relations') return finishCnRelationVoiceText(input);
  const sources = Array.isArray(input) ? input : [input];
  const texts = sources.map(item => String(item || '').trim()).filter(Boolean);
  const shouldSplit = state.ai?.voiceSplit !== false;
  const seq = ++voiceFinishSeq;
  let aiEntries = null;
  if (shouldSplit && texts.length) {
    if (state.ai?.key) {
      state.voiceStatus = '正在按语义拆分…';
      render();
    }
    aiEntries = await aiSplitVoiceText(texts.join('. '));
    if (seq !== voiceFinishSeq) return;
  }
  const rawEntries = [];
  if (aiEntries && aiEntries.length) rawEntries.push(...aiEntries);
  else if (shouldSplit) texts.forEach(text => rawEntries.push(...splitSpeechEntries(text)));
  else rawEntries.push(...texts);
  const seen = new Set();
  const words = [];
  for (const raw of rawEntries) {
    const entry = normalizeSpeechEntry(raw);
    if (!entry) continue;
    const key = entry.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    words.push(entry);
  }
  if (!words.length) {
    state.voiceStatus = '没有识别到英文内容，请靠近麦克风再说一次';
    state.voiceRecording = false;
    render();
    return;
  }
  stopVoiceTimer();
  stopVoiceSilenceTimer();
  state.ocrWords = words;
  state.ocrSource = 'voice';
  state.ocrStatus = `语音识别到 ${words.length} 条内容，可在下方修改后导入。`;
  state.voiceStatus = '';
  state.voiceRecording = false;
  if (!document.getElementById('voiceModal').hidden) closeVoiceModal();
  render();
  showToast(`语音识别到 ${words.length} 条内容，请在校对区确认`);
}

function stopVoiceSilenceTimer() {
  if (state.voiceSilenceId) clearTimeout(state.voiceSilenceId);
  state.voiceSilenceId = null;
  if (state.voiceMaxId) clearTimeout(state.voiceMaxId);
  state.voiceMaxId = null;
}

function stopVoiceInput() {
  if (state.voiceRecorder && state.voiceRecorder.state !== 'inactive') {
    try { state.voiceRecorder.stop(); } catch (error) {}
  }
  if (state.voiceRecognizer) {
    try { state.voiceRecognizer.stop(); } catch (error) {}
    state.voiceRecognizer = null;
  }
  stopVoiceSilenceTimer();
  state.voiceRecording = false;
  stopVoiceTimer();
  render();
}

async function blobToWav16k(blob) {
  const arrayBuffer = await blob.arrayBuffer();
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  const ctx = new AudioCtx();
  const decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));
  ctx.close().catch(() => {});
  const rate = 16000;
  const offline = new OfflineAudioContext(1, Math.max(1, Math.ceil(decoded.duration * rate)), rate);
  const source = offline.createBufferSource();
  source.buffer = decoded;
  source.connect(offline.destination);
  source.start();
  const rendered = await offline.startRendering();
  const samples = rendered.getChannelData(0);
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);
  const writeText = (offset, text) => { for (let i = 0; i < text.length; i += 1) view.setUint8(offset + i, text.charCodeAt(i)); };
  writeText(0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  writeText(8, 'WAVE');
  writeText(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeText(36, 'data');
  view.setUint32(40, samples.length * 2, true);
  let offset = 44;
  for (let i = 0; i < samples.length; i += 1, offset += 2) {
    const sample = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
  }
  return new Blob([buffer], { type: 'audio/wav' });
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('read-failed'));
    reader.readAsDataURL(blob);
  });
}

async function processVoiceBlob(blob) {
  if (!aiReady('asr')) {
    startSystemRecognition(true);
    return;
  }
  state.voiceStatus = '正在用 AI 转写…';
  render();
  try {
    const wav = await blobToWav16k(blob);
    let text = '';
    const provider = aiProvider();
    if (provider === 'deepseek' || provider === 'minimax') {
      const form = new FormData();
      if (provider === 'minimax') form.append('model', state.ai.asrModel || aiProviderDefaults('minimax').asrModel);
      form.append('file', wav, 'speech.wav');
      const response = await fetch(aiEndpoint(provider === 'deepseek' ? '/v1/tools/asr' : '/v1/speech_to_text'), {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + state.ai.key },
        body: form,
        signal: AbortSignal.timeout(30000),
      });
      if (!response.ok) throw new Error('asr-http-' + response.status);
      const data = await response.json();
      text = String(data?.text || '');
    } else {
      const dataUrl = await blobToDataUrl(wav);
      const response = await aiFetch('/api/v1/services/aigc/multimodal-generation/generation', {
        model: state.ai.asrModel,
        input: { messages: [{ role: 'user', content: [{ type: 'input_audio', input_audio: { data: dataUrl } }] }] },
        parameters: { format: 'wav', sample_rate: 16000 },
      }, 20000);
      if (!response.ok) throw new Error('asr-http-' + response.status);
      const data = await response.json();
      text = String(data?.sentence?.text || data?.output?.sentence?.text || '');
    }
    if (!text.trim()) throw new Error('asr-empty');
    finishVoiceText(text);
  } catch (error) {
    console.warn('AI 语音识别失败', String(error?.message || error).slice(0, 80));
    state.voiceEngine = 'system';
    showToast('AI 语音识别不可用（或跨域受限），已切换系统识别，请再说一次');
    startSystemRecognition(true);
  }
}

function startSystemRecognition(auto) {
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Recognition) {
    state.voiceRecording = false;
    state.voiceStatus = '当前浏览器不支持语音识别：请使用 Chrome 手机版，或在「AI 设置」配置可跨域的识别接口。';
    render();
    return;
  }
  try {
    const recognizer = new Recognition();
    recognizer.lang = voiceLanguage();
    recognizer.interimResults = true;
    recognizer.continuous = true;
    recognizer.maxAlternatives = 1;
    const armSilence = () => {
      if (state.voiceSilenceId) clearTimeout(state.voiceSilenceId);
      state.voiceSilenceId = setTimeout(() => {
        state.voiceSilenceId = null;
        const active = state.voiceRecognizer;
        if (active) { try { active.stop(); } catch (error) {} }
      }, 4000);
    };
    recognizer.onresult = event => {
      let interim = '';
      for (let index = event.resultIndex || 0; index < event.results.length; index += 1) {
        const result = event.results[index];
        const transcript = result?.[0]?.transcript || '';
        if (result?.isFinal) {
          if (transcript.trim()) state.voiceFinals.push(transcript.trim());
        } else {
          interim += transcript;
        }
      }
      if (state.voiceFinals.length) state.voiceStatus = `已识别 ${state.voiceFinals.length} 段，停顿 4 秒自动结束，或再点一次结束…`;
      else if (interim) state.voiceStatus = `正在识别：${interim.slice(0, 30)}`;
      armSilence();
      render();
    };
    recognizer.onerror = event => {
      stopVoiceSilenceTimer();
      state.voiceRecording = false;
      stopVoiceTimer();
      state.voiceStatus = '语音识别失败：' + (event.error || 'unknown');
      render();
    };
    recognizer.onend = () => {
      state.voiceRecognizer = null;
      stopVoiceSilenceTimer();
      if (state.voiceFinals.length) {
        const finals = state.voiceFinals.slice();
        state.voiceFinals = [];
        finishVoiceText(finals);
        return;
      }
      if (state.voiceRecording && !state.voiceStatus) state.voiceStatus = '没有识别到内容，请再说一次';
      state.voiceRecording = false;
      render();
    };
    state.voiceRecognizer = recognizer;
    state.voiceFinals = [];
    state.voiceRecording = true;
    state.voiceStatus = auto ? '没有听到内容或 AI 不可用，系统识别已启动，请再说一次…' : '正在聆听，停顿 4 秒自动结束，或再点一次结束…';
    state.voiceMaxId = setTimeout(() => {
      const active = state.voiceRecognizer;
      if (active) { try { active.stop(); } catch (error) {} }
    }, 60000);
    startVoiceTimer();
    render();
    recognizer.start();
  } catch (error) {
    state.voiceRecording = false;
    state.voiceStatus = '语音识别启动失败：' + String(error?.message || '').slice(0, 40);
    render();
  }
}

async function startMediaRecording() {
  if (!navigator.mediaDevices?.getUserMedia || !('MediaRecorder' in window)) {
    startSystemRecognition(false);
    return;
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].find(type => MediaRecorder.isTypeSupported(type)) || '';
    const recorder = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
    const chunks = [];
    recorder.ondataavailable = event => { if (event.data && event.data.size) chunks.push(event.data); };
    recorder.onstop = () => {
      stream.getTracks().forEach(track => track.stop());
      state.voiceRecording = false;
      if (!chunks.length) {
        state.voiceStatus = '没有录到音频，请重试';
        render();
        return;
      }
      state.voiceChunks = chunks;
      processVoiceBlob(new Blob(chunks, { type: recorder.mimeType || 'audio/webm' }));
    };
    state.voiceRecorder = recorder;
    state.voiceRecording = true;
    state.voiceStatus = '正在录音，再点一次结束并识别';
    startVoiceTimer();
    render();
    recorder.start();
    setTimeout(() => {
      if (state.voiceRecorder === recorder && recorder.state === 'recording') {
        try { recorder.stop(); } catch (error) {}
      }
    }, 30000);
  } catch (error) {
    state.voiceRecording = false;
    state.voiceStatus = '无法使用麦克风：' + String(error?.message || '').slice(0, 40);
    render();
  }
}

function voiceTimerText() {
  const seconds = state.voiceRecording && state.voiceStartedAt ? Math.max(0, Math.floor((Date.now() - state.voiceStartedAt) / 1000)) : 0;
  return String(Math.floor(seconds / 60)).padStart(2, '0') + ':' + String(seconds % 60).padStart(2, '0');
}

function updateVoiceTimer() {
  const timer = document.getElementById('voiceTimer');
  if (timer) timer.textContent = voiceTimerText();
}

function startVoiceTimer() {
  stopVoiceTimer();
  state.voiceStartedAt = Date.now();
  state.voiceTimerId = setInterval(updateVoiceTimer, 500);
  updateVoiceTimer();
}

function stopVoiceTimer() {
  if (state.voiceTimerId) clearInterval(state.voiceTimerId);
  state.voiceTimerId = null;
  state.voiceStartedAt = 0;
}

function renderCnRelationVoiceModal(body) {
  if (state.cnVoiceDraft?.entries.length) {
    const draft = state.cnVoiceDraft;
    const row = (words, type, label) => {
      const name = type === 'syn' ? '近义' : '反义';
      if (!words.length) {
        return `<div class="cn-relation-row is-empty"><span class="cn-relation-tag is-${type}">${label}</span><span class="cn-relation-none">暂无常见${name}词</span></div>`;
      }
      const chips = words.map(word => `<span class="cn-relation-chip is-static">${escapeHtml(word)}</span>`).join('');
      return `<div class="cn-relation-row"><span class="cn-relation-tag is-${type}">${label}</span><div class="cn-relation-words">${chips}</div></div>`;
    };
    const cards = draft.entries.map((entry, index) => {
      const category = CN_RELATION_CATEGORIES[entry.category] || '其他';
      return `<article class="cn-relation-card cn-voice-preview-card" data-voice-index="${index}">
        <div class="cn-relation-head">
          <div class="cn-relation-title">
            <p class="eyebrow">AI 获取 · ${escapeHtml(category)}</p>
            <span class="cn-relation-word is-static"><span>${escapeHtml(entry.word)}</span></span>
          </div>
          <button class="cn-relation-remove" type="button" data-action="cn-relation-voice-drop" data-index="${index}" aria-label="移除 ${escapeHtml(entry.word)}"><svg><use href="#i-trash"/></svg></button>
        </div>
        <div class="cn-relation-rows">${row(entry.synonyms, 'syn', '近')}${row(entry.antonyms, 'ant', '反')}</div>
      </article>`;
    }).join('');
    body.innerHTML = `<div class="voice-result">
      <p class="voice-result-summary">识别到“${escapeHtml(draft.transcript)}”，AI 获取到 ${draft.entries.length} 组近反义词</p>
      <p class="voice-result-hint">导入时会自动跳过近反义词库里已有的词语</p>
      <div class="cn-relation-list voice-result-list">${cards}</div>
      <div class="voice-result-actions">
        <button class="ghost-button" type="button" data-action="cn-relation-voice-retry">重新说</button>
        <button class="primary-button" type="button" data-action="cn-relation-voice-import">导入 ${draft.entries.length} 组</button>
      </div>
    </div>`;
    return;
  }
  const noKey = !state.ai?.key;
  const recording = state.voiceRecording;
  const busy = state.cnVoiceBusy;
  const status = state.voiceStatus || (noKey ? '需要先在「AI 设置」中配置 API Key' : busy ? '正在用 AI 获取近义词和反义词…' : recording ? '正在聆听，停顿 4 秒自动结束，再点一次也可结束…' : '点击麦克风说出要查询的词语');
  const note = noKey
    ? '配置 Key 后，说出的词语会由 AI 自动获取近义词和反义词'
    : busy ? '请稍等，AI 正在生成近反义词' : '例如说“高兴、骄傲、崎岖”，AI 会自动获取近义词和反义词，导入前可预览确认';
  body.innerHTML = `<div class="voice-stage">
    <span class="voice-lang-fixed">中文（普通话）</span>
    <button class="voice-mic${recording ? ' is-recording' : ''}" type="button" data-action="voice-toggle" aria-label="${recording ? '结束录音并识别' : '开始语音识别'}" aria-pressed="${recording}" ${noKey || busy ? 'disabled' : ''}>
      <span class="voice-pulse"></span><span class="voice-pulse is-late"></span>
      <svg><use href="#i-mic"/></svg>
    </button>
    <p class="voice-timer" id="voiceTimer">${voiceTimerText()}</p>
    <p class="voice-status" id="voiceStatus">${escapeHtml(status)}</p>
    <p class="voice-note">${note}</p>
    ${noKey ? '<button class="primary-button" type="button" data-action="cn-relation-voice-settings">去 AI 设置</button>' : ''}
  </div>`;
}

function renderVoiceModal() {
  const body = document.getElementById('voiceBody');
  if (!body) return;
  if (state.voicePurpose === 'cn-relations') {
    renderCnRelationVoiceModal(body);
    return;
  }
  const recording = state.voiceRecording;
  const status = state.voiceStatus || (recording ? '正在聆听，再点一次结束…' : '点击麦克风开始说话，再点一次结束');
  body.innerHTML = `<div class="voice-stage">
    <label class="voice-lang">识别语言<select id="voiceLang"><option value="en" ${state.voiceLang === 'en' ? 'selected' : ''}>英文</option><option value="zh" ${state.voiceLang === 'zh' ? 'selected' : ''}>中文</option></select></label>
    <label class="voice-split"><input type="checkbox" id="voiceSplitToggle" ${state.ai?.voiceSplit !== false ? 'checked' : ''}><span>自动按语义拆分（失败回退标点）</span></label>
    <button class="voice-mic${recording ? ' is-recording' : ''}" type="button" data-action="voice-toggle" aria-label="${recording ? '结束录音并识别' : '开始语音识别'}" aria-pressed="${recording}">
      <span class="voice-pulse"></span><span class="voice-pulse is-late"></span>
      <svg><use href="#i-mic"/></svg>
    </button>
    <p class="voice-timer" id="voiceTimer">${voiceTimerText()}</p>
    <p class="voice-status" id="voiceStatus">${escapeHtml(status)}</p>
    <p class="voice-note">有 Key 时优先 AI 听写并按语义拆分，失败自动回退</p>
  </div>`;
}

function setVoiceModalHeader(eyebrow, title) {
  const modal = document.getElementById('voiceModal');
  const eyebrowNode = modal?.querySelector('.modal-head .eyebrow');
  const titleNode = document.getElementById('voiceTitle');
  if (eyebrowNode) eyebrowNode.textContent = eyebrow;
  if (titleNode) titleNode.textContent = title;
}

function openVoiceModal() {
  cnVoiceSeq += 1;
  state.voicePurpose = 'en';
  state.voiceLang = 'en';
  state.voiceStatus = '';
  state.voiceEngine = 'auto';
  state.voiceFinals = [];
  state.cnVoiceDraft = null;
  state.cnVoiceBusy = false;
  setVoiceModalHeader('VOICE IMPORT', '语音导入');
  renderVoiceModal();
  document.getElementById('voiceModal').hidden = false;
  document.body.style.overflow = 'hidden';
}

function openRelationVoiceModal() {
  cnVoiceSeq += 1;
  state.voicePurpose = 'cn-relations';
  state.voiceLang = 'zh';
  state.voiceEngine = 'auto';
  state.voiceFinals = [];
  state.cnVoiceDraft = null;
  state.cnVoiceBusy = false;
  state.voiceStatus = state.ai?.key ? '' : '需要先在「AI 设置」中配置 API Key';
  setVoiceModalHeader('VOICE IMPORT · 语文', '语音导入近反义词');
  renderVoiceModal();
  document.getElementById('voiceModal').hidden = false;
  document.body.style.overflow = 'hidden';
}

function closeVoiceModal() {
  cnVoiceSeq += 1;
  state.voiceFinals = [];
  state.cnVoiceDraft = null;
  state.cnVoiceBusy = false;
  state.voiceStatus = '';
  state.voicePurpose = 'en';
  state.voiceLang = 'en';
  setVoiceModalHeader('VOICE IMPORT', '语音导入');
  if (state.voiceRecording) stopVoiceInput();
  stopVoiceTimer();
  document.getElementById('voiceModal').hidden = true;
  document.body.style.overflow = '';
}

function toggleVoiceInput() {
  if (state.voicePurpose === 'cn-relations') {
    if (state.voiceRecording) {
      stopVoiceInput();
      return;
    }
    if (state.cnVoiceBusy) return;
    if (!state.ai?.key) {
      state.voiceStatus = '需要先在「AI 设置」中配置 API Key';
      showToast('请先在「AI 设置」中配置 API Key');
      renderVoiceModal();
      return;
    }
    state.cnVoiceDraft = null;
    state.voiceStatus = '';
  }
  if (state.voiceRecording) {
    stopVoiceInput();
    return;
  }
  if (state.voiceEngine === 'system') {
    startSystemRecognition(false);
    return;
  }
  if (aiReady('asr')) startMediaRecording();
  else startSystemRecognition(false);
}

async function runOCR(image) {
  state.ocrBusy = true;
  state.ocrWords = [];
  state.ocrSource = '';
  state.selectedWords.clear();
  state.ocrStatus = '正在识别文字…';
  render();
  if (aiReady('ocr')) {
    state.ocrStatus = '正在用 AI 识别文字，请保持页面打开…';
    render();
    try {
      const text = await aiOcrExtract(image);
      const parsed = parsePasteWords(text, { filterExisting: false });
      if (parsed.words.length) {
        state.ocrWords = parsed.words;
        state.ocrSource = 'ai';
        state.ocrBusy = false;
        state.ocrStatus = `AI 识别到 ${parsed.words.length} 个词，可在下方修改后导入。`;
        render();
        return;
      }
    } catch (error) {
      console.warn('AI 识图失败', String(error?.message || error).slice(0, 80));
    }
    state.ocrStatus = 'AI 识别失败，改用本地引擎…';
    render();
  }
  await runLocalOcr(image);
}

async function runLocalOcr(image) {
  state.ocrBusy = true;
  state.ocrStatus = '正在加载识别引擎…';
  state.ocrWords = [];
  state.selectedWords.clear();
  render();
  try {
    if (!window.Tesseract) await loadScript('https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js');
    state.ocrStatus = '正在识别文字，请保持页面打开…';
    render();
    const worker = await Tesseract.createWorker('eng', 1, {
      logger: message => {
        if (message.status === 'recognizing text') {
          state.ocrStatus = `正在识别文字 ${Math.round(message.progress * 100)}%`;
          const status = document.querySelector('.scan-status span:last-child');
          if (status) status.textContent = state.ocrStatus;
        }
      },
    });
    const result = await worker.recognize(image);
    await worker.terminate();
    const extracted = extractWords(result.data.text || '');
    state.ocrWords = extracted;
    state.ocrSource = 'local';
    state.ocrBusy = false;
    state.ocrStatus = extracted.length ? `识别到 ${extracted.length} 个英文单词，点击选择要加入的词。` : '没有识别到英文单词，请换一张更清晰的图片。';
    render();
  } catch (error) {
    console.error(error);
    state.ocrBusy = false;
    state.ocrStatus = '识别失败。首次使用需要联网加载引擎，请检查网络后重试。';
    render();
  }
}

function extractWords(text) {
  const matches = text.match(/[A-Za-z]+(?:['’-][A-Za-z]+)*/g) || [];
  const unique = new Set();
  matches.forEach(raw => {
    const word = raw.toLowerCase().replace(/^['’-]+|['’-]+$/g, '');
    if (word.length >= 3 && word.length <= 24 && !STOP_WORDS.has(word) && /^[a-z]/.test(word)) unique.add(word);
  });
  return Array.from(unique);
}

function sampleImage() {
  stopCamera();
  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = 900;
  const context = canvas.getContext('2d');
  context.fillStyle = '#fbf8f1';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = '#17324d';
  context.font = 'bold 58px Georgia';
  context.fillText('Small Steps, Lasting Habits', 90, 130);
  context.fillStyle = '#41566b';
  context.font = '32px Georgia';
  const lines = [
    'Curiosity helps us discover new possibilities.',
    'Resilient people learn from every obstacle.',
    'Nurture a deliberate practice each day.',
    'Small efforts can produce vivid results.',
    'Stay focused, embrace challenges, and thrive.',
  ];
  lines.forEach((line, index) => context.fillText(line, 90, 250 + index * 92));
  state.imageData = canvas.toDataURL('image/jpeg', 0.92);
  state.ocrWords = [];
  state.selectedWords.clear();
  render();
  runOCR(state.imageData);
}

function addSelectedWords() {
  const selected = Array.from(state.selectedWords);
  if (!selected.length) return;
  const now = Date.now();
  const added = selected.map(word => ({ id: uid(), word, phonetic: '', pos: '', meaning: '', exampleEn: '', exampleZh: '', learnedAt: now, status: 'learning', reviewStep: 0, nextReview: now + INTERVALS[0], source: 'scan', notes: '', history: [] }));
  state.words.push(...added);
  saveWords();
  state.imageData = null;
  state.ocrWords = [];
  state.selectedWords.clear();
  state.ocrStatus = '';
  state.route = 'library';
  state.libraryFilter = 'all';
  state.search = '';
  queueMeaningMaintenance(added);
  render();
  showToast(`已添加 ${added.length} 个单词，释义已补充或正在获取`);
}

const PASTE_IMPORT_LIMIT = 100;

function parsePasteWords(text, options = {}) {
  const existing = new Set(state.words.map(word => word.word.toLowerCase()));
  const seen = new Set();
  const words = [];
  let skipped = 0;
  String(text || '').split(/[,，]/).forEach(token => {
    const raw = token
      .trim()
      .replace(/[’‘]/g, "'")
      .replace(/[“”]/g, '"')
      .replace(/^["']+|["']+$/g, '')
      .replace(/\s+/g, ' ');
    if (!raw) return;
    const key = raw.toLowerCase();
    if (raw.length > 60 || !/[a-z]/i.test(raw) || !/^[a-z][a-z' .!?-]*$/i.test(raw)) {
      skipped += 1;
      return;
    }
    if (seen.has(key) || (options.filterExisting !== false && existing.has(key))) {
      skipped += 1;
      return;
    }
    seen.add(key);
    words.push(raw);
  });
  return { words, skipped };
}

function openPasteModal() {
  document.getElementById('pasteInput').value = '';
  updatePastePreview();
  document.getElementById('pasteModal').hidden = false;
  document.body.style.overflow = 'hidden';
  setTimeout(() => document.getElementById('pasteInput').focus(), 80);
}

function closePasteModal() {
  document.getElementById('pasteModal').hidden = true;
  document.body.style.overflow = '';
}

function updatePastePreview() {
  const input = document.getElementById('pasteInput');
  const confirm = document.getElementById('pasteConfirm');
  const preview = document.getElementById('pastePreview');
  if (!input || !confirm || !preview) return;
  const { words, skipped } = parsePasteWords(input.value);
  const targets = words.slice(0, PASTE_IMPORT_LIMIT);
  confirm.disabled = !targets.length;
  confirm.textContent = targets.length ? `导入 ${targets.length} 个单词` : '导入';
  if (!input.value.trim()) {
    preview.textContent = '输入后自动统计可导入数量';
    return;
  }
  const overflow = words.length > PASTE_IMPORT_LIMIT ? `；超出 ${PASTE_IMPORT_LIMIT} 个的部分已截断` : '';
  preview.textContent = `可导入 ${targets.length} 个，跳过 ${skipped} 个重复或无法识别的词${overflow}`;
}

function confirmPasteImport() {
  const input = document.getElementById('pasteInput');
  const { words } = parsePasteWords(input?.value || '');
  const targets = words.slice(0, PASTE_IMPORT_LIMIT);
  if (!targets.length) return;
  const now = Date.now();
  const added = targets.map(word => ({ id: uid(), word, phonetic: '', pos: '', meaning: '', exampleEn: '', exampleZh: '', learnedAt: now, status: 'learning', reviewStep: 0, nextReview: now + INTERVALS[0], source: 'paste', notes: '', history: [] }));
  state.words.push(...added);
  saveWords();
  closePasteModal();
  queueMeaningMaintenance(added);
  state.route = 'library';
  state.libraryFilter = 'all';
  state.search = '';
  render();
  showToast(`已导入 ${added.length} 个单词，释义已补充或正在获取`);
}

function enqueueMeaning(id, options = {}) {
  const force = options === true || Boolean(options.force);
  const overrideLock = options === true ? false : Boolean(options.overrideLock);
  const ensureExample = options !== true && Boolean(options.ensureExample);
  const word = state.words.find(item => item.id === id);
  if (!word || state.meaningPending.has(id) || state.examplePending.has(id)) return;
  if (ensureExample && word.meaning && !force) {
    if (!needsExampleWork(word)) return;
  } else {
    if (word.meaning && !force) return;
    if (!word.meaning && !overrideLock && !canAutoFetchMeaning(word)) return;
    if (word.meaning && force && !overrideLock && !canAutoRefreshMeaning(word)) return;
  }
  state.meaningErrors.delete(id);
  if (applyKnownDictionary(word, { force, overrideLock })) saveWords();
  if (!navigator.onLine) {
    if (!word.meaning) state.meaningErrors.set(id, 'offline');
    return;
  }
  const pendingSet = ensureExample && word.meaning && !force ? state.examplePending : state.meaningPending;
  pendingSet.add(id);
  enrichmentQueue.push({ id, force, overrideLock, ensureExample });
  runMeaningQueue();
}

async function runMeaningQueue() {
  if (enrichmentRunning) return;
  enrichmentRunning = true;
  try {
    while (enrichmentQueue.length) {
      const task = enrichmentQueue.shift();
      const word = state.words.find(item => item.id === task.id);
      try {
        if (word) await enrichWord(task.id, word.word, task);
        if (word?.meaning) state.meaningErrors.delete(task.id);
      } catch (error) {
        const code = !navigator.onLine ? 'offline' : error.code || 'unavailable';
        state.meaningErrors.set(task.id, code);
        console.warn('补充中文释义失败', code);
      }
      state.meaningPending.delete(task.id);
      state.examplePending.delete(task.id);
      render();
      if (state.activeDetailId === task.id) renderWordDetail();
      await new Promise(resolve => setTimeout(resolve, 200));
    }
  } finally {
    enrichmentRunning = false;
  }
}

async function translateWithEdge(text) {
  let response;
  try {
    response = await fetch('https://edge.microsoft.com/translate/translatetext?from=en&to=zh-CHS&api-version=3.0', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify([text]),
      signal: AbortSignal.timeout(7000),
    });
  } catch (error) {
    throw meaningFailure(!navigator.onLine ? 'offline' : 'unavailable');
  }
  if (!response.ok) throw meaningFailure(response.status === 429 ? 'limited' : 'unavailable');
  const data = await response.json();
  const translation = String(data?.[0]?.translations?.[0]?.text || '').trim();
  if (!hasChineseText(translation)) throw meaningFailure('notfound');
  return translation;
}

async function translateWithMyMemory(text) {
  const params = new URLSearchParams({ q: text, langpair: 'en|zh-CN' });
  let response;
  try {
    response = await fetch(`https://api.mymemory.translated.net/get?${params}`, { signal: AbortSignal.timeout(9000) });
  } catch (error) {
    throw meaningFailure(!navigator.onLine ? 'offline' : 'unavailable');
  }
  if (!response.ok) throw meaningFailure(response.status === 429 ? 'limited' : 'unavailable');
  const data = await response.json();
  const translation = String(data?.responseData?.translatedText || '').trim();
  const responseStatus = data?.responseData?.responseStatus;
  if ((responseStatus != null && String(responseStatus) !== '200') || data?.quotaFinished) throw meaningFailure('limited');
  if (!hasChineseText(translation) || /MYMEMORY WARNING/i.test(translation)) throw meaningFailure('notfound');
  return translation;
}

async function translateToChinese(text, cacheVersion = MEANING_PIPELINE_VERSION) {
  const source = String(text || '').trim().slice(0, 420);
  const cacheKey = `v${cacheVersion}:${source}`;
  if (!source) throw meaningFailure('notfound');
  if (translationCache[cacheKey]) return translationCache[cacheKey];
  if (!navigator.onLine) throw meaningFailure('offline');
  let lastError = meaningFailure('notfound');
  for (const provider of [translateWithEdge, translateWithMyMemory]) {
    try {
      const translation = await provider(source);
      cacheTranslation(cacheKey, translation);
      return translation;
    } catch (error) {
      lastError = error;
      if (error.code === 'offline') break;
    }
  }
  throw lastError;
}

function parseDictionaryApiEntry(entry, preferredPos = '') {
  const meanings = Array.isArray(entry?.meanings) ? entry.meanings : [];
  const normalizedPreferred = normalizePartOfSpeech(preferredPos);
  const selectedMeaning = meanings.find(meaning => normalizePartOfSpeech(meaning.partOfSpeech) === normalizedPreferred)
    || meanings[0];
  const definitions = Array.isArray(selectedMeaning?.definitions) ? selectedMeaning.definitions : [];
  const allDefinitions = meanings.flatMap(meaning => Array.isArray(meaning.definitions) ? meaning.definitions : []);
  return {
    phonetic: entry?.phonetic || entry?.phonetics?.find(item => item.text)?.text || '',
    pos: normalizePartOfSpeech(selectedMeaning?.partOfSpeech || ''),
    definition: definitions.find(item => item.definition)?.definition
      || allDefinitions.find(item => item.definition)?.definition || '',
    example: pickDefinitionExample(definitions) || pickDefinitionExample(allDefinitions),
  };
}

function exampleSentenceScore(text) {
  const value = String(text || '').trim();
  const wordCount = value.split(/\s+/).length;
  let score = wordCount >= 4 ? 2 : 0;
  if (wordCount >= 6) score += 1;
  if (/[.!?]$/.test(value)) score += 3;
  if (value.length >= 12 && value.length <= 90) score += 1;
  if (value.length > 120) score -= 2;
  return score;
}

function pickDefinitionExample(definitions) {
  const examples = definitions
    .map(item => item?.example)
    .filter(item => typeof item === 'string' && item.trim());
  if (!examples.length) return '';
  return examples.sort((a, b) => exampleSentenceScore(b) - exampleSentenceScore(a))[0].trim();
}

const EXAMPLE_BANNED_WORDS = new Set('kill kills killed killing murderer murder murdered die dies died dying dead death gun guns shoot shoots shot shooting war wars prison jail sex sexy fuck shit damn hell drunk alcohol beer wine cigarette cigarettes smoking drug drugs suicide rape naked bloody corpse stab stupid idiot'.split(' '));
const EXAMPLE_BANNED_ZH = /[杀殺死枪槍尸屍战戰监監狱獄性裸毒醉酒烟煙赌賭妓血鬼]/;
const EXAMPLE_TRAD_ZH = /[們個這說時對開關點還嗎裡為來會實現學國東車馬鳥龍見語讀聽寫買賣錢頭臉腳門問間電話機誰謝請讓給過進運動當經無愛氣漢張鐘兒兩從邊發變樣親媽體農業醫藥難飯館樓貴臺灣萬與專業絲丟並喪亂亞產億僅倉儀價眾優傘偉傳傷倫偽側僑驚懼戶撲執擴掃揚撫搶護報擔擇掛擠揮損換據攝敵鬥斷舊顯曉術權極構標樹橋檢歡歐殘雲靈靜頁頂項順須預領頻題顏風飛養餘騎驗髮魚鮮麗麥黃齒龜]/;

function normalizeExampleQuery(wordText) {
  let text = String(wordText || '').trim().toLowerCase().replace(/[‘’]/g, "'");
  text = text.replace(/[\s.!?…]+$/, '');
  text = text.replace(/^([^()]*?)\s*\(([^()]*)\)$/, '$1');
  text = text.split('/')[0];
  return text.replace(/\s+/g, ' ').trim();
}

function regexEscape(text) {
  return String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function exampleMatchPattern(wordText) {
  const query = normalizeExampleQuery(wordText);
  if (!query) return null;
  const tokens = query.split(' ').map(token => token.replace(/[^a-z'-]/g, '')).filter(Boolean);
  if (!tokens.length) return null;
  const body = tokens
    .map(token => regexEscape(token) + (token.length > 2 ? '(?:s|es|ed|ing|d)?' : ''))
    .join('\\s+');
  return new RegExp(`(?:^|[^A-Za-z])${body}(?![A-Za-z])`, 'i');
}

function scoreTatoebaCandidate(item, wordText) {
  const text = String(item?.text || '').trim();
  const pattern = exampleMatchPattern(wordText);
  if (!text || !pattern || !pattern.test(text)) return null;
  if (text.length < 12 || text.length > 85) return null;
  const words = text.split(/\s+/);
  if (words.length < 3 || words.length > 12) return null;
  if (!/[.!?]$/.test(text) || !/^["'A-Z0-9]/.test(text)) return null;
  const tokens = words.map(token => token.replace(/^[^A-Za-z]+|[^A-Za-z]+$/g, '').toLowerCase()).filter(Boolean);
  if (tokens.some(token => EXAMPLE_BANNED_WORDS.has(token))) return null;
  let translation = null;
  for (const entry of Array.isArray(item?.translations) ? item.translations : []) {
    if (entry?.lang !== 'cmn') continue;
    const zh = String(entry.text || '').trim();
    if (zh.length < 2 || zh.length > 55 || !hasChineseText(zh)) continue;
    if (EXAMPLE_BANNED_ZH.test(zh) || EXAMPLE_TRAD_ZH.test(zh)) continue;
    const score = (entry.script === 'Hans' ? 4 : 0) + (entry.is_direct ? 2 : 0) + (entry.script === 'Hant' ? -3 : 0);
    if (!translation || score > translation.score) translation = { zh, score };
  }
  if (!translation) return null;
  let score = translation.score;
  score += words.length >= 4 && words.length <= 9 ? 3 : 1;
  if (text.length >= 18 && text.length <= 55) score += 2;
  if (text.endsWith('.')) score += 1;
  else if (text.endsWith('!')) score -= 1;
  const exact = new RegExp(`(?:^|[^A-Za-z])${regexEscape(normalizeExampleQuery(wordText))}(?![A-Za-z])`, 'i').test(text);
  if (exact) score += 2;
  return { en: text, zh: translation.zh, score };
}

async function fetchTatoebaExample(wordText) {
  const query = normalizeExampleQuery(wordText);
  if (!query) return null;
  const params = new URLSearchParams({ lang: 'eng', q: query, sort: 'relevance', 'trans:lang': 'cmn', limit: '12' });
  let response;
  try {
    response = await fetch(`https://api.tatoeba.org/unstable/sentences?${params}`, { signal: AbortSignal.timeout(8000) });
  } catch (error) {
    throw meaningFailure(!navigator.onLine ? 'offline' : 'unavailable');
  }
  if (!response.ok) throw meaningFailure(response.status === 429 ? 'limited' : 'unavailable');
  const data = await response.json();
  const items = Array.isArray(data?.data) ? data.data : [];
  let best = null;
  for (const item of items) {
    const candidate = scoreTatoebaCandidate(item, wordText);
    if (candidate && (!best || candidate.score > best.score)) best = candidate;
  }
  return best;
}

async function tryAttachTatoebaExample(target) {
  if (!target?.word) return false;
  try {
    const example = await fetchTatoebaExample(target.word);
    if (!example) return false;
    target.exampleEn = example.en;
    target.exampleZh = example.zh;
    target.exampleSource = 'tatoeba';
    target.exampleZhSource = 'tatoeba';
    target.exampleCheckedAt = Date.now();
    return true;
  } catch (error) {
    console.warn('Tatoeba 例句获取失败', error.code || 'unavailable');
    return null;
  }
}

function migrateExamples() {
  let changed = false;
  state.words.forEach(word => {
    if (word.exampleSource === 'template') {
      word.exampleEn = '';
      word.exampleZh = '';
      word.exampleSource = '';
      word.exampleZhSource = '';
      word.exampleCheckedAt = 0;
      changed = true;
    }
  });
  if (changed) saveWords();
}

function needsExampleWork(word) {
  if (word.exampleEn && word.exampleZh) return false;
  if (!word.exampleEn) return !word.exampleCheckedAt || Date.now() - Number(word.exampleCheckedAt) > 30 * DAY;
  return true;
}

function contextualMeaningSource(word) {
  const definition = String(word.definitionEn || '').trim();
  if (!definition) return '';
  const pos = String(word.pos || '').trim();
  return `${word.word}${pos ? ` (${pos})` : ''}: ${definition}`;
}

async function enrichWord(id, wordText, { force = false, overrideLock = false } = {}) {
  const target = state.words.find(item => item.id === id);
  if (!target) return;
  let changed = applyKnownDictionary(target, { force, overrideLock });
  if (changed) saveWords();
  let tatoebaFailed = false;
  if (navigator.onLine && !target.exampleEn) {
    const attached = await tryAttachTatoebaExample(target);
    if (attached) changed = true;
    else if (attached === null) tatoebaFailed = true;
  }
  if (navigator.onLine && (!target.meaning || force || !target.exampleEn)) {
    let dictChecked = false;
    try {
      const response = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(wordText)}`, { signal: AbortSignal.timeout(7000) });
      if (response.ok || response.status === 404) dictChecked = true;
      if (response.ok) {
        const data = await response.json();
        const fields = parseDictionaryApiEntry(Array.isArray(data) ? data[0] : null, target.pos);
        if (!target.phonetic && fields.phonetic) { target.phonetic = fields.phonetic; changed = true; }
        if (!target.pos && fields.pos) { target.pos = fields.pos; changed = true; }
        if (!target.definitionEn && fields.definition) { target.definitionEn = fields.definition; changed = true; }
        if (!target.exampleEn && fields.example) {
          target.exampleEn = fields.example;
          target.exampleSource = 'dictionaryapi';
          target.exampleZh = '';
          target.exampleZhSource = '';
          changed = true;
        }
      }
    } catch (error) {
      console.warn('英文词典补充失败', error.code || 'unavailable');
    }
    if (dictChecked && !tatoebaFailed) {
      target.exampleCheckedAt = Date.now();
      changed = true;
    }
  }
  if (target.exampleEn && !target.exampleZh && navigator.onLine) {
    try {
      target.exampleZh = await translateToChinese(target.exampleEn);
      target.exampleZhSource = 'translated';
      changed = true;
    } catch (error) {
      console.warn('中文例句翻译失败', error.code || 'unavailable');
    }
  }
  const aiExampleCooling = target.aiExampleFailedAt && Date.now() - Number(target.aiExampleFailedAt) < 30 * DAY;
  if (!target.exampleEn && navigator.onLine && aiReady('examples') && !aiExampleCooling) {
    await generateAiExample(id, { silent: true });
    if (target.exampleEn) changed = true;
  }

  const canReplaceMeaning = !target.meaning
    || ((force || overrideLock) && (overrideLock || canAutoRefreshMeaning(target)));
  if (!canReplaceMeaning) {
    if (changed) saveWords();
    return;
  }

  let lastError = meaningFailure('notfound');
  const translationRequests = [
    { source: contextualMeaningSource(target), label: 'context' },
    { source: String(target.definitionEn || '').trim(), label: 'definition' },
    { source: String(target.word || '').trim(), label: 'word' },
  ].filter(item => item.source);
  for (const request of translationRequests) {
    try {
      const translation = await translateToChinese(request.source);
      if (setMeaning(target, translation, `edge-${request.label}`)) changed = true;
      break;
    } catch (error) {
      lastError = error;
      if (error.code === 'offline') break;
    }
  }
  if (!target.meaning) {
    if (changed) saveWords();
    throw lastError;
  }
  if (changed) saveWords();
}

function exportWords() {
  const payload = JSON.stringify({ app: 'WordMark', version: 2, account: currentAccount().name, exportedAt: new Date().toISOString(), words: state.words }, null, 2);
  const blob = new Blob([payload], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `wordmark-backup-${dayKey(new Date())}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast('备份文件已导出');
}

async function importWords(file) {
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    const incoming = Array.isArray(data) ? data : data.words;
    if (!Array.isArray(incoming) || !incoming.every(word => word && word.word)) throw new Error('invalid');
    const existing = new Set(state.words.map(word => word.word.toLowerCase()));
    let count = 0;
    const added = [];
    incoming.forEach(rawWord => {
      if (existing.has(rawWord.word.toLowerCase())) return;
      const word = normalizeWord(rawWord);
      const id = word.id || uid();
      const importedWord = { ...word, id, learnedAt: word.learnedAt || Date.now(), nextReview: word.nextReview || Date.now() + INTERVALS[0], status: word.status || 'learning', reviewStep: word.reviewStep || 0, history: word.history || [] };
      state.words.push(importedWord);
      existing.add(word.word.toLowerCase());
      added.push(importedWord);
      count += 1;
    });
    saveWords();
    queueMeaningMaintenance(added);
    render();
    showToast(`已向「${currentAccount().name}」导入 ${count} 个新单词，释义已补充或正在获取`);
  } catch (error) {
    showToast('备份文件格式不正确');
  }
}

async function installApp() {
  if (state.deferredInstall) {
    state.deferredInstall.prompt();
    await state.deferredInstall.userChoice;
    state.deferredInstall = null;
  } else {
    showToast('请打开浏览器菜单，选择“安装应用”或“添加到主屏幕”');
  }
}

main.addEventListener('click', event => {
  const button = event.target.closest('[data-action]');
  if (!button) return;
  const action = button.dataset.action;
  if (action === 'route') navigate(button.dataset.route);
  else if (action === 'add') openWordModal();
  else if (action === 'open-paste') openPasteModal();
  else if (action === 'detail') openWordDetail(button.dataset.id);
  else if (action === 'delete-word') {
    const target = state.words.find(item => item.id === button.dataset.id);
    if (!target) return;
    if (!confirm(`删除单词「${target.word}」？此操作无法撤销。`)) return;
    state.words = state.words.filter(item => item.id !== target.id);
    state.detailList = state.detailList.filter(item => item !== target.id);
    saveWords();
    render();
    showToast(`已删除「${target.word}」`);
  }
  else if (action === 'edit-detail') editWordDetail(button.dataset.id);
  else if (action === 'edit') openWordModal(button.dataset.id);
  else if (action === 'retry-meaning') retryWordMeaning(button.dataset.id);
  else if (action === 'review-prev') {
    if (!isChoiceMode()) rateCurrent('again');
  } else if (action === 'review-next') moveReview(1);
  else if (action === 'setup-mode') {
    state.reviewMode = button.dataset.mode === 'dictation' ? 'dictation' : normalizeReviewMode(button.dataset.mode);
    render();
  } else if (action === 'review-start') {
    if (state.reviewMode !== 'dictation' && dueWords().length) {
      startReviewSession(state.reviewMode);
      render();
    }
  } else if (action === 'dictation-source') {
    const next = button.dataset.source;
    state.dictationSource = next === 'free' || next === 'due' ? next : 'day';
    render();
  } else if (action === 'dictation-day') {
    const key = button.dataset.day;
    if (state.dictationDays.has(key)) state.dictationDays.delete(key);
    else state.dictationDays.add(key);
    render();
  } else if (action === 'dictation-word') {
    const id = button.dataset.id;
    if (state.dictationWords.has(id)) state.dictationWords.delete(id);
    else state.dictationWords.add(id);
    render();
  } else if (action === 'dictation-select-all') {
    state.dictationWords = new Set(state.words.map(word => word.id));
    render();
  } else if (action === 'dictation-clear') {
    state.dictationWords = new Set();
    render();
  } else if (action === 'dictation-entry') {
    state.reviewMode = 'dictation';
    navigate('review');
  } else if (action === 'dictation-interval') {
    const delta = Number(button.dataset.delta) || 0;
    state.dictationInterval = Math.max(3, Math.min(15, state.dictationInterval + delta));
    saveDictationSettings();
    const intervalSession = state.reviewSession;
    if (state.route === 'review' && intervalSession?.dictation && !intervalSession.done) {
      intervalSession.interval = state.dictationInterval * 1000;
      if (intervalSession.playing) {
        clearDictationTimer();
        dictateSchedule();
      }
    }
    render();
  } else if (action === 'dictation-lang') {
    state.dictationLang = button.dataset.lang === 'zh' ? 'zh' : 'en';
    saveDictationSettings();
    render();
  } else if (action === 'dictation-start') {
    startDictationSession();
  } else if (action === 'dictation-toggle') {
    toggleDictation();
  } else if (action === 'dictation-repeat') {
    repeatDictation();
  } else if (action === 'dictation-prev') {
    moveDictation(-1);
  } else if (action === 'dictation-next') {
    moveDictation(1);
  } else if (action === 'dictation-stop') {
    stopDictation();
  } else if (action === 'dictation-rate') {
    rateDictationAnswer(button.dataset.id, button.dataset.rating);
  } else if (action === 'dictation-finish') {
    finalizeDictationRatings();
    navigate('stats');
  } else if (action === 'choice-answer') {
    const word = currentReviewWord();
    if (word) answerReviewChoice(word, Number(button.dataset.index));
  } else if (action === 'letter-key') {
    pressLetterKey(String(button.dataset.key || '').toLowerCase());
  } else if (action === 'letter-backspace') {
    eraseLetterKey();
  } else if (action === 'rate') rateCurrent(button.dataset.rating);
  else if (action === 'speak') speak(button.dataset.word);
  else if (action === 'cn-unit') { state.chineseUnit = Number(button.dataset.unit) || 1; render(); }
  else if (action === 'cn-plan') cnPlanToggle(button.dataset.key);
  else if (action === 'cn-custom-add') {
    const box = button.closest('.cn-custom-form');
    if (box) cnCustomAdd(box.dataset.kind, box.querySelector('.cn-custom-text')?.value, box.querySelector('.cn-custom-pinyin')?.value);
  }
  else if (action === 'cn-custom-remove') cnCustomRemove(button.dataset.kind, Number(button.dataset.id));
  else if (action === 'cn-plan-unit') {
    const unit = chineseBook()?.units.find(item => item.id === Number(button.dataset.unit));
    if (unit) cnPlanAdd(cnUnitKeys(unit, button.dataset.kind));
  }
  else if (action === 'cn-plan-poems') cnPlanAdd(poemsData().map(poem => 'p' + poem.id));
  else if (action === 'cn-plan-rate') cnPlanRate(button.dataset.key, button.dataset.rating === 'again' ? 'again' : 'good');
  else if (action === 'cn-mark') cnToggleMark(button.dataset.key, button.dataset.mark);
  else if (action === 'cn-rate') cnRateKey(button.dataset.key, button.dataset.rating === 'again' ? 'again' : 'good');
  else if (action === 'cn-plan-fold') { state.cnPlanFold = state.cnPlanFold === false; render(); }
  else if (action === 'cn-book-tab') { state.cnBookTab = ['chars', 'words', 'recite'].includes(button.dataset.tab) ? button.dataset.tab : 'chars'; render(); }
  else if (action === 'cn-poem-filter') { state.cnPoemFilter = CN_POEM_FILTERS.some(([key]) => key === button.dataset.filter) ? button.dataset.filter : 'all'; render(); }
  else if (action === 'cn-relation-filter') { state.cnRelationFilter = CN_RELATION_FILTERS.some(([key]) => key === button.dataset.filter) ? button.dataset.filter : 'all'; render(); }
  else if (action === 'cn-relation-voice') openRelationVoiceModal();
  else if (action === 'cn-relation-remove') cnRelationRemove(button.dataset.id);
  else if (action === 'cn-dictation-scope') { state.cnDictationScope = ['due', 'unit', 'all'].includes(button.dataset.scope) ? button.dataset.scope : 'unit'; render(); }
  else if (action === 'cn-dictation-start') cnStartDictation();
  else if (action === 'cn-dictation-toggle') cnTogglePlay();
  else if (action === 'cn-dictation-next') cnStepForward();
  else if (action === 'cn-dictation-prev') cnStepBack();
  else if (action === 'cn-dictation-repeat') cnSpeakCurrent();
  else if (action === 'cn-dictation-interval') cnSetInterval(Number(button.dataset.delta) || 0);
  else if (action === 'cn-dictation-rate') cnRate(button.dataset.key, button.dataset.rating);
  else if (action === 'cn-dictation-speak') speakChinese(button.dataset.word);
  else if (action === 'cn-dictation-finish') cnFinishDictation();
  else if (action === 'cn-speak') {
    const text = button.dataset.text || chineseItemText(button.dataset.key);
    if (text) speakChinese(text);
  }
  else if (action === 'filter') { state.libraryFilter = button.dataset.filter; render(); }
  else if (action === 'camera') startCamera();
  else if (action === 'capture') capturePhoto();
  else if (action === 'upload') document.getElementById('imageInput').click();
  else if (action === 'sample') sampleImage();
  else if (action === 'toggle-word') {
    const word = button.dataset.word;
    state.selectedWords.has(word) ? state.selectedWords.delete(word) : state.selectedWords.add(word);
    render();
  } else if (action === 'select-all') {
    const existing = new Set(state.words.map(word => word.word.toLowerCase()));
    state.ocrWords.filter(word => !existing.has(word)).forEach(word => state.selectedWords.add(word));
    render();
  } else if (action === 'add-selected') addSelectedWords();
  else if (action === 'voice-toggle') toggleVoiceInput();
  else if (action === 'open-voice') openVoiceModal();
  else if (action === 'export') exportWords();
  else if (action === 'export-pdf') openExportModal();
  else if (action === 'export-pdf-confirm') exportTodayPdf();
  else if (action === 'close-export') closeExportModal();
  else if (action === 'import') document.getElementById('importInput').click();
  else if (action === 'switch-account') openAccountModal();
  else if (action === 'open-ai') openAiModal();
  else if (action === 'install') installApp();
  else if (action === 'clear') {
    if (confirm(`确定清空账号「${currentAccount().name}」中的全部单词吗？建议先导出备份。`)) {
      state.words = [];
      saveWords();
      render();
      showToast('当前账号词库已清空');
    }
  } else if (action === 'open-textbook') openTextbook();
  else if (action === 'calendar-month') {
    const offset = Number(button.dataset.offset);
    state.calendarMonth = new Date(state.calendarMonth.getFullYear(), state.calendarMonth.getMonth() + offset, 1);
    render();
  } else if (action === 'calendar-today') {
    const now = new Date();
    state.calendarMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    render();
  } else if (action === 'day') {
    openDayDetails(button.dataset.date);
  }
});

main.addEventListener('keydown', event => {
  if (event.key === 'Enter' && event.target.closest && event.target.closest('.cn-custom-form')) {
    event.preventDefault();
    event.target.closest('.cn-custom-form').querySelector('[data-action="cn-custom-add"]')?.click();
    return;
  }
  if ((event.key === 'Enter' || event.key === ' ') && event.target.classList.contains('flashcard')) {
    event.preventDefault();
    event.target.click();
  }
});

main.addEventListener('change', event => {
  if (event.target.id === 'voiceLang') {
    state.voiceLang = event.target.value === 'zh' ? 'zh' : 'en';
    render();
  }
});

main.addEventListener('input', event => {
  if (event.target.id === 'ocrText') {
    const caret = event.target.selectionStart;
    const parsed = parsePasteWords(event.target.value, { filterExisting: false });
    const keep = new Set(state.selectedWords);
    state.ocrWords = parsed.words;
    state.selectedWords = new Set(parsed.words.filter(word => keep.has(word)));
    state.ocrStatus = parsed.words.length ? `识别结果已更新：${parsed.words.length} 个词` : '请输入英文单词，用逗号分隔';
    render();
    const area = document.getElementById('ocrText');
    if (area) {
      area.focus();
      area.setSelectionRange(caret, caret);
    }
    return;
  }
  if (event.target.id === 'librarySearch') {
    state.search = event.target.value;
    const position = event.target.selectionStart;
    render();
    const input = document.getElementById('librarySearch');
    input.focus();
    input.setSelectionRange(position, position);
  }
  if (event.target.id === 'cnRelationSearch') {
    state.cnRelationQuery = event.target.value;
    const position = event.target.selectionStart;
    render();
    const input = document.getElementById('cnRelationSearch');
    if (input) {
      input.focus();
      input.setSelectionRange(position, position);
    }
  }
});

document.getElementById('appNav').addEventListener('click', event => {
  const button = event.target.closest('.nav-item');
  if (button) navigate(button.dataset.route);
});
document.getElementById('wordForm').addEventListener('submit', submitWord);
document.getElementById('fetchMeaningButton').addEventListener('click', () => retryWordMeaning(document.getElementById('wordId').value));
document.getElementById('deleteWordButton').addEventListener('click', deleteWord);
document.querySelector('[data-close-modal]').addEventListener('click', closeWordModal);
document.getElementById('toggleWordExtras').addEventListener('click', () => setWordExtrasExpanded(document.getElementById('wordExtras').hidden));
document.getElementById('pasteInput').addEventListener('input', updatePastePreview);
document.querySelector('[data-close-paste]').addEventListener('click', closePasteModal);
document.querySelector('[data-action="confirm-paste"]').addEventListener('click', confirmPasteImport);
document.getElementById('pasteModal').addEventListener('click', event => { if (event.target.id === 'pasteModal') closePasteModal(); });

document.querySelector('[data-close-word-detail]').addEventListener('click', closeWordDetail);
document.getElementById('wordDetailModal').addEventListener('click', event => { if (event.target.id === 'wordDetailModal') closeWordDetail(); });
document.getElementById('wordDetailBody').addEventListener('click', event => {
  const button = event.target.closest('[data-action]');
  if (!button) return;
  if (button.dataset.action === 'edit-detail') editWordDetail(button.dataset.id);
  else if (button.dataset.action === 'refresh-meaning') refreshWordMeaning(button.dataset.id);
  else if (button.dataset.action === 'ai-example') generateAiExample(button.dataset.id);
  else if (button.dataset.action === 'speak') speak(button.dataset.word);
  else if (button.dataset.action === 'detail-prev') moveWordDetail(-1);
  else if (button.dataset.action === 'detail-next') moveWordDetail(1);
});
document.addEventListener('keydown', event => {
  const detailOpen = !document.getElementById('wordDetailModal').hidden;
  if (event.key === 'Escape' && detailOpen) closeWordDetail();
  else if (event.key === 'ArrowLeft' && detailOpen) moveWordDetail(-1);
  else if (event.key === 'ArrowRight' && detailOpen) moveWordDetail(1);
});
document.querySelector('[data-close-day]').addEventListener('click', closeDayDetails);
document.getElementById('dayDetailModal').addEventListener('click', event => { if (event.target.id === 'dayDetailModal') closeDayDetails(); });
document.getElementById('dayDetailList').addEventListener('click', event => {
  const button = event.target.closest('[data-day-word-id]');
  if (!button) return;
  closeDayDetails();
  openWordModal(button.dataset.dayWordId);
});
document.querySelector('[data-close-textbook]').addEventListener('click', closeTextbook);
document.getElementById('textbookModal').addEventListener('click', event => {
  if (event.target.id === 'textbookModal') { closeTextbook(); return; }
  const button = event.target.closest('[data-action]');
  if (!button) return;
  if (button.dataset.action === 'textbook-grade') {
    const term = state.textbookVolume.endsWith('l') ? 'l' : 'u';
    state.textbookGrade = button.dataset.grade;
    state.textbookVolume = `${state.textbookGrade}${term}`;
    state.textbookUnit = 1;
    renderTextbook();
  } else if (button.dataset.action === 'textbook-volume') {
    state.textbookVolume = button.dataset.volume;
    state.textbookGrade = window.WORDMARK_TEXTBOOKS?.volumes[state.textbookVolume]?.grade || state.textbookGrade;
    state.textbookUnit = 1;
    renderTextbook();
  } else if (button.dataset.action === 'textbook-unit') {
    state.textbookUnit = Number(button.dataset.unit);
    renderTextbook();
  } else if (button.dataset.action === 'textbook-import') importTextbookUnit();
});
document.querySelector('[data-close-export]').addEventListener('click', closeExportModal);
document.querySelector('[data-action="export-pdf-confirm"]').addEventListener('click', exportTodayPdf);
document.getElementById('exportModal').addEventListener('click', event => { if (event.target.id === 'exportModal') closeExportModal(); });
document.querySelector('[data-close-pdf-ready]').addEventListener('click', closePdfReadyModal);
document.getElementById('pdfReadyModal').addEventListener('click', event => { if (event.target.id === 'pdfReadyModal') closePdfReadyModal(); });
document.querySelector('[data-close-voice]').addEventListener('click', closeVoiceModal);
document.getElementById('voiceModal').addEventListener('click', event => { if (event.target.id === 'voiceModal') closeVoiceModal(); });
document.getElementById('voiceBody').addEventListener('click', event => {
  const button = event.target.closest('[data-action]');
  if (!button) return;
  const action = button.dataset.action;
  if (action === 'voice-toggle') toggleVoiceInput();
  else if (action === 'cn-relation-voice-settings') { closeVoiceModal(); openAiModal(); }
  else if (action === 'cn-relation-voice-drop') cnVoiceDrop(Number(button.dataset.index));
  else if (action === 'cn-relation-voice-retry') cnVoiceRetry();
  else if (action === 'cn-relation-voice-import') importCnVoiceRelations();
});
document.getElementById('voiceBody').addEventListener('change', event => {
  if (event.target.id === 'voiceSplitToggle') {
    persistAiSettings({ ...(state.ai || defaultAiSettings()), voiceSplit: event.target.checked });
    renderVoiceModal();
    return;
  }
  if (event.target.id !== 'voiceLang') return;
  state.voiceLang = event.target.value === 'zh' ? 'zh' : 'en';
  renderVoiceModal();
});
document.querySelector('[data-close-ai]').addEventListener('click', closeAiModal);
document.getElementById('aiModal').addEventListener('click', event => { if (event.target.id === 'aiModal') closeAiModal(); });

function syncKeyboardInset() {
  const viewport = window.visualViewport;
  const raw = viewport ? Math.max(0, Math.round(window.innerHeight - viewport.height)) : 0;
  const inset = raw > 60 ? raw : 0;
  document.documentElement.style.setProperty('--kb-inset', inset + 'px');
}

if (window.visualViewport) {
  window.visualViewport.addEventListener('resize', syncKeyboardInset);
  window.visualViewport.addEventListener('scroll', syncKeyboardInset);
}
window.addEventListener('resize', syncKeyboardInset);
document.addEventListener('focusin', event => {
  const field = event.target;
  if (!(field instanceof HTMLElement) || !field.matches('input, textarea, select')) return;
  if (!field.closest('.sheet-modal')) return;
  setTimeout(() => field.scrollIntoView({ block: 'center', behavior: 'smooth' }), 260);
});
syncKeyboardInset();
document.getElementById('aiSave').addEventListener('click', saveAiFromForm);
document.getElementById('aiPreset').addEventListener('click', applyTokenPlanPreset);
document.getElementById('aiProvider').addEventListener('change', event => applyProviderPreset(event.target.value));
document.getElementById('aiTest').addEventListener('click', testAiConnection);
document.getElementById('aiClear').addEventListener('click', clearAiKey);
document.getElementById('aiKeyInput').addEventListener('input', () => { document.getElementById('aiKeyMask').textContent = maskApiKey(document.getElementById('aiKeyInput').value.trim()); });
document.querySelector('[data-close-account]').addEventListener('click', closeAccountModal);
document.getElementById('accountModal').addEventListener('click', event => { if (event.target.id === 'accountModal') closeAccountModal(); });
document.getElementById('accountList').addEventListener('click', event => {
  const button = event.target.closest('[data-action]');
  if (!button) return;
  const id = button.dataset.id;
  if (button.dataset.action === 'account-switch') switchAccount(id);
  else if (button.dataset.action === 'account-rename') renameAccount(id);
  else if (button.dataset.action === 'account-delete') deleteAccount(id);
});
document.querySelector('[data-action="create-account"]').addEventListener('click', () => createAccount(document.getElementById('accountNameInput').value));
document.getElementById('accountNameInput').addEventListener('keydown', event => {
  if (event.key !== 'Enter') return;
  event.preventDefault();
  createAccount(event.target.value);
});
document.getElementById('pdfDownloadLink').addEventListener('click', () => {
  showToast('已开始下载；若浏览器阻止，请长按链接选择“下载链接”');
  setTimeout(closePdfReadyModal, 5000);
});
document.getElementById('pdfShareButton').addEventListener('click', sharePdf);
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return;
  if (!document.getElementById('dayDetailModal').hidden) closeDayDetails();
  else if (!document.getElementById('textbookModal').hidden) closeTextbook();
  else if (!document.getElementById('pdfReadyModal').hidden) closePdfReadyModal();
  else if (!document.getElementById('exportModal').hidden) closeExportModal();
  else if (!document.getElementById('accountModal').hidden) closeAccountModal();
  else if (!document.getElementById('aiModal').hidden) closeAiModal();
  else if (!document.getElementById('voiceModal').hidden) closeVoiceModal();
  else closeWordModal();
});
document.getElementById('imageInput').addEventListener('change', event => readImage(event.target.files[0]));
document.getElementById('importInput').addEventListener('change', event => importWords(event.target.files[0]));
window.addEventListener('beforeinstallprompt', event => { event.preventDefault(); state.deferredInstall = event; });
window.addEventListener('appinstalled', () => { state.deferredInstall = null; showToast('词刻已安装'); });
window.addEventListener('pagehide', () => { stopCamera(); clearChoiceAdvanceTimer(); clearDictationTimer(); finalizeDictationRatings(); });
window.addEventListener('afterprint', () => document.getElementById('printSheet').setAttribute('aria-hidden', 'true'));

function queueMeaningMaintenance(words = state.words) {
  words.forEach(word => {
    if (!word.meaning && canAutoFetchMeaning(word)) enqueueMeaning(word.id);
    else if (shouldAutoRefreshMeaning(word)) enqueueMeaning(word.id, { force: true });
    else if (needsExampleWork(word)) enqueueMeaning(word.id, { ensureExample: true });
  });
}

translationCache = loadTranslationCache();
state.accounts = loadAccounts();
const storedAccountId = localStorage.getItem(ACTIVE_ACCOUNT_KEY);
state.accountId = state.accounts.some(account => account.id === storedAccountId) ? storedAccountId : LEGACY_ACCOUNT_ID;
saveAccounts();
localStorage.setItem(ACTIVE_ACCOUNT_KEY, state.accountId);
state.words = loadWords();
state.ai = loadAiSettings();
loadDictationSettings();
state.subject = localStorage.getItem(SUBJECT_KEY) === 'cn' ? 'cn' : 'en';
if (state.subject === 'cn') state.route = 'cn-home';
const bootTodayKey = dayKey(Date.now());
if (state.words.some(word => dayKey(word.learnedAt) === bootTodayKey)) state.dictationDays.add(bootTodayKey);
const requestedRoute = new URLSearchParams(window.location.search).get('route');
if (EN_ROUTES.includes(requestedRoute)) { state.subject = 'en'; state.route = requestedRoute; }
else if (CN_ROUTES.includes(requestedRoute)) { state.subject = 'cn'; state.route = requestedRoute; }
render();
removeNetlifyBranding();
new MutationObserver(removeNetlifyBranding).observe(document.body, { childList: true, subtree: true });
setTimeout(removeNetlifyBranding, 3000);
migrateExamples();
queueMeaningMaintenance();
render();
window.addEventListener('online', () => {
  queueMeaningMaintenance();
  render();
});
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) return;
  stopPronunciation();
  clearChoiceAdvanceTimer();
  finalizeDictationRatings();
  if (state.reviewSession?.dictation) {
    state.reviewSession.playing = false;
    clearDictationTimer();
    if (state.route === 'review') render();
  }
  if (state.cnSession?.playing) {
    state.cnSession.playing = false;
    clearCnDictationTimer();
    if (state.route === 'chinese') render();
  }
});
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js?v=96').catch(error => console.warn('Service Worker 注册失败', error)));
}
