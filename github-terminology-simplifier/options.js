/**
 * options.js - オプションページのロジック
 * カスタム用語の追加・削除・設定管理
 */

'use strict';

let defaultTerms = [];
let customTerms = [];

// ============================
// 初期化
// ============================
document.addEventListener('DOMContentLoaded', async () => {
  await loadData();
  renderDefaultTerms();
  renderCustomTerms();
  initForm();
  initSettings();
  initClearButton();
});

async function loadData() {
  try {
    const url = chrome.runtime.getURL('data/terms.json');
    const res = await fetch(url);
    defaultTerms = await res.json();

    const stored = await chrome.storage.local.get(['customTerms', 'enabled']);
    customTerms = stored.customTerms || [];

    const enabledCheckbox = document.getElementById('settingEnabled');
    enabledCheckbox.checked = stored.enabled !== false;
  } catch (e) {
    console.error('データ読み込みエラー:', e);
    showNotification('データの読み込みに失敗しました', 'error');
  }
}

// ============================
// デフォルト用語表示
// ============================
function renderDefaultTerms() {
  const container = document.getElementById('defaultTermsList');
  container.innerHTML = defaultTerms.map(term => `
    <div class="default-term-card" style="border-left-color: ${escapeHtml(term.color || '#ccc')}">
      <span class="default-term-emoji">${escapeHtml(term.emoji || '')}</span>
      <div class="default-term-info">
        <div class="default-term-name">${escapeHtml(term.term)}</div>
        <div class="default-term-simple">${escapeHtml(term.simple)}</div>
      </div>
    </div>
  `).join('');
}

// ============================
// カスタム用語表示
// ============================
function renderCustomTerms() {
  const container = document.getElementById('customTermsList');

  if (!customTerms.length) {
    container.innerHTML = '<p class="empty-state">カスタム用語はまだありません</p>';
    return;
  }

  container.innerHTML = customTerms.map((term, i) => `
    <div class="custom-term-row" data-idx="${i}">
      <span class="custom-term-color" style="background:${escapeHtml(term.color || '#ccc')}"></span>
      <span class="custom-term-emoji">${escapeHtml(term.emoji || '📌')}</span>
      <div class="custom-term-info">
        <div class="custom-term-name">${escapeHtml(term.term)}</div>
        <div class="custom-term-simple">${escapeHtml(term.simple)}</div>
      </div>
      <button class="btn-delete" data-idx="${i}" aria-label="${escapeHtml(term.term)}を削除" title="削除">🗑️</button>
    </div>
  `).join('');

  container.querySelectorAll('.btn-delete').forEach(btn => {
    btn.addEventListener('click', () => {
      const idx = parseInt(btn.dataset.idx, 10);
      deleteCustomTerm(idx);
    });
  });
}

async function deleteCustomTerm(idx) {
  customTerms.splice(idx, 1);
  await chrome.storage.local.set({ customTerms });
  renderCustomTerms();
  showNotification('用語を削除しました', 'success');
}

// ============================
// フォーム: カスタム用語追加
// ============================
function initForm() {
  const form = document.getElementById('addTermForm');

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearErrors();

    const term = document.getElementById('newTerm').value.trim();
    const emoji = document.getElementById('newEmoji').value.trim() || '📌';
    const simple = document.getElementById('newSimple').value.trim();
    const color = document.getElementById('newColor').value;
    const desc = document.getElementById('newDesc').value.trim();
    const example = document.getElementById('newExample').value.trim();

    // バリデーション
    let valid = true;
    if (!term) { markError('newTerm'); valid = false; }
    if (!simple) { markError('newSimple'); valid = false; }
    if (!desc) { markError('newDesc'); valid = false; }

    if (!valid) {
      showNotification('必須項目を入力してください', 'error');
      return;
    }

    // 重複チェック
    const allExists = [...defaultTerms, ...customTerms]
      .some(t => t.term.toLowerCase() === term.toLowerCase());
    if (allExists) {
      markError('newTerm');
      showNotification(`「${term}」はすでに存在します`, 'error');
      return;
    }

    const newTerm = {
      id: 'custom_' + Date.now(),
      term,
      emoji,
      simple,
      description: desc,
      example: example || '',
      color,
      category: 'カスタム',
      aliases: [],
      isCustom: true
    };

    customTerms.push(newTerm);
    await chrome.storage.local.set({ customTerms });

    form.reset();
    document.getElementById('newColor').value = '#4CAF50';
    renderCustomTerms();
    showNotification(`「${term}」を追加しました！`, 'success');
  });
}

function markError(id) {
  const el = document.getElementById(id);
  if (el) el.classList.add('error');
  const removeError = () => el.classList.remove('error');
  el.addEventListener('input', removeError, { once: true });
}

function clearErrors() {
  document.querySelectorAll('.error').forEach(el => el.classList.remove('error'));
}

// ============================
// 設定: ハイライトON/OFF
// ============================
function initSettings() {
  const toggle = document.getElementById('settingEnabled');
  toggle.addEventListener('change', async () => {
    await chrome.storage.local.set({ enabled: toggle.checked });
    showNotification(
      toggle.checked ? 'ハイライトを有効にしました' : 'ハイライトを無効にしました',
      'success'
    );
  });
}

// ============================
// カスタム用語すべて削除
// ============================
function initClearButton() {
  document.getElementById('clearCustomTerms').addEventListener('click', async () => {
    if (!customTerms.length) {
      showNotification('削除するカスタム用語がありません', 'error');
      return;
    }
    if (!confirm(`カスタム用語 ${customTerms.length} 件をすべて削除しますか？`)) return;

    customTerms = [];
    await chrome.storage.local.set({ customTerms });
    renderCustomTerms();
    showNotification('すべてのカスタム用語を削除しました', 'success');
  });
}

// ============================
// 通知表示
// ============================
let notifTimer = null;
function showNotification(message, type = 'success') {
  const el = document.getElementById('notification');
  el.textContent = (type === 'success' ? '✅ ' : '❌ ') + message;
  el.className = `notification ${type}`;
  clearTimeout(notifTimer);
  notifTimer = setTimeout(() => {
    el.className = 'notification hidden';
  }, 3000);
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
