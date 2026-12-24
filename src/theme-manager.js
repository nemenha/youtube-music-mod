const fs = require('node:fs');
const path = require('node:path');
const { app } = require('electron');
const { saveConfig } = require('./config');

const BUILT_IN_THEMES = [
  { id: 'default', name: 'YouTube Music Default' },
  { id: 'christmas', name: 'Christmas' },
  { id: 'catppuccin-mocha', name: 'Catppuccin Mocha' },
  { id: 'dracula', name: 'Dracula' },
  { id: 'nord', name: 'Nord' },
  { id: 'rose-pine', name: 'Rose Pine' },
  { id: 'pitch-black', name: 'Pitch Black' },
  { id: 'gruvbox', name: 'Gruvbox' },
  { id: 'frosted-aurora', name: 'Frosted Aurora' },
  { id: 'tokyo-night', name: 'Tokyo Night' },
];

const MAX_THEME_BYTES = 512 * 1024;
const LIQUID_GLASS_CSS = `
html:root {
  --ytm-glass-surface: color-mix(in srgb, var(--yt-music-surface, var(--ytmusic-color-black2, #20212a)) 72%, transparent);
  --ytm-glass-raised: color-mix(in srgb, var(--yt-music-raised, var(--ytmusic-color-black1, #292b36)) 88%, transparent);
  --ytm-glass-edge: color-mix(in srgb, var(--yt-music-accent, #aebcff) 18%, rgba(255, 255, 255, .12));
  --ytm-spring: cubic-bezier(.2, 1.25, .35, 1);
  --ytmusic-nav-bar: var(--ytm-glass-surface) !important;
  --ytmusic-player-bar-background: var(--ytm-glass-surface) !important;
  --ytmusic-menu-popup-background: var(--ytm-glass-raised) !important;
  --ytmusic-search-background: var(--ytm-glass-raised) !important;
  --paper-dialog-background-color: var(--ytm-glass-raised) !important;
}

@supports (animation-timing-function: linear(0, 1)) {
  html:root {
    --ytm-spring: linear(0, .1191 5%, .3677 10%, .6285 15%, .8398 20%, .9809 25%, 1.0563 30%, 1.0823 35%, 1.0778 40%, 1.0589 45%, 1.0367 50%, 1.0176 55%, 1.0041 60%, .9964 65%, .9932 70%, .9931 75%, .9944 80%, .9963 85%, .998 90%, .9992 95%, 1 100%);
  }
}

html body {
  color: var(--yt-music-text, var(--ytmusic-text-primary, #f4f4f4)) !important;
  background: var(--yt-music-background, var(--yt-music-bg, var(--ytmusic-background, #14151b))) !important;
  background-attachment: fixed !important;
}

ytmusic-app,
ytmusic-app-layout,
ytmusic-player-page,
.background-gradient {
  background: transparent !important;
}

/* Keep glass on the navigation and player surfaces, with square edges. */
#nav-bar-background,
ytmusic-nav-bar,
#player-bar-background,
ytmusic-player-bar,
#guide-wrapper,
#mini-guide-background {
  background: var(--ytm-glass-surface) !important;
  -webkit-backdrop-filter: blur(18px) saturate(145%) !important;
  backdrop-filter: blur(18px) saturate(145%) !important;
  border-color: var(--ytm-glass-edge) !important;
  border-radius: 0 !important;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, .06) !important;
}

ytmusic-search-box,
ytmusic-menu-popup-renderer,
ytmusic-multi-page-menu-renderer,
tp-yt-paper-dialog {
  background: var(--ytm-glass-raised) !important;
  -webkit-backdrop-filter: blur(18px) saturate(150%) !important;
  backdrop-filter: blur(18px) saturate(150%) !important;
  border: 1px solid var(--ytm-glass-edge) !important;
  border-radius: 8px !important;
  box-shadow: 0 18px 42px rgba(0, 0, 0, .24) !important;
}

/* Leave YouTube Music's cards, buttons, chips, and song art in their native shape. */
ytmusic-two-row-item-renderer,
ytmusic-responsive-list-item-renderer {
  background: transparent !important;
  border: 1px solid transparent !important;
  border-radius: 0 !important;
  box-shadow: none !important;
  transform-origin: center left;
}

ytmusic-two-row-item-renderer img,
ytmusic-responsive-list-item-renderer img,
ytmusic-player-bar img,
ytmusic-player-page img {
  border-radius: 0 !important;
}

ytmusic-menu-service-item-renderer,
ytmusic-menu-navigation-item-renderer {
  border-radius: 4px !important;
}

ytmusic-chip-cloud-chip-renderer[is-selected] a {
  background: var(--yt-music-accent, #aebcff) !important;
  color: var(--yt-music-bg, #14151b) !important;
}

#progress-bar.ytmusic-player-bar {
  --paper-slider-active-color: var(--yt-music-progress, var(--yt-music-accent, #aebcff)) !important;
  --paper-slider-knob-color: var(--yt-music-accent-2, var(--yt-music-accent, #aebcff)) !important;
  --paper-slider-knob-start-color: var(--yt-music-accent-2, var(--yt-music-accent, #aebcff)) !important;
}

*::-webkit-scrollbar { width: 10px; height: 10px; }
*::-webkit-scrollbar-track,
*::-webkit-scrollbar-corner { background: transparent !important; }
*::-webkit-scrollbar-thumb {
  background: color-mix(in srgb, var(--yt-music-accent, #aebcff) 42%, transparent) !important;
  background-clip: padding-box !important;
  border: 3px solid transparent !important;
  border-radius: 2px !important;
}

@media (prefers-reduced-motion: no-preference) {
  ytmusic-two-row-item-renderer,
  ytmusic-responsive-list-item-renderer,
  ytmusic-two-row-item-renderer img,
  ytmusic-responsive-list-item-renderer img,
  ytmusic-menu-service-item-renderer,
  ytmusic-menu-navigation-item-renderer,
  ytmusic-search-box,
  tp-yt-paper-icon-button,
  tp-yt-paper-button {
    transition:
      transform 480ms var(--ytm-spring),
      background-color 260ms ease,
      border-color 260ms ease,
      box-shadow 320ms ease,
      filter 320ms ease !important;
  }

  ytmusic-two-row-item-renderer:hover,
  ytmusic-responsive-list-item-renderer:hover {
    transform: translate3d(3px, -2px, 0) scale(1.012);
    background: color-mix(in srgb, var(--yt-music-surface, #292b36) 55%, transparent) !important;
    border-color: color-mix(in srgb, var(--yt-music-accent, #aebcff) 22%, transparent) !important;
  }

  ytmusic-two-row-item-renderer:hover img,
  ytmusic-responsive-list-item-renderer:hover img {
    transform: scale(1.035);
    filter: saturate(1.08) brightness(1.035);
    will-change: transform;
  }

  ytmusic-menu-service-item-renderer:hover,
  ytmusic-menu-navigation-item-renderer:hover {
    background-color: color-mix(in srgb, var(--yt-music-accent, #aebcff) 12%, transparent) !important;
  }

  ytmusic-search-box:hover {
    border-color: color-mix(in srgb, var(--yt-music-accent, #aebcff) 45%, transparent) !important;
    box-shadow: 0 8px 24px color-mix(in srgb, var(--yt-music-accent, #aebcff) 12%, transparent) !important;
  }

}

@media (prefers-reduced-motion: reduce) {
  ytmusic-two-row-item-renderer,
  ytmusic-responsive-list-item-renderer,
  ytmusic-two-row-item-renderer img,
  ytmusic-responsive-list-item-renderer img,
  ytmusic-menu-service-item-renderer,
  ytmusic-menu-navigation-item-renderer,
  ytmusic-search-box,
  tp-yt-paper-icon-button,
  tp-yt-paper-button { transition: none !important; }
}
`;

