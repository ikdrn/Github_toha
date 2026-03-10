/**
 * content.js - GitHub やさしい用語解説 コンテンツスクリプト
 * GitHubページ上でGit/GitHub用語を自動検出してハイライト・ポップアップ表示する
 */

(function () {
  'use strict';

  // 拡張機能が既にロードされている場合はスキップ
  if (window.__githubGlossaryLoaded) return;
  window.__githubGlossaryLoaded = true;

  let terms = [];
  let tooltip = null;
  let hideTimer = null;
  let isEnabled = true;

  // ============================
  // 初期化
  // ============================
  async function init() {
    try {
      const stored = await chrome.storage.local.get(['terms', 'customTerms', 'enabled']);
      if (stored.enabled === false) {
        isEnabled = false;
        return;
      }

      // デフォルト用語を取得
      const termsUrl = chrome.runtime.getURL('data/terms.json');
      const response = await fetch(termsUrl);
      const defaultTerms = await response.json();

      // カスタム用語をマージ
      const customTerms = stored.customTerms || [];
      terms = [...defaultTerms, ...customTerms];

      createTooltip();
      observeDOM();
      processTextNodes(document.body);
    } catch (e) {
      console.error('[GitHub Glossary] 初期化エラー:', e);
    }
  }

  // ============================
  // ツールチップ作成
  // ============================
  function createTooltip() {
    tooltip = document.createElement('div');
    tooltip.id = 'gh-glossary-tooltip';
    tooltip.setAttribute('role', 'tooltip');
    tooltip.setAttribute('aria-live', 'polite');
    document.body.appendChild(tooltip);

    tooltip.addEventListener('mouseenter', () => {
      clearTimeout(hideTimer);
    });
    tooltip.addEventListener('mouseleave', () => {
      scheduleHide();
    });
  }

  function showTooltip(term, anchorEl) {
    clearTimeout(hideTimer);
    const sanitized = sanitizeTerm(term);
    tooltip.innerHTML = buildTooltipHTML(sanitized);
    tooltip.classList.add('visible');
    positionTooltip(anchorEl);
  }

  function scheduleHide() {
    hideTimer = setTimeout(() => {
      if (tooltip) tooltip.classList.remove('visible');
    }, 300);
  }

  function positionTooltip(anchor) {
    const rect = anchor.getBoundingClientRect();
    const scrollY = window.scrollY;
    const scrollX = window.scrollX;
    const ttW = 300;
    const gap = 8;

    let top = rect.bottom + scrollY + gap;
    let left = rect.left + scrollX;

    // 右端からはみ出す場合
    if (left + ttW > window.innerWidth + scrollX - 16) {
      left = window.innerWidth + scrollX - ttW - 16;
    }
    if (left < scrollX + 8) left = scrollX + 8;

    // 下端からはみ出す場合は上に表示
    if (rect.bottom + 180 > window.innerHeight) {
      top = rect.top + scrollY - 180 - gap;
    }

    tooltip.style.top = top + 'px';
    tooltip.style.left = left + 'px';
  }

  // XSSを防ぐためのサニタイズ
  function sanitizeTerm(term) {
    const safe = {};
    const allowed = ['emoji', 'term', 'simple', 'description', 'example', 'color', 'category'];
    for (const key of allowed) {
      if (term[key] !== undefined) {
        safe[key] = String(term[key])
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;')
          .replace(/'/g, '&#039;');
      }
    }
    return safe;
  }

  function buildTooltipHTML(term) {
    return `
      <div class="gh-glossary-header" style="background:${term.color || '#4CAF50'}">
        <span class="gh-glossary-emoji">${term.emoji || ''}</span>
        <div>
          <div class="gh-glossary-term">${term.term || ''}</div>
          <div class="gh-glossary-simple">${term.simple || ''}</div>
        </div>
      </div>
      <div class="gh-glossary-body">
        <p class="gh-glossary-desc">${term.description || ''}</p>
        ${term.example ? `<p class="gh-glossary-example">💬 ${term.example}</p>` : ''}
        ${term.category ? `<span class="gh-glossary-badge">${term.category}</span>` : ''}
      </div>
    `;
  }

  // ============================
  // テキストノード処理・ハイライト
  // ============================
  // ハイライト対象外のタグ
  const SKIP_TAGS = new Set([
    'SCRIPT', 'STYLE', 'NOSCRIPT', 'TEXTAREA', 'INPUT', 'CODE', 'PRE',
    'KBD', 'SAMP', 'VAR', 'MARK', 'SELECT', 'BUTTON', 'A', 'LABEL',
    'NAV', 'HEADER', 'FOOTER', 'OPTION'
  ]);

  function processTextNodes(root) {
    if (!root || !terms.length) return;

    // 用語の正規表現を構築（エスケープ済み）
    const pattern = buildPattern();
    if (!pattern) return;

    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        const parent = node.parentElement;
        if (!parent) return NodeFilter.FILTER_REJECT;
        if (SKIP_TAGS.has(parent.tagName)) return NodeFilter.FILTER_REJECT;
        if (parent.closest('[data-gh-glossary]')) return NodeFilter.FILTER_REJECT;
        if (parent.closest('.gh-glossary-tooltip')) return NodeFilter.FILTER_REJECT;
        if (!node.textContent.trim()) return NodeFilter.FILTER_SKIP;
        return NodeFilter.FILTER_ACCEPT;
      }
    });

    const nodesToProcess = [];
    let node;
    while ((node = walker.nextNode())) {
      if (pattern.test(node.textContent)) {
        nodesToProcess.push(node);
      }
    }

    for (const textNode of nodesToProcess) {
      highlightTextNode(textNode, pattern);
    }
  }

  function buildPattern() {
    if (!terms.length) return null;
    const allPatterns = [];
    for (const term of terms) {
      const escapedTerm = escapeRegex(term.term);
      allPatterns.push(escapedTerm);
      if (term.aliases) {
        for (const alias of term.aliases) {
          allPatterns.push(escapeRegex(alias));
        }
      }
    }
    // 長い順にソートして部分マッチを防ぐ
    allPatterns.sort((a, b) => b.length - a.length);
    return new RegExp(`\\b(${allPatterns.join('|')})\\b`, 'gi');
  }

  function escapeRegex(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function findTermForMatch(matchText) {
    const lower = matchText.toLowerCase();
    for (const term of terms) {
      if (term.term.toLowerCase() === lower) return term;
      if (term.aliases) {
        for (const alias of term.aliases) {
          if (alias.toLowerCase() === lower) return term;
        }
      }
    }
    return null;
  }

  function highlightTextNode(textNode, pattern) {
    const text = textNode.textContent;
    pattern.lastIndex = 0;

    const fragment = document.createDocumentFragment();
    let lastIndex = 0;
    let match;

    while ((match = pattern.exec(text)) !== null) {
      if (match.index > lastIndex) {
        fragment.appendChild(document.createTextNode(text.slice(lastIndex, match.index)));
      }

      const matchText = match[0];
      const term = findTermForMatch(matchText);

      if (term) {
        const span = document.createElement('span');
        span.className = 'gh-glossary-highlight';
        span.textContent = matchText;
        span.setAttribute('data-gh-glossary', term.id);
        span.setAttribute('tabindex', '0');
        span.setAttribute('role', 'button');
        span.setAttribute('aria-label', `${matchText}: ${term.simple}`);
        span.style.setProperty('--gh-glossary-color', term.color || '#4CAF50');

        span.addEventListener('mouseenter', () => showTooltip(term, span));
        span.addEventListener('mouseleave', () => scheduleHide());
        span.addEventListener('focus', () => showTooltip(term, span));
        span.addEventListener('blur', () => scheduleHide());
        span.addEventListener('click', (e) => {
          e.stopPropagation();
          showTooltip(term, span);
        });
        span.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            showTooltip(term, span);
          }
          if (e.key === 'Escape') {
            scheduleHide();
          }
        });

        fragment.appendChild(span);
      } else {
        fragment.appendChild(document.createTextNode(matchText));
      }

      lastIndex = match.index + matchText.length;
    }

    if (lastIndex < text.length) {
      fragment.appendChild(document.createTextNode(text.slice(lastIndex)));
    }

    if (fragment.childNodes.length > 1 || (fragment.childNodes.length === 1 && fragment.firstChild.nodeType !== Node.TEXT_NODE)) {
      textNode.parentNode.replaceChild(fragment, textNode);
    }
  }

  // ============================
  // DOM監視（動的コンテンツ対応）
  // ============================
  let processingScheduled = false;

  function observeDOM() {
    const observer = new MutationObserver((mutations) => {
      if (processingScheduled) return;
      processingScheduled = true;
      requestAnimationFrame(() => {
        processingScheduled = false;
        for (const mutation of mutations) {
          for (const node of mutation.addedNodes) {
            if (node.nodeType === Node.ELEMENT_NODE) {
              // ツールチップ自身を無視
              if (node.id === 'gh-glossary-tooltip') continue;
              if (!node.classList?.contains('gh-glossary-highlight')) {
                processTextNodes(node);
              }
            }
          }
        }
      });
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true
    });
  }

  // ============================
  // メッセージ受信（popup/backgroundから）
  // ============================
  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg.type === 'TOGGLE_ENABLED') {
      isEnabled = msg.enabled;
      if (!isEnabled) {
        // ハイライトを全て削除
        document.querySelectorAll('.gh-glossary-highlight').forEach(el => {
          el.replaceWith(document.createTextNode(el.textContent));
        });
        if (tooltip) tooltip.classList.remove('visible');
      } else {
        processTextNodes(document.body);
      }
      sendResponse({ ok: true });
    }
    return false;
  });

  // 起動
  init();
})();
