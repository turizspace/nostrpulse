---
permalink: /js/relays-backend.js
layout: none
---

// Backend API configuration (matches statistics.js)
const RELAYS_API_BASE_URL = 'http://localhost:3000/api/v1';
const RELAYS_API_POLL_INTERVAL = 120000; // 120 seconds for relays data

let relaysCache = [];
let relaysCacheTimestamp = 0;
let tableSortColumn = 'status';
let tableSortAscending = false;

window.addEventListener('load', () => {
  window.tab = document.getElementById("tab") || { value: "relays" };
  window.relayFilters = document.getElementById("relay-filters");
  window.nip11Nips = document.getElementById("nip11-nips");
  window.relaySort = document.getElementById("relay-sort");
  window.connectRelaysBtn = document.getElementById("connectNewRelays");
  window.eventFilters = document.getElementById("event-filters") || { hidden: true };
  window.kindFilter = document.getElementById("kind-filter") || { value: "all" };
  window.pubkeyFilter = document.getElementById("pubkey-filter") || {
    value: "",
    setAttribute: function(){},
    removeAttribute: function(){},
    focus: function(){},
  };
  window.degreeFilter = document.getElementById("degree-filter") || {
    value: "0",
    setAttribute: function(){},
    removeAttribute: function(){},
  };
  window.output = document.getElementById("output");
  window.expandedEvent = "";

  // Fetch relays from backend on load and set up polling
  fetchRelaysFromBackend();
  startRelaysPolling();
});

/**
 * Fetch relays data from backend API
 * Backend is the single source of truth for all relay metrics
 */
async function fetchRelaysFromBackend() {
  try {
    console.log('[Relays Backend] Fetching relays from ' + RELAYS_API_BASE_URL);
    
    const response = await fetch(RELAYS_API_BASE_URL + '/relays', {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      },
      credentials: 'omit'
    });

    if (!response.ok) {
      console.error('[Relays Backend] API error:', response.status, response.statusText);
      return false;
    }

    const data = await response.json();
    console.log('[Relays Backend] Received relays:', data.total, 'total,', data.active, 'active');

    // Transform backend data to frontend format
    relaysCache = (data.relays || []).map(r => ({
      url: r.url,
      id: r.id,
      tried: r.connected ? Date.now() : -1,
      connected: r.connected,
      answered: r.events > 0,
      events: r.events || 0,
      wrongKind: 0,
      invalid: 0,
      msg: "",
      latencies: r.latency ? [r.latency] : [],
      activeUsers: new Set(),
      eventsByKind: r.kindDistribution || {},
      eventsList: [],
      connectedAt: r.updated_at,
      firstEventAt: r.updated_at,
      nip11: r.nip11 || null,
      isDiscovered: r.is_discovered || false,
      health_score: r.health_score || 0,
      uptime: r.uptime || 0
    }));

    relaysCacheTimestamp = Date.now();
    updateNip11Options();
    update();
    return true;
  } catch (error) {
    console.error('[Relays Backend] Fetch error:', error);
    return false;
  }
}

/**
 * Start polling the backend for updated relay data every 120 seconds
 */
function startRelaysPolling() {
  setInterval(() => {
    fetchRelaysFromBackend();
  }, RELAYS_API_POLL_INTERVAL);
}

/**
 * Hide "Connect New Relays" button - relays are managed server-side now
 */
function connectRelays() {
  console.log('[Relays Backend] Relay connections managed by backend');
  // No-op - relays are discovered and managed by backend collector
}

function sortRelaysTableBy(column) {
  if (tableSortColumn === column) {
    tableSortAscending = !tableSortAscending;
  } else {
    tableSortColumn = column;
    tableSortAscending = false;
  }
  setDirty();
}

