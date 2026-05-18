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

    // Modern Voyager Map Style (Cleaner for Uber look)
    L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>',
        subdomains: 'abcd',
        maxZoom: 20
    }).addTo(map);

    // Add simulated vehicles to modal map as well
    addVehiclesToMap(map);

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
}

// --- Listing Map (for Split View) ---

let vehicleMarkers = [];
let listingMap;

function initListingMap() {
    const listingMapElement = document.getElementById('listing-map');
    if (!listingMapElement) return;

    const defaultPos = [20.5937, 78.9629]; // India center

    listingMap = L.map(listingMapElement, {
        center: defaultPos,
        zoom: 13,
        zoomControl: false, // Cleaner look
        scrollWheelZoom: false
    });

    // Modern Voyager Map Style
    L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>',
        subdomains: 'abcd',
        maxZoom: 20
    }).addTo(listingMap);

    addVehiclesToMap(listingMap);

    function addVehiclesToMap(targetMap) {
        const createCarIcon = () => L.divIcon({
            className: 'vehicle-marker-wrapper',
            html: `<div class="vehicle-marker">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="var(--color-dark)">
                <path d="M18.92 6.01C18.72 5.42 18.16 5 17.5 5h-11c-.66 0-1.21.42-1.42 1.01L3 12v8c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1h12v1c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-8l-2.08-5.99zM6.5 16c-.83 0-1.5-.67-1.5-1.5S5.67 13 6.5 13s1.5.67 1.5 1.5S7.33 16 6.5 16zm11 0c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zM5 11l1.5-4.5h11L19 11H5z"/>
            </svg>
            <div class="marker-pulse"></div>
        </div>`,
            iconSize: [24, 24],
            iconAnchor: [12, 12]
        });

        const vehiclesData = [
            { name: 'Range Rover Sport', type: 'Luxury', offset: [0.012, 0.008] },
            { name: 'Cadillac Escalade', type: 'Premium', offset: [-0.008, -0.015] },
            { name: 'Jeep Grand Cherokee', type: 'Comfort', offset: [0.015, -0.012] },
            { name: 'Ford Explorer', type: 'Family', offset: [-0.01, 0.018] },
            { name: 'Audi Q7', type: 'Luxury', offset: [0.005, 0.022] }
        ];

        const center = targetMap.getCenter();

        vehiclesData.forEach(car => {
            const initialPos = [center.lat + car.offset[0], center.lng + car.offset[1]];
            const marker = L.marker(initialPos, { icon: createCarIcon() })
                .addTo(targetMap)
                .bindPopup(`<strong>${car.name}</strong><br>${car.type} • Active Now`);

            vehicleMarkers.push({
                marker: marker,
                lat: initialPos[0],
                lng: initialPos[1]
            });
        });
    }

    // Try to find user location and simulate movement around it
    if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition((position) => {
            const userPos = [position.coords.latitude, position.coords.longitude];
            listingMap.setView(userPos, 14);
            L.marker(userPos, { icon: userIcon })
                .addTo(listingMap)
                .bindPopup("<b>Your Current Location</b>")
                .openPopup();

            // Re-distribute vehicles around user
            vehicleMarkers.forEach((v, i) => {
                const offsetLat = (Math.random() - 0.5) * 0.02;
                const offsetLng = (Math.random() - 0.5) * 0.02;
                v.lat = userPos[0] + offsetLat;
                v.lng = userPos[1] + offsetLng;
                v.marker.setLatLng([v.lat, v.lng]);
            });
        });
    }

    // Start Real-time Simulation Loop
    animateVehicles();
}

function animateVehicles() {
    setInterval(() => {
        vehicleMarkers.forEach(v => {
            // Small random movement
            const moveLat = (Math.random() - 0.5) * 0.0002;
            const moveLng = (Math.random() - 0.5) * 0.0002;

            v.lat += moveLat;
            v.lng += moveLng;

            // Update rotation slightly
            v.angle += (Math.random() - 0.5) * 10;

            v.marker.setLatLng([v.lat, v.lng]);
            // Note: Leaflet markers don't have a direct setRotation, 
            // but we can update the icon HTML if needed. 
            // For a simpler effect, we just move them.
        });
    }, 3000); // Update every 3 seconds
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

document.addEventListener('DOMContentLoaded', () => {
    const isCarsDashboard = window.location.pathname.includes('cars-dashboard');
    // Sticky Header logic
    const header = document.querySelector('.header');
    window.addEventListener('scroll', () => {
        if (window.scrollY > 50) {
            header.classList.add('scrolled');
        } else {
            header.classList.remove('scrolled');
        }
    });

    // Initialize listing map if present
    initListingMap();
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
    // ===== Auth UI: Show user name or Login button =====
    function updateAuthUI() {
        const userName = localStorage.getItem('user_name');
        const userId = localStorage.getItem('user_id');

        // Find the header action div on any page
        const headerAction = document.querySelector('.header-action');
        if (!headerAction) return;

        if (userName && userId) {
            // User is logged in — show their name + dropdown
            headerAction.innerHTML = `
            <div class="account-dropdown">
                <button class="btn btn-dark account-btn">
                    👤 ${userName}
                </button>
                <div class="dropdown-menu">
                    <a href="profile-settings.html">Profile Settings</a>
                    <a href="order.html">My Bookings</a>
                    <div class="dropdown-divider"></div>
                    <a href="#" class="logout-link" onclick="signOut()">Sign Out</a>
                </div>
            </div>`;
        } else {
            // Not logged in — show Login/Signup button
            headerAction.innerHTML = `
            <a class="btn btn-dark" href="login.html">Login / Signup</a>`;
        }
    }


    // Run on every page load
    updateAuthUI();
});
function signOut() {
    localStorage.removeItem('user_id');
    localStorage.removeItem('user_name');
    localStorage.removeItem('user_email');
    localStorage.removeItem('user_role');
    window.location.href = 'login.html';
}



async function handleSearch() {
    const pickup = document.getElementById('pickup-input-cars').value;
    const dropoff = document.getElementById('dropoff-input-cars').value;
    const tripType = document.getElementById('trip-type-cars').value;
    const members = document.getElementById('members-cars').value;
    const date = document.querySelector('.booking-form input[type="date"]').value;
    const time = document.querySelector('.booking-form input[type="time"]').value;

    if (!pickup || !dropoff || !members || !date || !time) {
        showToast('Please fill in all details before searching.', 'error');
        return;
    }

    // Save for later
    // Save for checkout page
    localStorage.setItem('bookingData', JSON.stringify({
        pickup, dropoff, tripType, members, date, time
    }));
    localStorage.setItem('booking_pickup', pickup);
    localStorage.setItem('booking_dropoff', dropoff);
    localStorage.setItem('booking_triptype', tripType);
    localStorage.setItem('booking_members', members);
    localStorage.setItem('booking_date', date);
    localStorage.setItem('booking_time', time);
};



