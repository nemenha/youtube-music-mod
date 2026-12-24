const { ipcRenderer } = require('electron');

function readText(root, selectors) {
  for (const selector of selectors) {
    const element = root.querySelector(selector);
    const value = element?.textContent?.trim();
    if (value) return value;
  }
  return '';
}

function readTrack() {
  const playerBar = document.querySelector('ytmusic-player-bar');
  const mediaMetadata = navigator.mediaSession?.metadata;
  const video = document.querySelector('video');
  const title = mediaMetadata?.title
    || readText(playerBar || document, [
      '.title.ytmusic-player-bar',
      '.title',
      'yt-formatted-string.title',
    ]);
  const artist = mediaMetadata?.artist
    || readText(playerBar || document, [
      '.subtitle.ytmusic-player-bar',
      '.subtitle',
      'yt-formatted-string.subtitle',
    ]);
  const artwork = mediaMetadata?.artwork?.at(-1)?.src;
  const image = playerBar?.querySelector('img.image, img') || document.querySelector('ytmusic-player-bar img');

  return {
    title,
    artist,
    cover: artwork || image?.currentSrc || image?.src || '',
    currentTime: video?.currentTime || 0,
    duration: Number.isFinite(video?.duration) ? video.duration : 0,
    paused: video ? video.paused : true,
  };
}

let lastPayload = '';
let lastSentAt = 0;

function reportTrack() {
  const metadata = readTrack();
  if (!metadata.title && !metadata.artist) return;

  const now = Date.now();
  const payload = JSON.stringify({
    ...metadata,
    currentTime: Math.floor(metadata.currentTime),
  });
  if (payload === lastPayload && now - lastSentAt < 1000) return;

  lastPayload = payload;
  lastSentAt = now;
  ipcRenderer.send('player:metadata', metadata);
}

document.addEventListener('DOMContentLoaded', () => {
  reportTrack();
  window.setInterval(reportTrack, 1000);
  new MutationObserver(reportTrack).observe(document.documentElement, {
    subtree: true,
    childList: true,
    characterData: true,
  });
});
