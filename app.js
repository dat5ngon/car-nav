// Car Nav -- Main app (UI wiring, preferences, recent destinations)
// Depends on: map.js (loaded after this file)

var MAX_RECENT = 20;
var searchDebounce = null;

var prefs = loadPrefs();

// ── DOM helper ──
var $ = function(id) { return document.getElementById(id); };

// ══════════════════════════════════════════════════════════════
//  Preferences (localStorage)
// ══════════════════════════════════════════════════════════════

function loadPrefs() {
    try {
        var saved = localStorage.getItem('cn_prefs');
        if (saved) return JSON.parse(saved);
    } catch (e) { /* ignore */ }
    return {
        satelliteView: false
    };
}

function savePrefs() {
    localStorage.setItem('cn_prefs', JSON.stringify(prefs));
}

// ══════════════════════════════════════════════════════════════
//  Recent destinations (localStorage)
// ══════════════════════════════════════════════════════════════

function loadRecent() {
    try {
        var saved = localStorage.getItem('cn_recent');
        if (saved) return JSON.parse(saved);
    } catch (e) { /* ignore */ }
    return [];
}

function saveRecent(list) {
    localStorage.setItem('cn_recent', JSON.stringify(list));
}

function addRecent(place) {
    var list = loadRecent();
    list = list.filter(function(r) { return r.placeId !== place.placeId; });
    list.unshift(place);
    if (list.length > MAX_RECENT) list = list.slice(0, MAX_RECENT);
    saveRecent(list);
}

// ══════════════════════════════════════════════════════════════
//  Favourites (localStorage)
// ══════════════════════════════════════════════════════════════

var MAX_FAVOURITES = 12;

// Default icons for common favourite types
var FAV_ICONS = {
    home: '🏠',
    work: '🏢',
    gym: '🏋️',
    school: '🏫',
    custom: '⭐'
};

function loadFavourites() {
    try {
        var saved = localStorage.getItem('cn_favourites');
        if (saved) return JSON.parse(saved);
    } catch (e) { /* ignore */ }
    return [];
}

function saveFavourites(list) {
    localStorage.setItem('cn_favourites', JSON.stringify(list));
}

function addFavourite(place, label, icon) {
    var list = loadFavourites();
    // Avoid duplicates by lat/lng
    list = list.filter(function(f) {
        return !(Math.abs(f.lat - place.lat) < 0.0001 && Math.abs(f.lng - place.lng) < 0.0001);
    });
    list.push({
        name: place.name,
        address: place.address || '',
        lat: place.lat,
        lng: place.lng,
        label: label || place.name,
        icon: icon || FAV_ICONS.custom
    });
    if (list.length > MAX_FAVOURITES) list = list.slice(-MAX_FAVOURITES);
    saveFavourites(list);
}

/** Remove a favourite and offer Undo, which puts it back in the same position */
function removeFavourite(index, message) {
    var list = loadFavourites();
    var removed = list.splice(index, 1)[0];
    saveFavourites(list);
    if (!removed) return;
    showToast(message, null, { label: 'Undo', onClick: function() {
        var current = loadFavourites();
        var exists = current.some(function(f) {
            return Math.abs(f.lat - removed.lat) < 0.0001 && Math.abs(f.lng - removed.lng) < 0.0001;
        });
        if (!exists) {
            current.splice(Math.min(index, current.length), 0, removed);
            saveFavourites(current);
        }
        if ($('fav-modal').style.display === 'flex') showFavModal();
        updateFavButtonState();
        showToast('Favourite restored');
    }});
}

// Track the last destination for the "save to fav" button
var lastRouteDest = null;

// ══════════════════════════════════════════════════════════════
//  Toast notifications
// ══════════════════════════════════════════════════════════════

var toastTimer = null;
// action: optional { label, onClick } button (e.g. Undo); toasts with an action stay 5s instead of 3s
function showToast(msg, type, action) {
    var el = $('toast');
    el.textContent = msg;
    if (action) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'toast-action';
        btn.textContent = action.label;
        btn.onclick = function() {
            clearTimeout(toastTimer);
            el.className = 'toast';
            action.onClick();
        };
        el.appendChild(btn);
    }
    el.className = 'toast show' + (type ? ' ' + type : '') + (action ? ' has-action' : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function() {
        el.className = 'toast';
    }, action ? 5000 : 3000);
}