function relaysTable() {
  // Hide the "Connect New Relays" button - backend manages discovery
  if (window.connectRelaysBtn) {
    window.connectRelaysBtn.hidden = true;
  }
  
  // Start with all relays from backend cache
  let filteredRelays = relaysCache.slice();
  
  // Allow text search filter from header
  if (window._relayTextFilter && window._relayTextFilter.length) {
    const searchTerm = window._relayTextFilter.toLowerCase();
    filteredRelays = filteredRelays.filter(r => 
      r.url.toLowerCase().includes(searchTerm)
    );
  }

  // Supported NIPs filter
  const selectedNip = (window.nip11Nips && window.nip11Nips.value) ? window.nip11Nips.value : 'all';
  if (selectedNip && selectedNip !== 'all') {
    filteredRelays = filteredRelays.filter(r => 
      r.nip11 && r.nip11.supported_nips && r.nip11.supported_nips.includes(parseInt(selectedNip))
    );
  }

  // Sorting (from dropdown)
  const sortBy = (window.relaySort && window.relaySort.value) ? window.relaySort.value : 'default';
  if (sortBy && sortBy !== 'default') {
    switch (sortBy) {
      case 'latency':
        filteredRelays.sort((a, b) => {
          const aLatency = a.latencies.length > 0 ? a.latencies[0] : Infinity;
          const bLatency = b.latencies.length > 0 ? b.latencies[0] : Infinity;
          return aLatency - bLatency;
        });
        break;
      case 'activeUsers':
        filteredRelays.sort((a, b) => b.activeUsers.size - a.activeUsers.size);
        break;
      case 'payment_required':
        filteredRelays.sort((a, b) => {
          const aPayment = a.nip11?.payment_required ? 1 : 0;
          const bPayment = b.nip11?.payment_required ? 1 : 0;
          return bPayment - aPayment;
        });
        break;
      case 'auth_required':
        filteredRelays.sort((a, b) => {
          const aAuth = a.nip11?.auth_required ? 1 : 0;
          const bAuth = b.nip11?.auth_required ? 1 : 0;
          return bAuth - aAuth;
        });
        break;
      case 'max_limit':
        filteredRelays.sort((a, b) => (b.nip11?.limitation?.max_message_length || 0) - (a.nip11?.limitation?.max_message_length || 0));
        break;
      case 'max_subscriptions':
        filteredRelays.sort((a, b) => (b.nip11?.limitation?.max_subscriptions || 0) - (a.nip11?.limitation?.max_subscriptions || 0));
        break;
      case 'created_at_lower_limit':
        filteredRelays.sort((a, b) => (b.nip11?.limitation?.created_at_lower_limit || 0) - (a.nip11?.limitation?.created_at_lower_limit || 0));
        break;
    }
  }

  // Table column sorting
  filteredRelays.sort((a, b) => {
    let aVal, bVal;
    switch (tableSortColumn) {
      case 'url':
        aVal = a.url;
        bVal = b.url;
        break;
      case 'status':
        aVal = a.connected ? 1 : (a.answered ? 0.5 : 0);
        bVal = b.connected ? 1 : (b.answered ? 0.5 : 0);
        break;
      case 'events':
        aVal = a.events;
        bVal = b.events;
        break;
      case 'users':
        aVal = a.activeUsers.size;
        bVal = b.activeUsers.size;
        break;
      case 'latency':
        aVal = a.latencies.length > 0 ? a.latencies[0] : Infinity;
        bVal = b.latencies.length > 0 ? b.latencies[0] : Infinity;
        break;
      case 'connected':
        aVal = a.connectedAt ? new Date(a.connectedAt).getTime() : 0;
        bVal = b.connectedAt ? new Date(b.connectedAt).getTime() : 0;
        break;
      default:
        return 0;
    }

    if (aVal < bVal) return tableSortAscending ? -1 : 1;
    if (aVal > bVal) return tableSortAscending ? 1 : -1;
    return 0;
  });

  const tableRows = filteredRelays.map((r, idx) => {
    const eventKindsStr = Object.entries(r.eventsByKind)
      .sort(([, a], [, b]) => b - a)
      .slice(0, 3)
      .map(([kind]) => kind)
      .join(', ');

    const statusClass = r.connected ? 'online' : (r.answered ? 'partial' : 'offline');
    const statusText = r.connected ? 'Connected' : (r.answered ? 'Receiving' : 'Offline');
    
    const avgLatency = r.latencies.length > 0 
      ? (r.latencies.reduce((sum, l) => sum + l, 0) / r.latencies.length).toFixed(0)
      : 'N/A';

    return `
      <tr onclick="showRelayDetails('${r.id || idx}')">
        <td class="text-center">${idx + 1}</td>
        <td>${r.url}</td>
        <td class="text-center"><span class="status-badge ${statusClass}">${statusText}</span></td>
        <td class="text-right">${r.events}</td>
        <td class="text-right">${r.activeUsers.size}</td>
        <td class="text-right">${avgLatency}</td>
        <td class="text-center">${r.connectedAt ? formatDuration(Date.now() - new Date(r.connectedAt).getTime()) : 'N/A'}</td>
        <td>${eventKindsStr}</td>
      </tr>
    `;
  }).join('');

  const sortIndicator = (column) => {
    if (tableSortColumn !== column) return '';
    return tableSortAscending ? ' ↑' : ' ↓';
  };

  return `
    <div class="relays-table-container">
      <table class="relays-table">
        <thead>
          <tr>
            <th class="text-center">#</th>
            <th class="sortable" onclick="sortRelaysTableBy('url')">Relay URL${sortIndicator('url')}</th>
            <th class="text-center sortable" onclick="sortRelaysTableBy('status')">Status${sortIndicator('status')}</th>
            <th class="text-right sortable" onclick="sortRelaysTableBy('events')">Events${sortIndicator('events')}</th>
            <th class="text-right sortable" onclick="sortRelaysTableBy('users')">Active Users${sortIndicator('users')}</th>
            <th class="text-right sortable" onclick="sortRelaysTableBy('latency')">Avg Latency${sortIndicator('latency')}</th>
            <th class="text-center sortable" onclick="sortRelaysTableBy('connected')">Connected Time${sortIndicator('connected')}</th>
            <th>Top Kinds</th>
          </tr>
        </thead>
        <tbody>
          ${tableRows}
        </tbody>
      </table>
    </div>
    <div class="relay-info-notes">
      <p><sup>1</sup> Data collected by backend from ${relaysCache.length} monitored relays via NIP-65 discovery.</p>
      <p><sup>2</sup> Status indicates relay connection state: Connected (active), Receiving (events available), or Offline (not responding).</p>
      <p><sup>3</sup> Last updated: ${new Date(relaysCacheTimestamp).toLocaleTimeString()}</p>
    </div>
    <div style='margin:8px'>
      Total: ${relaysCache.length} relays. ${relaysCache.filter(r => r.connected).length} connected. ${relaysCache.filter(r => r.events > 0).length} active.
    </div>
  `;
}