function displayNameFromFilename(filename) {
  return path.basename(filename, '.css')
    .replace(/-\d+$/, '')
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function safeThemeSlug(filename) {
  const slug = path.basename(filename, path.extname(filename))
    .normalize('NFKD')
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return slug || 'custom-theme';
}

class ThemeManager {
  constructor(getWindow, activeTheme = 'christmas') {
    this.getWindow = getWindow;
    this.directory = path.join(app.getPath('userData'), 'themes');
    this.activeTheme = activeTheme;
    this.insertedCssKey = null;
    fs.mkdirSync(this.directory, { recursive: true });

    if (!this.getAvailableThemes().some((theme) => theme.id === this.activeTheme)) {
      this.activeTheme = 'christmas';
      saveConfig({ activeTheme: this.activeTheme });
    }
  }

  getAvailableThemes() {
    let files = [];
    try {
      files = fs.readdirSync(this.directory, { withFileTypes: true })
        .filter((entry) => entry.isFile() && entry.name.toLowerCase().endsWith('.css'))
        .map((entry) => entry.name);
    } catch (error) {
      console.warn(`Could not list imported themes: ${error.message}`);
    }

    return [
      ...BUILT_IN_THEMES,
      ...files.map((filename) => ({
        id: `custom:${filename}`,
        name: displayNameFromFilename(filename),
      })),
    ];
  }

  getThemeCss(themeId) {
    if (themeId === 'default') return LIQUID_GLASS_CSS;
    if (BUILT_IN_THEMES.some((theme) => theme.id === themeId)) {
      return `${fs.readFileSync(path.join(__dirname, 'themes', `${themeId}.css`), 'utf8')}\n${LIQUID_GLASS_CSS}`;
    }

    const match = /^custom:([a-zA-Z0-9_-]+\.css)$/.exec(themeId);
    if (!match) throw new Error('That theme is not available.');
    const themePath = path.join(this.directory, match[1]);
    const stats = fs.statSync(themePath);
    if (!stats.isFile() || stats.size > MAX_THEME_BYTES) {
      throw new Error('The imported theme is missing or larger than 512 KB.');
    }
    return `${fs.readFileSync(themePath, 'utf8')}\n${LIQUID_GLASS_CSS}`;
  }

  async select(themeId) {
    if (!this.getAvailableThemes().some((theme) => theme.id === themeId)) {
      throw new Error('That theme is not available.');
    }
    this.activeTheme = themeId;
    saveConfig({ activeTheme: themeId });
    await this.applyToCurrentPage();
  }

  async importCss(sourcePath) {
    if (path.extname(sourcePath).toLowerCase() !== '.css') {
      throw new Error('Choose a CSS theme file.');
    }
    const stats = await fs.promises.stat(sourcePath);
    if (!stats.isFile() || stats.size <= 0 || stats.size > MAX_THEME_BYTES) {
      throw new Error('Choose a CSS file between 1 byte and 512 KB.');
    }

    const css = await fs.promises.readFile(sourcePath, 'utf8');
    if (!css.trim()) throw new Error('The selected CSS file is empty.');

    const slug = safeThemeSlug(sourcePath);
    const filename = `${slug}-${Date.now()}.css`;
    const destination = path.join(this.directory, filename);
    await fs.promises.writeFile(destination, css, { flag: 'wx' });
    return { id: `custom:${filename}`, name: displayNameFromFilename(filename) };
  }

  resetDocument() {
    this.insertedCssKey = null;
  }

  async applyToCurrentPage() {
    const window = this.getWindow();
    if (!window || window.isDestroyed()) return;

    const contents = window.webContents;
    let currentUrl;
    try {
      currentUrl = new URL(contents.getURL());
    } catch {
      return;
    }

    if (currentUrl.hostname !== 'music.youtube.com') {
      this.insertedCssKey = null;
      return;
    }

    const previousCssKey = this.insertedCssKey;
    const css = this.getThemeCss(this.activeTheme);
    const nextCssKey = await contents.insertCSS(css);
    this.insertedCssKey = nextCssKey;

    if (previousCssKey) {
      try {
        await contents.removeInsertedCSS(previousCssKey);
      } catch {
        // Navigation can invalidate the previous document's CSS key.
      }
    }
  }
}

module.exports = { ThemeManager };