// ══════════════════════════════════════════════════════════════
//  Formatting helpers
// ══════════════════════════════════════════════════════════════

function escapeHtml(str) {
    var div = document.createElement('div');
    div.appendChild(document.createTextNode(str));
    return div.innerHTML;
}

function formatDuration(seconds) {
    seconds = Math.round(seconds);
    if (seconds < 60) return seconds + ' sec';
    var mins = Math.round(seconds / 60);
    if (mins < 60) return mins + ' min';
    var hrs = Math.floor(mins / 60);
    var remainMins = mins % 60;
    if (remainMins === 0) return hrs + ' hr';
    return hrs + ' hr ' + remainMins + ' min';
}

function formatDistance(meters) {
    meters = Math.round(meters);
    if (meters < 1000) return meters + ' m';
    return (meters / 1000).toFixed(1) + ' km';
}

// ══════════════════════════════════════════════════════════════
//  Menu
// ══════════════════════════════════════════════════════════════

function openMenu() {
    $('menu-overlay').style.display = 'block';
    $('side-menu').classList.add('open');
    syncMenuChecks();
}

function closeMenu() {
    $('menu-overlay').style.display = 'none';
    $('side-menu').classList.remove('open');
}

function syncMenuChecks() {
    $('satellite-check').className = 'menu-check' + (prefs.satelliteView ? ' checked' : '');
}

// ══════════════════════════════════════════════════════════════
//  Recent destinations modal
// ══════════════════════════════════════════════════════════════

function showRecentModal() {
    var list = loadRecent();
    var container = $('recent-list');

    if (list.length === 0) {
        container.innerHTML = '<p class="empty-state">No recent destinations</p>';
    } else {
        container.innerHTML = '';
        list.forEach(function(item) {
            var el = document.createElement('div');
            el.className = 'recent-item';
            el.innerHTML =
                '<div class="recent-item-icon">' +
                    '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2">' +
                        '<circle cx="12" cy="12" r="10"/>' +
                        '<polyline points="12,6 12,12 16,14"/>' +
                    '</svg>' +
                '</div>' +
                '<div class="recent-item-text">' +
                    '<div class="recent-item-name">' + escapeHtml(item.name) + '</div>' +
                    '<div class="recent-item-address">' + escapeHtml(item.address) + '</div>' +
                '</div>';

            el.addEventListener('click', function() {
                navigateToRecent(item);
            });

            container.appendChild(el);
        });
    }

    $('recent-modal').style.display = 'flex';
}

// ══════════════════════════════════════════════════════════════
//  Suggestions panel (favourites + history on focus)
// ══════════════════════════════════════════════════════════════

var suggestionsVisible = false;

function showSuggestionsPanel() {
    var panel = $('suggestions-panel');
    renderFavGrid();
    renderHistoryList();
    panel.style.display = 'block';
    suggestionsVisible = true;
}

function hideSuggestionsPanel() {
    $('suggestions-panel').style.display = 'none';
    suggestionsVisible = false;
}

function renderFavGrid() {
    var container = $('fav-grid');
    var favs = loadFavourites();
    container.innerHTML = '';

    if (favs.length === 0) {
        // Show placeholder text
        var empty = document.createElement('div');
        empty.className = 'fav-tile add-fav';
        empty.innerHTML = '<div class="fav-tile-icon">＋</div><div class="fav-tile-name">Add fav</div>';
        empty.title = 'Search a place first, then save it as favourite';
        container.appendChild(empty);
        return;
    }

    favs.forEach(function(fav, idx) {
        var tile = document.createElement('div');
        tile.className = 'fav-tile';
        tile.title = fav.name + (fav.address ? '\n' + fav.address : '');
        tile.innerHTML =
            '<div class="fav-tile-icon">' + fav.icon + '</div>' +
            '<div class="fav-tile-name">' + escapeHtml(fav.label) + '</div>';

        tile.addEventListener('click', function() {
            hideSuggestionsPanel();
            navigateToRecent(fav);
        });

        container.appendChild(tile);
    });
}

