/**
 * popup.js - ポップアップのメインロジック
 * 検索・一覧・クイズ機能を管理する
 */

'use strict';

// ============================
// 状態管理
// ============================
let allTerms = [];
let quizState = null;

// ============================
// 初期化
// ============================
document.addEventListener('DOMContentLoaded', async () => {
  await loadTerms();
  initTabs();
  initSearch();
  initList();
  initQuiz();
  initToggle();
  initFooter();
});

async function loadTerms() {
  try {
    // デフォルト用語を取得
    const url = chrome.runtime.getURL('data/terms.json');
    const res = await fetch(url);
    const defaultTerms = await res.json();

    // カスタム用語をマージ
    const stored = await chrome.storage.local.get(['customTerms']);
    const customTerms = stored.customTerms || [];
    allTerms = [...defaultTerms, ...customTerms];

    document.getElementById('termCount').textContent = `${allTerms.length} 用語`;
  } catch (e) {
    console.error('用語の読み込みに失敗しました:', e);
    allTerms = [];
  }
}

// ============================
// タブ管理
// ============================
function initTabs() {
  const tabs = document.querySelectorAll('.tab');
  const panels = document.querySelectorAll('.tab-content');

  tabs.forEach(tab => {
    tab.addEventListener('click', () => {
      const target = tab.dataset.tab;
      tabs.forEach(t => {
        t.classList.toggle('active', t.dataset.tab === target);
        t.setAttribute('aria-selected', t.dataset.tab === target ? 'true' : 'false');
      });
      panels.forEach(p => {
        p.classList.toggle('active', p.id === `tab-${target}`);
      });
    });
  });
}

// ============================
// 検索機能
// ============================
function initSearch() {
  const input = document.getElementById('searchInput');
  const clearBtn = document.getElementById('clearSearch');
  const results = document.getElementById('searchResults');

  input.addEventListener('input', () => {
    const q = input.value.trim();
    clearBtn.hidden = !q;
    renderSearchResults(q, results);
  });

  clearBtn.addEventListener('click', () => {
    input.value = '';
    clearBtn.hidden = true;
    renderSearchResults('', results);
    input.focus();
  });

  input.focus();
}

function renderSearchResults(query, container) {
  if (!query) {
    container.innerHTML = `
      <div class="placeholder">
        <span class="placeholder-icon">💡</span>
        <p>GitHubの用語を入力してください</p>
        <p class="placeholder-hint">commit, push, branch など</p>
      </div>
    `;
    return;
  }

  const q = query.toLowerCase();
  const matches = allTerms.filter(t =>
    t.term.toLowerCase().includes(q) ||
    t.simple.includes(q) ||
    t.description.includes(q) ||
    (t.aliases && t.aliases.some(a => a.toLowerCase().includes(q)))
  );

  if (!matches.length) {
    container.innerHTML = `
      <div class="placeholder">
        <span class="placeholder-icon">🔍</span>
        <p>「${escapeHtml(query)}」に一致する用語が見つかりません</p>
        <p class="placeholder-hint">別のキーワードで試してみてください</p>
      </div>
    `;
    return;
  }

  container.innerHTML = matches.map(t => renderCard(t)).join('');
}

function renderCard(term) {
  return `
    <div class="result-card" style="--card-color: ${escapeHtml(term.color || '#4CAF50')}">
      <div class="result-header" style="background: ${escapeHtml(term.color || '#4CAF50')}">
        <span class="result-emoji">${escapeHtml(term.emoji || '')}</span>
        <div>
          <div class="result-term">${escapeHtml(term.term)}</div>
          <div class="result-simple">${escapeHtml(term.simple)}</div>
        </div>
      </div>
      <div class="result-body">
        <p class="result-desc">${escapeHtml(term.description)}</p>
        ${term.example ? `<p class="result-example">💬 ${escapeHtml(term.example)}</p>` : ''}
      </div>
    </div>
  `;
}

// ============================
// 一覧機能
// ============================
function initList() {
  const list = document.getElementById('termsList');
  const filter = document.getElementById('categoryFilter');

  renderList(list, '');

  filter.addEventListener('change', () => {
    renderList(list, filter.value);
  });
}

function renderList(container, category) {
  const filtered = category
    ? allTerms.filter(t => t.category === category)
    : allTerms;

  container.innerHTML = filtered.map((term, i) => `
    <div class="term-item" data-idx="${i}" role="button" tabindex="0"
         aria-expanded="false" aria-controls="detail-${i}">
      <span class="term-item-emoji">${escapeHtml(term.emoji || '')}</span>
      <div class="term-item-info">
        <div class="term-item-name">${escapeHtml(term.term)}</div>
        <div class="term-item-simple">${escapeHtml(term.simple)}</div>
      </div>
      <span class="term-item-badge" style="background:${escapeHtml(term.color || '#ccc')}"></span>
    </div>
    <div class="term-detail" id="detail-${i}" role="region">
      <p class="term-detail-desc">${escapeHtml(term.description)}</p>
      ${term.example ? `<p class="term-detail-example">💬 ${escapeHtml(term.example)}</p>` : ''}
    </div>
  `).join('');

  // アコーディオン
  container.querySelectorAll('.term-item').forEach(item => {
    const activate = () => {
      const idx = item.dataset.idx;
      const detail = document.getElementById(`detail-${idx}`);
      const isOpen = detail.classList.contains('open');

      // 全部閉じる
      container.querySelectorAll('.term-detail.open').forEach(d => d.classList.remove('open'));
      container.querySelectorAll('.term-item[aria-expanded="true"]').forEach(i => {
        i.setAttribute('aria-expanded', 'false');
      });

      if (!isOpen) {
        detail.classList.add('open');
        item.setAttribute('aria-expanded', 'true');
      }
    };

    item.addEventListener('click', activate);
    item.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        activate();
      }
    });
  });
}

