import { renderCalendar, createCalendar, fetchDisplayData } from './utils.js';

/**
 * Collects the state of all buttons and the current activity name.
 * Then it sends this data to the server to update the database.
 */
function updateCalendarData(): void {
    const data: number[][] = [];

    // Get all month elements (columns)
    const months = document.querySelectorAll('.month');

    // Iterate through each month and collect the state of each day button
    months.forEach(month => {
        const monthData: number[] = [];

        // Get all day buttons within the month
        const days = month.querySelectorAll('.day-button');

        // Determine the state of each day and store the result
        days.forEach(day => {
            // Check for activated states from 1 to 5
            for(let i = 1; i <= 5; i++) {
                if (day.classList.contains('activated-' + i)) {
                    monthData.push(i);
                    return;
                }
            }

            // No activated state found, so mark as not activated (0)
            monthData.push(0); // Not activated
        });

        data.push(monthData);
    });

    // Get the current activity title
    const activityTitleElement = document.getElementById('activity');
    if (!activityTitleElement) {
        console.error('Activity title element not found');
        return;
    }
    const activityTitle = activityTitleElement.textContent;

    // Prepare the payload to send to the server
    const payload = {
        title: activityTitle,
        data: data
    };

    // Send the updated data to the server
    fetch(window.location.protocol + '//' + window.location.hostname + ':5000/update', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify(payload)
    })
        .then((response: Response) => {
            if (!response.ok) {
                throw new Error('Failed to update calendar data');
            }
            
            console.log('Calendar data updated successfully');
        })
        .catch(error => console.error('Error updating calendar data:', error));
}

/**
 * Configures the onclick handlers for all day buttons in the calendar.
 * When a button is clicked, it changes its "activated" state (0 -> 1 -> 2 ... -> 5 -> 0) and updates the server.
 */
function configureCalendarDayButtons(): void {
    const months = document.querySelectorAll('.month');
    months.forEach(month => {
        const days = month.querySelectorAll('.day-button');
        days.forEach(day => {
            // cast day to HTMLButtonElement
            const dayButton = day as HTMLButtonElement;

            dayButton.onclick = () => {

                // Check how many states are allowed for the current activity
                let activityStates = 2; // default to 2 states

                fetchDisplayData()
                    .then(displayData => {
                        activityStates = displayData.number_of_states;
                    })
                    .catch(error => {
                        console.error('Error fetching display data for state count:', error, "Using default of 2 states.");
                    })
                    .finally(() => {
                        // Now proceed to change the button state based on activityStates

                        // Determine current state
                        let currentState = 0;
                        for(let i = 1; i < 6; i++) {
                            if (dayButton.classList.contains('activated-' + i)) {
                                currentState = i;
                                break;
                            }
                        }

                        // Remove current activated class
                        if (currentState > 0) {
                            dayButton.classList.remove('activated-' + currentState);
                        }

                        // Determine next state
                        const nextState = (currentState + 1) % activityStates; // Cycle through states based on activityStates

                        // Add the next activated class if it's not 0
                        if (nextState > 0) {
                            dayButton.classList.add('activated-' + nextState);
                        }

                        // Update the server with the new calendar data                
                        updateCalendarData();
                    });
            };
        });
    });
}

/**
 * Fetches the complete list of activities with their data from the server.
 * @returns Promise resolving to the complete list of activities with their data
 */
async function fetchCompleteActivityData(): Promise<CompleteDisplayData> {
    const response = await fetch(window.location.protocol + '//' + window.location.hostname + ':5000/complete');
    if (!response.ok) {
        throw new Error('Network response was not ok');
    }
    const data = await response.json() as CompleteDisplayData;
    console.log('Fetched complete activity data:', data);

    if (!Array.isArray(data)) {
        throw new Error('Invalid data format: expected an array');
    }

    // Validate each item in the array
    data.forEach(item => {
        if (!item.title || !Array.isArray(item.calendar) || !item.calendar.every(row => Array.isArray(row) && row.every(item => typeof item === 'number'))) {
            throw new Error('Invalid data format: each item must have a title and a 2D array of numbers');
        }
    });

    return data;
}