function renderHistoryList() {
    var container = $('history-list');
    var recent = loadRecent();
    container.innerHTML = '';

    if (recent.length === 0) {
        container.innerHTML = '<div style="padding:0.5rem;color:var(--text-muted);font-size:0.8rem;">No recent searches</div>';
        return;
    }

    // Show up to 8 recent items
    recent.slice(0, 8).forEach(function(item) {
        var el = document.createElement('div');
        el.className = 'history-item';
        el.innerHTML =
            '<div class="history-item-icon">' +
                '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2">' +
                    '<circle cx="12" cy="12" r="10"/>' +
                    '<polyline points="12,6 12,12 16,14"/>' +
                '</svg>' +
            '</div>' +
            '<div class="history-item-text">' +
                '<div class="history-item-name">' + escapeHtml(item.name) + '</div>' +
                '<div class="history-item-address">' + escapeHtml(item.address || '') + '</div>' +
            '</div>';

        el.addEventListener('click', function() {
            hideSuggestionsPanel();
            navigateToRecent(item);
        });

        container.appendChild(el);
    });
}

// ══════════════════════════════════════════════════════════════
//  Favourites modal (edit / remove)
// ══════════════════════════════════════════════════════════════

function showFavModal() {
    var list = loadFavourites();
    var container = $('fav-edit-list');

    if (list.length === 0) {
        container.innerHTML = '<p class="empty-state">No favourites yet.<br>Search a destination and tap ★ to save it.</p>';
    } else {
        container.innerHTML = '';
        list.forEach(function(fav, idx) {
            var el = document.createElement('div');
            el.className = 'fav-edit-item';
            el.innerHTML =
                '<div class="fav-edit-item-icon">' + fav.icon + '</div>' +
                '<div class="fav-edit-item-text">' +
                    '<div class="fav-edit-item-name">' + escapeHtml(fav.label) + '</div>' +
                    '<div class="fav-edit-item-address">' + escapeHtml(fav.address || fav.name) + '</div>' +
                '</div>' +
                '<button class="icon-btn" title="Remove">' +
                    '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2">' +
                        '<line x1="18" y1="6" x2="6" y2="18"/>' +
                        '<line x1="6" y1="6" x2="18" y2="18"/>' +
                    '</svg>' +
                '</button>';

            el.querySelector('.icon-btn').addEventListener('click', function() {
                removeFavourite(idx, 'Favourite removed');
                showFavModal(); // re-render
            });

            container.appendChild(el);
        });
    }

    $('fav-modal').style.display = 'flex';
}

// ══════════════════════════════════════════════════════════════
//  Save to favourites prompt
// ══════════════════════════════════════════════════════════════

/**
 * Update the save-fav button appearance based on whether the current
 * destination is already a favourite (solid star) or not (outline star).
 */
function updateFavButtonState() {
    var btn = $('save-fav-btn');
    if (!btn || !lastRouteDest) return;

    var favs = loadFavourites();
    var isFav = favs.some(function(f) {
        return Math.abs(f.lat - lastRouteDest.lat) < 0.0001 &&
               Math.abs(f.lng - lastRouteDest.lng) < 0.0001;
    });

    var svg = btn.querySelector('svg');
    if (isFav) {
        btn.classList.add('is-favourite');
        btn.title = 'Remove from favourites';
        if (svg) {
            svg.setAttribute('fill', '#f5a623');
            svg.setAttribute('stroke', '#f5a623');
        }
    } else {
        btn.classList.remove('is-favourite');
        btn.title = 'Save to favourites';
        if (svg) {
            svg.setAttribute('fill', 'none');
            svg.setAttribute('stroke', '#888');
        }
    }
}

function promptSaveFavourite() {
    if (!lastRouteDest) {
        showToast('No destination to save', 'error');
        return;
    }

    // Check if already a favourite -- if so, remove it (toggle)
    var favs = loadFavourites();
    var favIdx = -1;
    favs.forEach(function(f, i) {
        if (Math.abs(f.lat - lastRouteDest.lat) < 0.0001 &&
            Math.abs(f.lng - lastRouteDest.lng) < 0.0001) {
            favIdx = i;
        }
    });

    if (favIdx >= 0) {
        removeFavourite(favIdx, 'Removed from favourites');
        updateFavButtonState();
        return;
    }

    // Show the add-favourite dialog
    showFavAddDialog(lastRouteDest);
}