function setDirty() {
  update();
}

function update() {
  const outputElement = window.output;
  if (!outputElement) return;

  const scrollTop = outputElement.scrollTop;
  outputElement.innerHTML = relaysTable();

  // Restore scroll position
  if (scrollTop > 0) {
    outputElement.scrollTop = scrollTop;
  }
}

function showRelayDetails(idx) {
  const relay = relaysCache[idx] || relaysCache.find(r => r.id === idx);
  if (!relay) return;

  const eventKinds = Object.entries(relay.eventsByKind)
    .sort((a, b) => b[1] - a[1])
    .map(([kind, count]) => {
      const kindName = getKindName(parseInt(kind));
      return `<tr onclick="showRelayEventsByKind('${relay.id || idx}', ${kind})"><td>${kind}</td><td>${kindName}</td><td class="text-right">${count}</td></tr>`;
    })
    .join('');

  const avgLatency = relay.latencies.length > 0 
    ? (relay.latencies.reduce((sum, l) => sum + l, 0) / relay.latencies.length).toFixed(0)
    : 'N/A';

  const modalHtml = `
    <div id="relay-modal" onclick="closeRelayModal(event)">
      <div class="modal-content" onclick="event.stopPropagation()">
        <span class="close" onclick="closeRelayModal()">&times;</span>
        ${relay.nip11 ? `
          <div class="nip11-info modern-modal" style="margin-bottom:2em;">
            ${relay.nip11.banner ? `<div class="nip11-banner"><img src="${escapeHTML(relay.nip11.banner)}" alt="Relay Banner" style="max-width:100%;border-radius:8px;margin-bottom:1em"></div>` : '<div class="nip11-banner" style="height:40px;background:#eee;border-radius:8px;margin-bottom:1em;text-align:center;line-height:40px;color:#aaa">No banner</div>'}
            <div style="display:flex;align-items:center;gap:1em;margin-bottom:1em">
              ${relay.nip11.icon ? `<img src="${escapeHTML(relay.nip11.icon)}" alt="Relay Icon" class="nip11-icon" style="width:48px;height:48px;border-radius:50%;">` : '<span class="nip11-icon" style="width:48px;height:48px;display:inline-block;background:#eee;border-radius:50%;text-align:center;line-height:48px;color:#aaa">No icon</span>'}
              <div>
                <div style="font-size:1.3em;font-weight:600;">${relay.nip11.name ? escapeHTML(relay.nip11.name) : '<span style="color:#aaa">Unknown</span>'}</div>
                ${relay.nip11.software ? `<div style="font-size:0.95em;color:#666">${escapeHTML(relay.nip11.software)}</div>` : ''}
                ${relay.nip11.version ? `<div style="font-size:0.95em;color:#666">v${escapeHTML(relay.nip11.version)}</div>` : ''}
              </div>
            </div>
            ${relay.nip11.description ? `<div style="margin-bottom:1em;color:#444">${escapeHTML(relay.nip11.description)}</div>` : ''}
            ${relay.nip11.pubkey ? `<div style="margin-bottom:0.5em"><strong>Pubkey:</strong> <code>${escapeHTML(relay.nip11.pubkey)}</code></div>` : ''}
            ${relay.nip11.contact ? `<div style="margin-bottom:0.5em"><strong>Contact:</strong> <a href="${escapeHTML(relay.nip11.contact)}" target="_blank">${escapeHTML(relay.nip11.contact)}</a></div>` : ''}
            ${relay.nip11.limitation ? `<div style="margin-bottom:0.5em"><strong>Limitations:</strong><ul style='margin:0.5em 0 0 1em;padding:0;list-style:disc;'>${Object.entries(relay.nip11.limitation).map(([k,v]) => `<li><span style='font-weight:500'>${escapeHTML(k)}</span>: <span style='color:#007bff'>${escapeHTML(String(v))}</span></li>`).join('')}</ul></div>` : ''}
            ${relay.nip11.retention ? `<div style="margin-bottom:0.5em"><strong>Retention:</strong> <code>${escapeHTML(JSON.stringify(relay.nip11.retention,null,2))}</code></div>` : ''}
            ${relay.nip11.payment_url ? `<div style="margin-bottom:0.5em"><strong>Payment URL:</strong> <a href="${escapeHTML(relay.nip11.payment_url)}" target="_blank">${escapeHTML(relay.nip11.payment_url)}</a></div>` : ''}
            ${relay.nip11.bolt11 ? `<div style="margin-bottom:0.5em"><strong>Payment (bolt11):</strong> <code>${escapeHTML(relay.nip11.bolt11)}</code></div>` : ''}
            ${relay.nip11.supported_nips ? `<div style="margin-bottom:0.5em"><strong>Supported NIPs:</strong> <span class="nip11-nips">${relay.nip11.supported_nips.map(nip => `<span class="nip-badge">NIP-${nip}</span>`).join(' ')}</span></div>` : ''}
            <details style="margin-top:1em"><summary>Raw NIP-11 JSON</summary><pre style="background:#f8f9fa;border-radius:6px;padding:8px;font-size:12px;overflow-x:auto">${escapeHTML(JSON.stringify(relay.nip11,null,2))}</pre></details>
          </div>
        ` : ''}
        <h2>${relay.url}</h2>
        <div class="relay-stats">
          <div class="stat-item">
            <div class="stat-label">Status</div>
            <div class="stat-value ${relay.connected ? 'online' : 'offline'}">
              ${relay.connected ? 'Online' : 'Offline'}
            </div>
          </div>
          <div class="stat-item">
            <div class="stat-label">Events Seen</div>
            <div class="stat-value">${relay.events}</div>
          </div>
          <div class="stat-item">
            <div class="stat-label">Active Users</div>
            <div class="stat-value">${relay.activeUsers.size}</div>
          </div>
          <div class="stat-item">
            <div class="stat-label">Avg Latency</div>
            <div class="stat-value">${avgLatency}ms</div>
          </div>
          <div class="stat-item">
            <div class="stat-label">Connected Time</div>
            <div class="stat-value">${relay.connectedAt ? formatDuration(Date.now() - new Date(relay.connectedAt).getTime()) : 'N/A'}</div>
          </div>
        </div>
        <h3>Event Kinds Breakdown <small style="color:#6c757d">(Click to view events)</small></h3>
        <div class="kinds-table-container">
          <table class="kinds-table">
            <thead><tr><th>Kind</th><th>Name</th><th>Count</th></tr></thead>
            <tbody>
              ${eventKinds.length > 0 ? eventKinds : '<tr><td colspan="3">No events received yet</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;

  const existingModal = document.getElementById('relay-modal');
  if (existingModal) {
    existingModal.remove();
  }

  document.body.insertAdjacentHTML('beforeend', modalHtml);
}

function closeRelayModal(event) {
  if (event && event.target.id !== 'relay-modal') return;
  const modal = document.getElementById('relay-modal');
  if (modal) modal.remove();
}

function getKindName(kind) {
  const kindNames = {
    0: 'Metadata',
    1: 'Text Note',
    2: 'Relay Recommendation',
    3: 'Contacts',
    4: 'Encrypted Direct Message',
    5: 'Event Deletion',
    6: 'Repost',
    7: 'Reaction',
    30: 'Chess (PGN)',
    40: 'Channel Creation',
    41: 'Channel Metadata',
    42: 'Channel Message',
    43: 'Channel Hide Message',
    44: 'Channel Mute User',
    60: 'Ride Sharing',
    1059: 'Gift Wrap',
    1984: 'Reporting',
    9734: 'Zap Request',
    9735: 'Zap',
    10000: 'Mute List',
    10001: 'Pin List',
    10002: 'Relay List Metadata',
    22820: 'WebRTC Connection',
    22955: 'WebRTC Signaling',
    30000: 'Categorized People',
    30001: 'Categorized Bookmarks',
    30023: 'Long-form Content'
  };
  return kindNames[kind] || `Kind ${kind}`;
}

function formatDuration(ms) {
  const seconds = Math.floor(ms / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);

  if (days > 0) return `${days}d`;
  if (hours > 0) return `${hours}h`;
  if (minutes > 0) return `${minutes}m`;
  return `${seconds}s`;
}

function escapeHTML(str) {
  const p = document.createElement("p");
  p.appendChild(document.createTextNode(str));
  return p.innerHTML;
}

function updateNip11Options() {
  if (!window.nip11Nips) return;

  const allNips = new Set();
  relaysCache.forEach(relay => {
    if (relay.nip11 && relay.nip11.supported_nips) {
      relay.nip11.supported_nips.forEach(nip => allNips.add(nip));
    }
  });

  const nipOptions = Array.from(allNips)
    .sort((a, b) => a - b)
    .map(nip => `<option value="${nip}">NIP-${nip}</option>`)
    .join('');

  window.nip11Nips.innerHTML = '<option value="all" selected>Any NIP</option>' + nipOptions;
}

// Expose header search function
window.applyRelaySearch = function(query) {
  try {
    window._relayTextFilter = query;
    setDirty();
  } catch (e) {
    console.error('Error applying relay search:', e);
  }
};