/**
 * Updates the "Display" buttons in the settings dialog so that the button
 * of the currently displayed activity is highlighted.
 * @param displayedTitle The title of the currently displayed activity
 */
function updateDisplayButtonStates(displayedTitle: string): void {
    document.querySelectorAll('#activity-list .activity-item').forEach(item => {
        const label = item.querySelector('span');
        const displayButton = item.querySelector('button.display-button');
        if (label && displayButton) {
            displayButton.classList.toggle('selected', label.textContent === displayedTitle);
        }
    });
}

/**
 * Initializes the settings dialog by fetching the complete activity data
 * and populating the activity list in the dialog.
 */
function initSettingsDialog(): void {
    const dialogElement = document.getElementById('settings-dialog');
    if (!dialogElement) {
        console.error('Settings dialog element not found');
        return;
    }

    // Fetch both complete activity data and display data in parallel to create the activity list and highlight the currently displayed activity
    Promise.all([
        fetchCompleteActivityData().catch(error => {
            console.error('Error fetching complete activity data:', error);
            return []; // Return an empty array to allow the other promise to continue
        }),
        fetchDisplayData().catch(error => {
            console.error('Error fetching display data:', error);
            return null;
        })
    ])
        .then(([completeData, displayData]) => {
            const activityList = document.getElementById('activity-list');
            if (!activityList) {
                console.error('Activity list element not found');
                return;
            }

            activityList.innerHTML = ''; // Clear existing list

            completeData.forEach(activity => {
                createActivityListItem(activity, activityList);
            });

            if (displayData) {
                updateDisplayButtonStates(displayData.title);
            }
        })
        .catch(error => {
            console.error('Error fetching complete activity data:', error);
        });

    // Load the state colors from the local storage and set them in css and for the inputs
    const colors = ['#FFD700', '#2667FF', '#B9E6FF', '#E36397', '#40F99B'];
    for(let i = 0; i < 5; i++) {
        // get the color from the local storage
        const color = localStorage.getItem(`state-${i+1}-color`);
        
        // if a color was stored in local storage, use the stored one
        if(color) colors[i] = color;
        
        updateStateColor(i + 1, colors[i]); // Update CSS variable and local storage
    }


}

/**
 * Creates an activity list item in the settings dialog with action buttons.
 * 
 * @param activity The data for the activity (title, calendar data and number of states)
 * @param activityList The HTML element representing the activity list
 */