// ══════════════════════════════════════════════════════════════
//  Confirm dialog (replaces browser confirm/alert)
// ══════════════════════════════════════════════════════════════

function showConfirmDialog(title, message, onConfirm, okLabel) {
    var modal = $('confirm-modal');
    $('confirm-title').textContent = title;
    $('confirm-message').textContent = message;

    var okBtn = $('confirm-ok-btn');
    var newOkBtn = okBtn.cloneNode(true);
    okBtn.parentNode.replaceChild(newOkBtn, okBtn);
    newOkBtn.id = 'confirm-ok-btn';
    newOkBtn.textContent = okLabel || 'OK';
    newOkBtn.className = 'btn btn-primary';
    newOkBtn.addEventListener('click', function() {
        modal.style.display = 'none';
        if (onConfirm) onConfirm();
    });

    $('confirm-cancel-btn').onclick = function() { modal.style.display = 'none'; };
    $('confirm-close-btn').onclick = function() { modal.style.display = 'none'; };

    modal.style.display = 'flex';
}

// ══════════════════════════════════════════════════════════════
//  Add favourite dialog (replaces browser prompt)
// ══════════════════════════════════════════════════════════════

var selectedFavIcon = '⭐';

function showFavAddDialog(place) {
    var modal = $('fav-add-modal');
    var labelInput = $('fav-label-input');
    labelInput.value = place.name || '';
    selectedFavIcon = '⭐';

    // Reset icon selection
    var iconBtns = document.querySelectorAll('.fav-icon-option');
    iconBtns.forEach(function(btn) {
        btn.classList.remove('selected');
        if (btn.getAttribute('data-icon') === '⭐') {
            btn.classList.add('selected');
        }
    });

    modal.style.display = 'flex';
    labelInput.focus();
    labelInput.select();
}

function initFavAddDialog() {
    // Icon picker
    var iconBtns = document.querySelectorAll('.fav-icon-option');
    iconBtns.forEach(function(btn) {
        btn.addEventListener('click', function() {
            iconBtns.forEach(function(b) { b.classList.remove('selected'); });
            btn.classList.add('selected');
            selectedFavIcon = btn.getAttribute('data-icon');
        });
    });

    // Save button
    $('fav-add-save-btn').addEventListener('click', function() {
        var label = $('fav-label-input').value.trim();
        if (!label && lastRouteDest) label = lastRouteDest.name;
        if (!label) label = 'Favourite';

        addFavourite(lastRouteDest, label, selectedFavIcon);
        showToast('Saved to favourites ★');
        updateFavButtonState();
        $('fav-add-modal').style.display = 'none';

        // Re-open the Edit Favourites modal so the list is up to date
        showFavModal();
    });

    // Cancel / close
    $('fav-add-cancel-btn').addEventListener('click', function() {
        $('fav-add-modal').style.display = 'none';
    });
    $('fav-add-close-btn').addEventListener('click', function() {
        $('fav-add-modal').style.display = 'none';
    });

    // Enter key to save
    $('fav-label-input').addEventListener('keydown', function(e) {
        if (e.key === 'Enter') {
            $('fav-add-save-btn').click();
        }
    });
}

// ══════════════════════════════════════════════════════════════
//  Event wiring
// ══════════════════════════════════════════════════════════════

// Dropdown panels sit right under the search bar; track its real height
function syncBarBottom() {
    var bar = $('search-bar');
    if (bar.style.display === 'none') return;
    document.documentElement.style.setProperty('--bar-bottom', Math.ceil(bar.getBoundingClientRect().bottom) + 'px');
}

