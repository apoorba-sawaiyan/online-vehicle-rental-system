// Global variables for Map
let map, marker, autocomplete, activeInputId;
let recentLocations = JSON.parse(localStorage.getItem('recentLocations') || '[]');

// --- Google Manager for Bridge Execution ---
window.googleManager = {
    init: function () {
        console.log("Google Maps API loaded successfully.");
        const pickupInput = document.getElementById('pickup-input');
        const dropoffInput = document.getElementById('dropoff-input');

        if (typeof google === 'object' && typeof google.maps === 'object' && google.maps.places) {
            if (pickupInput) new google.maps.places.Autocomplete(pickupInput);
            if (dropoffInput) new google.maps.places.Autocomplete(dropoffInput);
        }
    }
};

// --- Modal Functions ---

function openLocationModal(inputId) {
    if (typeof google === 'undefined' || typeof google.maps === 'undefined') {
        alert('CRITICAL: Google Maps API failed to load. This is usually due to an INVALID or UNBILLED API Key. Please replace "YOUR_API_KEY" with a real key from the Google Cloud Console.');
        return;
    }

    activeInputId = inputId;
    const modal = document.getElementById('location-modal');
    if (!modal) return;

    modal.style.display = 'flex';
    document.body.style.overflow = 'hidden';

    // Give the browser time to render the modal before initializing map
    setTimeout(() => {
        if (!map) {
            initModalMap();
        }
    }, 100);

    renderHistory();

    const targetInput = document.getElementById(inputId);
    if (targetInput && targetInput.value) {
        const modalSearch = document.getElementById('modal-search');
        if (modalSearch) {
            modalSearch.value = targetInput.value;
            handleSearch();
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

    const defaultPos = { lat: 20.5937, lng: 78.9629 }; // India center

    try {
        map = new google.maps.Map(mapElement, {
            center: defaultPos,
            zoom: 12,
            mapTypeControl: false,
            streetViewControl: false,
            fullscreenControl: false
        });

        marker = new google.maps.Marker({
            position: defaultPos,
            map: map,
            draggable: true,
            animation: google.maps.Animation.DROP,
            icon: {
                path: google.maps.SymbolPath.BACKWARD_CLOSED_ARROW,
                scale: 6,
                fillColor: "#1e9d92",
                fillOpacity: 1,
                strokeWeight: 2,
                strokeColor: "#ffffff"
            }
        });

        // Autocomplete
        const searchInput = document.getElementById('modal-search');
        if (searchInput) {
            autocomplete = new google.maps.places.Autocomplete(searchInput);
            autocomplete.bindTo('bounds', map);

            autocomplete.addListener('place_changed', () => {
                const place = autocomplete.getPlace();
                if (!place.geometry) return;

                if (place.geometry.viewport) {
                    map.fitBounds(place.geometry.viewport);
                } else {
                    map.setCenter(place.geometry.location);
                    map.setZoom(17);
                }
                marker.setPosition(place.geometry.location);
            });
        }

        // Marker/Map listeners
        marker.addListener('dragend', () => reverseGeocode(marker.getPosition()));
        map.addListener('click', (e) => {
            marker.setPosition(e.latLng);
            reverseGeocode(e.latLng);
        });

    } catch (e) {
        console.error("Map initialization failed. This is likely an API Key issue.", e);
    }
}

function tryGeolocation() {
    if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
            (position) => {
                const pos = { lat: position.coords.latitude, lng: position.coords.longitude };
                if (map) {
                    map.setCenter(pos);
                    map.setZoom(15);
                }
                if (marker) marker.setPosition(pos);
                reverseGeocode(pos);
            },
            () => console.log("Geolocation failed")
        );
    }
}

function handleSearch() {
    const searchInput = document.getElementById('modal-search');
    if (!searchInput || !searchInput.value) return;

    const geocoder = new google.maps.Geocoder();
    geocoder.geocode({ address: searchInput.value }, (results, status) => {
        if (status === 'OK' && results[0]) {
            if (map) {
                map.setCenter(results[0].geometry.location);
                map.setZoom(17);
            }
            if (marker) marker.setPosition(results[0].geometry.location);
        }
    });
}

function reverseGeocode(latLng) {
    const geocoder = new google.maps.Geocoder();
    geocoder.geocode({ location: latLng }, (results, status) => {
        if (status === 'OK' && results[0]) {
            const modalSearch = document.getElementById('modal-search');
            if (modalSearch) modalSearch.value = results[0].formatted_address;
        }
    });
}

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
    const pos = { lat: loc.lat, lng: loc.lng };
    if (map) {
        map.setCenter(pos);
        map.setZoom(17);
    }
    if (marker) marker.setPosition(pos);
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

    const pos = marker.getPosition();
    const targetInput = document.getElementById(activeInputId);
    if (targetInput) {
        targetInput.value = address;
        // Trigger generic change event for other listeners
        targetInput.dispatchEvent(new Event('change'));
    }

    saveToHistory(address, pos.lat(), pos.lng());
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
                if (e.key === 'Enter') handleSearch();
            });
        }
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
});