function createActivityListItem(activity: DisplayData, activityList: HTMLElement): void {
    // Create the row container
    const rowContainer = document.createElement('div');
    rowContainer.classList.add('activity-item');
    activityList.appendChild(rowContainer);

    // Add the activity title label
    const activityLabel = document.createElement('span');
    activityLabel.textContent = activity.title;
    rowContainer.appendChild(activityLabel);

    // Create the container for action buttons
    const actionsContainer = document.createElement('div');
    actionsContainer.classList.add('activity-actions');
    rowContainer.appendChild(actionsContainer);

    // Create and append action buttons: Number of State Selection, Delete, Edit, Reset, Select
    const stateSelectDropdown = document.createElement('select');
    for (let i = 2; i <= 6; i++) {
        const option = document.createElement('option');
        option.value = i.toString();
        option.textContent = i.toString() + ' States'; 
        stateSelectDropdown.appendChild(option);
    }
    stateSelectDropdown.value = activity.number_of_states.toString();
    stateSelectDropdown.onchange = () => {
        const selectedValue = parseInt(stateSelectDropdown.value, 10);

        // Ask for confirmation if reducing the number of states
        const confirmChange = confirm(`Are you sure you want to set the number of states for activity "${activity.title}" to ${selectedValue}? Everything above this state will be reset.`);

        if (!confirmChange) {
            stateSelectDropdown.value = activity.number_of_states.toString(); // Revert selection
            return;
        }

        // Send the selected number of states to the server
        fetch(window.location.protocol + '//' + window.location.hostname + ':5000/set-states', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ title: activity.title, states: selectedValue })
        })
            .then((response: Response) => {
                if (!response.ok) {
                    throw new Error('Failed to set number of states');
                }

                console.log(`Number of state selection for activity "${activity.title}" set to ${selectedValue}`);
                renderCalendar(); // Refresh calendar to reflect changes
                activity.number_of_states = selectedValue; // Update local activity data
            })
            .catch(error => {
                alert('Failed to set number of states. Please try again.');
                console.error('Error setting number of state selection:', error);
            });
    };
    actionsContainer.appendChild(stateSelectDropdown);

    const deleteButton = document.createElement('button');
    deleteButton.textContent = 'Delete';
    deleteButton.onclick = async () => {
        const completeData = await fetchCompleteActivityData();

        let filteredActivities = completeData.filter(item => item.title !== activity.title);

        if (filteredActivities.length == 0) {
            alert('You cannot delete all activities. Please add a new activity before deleting this one.');
            return;
        }


        const confirmDelete = confirm(`Are you sure you want to delete the activity "${activity.title}"?`);

        if (!confirmDelete)
            return;

        fetch(window.location.protocol + '//' + window.location.hostname + ':5000/delete', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ title: activity.title })
        })
            .then((response: Response) => {
                if (!response.ok) {
                    throw new Error('Failed to delete activity');
                }

                console.log(`Activity "${activity.title}" deleted successfully`);
                // Remove the activity from the list
                rowContainer.remove();

                // Update the calendar if the deleted activity was currently displayed
                const activityDisplay = document.querySelector('#activity');
                if (activityDisplay && activityDisplay.textContent === activity.title) {
                    activityDisplay.textContent = filteredActivities[0].title; // Set to first remaining activity
                    updateDisplayButtonStates(filteredActivities[0].title);
                }
            })
            .catch(error => {
                alert('Failed to delete activity. Please try again.');
                console.error('Error deleting activity:', error);
            });

    }
    actionsContainer.appendChild(deleteButton);

    const editButton = document.createElement('button');
    editButton.textContent = 'Rename';
    editButton.onclick = async () => {
        const newActivity = prompt('Edit activity name:', activityLabel.textContent);

        if (!newActivity || newActivity.trim() === '') {
            alert('Activity name cannot be empty.');
            return;
        }

        if (newActivity === activity.title)
            return;

        fetch(window.location.protocol + '//' + window.location.hostname + ':5000/rename', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ oldTitle: activity.title, newTitle: newActivity })
        })
            .then((response: Response) => {
                if (!response.ok) {
                    throw new Error('Failed to rename activity');
                }

                console.log(`Activity "${activity.title}" renamed to "${newActivity}" successfully`);

                const oldTitle = activity.title;
                activityLabel.textContent = newActivity;
                activity.title = newActivity; // Update the activity object

                // Update the calendar if the renamed activity was currently displayed
                const activityDisplay = document.querySelector('#activity');
                if (activityDisplay && activityDisplay.textContent === oldTitle) {
                    activityDisplay.textContent = newActivity; // Update display to new name
                    updateDisplayButtonStates(newActivity);
                }
            })
            .catch(error => {
                alert('Failed to rename activity. Please try again.');
                console.error('Error renaming activity:', error);
            });
    }
    actionsContainer.appendChild(editButton);

    const resetButton = document.createElement('button');
    resetButton.textContent = 'Reset';
    resetButton.onclick = async () => {
        const confirmReset = confirm('Are you sure you want to reset this activity?');

        if (!confirmReset)
            return;

        fetch(window.location.protocol + '//' + window.location.hostname + ':5000/reset', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ title: activity.title })
        })
            .then((response: Response) => {
                if (!response.ok) {
                    throw new Error('Failed to reset activity');
                }

                console.log(`Activity "${activity.title}" reset successfully`);
                // Reset the calendar display
                renderCalendar();
            })
            .catch(error => {
                alert('Failed to reset activity. Please try again.');
                console.error('Error resetting activity:', error);
            });
    }
    actionsContainer.appendChild(resetButton);

    const selectButton = document.createElement('button');
    selectButton.textContent = 'Display';
    selectButton.classList.add('display-button');
    selectButton.onclick = () => {
        const activityDisplay = document.querySelector('#activity');
        if (activityDisplay) {
            activityDisplay.textContent = activity.title;

            fetch(window.location.protocol + '//' + window.location.hostname + ':5000/change-display', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ title: activity.title })
            })
                .then((response: Response) => {
                    if (!response.ok) {
                        throw new Error('Failed to set current display');
                    }

                    console.log(`Activity "${activity.title}" set as current display`);
                    activityLabel.textContent = activity.title; // Update label to match display
                    updateDisplayButtonStates(activity.title);
                    renderCalendar(); // Refresh calendar to show the selected activity
                })
                .catch(error => {
                    alert('Failed to update current display. Please try again.');
                    console.error('Error setting current display:', error);
                });
        } else {
            console.error('Activity display element not found');
        }
    }
    actionsContainer.appendChild(selectButton);

    const exportButton = document.createElement('button');
    exportButton.textContent = 'Export';
    exportButton.onclick = () => {
        exportActivityData(activity.title);
    }
    actionsContainer.appendChild(exportButton);
}