document.addEventListener('DOMContentLoaded', function() {
    // Init map immediately (no API key needed)
    initMap();
    syncBarBottom();
    window.addEventListener('resize', syncBarBottom);

    var fromDebounce = null;

    // ── "From" (origin) search ──
    $('from-input').addEventListener('input', function() {
        var val = this.value;
        $('clear-from').style.display = val ? 'flex' : 'none';

        if (val) {
            hideSuggestionsPanel();
        }

        clearTimeout(fromDebounce);
        fromDebounce = setTimeout(function() {
            searchPlaces(val, 'from');
        }, 400);
    });

    $('from-input').addEventListener('keydown', function(e) {
        if (e.key === 'Enter') {
            clearTimeout(fromDebounce);
            searchPlaces(this.value, 'from');
            hideSuggestionsPanel();
        }
    });

    $('from-input').addEventListener('focus', function() {
        if (!this.value) {
            hideSearchResults();
            showSuggestionsPanel();
        }
    });

    $('clear-from').addEventListener('click', function() {
        clearCustomOrigin();
        hideSearchResults();
    });

    // ── "To" (destination) search ──
    $('search-input').addEventListener('input', function() {
        var val = this.value;
        $('clear-search').style.display = val ? 'flex' : 'none';

        if (val) {
            hideSuggestionsPanel();
        }

        clearTimeout(searchDebounce);
        searchDebounce = setTimeout(function() {
            searchPlaces(val, 'to');
        }, 400);
    });

    $('search-input').addEventListener('keydown', function(e) {
        if (e.key === 'Enter') {
            clearTimeout(searchDebounce);
            searchPlaces(this.value, 'to');
            hideSuggestionsPanel();
        }
    });

    $('search-input').addEventListener('focus', function() {
        if (!this.value) {
            hideSearchResults();
            showSuggestionsPanel();
        }
    });

    $('clear-search').addEventListener('click', function() {
        $('search-input').value = '';
        $('clear-search').style.display = 'none';
        hideSearchResults();

        if (destMarker) {
            map.removeLayer(destMarker);
            destMarker = null;
        }
        if (routeLine) {
            map.removeLayer(routeLine);
            routeLine = null;
        }
        $('route-panel').style.display = 'none';
    });

    // ── Swap origin ↔ destination ──
    $('swap-btn').addEventListener('click', swapOriginDest);

    // Close search results / suggestions when clicking outside
    document.addEventListener('click', function(e) {
        var results = $('search-results');
        var searchBar = $('search-bar');
        var sugPanel = $('suggestions-panel');
        var isInside = results.contains(e.target) || searchBar.contains(e.target) || sugPanel.contains(e.target);
        if (!isInside) {
            hideSearchResults();
            hideSuggestionsPanel();
        }
    });

    // ── Route panel ──
    $('start-nav-btn').addEventListener('click', startNavigation);
    $('cancel-route-btn').addEventListener('click', function() {
        if (destMarker) { map.removeLayer(destMarker); destMarker = null; }
        if (routeLine) { map.removeLayer(routeLine); routeLine = null; }
        if (originMarker) { map.removeLayer(originMarker); originMarker = null; }
        customOrigin = null;
        routeSteps = [];
        $('route-panel').style.display = 'none';
        $('search-bar').style.display = 'flex';
        $('search-input').value = '';
        $('clear-search').style.display = 'none';
        $('from-input').value = '';
        $('clear-from').style.display = 'none';
    });

    // ── Navigation panel ──
    $('stop-nav-btn').addEventListener('click', stopNavigation);

    // ── My location FAB ──
    $('my-location-btn').addEventListener('click', function() {
        centerOnUser(true);
        this.classList.add('active');
        var btn = this;
        setTimeout(function() {
            btn.classList.remove('active');
        }, 1000);
    });

    // ── Side menu ──
    $('menu-btn').addEventListener('click', openMenu);
    $('close-menu-btn').addEventListener('click', closeMenu);
    $('menu-overlay').addEventListener('click', closeMenu);

    $('menu-satellite').addEventListener('click', function() {
        toggleSatelliteView();
        syncMenuChecks();
        closeMenu();
    });
    $('menu-recent').addEventListener('click', function() {
        closeMenu();
        showRecentModal();
    });
    $('menu-favourites').addEventListener('click', function() {
        closeMenu();
        showFavModal();
    });

    // ── Save to favourites (from route panel) ──
    $('save-fav-btn').addEventListener('click', promptSaveFavourite);

    // ── Recent modal ──
    $('close-recent-btn').addEventListener('click', function() {
        $('recent-modal').style.display = 'none';
    });
    $('clear-recent-btn').addEventListener('click', function() {
        var cleared = loadRecent();
        saveRecent([]);
        $('recent-list').innerHTML = '<p class="empty-state">No recent destinations</p>';
        showToast('Recent destinations cleared', null, { label: 'Undo', onClick: function() {
            // Keep anything added since the clear, then the restored entries
            var added = loadRecent();
            var merged = added.concat(cleared.filter(function(r) {
                return !added.some(function(a) { return a.placeId === r.placeId; });
            })).slice(0, MAX_RECENT);
            saveRecent(merged);
            if ($('recent-modal').style.display !== 'none') showRecentModal();
            showToast('Recent destinations restored');
        }});
    });

    // ── Favourites modal ──
    $('close-fav-modal-btn').addEventListener('click', function() {
        $('fav-modal').style.display = 'none';
    });

    // ── Google Drive sync ──
    $('menu-sync-backup').addEventListener('click', function() {
        closeMenu();
        syncExport();
    });
    $('menu-sync-restore').addEventListener('click', function() {
        closeMenu();
        syncImport();
    });

    // ── Init favourite add dialog ──
    initFavAddDialog();

    // ── Import from Google Maps ──
    $('import-gmap-btn').addEventListener('click', function() {
        $('fav-modal').style.display = 'none';
        showGmapImportDialog();
    });
    $('gmap-import-close-btn').addEventListener('click', function() {
        $('gmap-import-modal').style.display = 'none';
    });
    $('gmap-import-cancel-btn').addEventListener('click', function() {
        $('gmap-import-modal').style.display = 'none';
    });
    $('gmap-import-ok-btn').addEventListener('click', function() {
        importFromGmapLink();
    });
    $('gmap-link-input').addEventListener('keydown', function(e) {
        if (e.key === 'Enter') importFromGmapLink();
    });
});

