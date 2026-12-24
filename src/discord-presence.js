const { Client } = require('@xhayper/discord-rpc');

function formatClock(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';

  const totalSeconds = Math.floor(seconds);
  const minutes = Math.floor(totalSeconds / 60);
  const remainder = String(totalSeconds % 60).padStart(2, '0');
  return `${minutes}:${remainder}`;
}

class DiscordPresence {
  constructor(clientId) {
    this.clientId = clientId;
    this.client = null;
    this.ready = false;
    this.latest = null;
    this.lastPublishedKey = '';
    this.lastPublishedAt = 0;
    this.reconnectTimer = null;
    this.stopped = false;
  }

  start() {
    if (!this.clientId) {
      console.info('Discord Rich Presence is waiting for a Discord application ID.');
      return;
    }

    this.stopped = false;
    this.connect();
  }

  connect() {
    if (this.stopped || this.client) return;

    const client = new Client({ clientId: this.clientId });
    this.client = client;
    client.on('ready', () => {
      if (this.client !== client) return;
      this.ready = true;
      this.publish(true);
      console.info('Connected to the local Discord client.');
    });
    client.on('disconnected', () => {
      if (this.client !== client) return;
      this.ready = false;
      this.client = null;
      this.scheduleReconnect();
    });
    client.on('error', (error) => {
      console.warn(`Discord Rich Presence error: ${error.message}`);
    });

    client.login().catch((error) => {
      if (this.client === client) {
        this.client = null;
        this.ready = false;
        client.destroy().catch(() => {});
        this.scheduleReconnect();
      }
      console.info(`Discord Rich Presence is unavailable: ${error.message}`);
    });
  }

  scheduleReconnect() {
    if (this.stopped || this.reconnectTimer) return;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, 10_000);
    this.reconnectTimer.unref?.();
  }

  update(metadata) {
    this.latest = metadata;
    this.publish(false);
  }

  publish(force) {
    if (!this.ready || !this.client?.user || !this.latest) return;

    const track = this.latest;
    const title = track.title || 'YouTube Music';
    const artist = track.artist || 'YouTube Music';
    const duration = Number(track.duration) || 0;
    const position = Number(track.currentTime) || 0;
    const paused = Boolean(track.paused);
    const cover = /^https:\/\//i.test(track.cover || '') ? track.cover : undefined;
    const activityKey = `${title}\u0000${artist}\u0000${track.cover || ''}\u0000${paused}`;
    const now = Date.now();

    if (!force && activityKey === this.lastPublishedKey && now - this.lastPublishedAt < 15_000) {
      return;
    }

    const activity = {
      name: 'YouTube Music',
      type: 2,
      details: title.slice(0, 128),
      state: `${artist} · ${formatClock(position)} / ${formatClock(duration)}`.slice(0, 128),
      largeImageText: `${title} — ${artist}`.slice(0, 128),
      instance: false,
    };

    if (cover) activity.largeImageKey = cover;

    if (!paused && duration > 0) {
      const nowMs = Date.now();
      activity.startTimestamp = nowMs - position * 1000;
      activity.endTimestamp = nowMs + (duration - position) * 1000;
    }

    this.client.user.setActivity(activity).catch((error) => {
      console.warn(`Could not update Discord Rich Presence: ${error.message}`);
    });
    this.lastPublishedKey = activityKey;
    this.lastPublishedAt = now;
  }

  stop() {
    this.stopped = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.client) {
      this.client.destroy().catch(() => {});
      this.client = null;
    }
    this.ready = false;
  }
}

module.exports = { DiscordPresence };