/**
 * Opens the settings dialog.
 */
function openSettings(): void {
    const dialog = document.getElementById('settings-dialog');

    if (!dialog) {
        console.error('Settings Dialog not found!');
        return;
    }

    (dialog as HTMLDialogElement).showModal();

    // Keep the highlighted "Display" button in sync with the current activity
    fetchDisplayData()
        .then(displayData => updateDisplayButtonStates(displayData.title))
        .catch(error => console.error('Error fetching display data:', error));
}
(window as any).openSettings = openSettings;

/**
 * Closes the settings dialog.
 */
function closeSettings(): void {
    const dialog = document.getElementById('settings-dialog');

    if (!dialog) {
        console.error('Settings Dialog not found!');
        return;
    }

    (dialog as HTMLDialogElement).close();
}
(window as any).closeSettings = closeSettings;

/**
 * Adds a new activity based on user input and updates the activity list.
 */
function addNewActivity(): void {
    const activityNameElement = document.getElementById('new-activity-name');
    if (!activityNameElement) {
        console.error('New activity name element not found');
        return;
    }

    const newActivityName = (activityNameElement as HTMLInputElement).value.trim();

    if (!newActivityName) {
        alert('Activity name cannot be empty.');
        return;
    }

    // Check if the activity already exists
    fetchCompleteActivityData()
        .then(completeData => {
            const activityExists = completeData.some(activity => activity.title === newActivityName);

            if (activityExists) {
                alert('An activity with this name already exists. Please choose a different name.');
                return;
            }

            // Proceed to add the new activity
            fetch(window.location.protocol + '//' + window.location.hostname + ':5000/add', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ title: newActivityName })
            })
                .then((response: Response) => {
                    if (!response.ok) {
                        throw new Error('Failed to add new activity');
                    }
                    console.log(`New activity "${newActivityName}" added successfully`);
                })
                .catch(error => {
                    console.error('Error adding new activity:', error);
                    alert('Failed to add new activity. Please try again.');
                });
            (activityNameElement as HTMLInputElement).value = ''; // Clear the input field

            const activityList = document.getElementById('activity-list');
            if (!activityList) {
                console.error('Activity list element not found');
                return;
            }

            // Create a new activity item in the list
            createActivityListItem({ title: newActivityName, calendar: [], number_of_states: 2 }, activityList);
        })
        .catch((error: Error) => {
            console.error('Error checking for existing activities:', error);
            alert('Failed to check for existing activities. Please try again.');
        });
}
(window as any).addNewActivity = addNewActivity;

/**
 * Exports the data for a specific activity and downloads it as a JSON file.
 * @param activity The title of the activity to export.
 */
function exportActivityData(activity: string): void {
    fetch(window.location.protocol + '//' + window.location.hostname + ':5000/export?title=' + encodeURIComponent(activity), {
        method: 'GET'
    })
    .then(response => {
        if (!response.ok) {
            throw new Error('Failed to export activity data');
        }
        return response;
    })
    .then(response => response.json())
    .then(data => {
        const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(data));
        const downloadAnchorNode = document.createElement('a');
        downloadAnchorNode.setAttribute("href", dataStr);
        downloadAnchorNode.setAttribute("download", "activity_data.json");
        document.body.appendChild(downloadAnchorNode); // required for firefox
        downloadAnchorNode.click();
        downloadAnchorNode.remove();
    })
    .catch(error => {
        console.error('Error exporting activity data:', error);
        alert('Failed to export activity data. Please try again.');
    });
}