// ============================
// クイズ機能
// ============================
const QUIZ_TOTAL = 8;

function initQuiz() {
  document.getElementById('startQuiz').addEventListener('click', startQuiz);
}

function startQuiz() {
  // ランダムに QUIZ_TOTAL 問選択
  const shuffled = [...allTerms].sort(() => Math.random() - 0.5);
  const questions = shuffled.slice(0, Math.min(QUIZ_TOTAL, shuffled.length));

  quizState = {
    questions,
    current: 0,
    score: 0
  };

  renderQuizQuestion();
}

function renderQuizQuestion() {
  const area = document.getElementById('quizArea');
  const { questions, current, score } = quizState;

  if (current >= questions.length) {
    renderQuizResult(area, score, questions.length);
    return;
  }

  const q = questions[current];

  // 選択肢: 正解 + ランダム3つ
  const wrongPool = allTerms.filter(t => t.id !== q.id);
  const wrongs = wrongPool.sort(() => Math.random() - 0.5).slice(0, 3);
  const options = [...wrongs, q].sort(() => Math.random() - 0.5);

  const progress = ((current / questions.length) * 100).toFixed(0);

  area.innerHTML = `
    <div class="quiz-card">
      <div class="quiz-progress">
        <div class="quiz-progress-bar">
          <div class="quiz-progress-fill" style="width:${progress}%"></div>
        </div>
        <span class="quiz-progress-text">${current + 1} / ${questions.length}</span>
      </div>
      <div class="quiz-question-box">
        <div class="quiz-question-emoji">${escapeHtml(q.emoji || '❓')}</div>
        <p class="quiz-question-text">この用語の意味は？</p>
        <div class="quiz-question-term">${escapeHtml(q.term)}</div>
      </div>
      <div class="quiz-options">
        ${options.map(opt => `
          <button class="quiz-option" data-id="${escapeHtml(opt.id)}" data-correct="${opt.id === q.id ? 'true' : 'false'}">
            ${escapeHtml(opt.simple)}
          </button>
        `).join('')}
      </div>
    </div>
  `;

  area.querySelectorAll('.quiz-option').forEach(btn => {
    btn.addEventListener('click', () => handleQuizAnswer(btn, q, area));
  });
}

function handleQuizAnswer(selectedBtn, correctTerm, area) {
  const isCorrect = selectedBtn.dataset.correct === 'true';

  // 全ボタンを無効化してフィードバック
  area.querySelectorAll('.quiz-option').forEach(btn => {
    btn.disabled = true;
    if (btn.dataset.correct === 'true') {
      btn.classList.add('correct');
    } else if (btn === selectedBtn) {
      btn.classList.add('wrong');
    }
  });

  if (isCorrect) quizState.score++;

  // 1秒後に次の問題へ
  setTimeout(() => {
    quizState.current++;
    renderQuizQuestion();
  }, 1200);
}

function renderQuizResult(area, score, total) {
  const pct = Math.round((score / total) * 100);
  let icon, msg, color;

  if (pct >= 80) {
    icon = '🏆'; msg = '素晴らしい！GitHub用語マスターです！'; color = '#16A34A';
  } else if (pct >= 60) {
    icon = '👏'; msg = 'よく頑張りました！あともう少しで完璧！'; color = '#2563EB';
  } else if (pct >= 40) {
    icon = '💪'; msg = 'まだ伸びしろがあります。もう一度挑戦！'; color = '#D97706';
  } else {
    icon = '📚'; msg = '用語一覧を見て復習してみましょう！'; color = '#DC2626';
  }

  area.innerHTML = `
    <div class="quiz-result">
      <div class="quiz-result-icon">${icon}</div>
      <h3>クイズ完了！</h3>
      <div class="quiz-score" style="color:${color}">${score} / ${total}</div>
      <p class="quiz-score-label">正解率 ${pct}%</p>
      <p class="quiz-result-msg">${escapeHtml(msg)}</p>
      <button class="btn-primary" id="retryQuiz">もう一度挑戦！</button>
    </div>
  `;

  document.getElementById('retryQuiz').addEventListener('click', startQuiz);
}

// ============================
// ハイライトトグル
// ============================
function initToggle() {
  const toggle = document.getElementById('toggleEnabled');

  chrome.storage.local.get(['enabled'], ({ enabled }) => {
    toggle.checked = enabled !== false;
  });

  toggle.addEventListener('change', async () => {
    const enabled = toggle.checked;
    await chrome.storage.local.set({ enabled });

    // アクティブタブにメッセージ送信
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (tab?.id) {
        chrome.tabs.sendMessage(tab.id, { type: 'TOGGLE_ENABLED', enabled });
      }
    } catch (_) {
      // コンテンツスクリプトが未注入の場合は無視
    }
  });
}

// ============================
// フッター
// ============================
function initFooter() {
  document.getElementById('openOptions').addEventListener('click', () => {
    chrome.runtime.openOptionsPage();
  });
}

// ============================
// ユーティリティ
// ============================
function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
