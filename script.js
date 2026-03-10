document.addEventListener('DOMContentLoaded', () => {
    // Initialization code can go here

    // --- Auto-fill logic for cars-dashboard.html ---
    const carsDashboardForm = document.querySelector('#pickup-input-cars');
    if (carsDashboardForm) {
        // We are on the cars-dashboard.html page
        const savedData = localStorage.getItem('bookingData');
        if (savedData) {
            const data = JSON.parse(savedData);

            // Populate the fields
            const pickupInput = document.getElementById('pickup-input-cars');
            const dropoffInput = document.getElementById('dropoff-input-cars');
            const tripTypeInput = document.getElementById('trip-type-cars');
            const membersInput = document.getElementById('members-cars');

            // The date and time inputs don't have IDs on the cars-dashboard, but we can query them by type
            // within the booking form.
            const dateInput = document.querySelector('.booking-form input[type="date"]');
            const timeInput = document.querySelector('.booking-form input[type="time"]');

            if (pickupInput && data.pickup) pickupInput.value = data.pickup;
            if (dropoffInput && data.dropoff) dropoffInput.value = data.dropoff;
            if (tripTypeInput && data.tripType) tripTypeInput.value = data.tripType;
            if (membersInput && data.members) membersInput.value = data.members;
            if (dateInput && data.date) dateInput.value = data.date;
            if (timeInput && data.time) timeInput.value = data.time;

            // Clear the data so it doesn't auto-fill on a pure manual refresh later.
            localStorage.removeItem('bookingData');
        }
    }

    const reserveBtns = document.querySelectorAll('.submit-btn');
    reserveBtns.forEach(btn => {
        btn.addEventListener('click', (e) => {
            // First identify if this button is inside the dashboard/index hero section (.submit-btn)
            // Or if it's the "Search" button on the cars-dashboard page itself.
            // If it's the Search button on the cars-dashboard, we might just want to process search.
            const form = btn.closest('.booking-form');
            if (!form) return;

            // Distinguish the index/dashboard form fields vs cars-dashboard form fields
            const isCarsDashboard = form.querySelector('#pickup-input-cars') !== null;

            if (!isCarsDashboard) {
                // We are on the index or dashboard page
                e.preventDefault();
                const pickup = form.querySelector('#pickup-input').value;
                const dropoff = form.querySelector('#dropoff-input').value;
                const tripType = form.querySelector('#trip-type').value;
                const members = form.querySelector('#members').value;
                const dateInput = form.querySelector('input[type="date"]');
                const timeInput = form.querySelector('input[type="time"]');

                const date = dateInput ? dateInput.value : '';
                const time = timeInput ? timeInput.value : '';

                if (!pickup || !dropoff || !members || !date || !time) {
                    alert('Please fill in all the details (Pick up, Drop off, Members, Date, and Time) before reserving.');
                    return;
                }

                // Save details to localStorage
                const bookingData = { pickup, dropoff, tripType, members, date, time };
                localStorage.setItem('bookingData', JSON.stringify(bookingData));

                // Determine if logged in based on the presence of the login link vs account dropdown
                const loginLink = document.querySelector('.header-action a[href="login.html"]');
                if (loginLink) {
                    // Not logged in -> go to login page
                    window.location.href = 'login.html';
                } else {
                    // Logged in -> go to the ride page
                    window.location.href = 'cars-dashboard.html';
                }
            } else {
                // We are on the cars-dashboard page "Search" button
                // Could implement separate search logic here
                e.preventDefault();
                alert('Searching cars for your route...');
            }
        });
    });
});

// Google Location Option Functionality
function initGoogleLocation() {
    const pickupInput = document.getElementById('pickup-input');
    const dropoffInput = document.getElementById('dropoff-input');

    if (typeof google === 'object' && typeof google.maps === 'object' && google.maps.places) {
        // Initialize Autocomplete for Pick up address
        new google.maps.places.Autocomplete(pickupInput);

        // Initialize Autocomplete for Drop Off address
        new google.maps.places.Autocomplete(dropoffInput);
    } else {
        console.error("Google Maps API is not loaded. Please ensure you have added a valid API key in index.html.");
    }
}
