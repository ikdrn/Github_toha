/**
 * generate_icons.js
 * Node.jsでPNGアイコンを生成するスクリプト（開発時使用）
 *
 * 使用方法: node generate_icons.js
 *
 * 注意: このファイルはアイコン生成用のヘルパーです。
 * 実際の拡張機能は icons/ フォルダのPNGファイルを使用します。
 * SVGアイコンは icons/icon.svg として保存されます。
 */

const svgIcon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#1E40AF"/>
      <stop offset="100%" stop-color="#2563EB"/>
    </linearGradient>
  </defs>
  <rect width="128" height="128" rx="28" fill="url(#bg)"/>
  <text x="64" y="82" font-size="72" text-anchor="middle" font-family="sans-serif">📖</text>
</svg>`;

console.log(svgIcon);