function importActivity(): void {
    const activityNameElement = document.getElementById('new-activity-name');
    if (!activityNameElement) {
        console.error('New activity name element not found');
        return;
    }

    const newActivityName = (activityNameElement as HTMLInputElement).value.trim();

    if (!newActivityName) {
        alert('Activity name cannot be empty.');
        return;
    }

    const fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = '.json';

    fileInput.onchange = (event: Event) => {
        const target = event.target as HTMLInputElement;
        if (!target.files || target.files.length === 0) {
            console.error('No file selected for import');
            return;
        }

        const file = target.files[0];
        const reader = new FileReader();

        reader.onload = () => {
            try {
                const importedData = JSON.parse(reader.result as string);

                const payload = {
                    title: newActivityName,
                    data: importedData
                };

                fetch(window.location.protocol + '//' + window.location.hostname + ':5000/import', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify(payload)
                })
                .then((response: Response) => {
                    if (!response.ok) {
                        throw new Error('Response was not ok');
                    }

                    const activityList = document.getElementById('activity-list');
                    if (!activityList) {
                        console.error('Activity list element not found');
                        return;
                    }

                    // Create a new activity item in the list
                    createActivityListItem({ title: newActivityName, calendar: [], number_of_states: 2 }, activityList);
                    
                    // Display the newly imported activity
                    fetch(window.location.protocol + '//' + window.location.hostname + ':5000/change-display', {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json'
                        },
                        body: JSON.stringify({ title: newActivityName })
                    })
                    .then((response: Response) => {
                        if (!response.ok) {
                            throw new Error('Failed to set current display');
                        }

                        console.log(`Activity "${newActivityName}" set as current display after import`);
                        updateDisplayButtonStates(newActivityName);
                        renderCalendar(); // Refresh calendar to show the imported activity
                    })
                    .catch(error => {
                        console.error('Error setting current display after import:', error);
                    });
                })
                .catch(error => {
                    console.error('Error importing activity data:', error);
                    alert('Failed to import activity data. Please try again.');
                });
            } catch (error) {
                console.error('Error parsing imported JSON:', error);
                alert('Invalid JSON file. Please select a valid activity data file.');
            }
        };

        reader.readAsText(file);
    };

    fileInput.click();
}
(window as any).importActivity = importActivity;

/**
 * Resets the colors for all activity states to their default values.
 * Updates the CSS variables, local storage, and the color input fields in the settings dialog.
 */
function resetStateColors(): void {
    const defaultColors = ['#FFD700', '#2667FF', '#B9E6FF', '#E36397', '#40F99B'];

    defaultColors.forEach((color, index) => {
        const colorInput = document.getElementById(`color-${index + 1}`) as HTMLInputElement;
        if (colorInput) colorInput.value = color;
        
        updateStateColor(index + 1, color); // Update local storage with default color
    });
}
(window as any).resetStateColors = resetStateColors;

/**
 * Updates the color for a specific activity state and saves it to local storage.
 * @param index The index of the state (1-5)
 * @param color The new color value (e.g., "#FF0000")
 */
function updateStateColor(index: number, color: string) {
    const cssRoot = document.querySelector(':root') as HTMLElement;
    cssRoot.style.setProperty(`--state-${index}-color`, color);
    localStorage.setItem(`state-${index}-color`, color);

    const colorInput = document.getElementById(`color-${index}`) as HTMLInputElement;
    if (colorInput) colorInput.value = color;
}
(window as any).updateStateColor = updateStateColor;

window.onload = () => {
    // Initialize the calendar on page load
    createCalendar()
        .then(() => {
            configureCalendarDayButtons();
            renderCalendar();
        })
        .catch(error => {
            console.error('Error initializing calendar:', error);
        });


    // initialize the settings dialog
    initSettingsDialog();

    // Refresh the calendar every 5 seconds
    setInterval(() => {
        renderCalendar();
    }, 5000);
}

