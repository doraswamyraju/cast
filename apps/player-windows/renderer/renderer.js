const viewPair = document.getElementById('view-pair');
const viewStandby = document.getElementById('view-standby');
const viewSuspended = document.getElementById('view-suspended');
const viewStage = document.getElementById('view-stage');

const pairForm = document.getElementById('pair-form');
const pairingInput = document.getElementById('pairing-code');
const serverUrlInput = document.getElementById('server-url');
const pairBtn = document.getElementById('pair-btn');
const pairError = document.getElementById('pair-error');

const standbyDevice = document.getElementById('standby-device');
const standbyStatus = document.getElementById('standby-status');
const suspendedDevice = document.getElementById('suspended-device');

const stageImg = document.getElementById('stage-img');
const stageVideo = document.getElementById('stage-video');
const singleMonitorBar = document.getElementById('single-monitor-bar');

const btnSync = document.getElementById('btn-sync');
const btnFs = document.getElementById('btn-fs');
const btnUnpair = document.getElementById('btn-unpair');

let currentSnapshot = null;
let playlist = [];
let playlistSignature = '';
let currentIndex = 0;
let slotTimer = null;
let slotStartedAt = 0;
let activeItem = null;

function showOnly(targetView) {
  [viewPair, viewStandby, viewSuspended, viewStage].forEach((el) => {
    el.classList.toggle('hidden', el !== targetView);
  });
}

function stopPlayback() {
  if (slotTimer) {
    clearTimeout(slotTimer);
    slotTimer = null;
  }
  activeItem = null;
  stageVideo.pause();
  stageVideo.removeAttribute('src');
  stageVideo.load();
  stageVideo.classList.add('hidden');
  stageImg.classList.add('hidden');
}

function advanceSlot(completedItem) {
  if (slotTimer) {
    clearTimeout(slotTimer);
    slotTimer = null;
  }

  if (completedItem) {
    const durationPlayedSec = Math.max(
      1,
      Math.round((Date.now() - slotStartedAt) / 1000)
    );
    window.jciPlayer.recordEvent({
      campaignId: completedItem.campaignId,
      creativeId: completedItem.creativeId,
      eventType: 'COMPLETED',
      durationPlayedSec,
    });
  }

  if (playlist.length === 0) {
    stopPlayback();
    return;
  }

  currentIndex = (currentIndex + 1) % playlist.length;
  playCurrentSlot();
}

function playCurrentSlot() {
  if (!currentSnapshot || !currentSnapshot.paired || currentSnapshot.suspended) {
    stopPlayback();
    return;
  }

  if (playlist.length === 0) {
    stopPlayback();
    showOnly(viewStandby);
    return;
  }

  if (slotTimer) {
    clearTimeout(slotTimer);
    slotTimer = null;
  }

  const item = playlist[currentIndex % playlist.length];
  activeItem = item;
  slotStartedAt = Date.now();

  showOnly(viewStage);

  window.jciPlayer.recordEvent({
    campaignId: item.campaignId,
    creativeId: item.creativeId,
    eventType: 'STARTED',
  });

  const mediaSrc = item.localUrl || item.url;

  if (item.type === 'VIDEO') {
    stageImg.classList.add('hidden');
    stageVideo.classList.remove('hidden');
    stageVideo.src = mediaSrc;
    stageVideo.currentTime = 0;
    stageVideo.play().catch(() => {
      // Fallback advance if codec/file fails
      slotTimer = setTimeout(() => advanceSlot(item), 3000);
    });

    // Safety fallback timer in case video stalls
    const fallbackMs = Math.max(item.durationSec, 30) * 1000 + 8000;
    slotTimer = setTimeout(() => advanceSlot(item), fallbackMs);
  } else {
    stageVideo.pause();
    stageVideo.classList.add('hidden');
    stageImg.classList.remove('hidden');
    stageImg.src = mediaSrc;

    const durationMs = Math.max(5, item.durationSec || 15) * 1000;
    slotTimer = setTimeout(() => advanceSlot(item), durationMs);
  }
}

stageVideo.addEventListener('ended', () => {
  if (activeItem) advanceSlot(activeItem);
});

stageVideo.addEventListener('error', () => {
  if (activeItem) {
    const failed = activeItem;
    slotTimer = setTimeout(() => advanceSlot(failed), 2000);
  }
});

stageImg.addEventListener('error', () => {
  if (activeItem) {
    const failed = activeItem;
    slotTimer = setTimeout(() => advanceSlot(failed), 2000);
  }
});

function applySnapshot(snapshot) {
  currentSnapshot = snapshot;

  if (!serverUrlInput.value && snapshot.serverUrl) {
    serverUrlInput.value = snapshot.serverUrl;
  }

  singleMonitorBar.classList.toggle(
    'hidden',
    snapshot.displayMode !== 'single-monitor'
  );

  if (!snapshot.paired) {
    stopPlayback();
    playlist = [];
    playlistSignature = '';
    showOnly(viewPair);
    return;
  }

  const deviceLabel = snapshot.deviceInfo
    ? `${snapshot.deviceInfo.name} • ${snapshot.deviceInfo.businessName} (${snapshot.deviceInfo.area})`
    : 'Connected Display';

  if (snapshot.suspended) {
    stopPlayback();
    suspendedDevice.textContent = deviceLabel;
    showOnly(viewSuspended);
    return;
  }

  const incoming = Array.isArray(snapshot.playlist) ? snapshot.playlist : [];
  const nextSig = incoming
    .map((i) => `${i.campaignId}:${i.creativeId}:${i.localUrl}:${i.durationSec}`)
    .join('|');

  if (incoming.length === 0) {
    stopPlayback();
    playlist = [];
    playlistSignature = '';
    standbyDevice.textContent = `${deviceLabel} • ${snapshot.displayLabel}`;
    standbyStatus.textContent = snapshot.isOnline
      ? 'Online • Waiting for active scheduled campaigns...'
      : `Offline • ${snapshot.lastError || 'Reconnecting to server...'}`;
    showOnly(viewStandby);
    return;
  }

  if (nextSig !== playlistSignature) {
    const wasEmpty = playlist.length === 0;
    playlist = incoming;
    playlistSignature = nextSig;
    if (currentIndex >= playlist.length) {
      currentIndex = 0;
    }
    if (wasEmpty || !activeItem) {
      playCurrentSlot();
    }
  } else if (!activeItem) {
    playCurrentSlot();
  }
}

pairForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  pairError.classList.add('hidden');
  pairBtn.disabled = true;
  pairBtn.textContent = 'Connecting...';

  try {
    const result = await window.jciPlayer.pair({
      pairingCode: pairingInput.value,
      serverUrl: serverUrlInput.value,
    });
    if (!result.ok) {
      pairError.textContent = result.error || 'Pairing failed.';
      pairError.classList.remove('hidden');
    } else {
      pairingInput.value = '';
    }
  } catch (err) {
    pairError.textContent = err instanceof Error ? err.message : 'Pairing failed.';
    pairError.classList.remove('hidden');
  } finally {
    pairBtn.disabled = false;
    pairBtn.textContent = 'Connect Display';
  }
});

btnSync.addEventListener('click', () => {
  void window.jciPlayer.syncNow();
});

btnFs.addEventListener('click', () => {
  void window.jciPlayer.toggleFullscreen();
});

btnUnpair.addEventListener('click', () => {
  if (window.confirm('Unpair this Windows Display Player?')) {
    void window.jciPlayer.unpair();
  }
});

window.jciPlayer.onSnapshot(applySnapshot);
window.jciPlayer.getSnapshot().then(applySnapshot);
