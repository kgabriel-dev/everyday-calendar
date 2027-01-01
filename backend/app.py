from flask import Flask, request, jsonify
from flask_cors import CORS
import json
import os
import re


app = Flask(__name__)
# Allow all origins for CORS
CORS(app, resources={r"/*": {"origins": "*"}})

# Define the path to the data file
DATA_FILE = os.path.dirname(os.path.abspath(__file__)) + '/data.json'
SETTINGS_FILE = os.path.dirname(os.path.abspath(__file__)) + '/settings.json'

DEFAULT_COLORS = ["#FFD700", "#2667FF", "#B9E6FF", "#E36397", "#40F99B"]
HEX_COLOR_PATTERN = re.compile(r'^#[0-9a-fA-F]{6}$')

# define the data name to be displayed
display_name = ""


def read_data():
    """
    Read all activities and their data from the JSON file.
    """

    if not os.path.exists(DATA_FILE):
        return {}
    
    with open(DATA_FILE, 'r') as file:
        return json.load(file)


def write_data(data):
    """
    Write all activities and their data to the JSON file.
    """

    with open(DATA_FILE, 'w') as file:
        json.dump(data, file, indent=2)


def read_settings():
    """
    Read the global settings (state colors) from the JSON file.
    Missing or invalid entries fall back to the default colors.
    """

    colors = list(DEFAULT_COLORS)

    if not os.path.exists(SETTINGS_FILE):
        return {"colors": colors}

    try:
        with open(SETTINGS_FILE, 'r') as file:
            settings = json.load(file)
    except (OSError, ValueError):
        return {"colors": colors}

    stored_colors = settings.get("colors") if isinstance(settings, dict) else None
    if isinstance(stored_colors, list):
        for i in range(min(len(colors), len(stored_colors))):
            if isinstance(stored_colors[i], str) and HEX_COLOR_PATTERN.match(stored_colors[i]):
                colors[i] = stored_colors[i]

    return {"colors": colors}


def write_settings(settings):
    """
    Write the global settings to the JSON file.
    """

    with open(SETTINGS_FILE, 'w') as file:
        json.dump(settings, file, indent=2)


def is_valid_color_list(colors):
    """
    Check that colors is a list of 5 hex color strings.
    """

    return (
        isinstance(colors, list)
        and len(colors) == len(DEFAULT_COLORS)
        and all(isinstance(color, str) and HEX_COLOR_PATTERN.match(color) for color in colors)
    )


@app.route('/complete', methods=['GET'])
def get_data():
    """
    Return all activities and their data.
    """

    data = read_data()
    
    returned_data = [{
        "title": activity,
        "number_of_states": data[activity]["number_of_states"],
        "calendar": data[activity]["calendar"]
    } for activity in data]
    
    return jsonify(returned_data), 200


@app.route('/display', methods=['GET'])
def display_data():
    """
    Return the data for the activity currently set to be displayed.
    """

    data = read_data()
    if not data:
        return jsonify({"message": "No data available"}), 404

    # get the entry with the display name
    display_data = data.get(display_name, None)

    if display_data is None:
        return jsonify({"message": f"No data available for data name '{display_data}'"}), 404
    
    return_data = {
        "title": display_name,
        "calendar": display_data["calendar"],
        "number_of_states": display_data["number_of_states"],
        "colors": read_settings()["colors"]
    }

    return jsonify(return_data), 200


@app.route('/colors', methods=['GET'])
def get_colors():
    """
    Return the state colors used by the calendar and the display.
    """

    return jsonify(read_settings()), 200


@app.route('/colors', methods=['POST'])
def set_colors():
    """
    Update the state colors used by the calendar and the display.
    """

    colors = request.json.get('colors') if request.is_json else None

    if not is_valid_color_list(colors):
        return jsonify({"error": f"Colors must be a list of {len(DEFAULT_COLORS)} hex color strings (e.g. '#FFD700')"}), 400

    settings = read_settings()
    settings["colors"] = colors
    write_settings(settings)

    return jsonify(settings), 200


@app.route('/delete', methods=['POST'])
def delete_activity():
    """
    Delete an activity by its title.
    """

    activity = request.json.get('title')

    if not activity:
        return jsonify({"error": "No activity provided"}), 400

    data = read_data()

    if activity in data:
        del data[activity]
        write_data(data)

        global display_name
        if display_name == activity:
            display_name = next(iter(data), "")  # Set to the first activity or empty if none left

        return jsonify({"message": f"Activity '{activity}' deleted successfully"}), 200
    else:
        return jsonify({"error": f"Activity '{activity}' not found"}), 404


