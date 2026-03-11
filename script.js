// Global variables for Map
let map, marker, activeInputId;
let recentLocations = JSON.parse(localStorage.getItem('recentLocations') || '[]');
let searchTimeout = null;

// --- Leaflet Map Initialization (replaces Google Maps) ---

function openLocationModal(inputId) {
    activeInputId = inputId;
    const modal = document.getElementById('location-modal');
    if (!modal) return;

    modal.style.display = 'flex';
    document.body.style.overflow = 'hidden';

    // Give the browser time to render the modal before initializing map
    setTimeout(() => {
        if (!map) {
            initModalMap();
        } else {
            map.invalidateSize(); // Recalculate map size when modal re-opens
        }
    }, 100);

    renderHistory();

    const targetInput = document.getElementById(inputId);
    if (targetInput && targetInput.value) {
        const modalSearch = document.getElementById('modal-search');
        if (modalSearch) {
            modalSearch.value = targetInput.value;
            handleSearch(targetInput.value);
        }
    } else {
        tryGeolocation();
    }
}

function closeLocationModal() {
    const modal = document.getElementById('location-modal');
    if (modal) {
        modal.style.display = 'none';
        document.body.style.overflow = '';
    }
}

function initModalMap() {
    const mapElement = document.getElementById('map-element');
    if (!mapElement) return;

    const defaultPos = [20.5937, 78.9629]; // India center

    // Create Leaflet map with OpenStreetMap tiles (free, no API key)
    map = L.map(mapElement, {
        center: defaultPos,
        zoom: 12,
        zoomControl: true
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        maxZoom: 19
    }).addTo(map);

    // Custom teal marker icon
    const tealIcon = L.divIcon({
        className: 'custom-leaflet-marker',
        html: `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="42" viewBox="0 0 32 42">
            <path d="M16 0C7.16 0 0 7.16 0 16c0 12 16 26 16 26s16-14 16-26C32 7.16 24.84 0 16 0z" fill="#1e9d92" stroke="#fff" stroke-width="2"/>
            <circle cx="16" cy="16" r="6" fill="#fff"/>
        </svg>`,
        iconSize: [32, 42],
        iconAnchor: [16, 42],
        popupAnchor: [0, -42]
    });

    marker = L.marker(defaultPos, {
        icon: tealIcon,
        draggable: true
    }).addTo(map);

    // Marker drag listener
    marker.on('dragend', function () {
        const pos = marker.getLatLng();
        reverseGeocode(pos.lat, pos.lng);
    });

    // Map click listener
    map.on('click', function (e) {
        marker.setLatLng(e.latlng);
        reverseGeocode(e.latlng.lat, e.latlng.lng);
    });
}

function tryGeolocation() {
    if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
            (position) => {
                const lat = position.coords.latitude;
                const lng = position.coords.longitude;
                if (map) {
                    map.setView([lat, lng], 15);
                }
                if (marker) marker.setLatLng([lat, lng]);
                reverseGeocode(lat, lng);
            },
            () => console.log("Geolocation failed or denied by user.")
        );
    }
}

// --- Nominatim Geocoding (free, no API key) ---

function handleSearch(query) {
    const searchInput = document.getElementById('modal-search');
    const searchText = query || (searchInput ? searchInput.value : '');
    if (!searchText) return;

    // Nominatim forward geocode
    fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(searchText)}&limit=1`)
        .then(res => res.json())
        .then(data => {
            if (data && data.length > 0) {
                const lat = parseFloat(data[0].lat);
                const lng = parseFloat(data[0].lon);
                if (map) map.setView([lat, lng], 17);
                if (marker) marker.setLatLng([lat, lng]);
                if (searchInput) searchInput.value = data[0].display_name;
            }
        })
        .catch(err => console.error("Nominatim search failed:", err));
}

function reverseGeocode(lat, lng) {
    fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`)
        .then(res => res.json())
        .then(data => {
            if (data && data.display_name) {
                const modalSearch = document.getElementById('modal-search');
                if (modalSearch) modalSearch.value = data.display_name;
            }
        })
        .catch(err => console.error("Nominatim reverse geocode failed:", err));
}