// ══════════════════════════════════════════════════════════════
//  Google Maps link import
// ══════════════════════════════════════════════════════════════

function showGmapImportDialog() {
    $('gmap-link-input').value = '';
    $('gmap-import-modal').style.display = 'flex';
    $('gmap-link-input').focus();
}

/**
 * Parse a Google Maps URL and extract coordinates + place name.
 *
 * Supported formats:
 *   https://www.google.com/maps/place/Place+Name/@21.028,105.854,15z/...
 *   https://www.google.com/maps/@21.028,105.854,15z
 *   https://www.google.com/maps?q=21.028,105.854
 *   https://maps.google.com/maps?q=21.028,105.854
 *   https://www.google.com/maps/place/...!3d21.028!4d105.854...
 *   https://maps.app.goo.gl/... (short links -- will try to extract from redirect)
 */
function parseGmapUrl(url) {
    url = url.trim();
    var lat, lng, name;

    // Pattern 1: /@lat,lng,zoom
    var atMatch = url.match(/@(-?\d+\.?\d*),(-?\d+\.?\d*)/);
    if (atMatch) {
        lat = parseFloat(atMatch[1]);
        lng = parseFloat(atMatch[2]);
    }

    // Pattern 2: ?q=lat,lng or &q=lat,lng
    if (!lat) {
        var qMatch = url.match(/[?&]q=(-?\d+\.?\d*),(-?\d+\.?\d*)/);
        if (qMatch) {
            lat = parseFloat(qMatch[1]);
            lng = parseFloat(qMatch[2]);
        }
    }

    // Pattern 3: !3d(lat)!4d(lng) in the URL path
    if (!lat) {
        var dMatch = url.match(/!3d(-?\d+\.?\d*)!4d(-?\d+\.?\d*)/);
        if (dMatch) {
            lat = parseFloat(dMatch[1]);
            lng = parseFloat(dMatch[2]);
        }
    }

    // Extract place name from /place/Name/ segment
    var placeMatch = url.match(/\/place\/([^/@]+)/);
    if (placeMatch) {
        name = decodeURIComponent(placeMatch[1].replace(/\+/g, ' '));
    }

    if (lat && lng && !isNaN(lat) && !isNaN(lng)) {
        return { lat: lat, lng: lng, name: name || '' };
    }

    return null;
}

