import { renderCalendar, createCalendar, fetchStateColors, applyStateColors } from './utils.js';
window.onload = () => {
    // Apply the state colors before the first calendar render
    fetchStateColors()
        .then(colors => applyStateColors(colors))
        .catch(error => console.error('Error loading state colors:', error));
    // Initialize the calendar on page load
    createCalendar()
        .then(() => {
        renderCalendar();
    })
        .catch(error => {
        console.error('Error initializing calendar:', error);
    });
    // Refresh the calendar every 5 seconds
    setInterval(() => {
        renderCalendar();
    }, 5000);
};
//# sourceMappingURL=display.js.map