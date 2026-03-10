/**
 * background.js - サービスワーカー (Manifest V3)
 * インストール時の初期化・コンテキストメニューなどを管理する
 */

'use strict';

// ============================
// インストール時の初期化
// ============================
chrome.runtime.onInstalled.addListener(async (details) => {
  if (details.reason === 'install') {
    // デフォルト設定を保存
    await chrome.storage.local.set({
      enabled: true,
      customTerms: [],
      installedAt: Date.now()
    });

    // オプションページを初回起動時に開く（任意）
    // chrome.runtime.openOptionsPage();
    console.log('[GitHub Glossary] インストール完了！');
  }

  if (details.reason === 'update') {
    console.log('[GitHub Glossary] 更新完了！バージョン:', chrome.runtime.getManifest().version);
  }
});

// ============================
// アクションアイコンクリック（popupが設定されているので通常は不要だが念のため）
// ============================
chrome.action.onClicked.addListener((_tab) => {
  // popup.html が設定されているため、ここには通常到達しない
});

// ============================
// ストレージ変更監視
// ============================
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;

  if ('enabled' in changes) {
    const enabled = changes.enabled.newValue;
    // アイコンのバッジで状態を表示
    chrome.action.setBadgeText({ text: enabled ? '' : 'OFF' });
    chrome.action.setBadgeBackgroundColor({ color: enabled ? '#2563EB' : '#94A3B8' });
  }
});

// ============================
// メッセージハンドラ
// ============================
chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.type === 'GET_TERMS') {
    // コンテンツスクリプトからの用語取得リクエスト（storage経由でも可能）
    chrome.storage.local.get(['customTerms'], ({ customTerms }) => {
      sendResponse({ customTerms: customTerms || [] });
    });
    return true; // 非同期レスポンスのために true を返す
  }

  return false;
});
