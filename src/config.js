const fs = require('node:fs');
const path = require('node:path');
const { app } = require('electron');

const DEFAULT_DISCORD_CLIENT_ID = '1585649031202471959';
const DEFAULT_ACTIVE_THEME = 'christmas';
const THEME_DEFAULTS_VERSION = 1;

function getConfigPath() {
  return path.join(app.getPath('userData'), 'config.json');
}

function loadConfig() {
  const configPath = getConfigPath();
  let stored = {};

  try {
    stored = JSON.parse(fs.readFileSync(configPath, 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') {
      console.warn(`Could not read app settings: ${error.message}`);
    }
  }

  const needsThemeDefaultMigration = stored.themeDefaultsVersion !== THEME_DEFAULTS_VERSION;
  const config = {
    discordClientId: process.env.DISCORD_CLIENT_ID
      || stored.discordClientId
      || DEFAULT_DISCORD_CLIENT_ID,
    activeTheme: needsThemeDefaultMigration
      ? DEFAULT_ACTIVE_THEME
      : (typeof stored.activeTheme === 'string' ? stored.activeTheme : DEFAULT_ACTIVE_THEME),
    themeDefaultsVersion: THEME_DEFAULTS_VERSION,
  };

  if (!fs.existsSync(configPath) || needsThemeDefaultMigration) {
    fs.mkdirSync(path.dirname(configPath), { recursive: true });
    fs.writeFileSync(configPath, `${JSON.stringify(config, null, 2)}\n`, 'utf8');
  }

  return config;
}

function saveConfig(updates) {
  const configPath = getConfigPath();
  const config = { ...loadConfig(), ...updates };
  fs.mkdirSync(path.dirname(configPath), { recursive: true });
  fs.writeFileSync(configPath, `${JSON.stringify(config, null, 2)}\n`, 'utf8');
  return config;
}

module.exports = { getConfigPath, loadConfig, saveConfig };