/**
 * Check if a URL is a short Google Maps link that needs resolving.
 */
function isShortGmapLink(url) {
    return /^https?:\/\/(maps\.app\.goo\.gl|goo\.gl\/maps)\//i.test(url);
}

/**
 * Resolve a short Google Maps link by following redirects via a CORS proxy.
 * Returns a promise that resolves to the full URL.
 */
function resolveShortLink(shortUrl) {
    // Use allorigins.win as a CORS proxy to follow the redirect
    var proxyUrl = 'https://api.allorigins.win/raw?url=' + encodeURIComponent(shortUrl);

    return fetch(proxyUrl)
        .then(function(res) {
            // The proxy follows redirects and returns the final page content
            // We can get the final URL from the response URL, or parse the HTML for og:url / canonical
            var text = res.text();
            return text;
        })
        .then(function(html) {
            // Try to extract the canonical/og:url from the HTML which contains the full Google Maps URL
            var ogMatch = html.match(/content="(https:\/\/www\.google\.com\/maps\/[^"]+)"/);
            if (ogMatch) return ogMatch[1];

            // Try meta refresh or redirect URL
            var refreshMatch = html.match(/url=(https:\/\/www\.google\.com\/maps\/[^"&]+)/i);
            if (refreshMatch) return refreshMatch[1];

            // Try any google maps URL in the page
            var anyMatch = html.match(/(https:\/\/www\.google\.com\/maps\/place\/[^"'\s]+)/);
            if (anyMatch) return anyMatch[1];

            // Try coordinates pattern anywhere in the HTML
            var coordMatch = html.match(/(https:\/\/www\.google\.com\/maps[^"'\s]*@-?\d+\.\d+,-?\d+\.\d+[^"'\s]*)/);
            if (coordMatch) return coordMatch[1];

            return null;
        });
}

function importFromGmapLink() {
    var url = $('gmap-link-input').value.trim();
    if (!url) {
        showToast('Please paste a Google Maps link', 'error');
        return;
    }

    // Handle short links by resolving them first
    if (isShortGmapLink(url)) {
        $('gmap-import-modal').style.display = 'none';
        showToast('Resolving short link...');

        resolveShortLink(url)
            .then(function(fullUrl) {
                if (!fullUrl) {
                    showToast('Could not resolve short link. Try pasting the full URL from your browser.', 'error');
                    return;
                }
                processGmapUrl(fullUrl);
            })
            .catch(function() {
                showToast('Could not resolve short link. Try pasting the full URL from your browser.', 'error');
            });
        return;
    }

    var parsed = parseGmapUrl(url);
    if (!parsed) {
        showToast('Could not parse coordinates from this link', 'error');
        return;
    }

    $('gmap-import-modal').style.display = 'none';
    showToast('Importing place...');
    processGmapParsed(parsed);
}

function processGmapUrl(url) {
    var parsed = parseGmapUrl(url);
    if (!parsed) {
        showToast('Could not parse coordinates from the resolved link', 'error');
        return;
    }
    showToast('Importing place...');
    processGmapParsed(parsed);
}

function processGmapParsed(parsed) {

    // Use Nominatim reverse geocoding to get address
    var reverseUrl = 'https://nominatim.openstreetmap.org/reverse?' + new URLSearchParams({
        lat: parsed.lat,
        lon: parsed.lng,
        format: 'json',
        addressdetails: '1'
    });

    fetch(reverseUrl, { headers: { 'Accept-Language': 'en' } })
        .then(function(res) { return res.json(); })
        .then(function(data) {
            var placeName = parsed.name || (data.name || data.display_name.split(',')[0]);
            var address = data.display_name || '';

            var place = {
                name: placeName,
                address: address,
                lat: parsed.lat,
                lng: parsed.lng
            };

            // Show the favourite add dialog pre-filled
            lastRouteDest = place;
            showFavAddDialog(place);
        })
        .catch(function() {
            // Even if reverse geocoding fails, still allow saving with parsed data
            var place = {
                name: parsed.name || 'Imported place',
                address: '',
                lat: parsed.lat,
                lng: parsed.lng
            };
            lastRouteDest = place;
            showFavAddDialog(place);
        });
}