@app.route('/rename', methods=['POST'])
def edit_activity_title():
    """
    Rename an activity by providing old and new titles.
    """

    old_title = request.json.get('oldTitle')
    new_title = request.json.get('newTitle')

    if not old_title or not new_title:
        return jsonify({"error": "Both old and new titles must be provided"}), 400

    data = read_data()

    if new_title in data:
        return jsonify({"error": f"Activity '{new_title}' already exists"}), 400

    if old_title in data:
        data[new_title] = data.pop(old_title)
        write_data(data)

        global display_name
        if display_name == old_title:
            display_name = new_title

        return jsonify({"message": f"Activity title changed from '{old_title}' to '{new_title}'"}), 200
    else:
        return jsonify({"error": f"Activity '{old_title}' not found"}), 404
    

@app.route('/reset', methods=['POST'])
def reset_activity():
    """
    Reset the activity data to an empty list.
    """
    
    activity = request.json.get('title')

    if not activity:
        return jsonify({"error": "No activity provided"}), 400

    data = read_data()

    if activity in data:
        data[activity]["calendar"] = []
        write_data(data)
        return jsonify({"message": f"Activity '{activity}' reset successfully"}), 200
    else:
        return jsonify({"error": f"Activity '{activity}' not found"}), 404


@app.route('/update', methods=['POST'])
def update_activity():
    """
    Update the calendar data for a specific activity by providing its title and a new data list.
    """

    activity = request.json.get('title')
    new_data = request.json.get('data')

    if not activity or new_data is None:
        return jsonify({"error": "Activity title and data must be provided"}), 400

    data = read_data()

    if activity in data:
        data[activity]["calendar"] = new_data
        write_data(data)
        return jsonify({"message": f"Activity '{activity}' updated successfully"}), 200
    else:
        return jsonify({"error": f"Activity '{activity}' not found"}), 404


@app.route('/change-display', methods=['POST'])
def change_display_name():
    """
    Change the activity to be displayed.
    """

    global display_name
    new_display_name = request.json.get('title')

    if not new_display_name:
        return jsonify({"error": "Display name must be provided"}), 400

    display_name = new_display_name
    return jsonify({"message": f"Display name changed to '{display_name}'"}), 200


@app.route('/add', methods=['POST'])
def add_activity():
    """
    Add a new activity with the given title and number of states.
    """

    activity = request.json.get('title')
    states = request.json.get('number_of_states', 2)

    if not activity:
        return jsonify({"error": "Activity title must be provided"}), 400

    data = read_data()

    if activity in data:
        return jsonify({"error": f"Activity '{activity}' already exists"}), 400

    data[activity] = {
        "number_of_states": states,
        "calendar": []
    }
    write_data(data)

    return jsonify({"message": f"Activity '{activity}' added successfully"}), 201


@app.route('/set-states', methods=['POST'])
def set_activity_states():
    """
    Set the number of states for a specific activity.
    """

    activity = request.json.get('title')
    num_states = request.json.get('states')

    if not activity or num_states is None:
        return jsonify({"error": "Activity title and number of states must be provided"}), 400

    try:
        num_states = int(num_states)
    except (TypeError, ValueError):
        return jsonify({"error": "Number of states must be an integer"}), 400

    if num_states < 2:
        return jsonify({"error": "Number of states must be at least 2"}), 400

    data = read_data()

    # Adjust existing data to fit the new number of states
    if activity in data:
        data[activity]["number_of_states"] = num_states

        for month in data[activity]["calendar"]:
            for i, day in enumerate(month):
                # Adjust day value if it exceeds or equals new number of states
                month[i] = 0 if day >= num_states else day

        write_data(data)
        return jsonify({"message": f"Activity '{activity}' number of states updated to {num_states}"}), 200
    else:
        return jsonify({"error": f"Activity '{activity}' not found"}), 404


@app.route('/export', methods=['GET'])
def export_activity():
    """
    Export the data for a specific activity.
    """

    activity = request.args.get('title')

    if not activity:
        return jsonify({"error": "Activity title must be provided"}), 400

    data = read_data()

    if activity in data:
        return jsonify(data[activity]), 200
    else:
        return jsonify({"error": f"Activity '{activity}' not found"}), 404


@app.route('/import', methods=['POST'])
def import_activity():
    """
    Import data for a specific activity.
    """

    activity = request.json.get('title')
    imported_data = request.json.get('data')

    if not activity or imported_data is None:
        return jsonify({"error": "Activity title and data must be provided"}), 400

    data = read_data()

    if activity in data:
        return jsonify({"error": f"Activity '{activity}' already exists"}), 400

    data[activity] = imported_data
    write_data(data)

    return jsonify({"message": f"Activity '{activity}' imported successfully"}), 200


if __name__ == '__main__':
    # set the display name to the first activity in the data file
    data = read_data()
    if data:
        display_name = next(iter(data))  # Get the first key from the data dictionary
    else:
        display_name = ""  # Set to empty if no data is available
    print(f"Display name set to: {display_name}")

    # Run the Flask app
    app.run(host='0.0.0.0', port=5000)