// --- Autocomplete with Nominatim (debounced) ---

function setupAutocomplete() {
    const searchInput = document.getElementById('modal-search');
    if (!searchInput) return;

    // Create dropdown container
    let dropdown = document.getElementById('autocomplete-dropdown');
    if (!dropdown) {
        dropdown = document.createElement('div');
        dropdown.id = 'autocomplete-dropdown';
        dropdown.className = 'autocomplete-dropdown';
        searchInput.parentNode.style.position = 'relative';
        searchInput.parentNode.appendChild(dropdown);
    }

    searchInput.addEventListener('input', function () {
        clearTimeout(searchTimeout);
        const query = this.value.trim();
        if (query.length < 3) {
            dropdown.style.display = 'none';
            return;
        }

        // Debounce: wait 400ms after user stops typing
        searchTimeout = setTimeout(() => {
            fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query)}&limit=5&addressdetails=1`)
                .then(res => res.json())
                .then(data => {
                    if (!data || data.length === 0) {
                        dropdown.style.display = 'none';
                        return;
                    }

                    dropdown.innerHTML = data.map((item, i) => `
                        <div class="autocomplete-item" data-index="${i}" data-lat="${item.lat}" data-lon="${item.lon}" data-name="${item.display_name.replace(/"/g, '&quot;')}">
                            <span class="autocomplete-icon">📍</span>
                            <span class="autocomplete-text">${item.display_name}</span>
                        </div>
                    `).join('');
                    dropdown.style.display = 'block';

                    // Add click handlers
                    dropdown.querySelectorAll('.autocomplete-item').forEach(item => {
                        item.addEventListener('click', function () {
                            const lat = parseFloat(this.dataset.lat);
                            const lon = parseFloat(this.dataset.lon);
                            const name = this.dataset.name;
                            searchInput.value = name;
                            if (map) map.setView([lat, lon], 17);
                            if (marker) marker.setLatLng([lat, lon]);
                            dropdown.style.display = 'none';
                        });
                    });
                })
                .catch(err => {
                    console.error("Autocomplete fetch failed:", err);
                    dropdown.style.display = 'none';
                });
        }, 400);
    });

    // Close dropdown when clicking outside
    document.addEventListener('click', (e) => {
        if (!searchInput.contains(e.target) && !dropdown.contains(e.target)) {
            dropdown.style.display = 'none';
        }
    });
}

// --- History & Confirmation ---

function renderHistory() {
    const historyList = document.getElementById('location-history');
    if (!historyList) return;

    if (recentLocations.length === 0) {
        historyList.innerHTML = '<p style="font-size: 0.85rem; color: #999; text-align: center; padding: 20px;">No recent locations found.</p>';
        return;
    }

    historyList.innerHTML = recentLocations.map((loc, index) => `
        <div class="history-item" onclick="selectFromHistory(${index})">
            <div class="history-item-icon">📍</div>
            <div class="history-item-content">
                <span class="history-item-name">${loc.name || 'Saved Location'}</span>
                <span class="history-item-address">${loc.address}</span>
            </div>
        </div>
    `).join('');
}

function selectFromHistory(index) {
    const loc = recentLocations[index];
    if (map) {
        map.setView([loc.lat, loc.lng], 17);
    }
    if (marker) marker.setLatLng([loc.lat, loc.lng]);
    const modalSearch = document.getElementById('modal-search');
    if (modalSearch) modalSearch.value = loc.address;
}

function confirmLocation() {
    const modalSearch = document.getElementById('modal-search');
    const address = modalSearch ? modalSearch.value : '';

    if (!address) {
        alert("Please select a valid location from the map or search results.");
        return;
    }

    const pos = marker.getLatLng();
    const targetInput = document.getElementById(activeInputId);
    if (targetInput) {
        targetInput.value = address;
        targetInput.dispatchEvent(new Event('change'));
    }

    saveToHistory(address, pos.lat, pos.lng);
    closeLocationModal();
}

function saveToHistory(address, lat, lng) {
    const exists = recentLocations.find(l => l.address === address);
    if (!exists) {
        const name = address.split(',')[0];
        recentLocations.unshift({ name, address, lat, lng });
        recentLocations = recentLocations.slice(0, 5);
        localStorage.setItem('recentLocations', JSON.stringify(recentLocations));
    }
}

// --- DOM Initialization ---

document.addEventListener('DOMContentLoaded', () => {
    // Basic modal listeners
    const modal = document.getElementById('location-modal');
    if (modal) {
        const closeBtns = modal.querySelectorAll('.close-modal');
        closeBtns.forEach(btn => btn.addEventListener('click', closeLocationModal));
        modal.addEventListener('click', (e) => { if (e.target === modal) closeLocationModal(); });

        const confirmBtn = document.getElementById('confirm-location');
        if (confirmBtn) confirmBtn.addEventListener('click', confirmLocation);

        const modalSearch = document.getElementById('modal-search');
        if (modalSearch) {
            modalSearch.addEventListener('keypress', (e) => {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    handleSearch();
                }
            });
        }

        // Setup Nominatim autocomplete
        setupAutocomplete();
    }

    // Existing Booking Form Logic
    const reserveBtns = document.querySelectorAll('.submit-btn');
    reserveBtns.forEach(btn => {
        btn.addEventListener('click', (e) => {
            const form = btn.closest('.booking-form');
            if (!form) return;

            const isCarsDashboard = form.querySelector('#pickup-input-cars') !== null;
            if (!isCarsDashboard) {
                e.preventDefault();
                const pickup = form.querySelector('#pickup-input')?.value || '';
                const dropoff = form.querySelector('#dropoff-input')?.value || '';
                const tripType = form.querySelector('#trip-type')?.value || '';
                const members = form.querySelector('#members')?.value || '';
                const date = form.querySelector('input[type="date"]')?.value || '';
                const time = form.querySelector('input[type="time"]')?.value || '';

                if (!pickup || !dropoff || !members || !date || !time) {
                    alert('Please fill in all details before reserving.');
                    return;
                }

                localStorage.setItem('bookingData', JSON.stringify({ pickup, dropoff, tripType, members, date, time }));
                const loginLink = document.querySelector('.header-action a[href="login.html"]');
                window.location.href = loginLink ? 'login.html' : 'cars-dashboard.html';
            } else {
                e.preventDefault();
                alert('Searching cars for your route...');
            }
        });
    });

    // Auto-fill logic
    const pickupCars = document.getElementById('pickup-input-cars');
    if (pickupCars) {
        const dataStr = localStorage.getItem('bookingData');
        if (dataStr) {
            const data = JSON.parse(dataStr);
            pickupCars.value = data.pickup || '';
            const dropoffCars = document.getElementById('dropoff-input-cars');
            if (dropoffCars) dropoffCars.value = data.dropoff || '';

            const tripTypeCars = document.getElementById('trip-type-cars');
            if (tripTypeCars) tripTypeCars.value = data.tripType || '';

            const membersCars = document.getElementById('members-cars');
            if (membersCars) membersCars.value = data.members || '';

            const dateInput = document.querySelector('.booking-form input[type="date"]');
            if (dateInput) dateInput.value = data.date || '';

            const timeInput = document.querySelector('.booking-form input[type="time"]');
            if (timeInput) timeInput.value = data.time || '';

            localStorage.removeItem('bookingData');
        }
    }

    // Mobile Menu Toggle Logic
    const menuToggle = document.getElementById('menu-toggle');
    const navbar = document.querySelector('.navbar');

    if (menuToggle && navbar) {
        menuToggle.addEventListener('click', () => {
            menuToggle.classList.toggle('active');
            navbar.classList.toggle('active');
            document.body.style.overflow = navbar.classList.contains('active') ? 'hidden' : '';
        });

        // Close menu when clicking links
        const navLinks = navbar.querySelectorAll('a');
        navLinks.forEach(link => {
            link.addEventListener('click', () => {
                menuToggle.classList.remove('active');
                navbar.classList.remove('active');
                document.body.style.overflow = '';
            });
        });
    }
});
