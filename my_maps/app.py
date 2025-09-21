import requests
import json
from flask import Flask, request, jsonify, render_template
import google.generativeai as genai
import os
from dotenv import load_dotenv
from urllib.parse import urlencode

# Load environment variables from a .env file
load_dotenv()

# Get API keys from environment variables
GOOGLE_MAPS_API_KEY = os.getenv("GOOGLE_MAPS_API_KEY")
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY")
RAPIDAPI_KEY = os.getenv("RAPIDAPI_KEY") 

genai.configure(api_key=GEMINI_API_KEY)

app = Flask(__name__)

# ... (keep your existing get_lat_lon, get_route_info, get_gemini_response functions here) ...

def get_lat_lon(api_key, address):
    # (Your existing function - no changes needed)
    base_url = "https://maps.googleapis.com/maps/api/geocode/json"
    params = {"address": address, "key": api_key}
    try:
        response = requests.get(base_url, params=params)
        response.raise_for_status()
        data = response.json()
        if data["status"] == "OK":
            location = data["results"][0]["geometry"]["location"]
            return location["lat"], location["lng"]
        return None, None
    except Exception:
        return None, None

def get_route_info(api_key, origin, destination, mode, traffic_model=None):
    # (Your existing function - no changes needed)
    origin_coords = get_lat_lon(api_key, origin)
    dest_coords = get_lat_lon(api_key, destination)
    if not origin_coords or not dest_coords: return None, "Invalid origin or destination."
    origin_str = f"{origin_coords[0]},{origin_coords[1]}"
    dest_str = f"{dest_coords[0]},{dest_coords[1]}"
    base_url = "https://maps.googleapis.com/maps/api/directions/json"
    params = {"origin": origin_str, "destination": dest_str, "key": api_key, "mode": mode, "alternatives": "true"}
    if traffic_model and mode == 'driving':
        params["departure_time"] = "now"
        params["traffic_model"] = traffic_model
    try:
        response = requests.get(base_url, params=params)
        response.raise_for_status()
        data = response.json()
        if data["status"] == "OK":
            routes = []
            for route in data["routes"]:
                leg = route["legs"][0]
                maps_params = {"api": 1, "origin": origin, "destination": destination, "travelmode": mode}
                maps_url = f"https://www.google.com/maps/dir/?{urlencode(maps_params)}"
                routes.append({
                    "summary": route.get("summary", "No summary available"),
                    "distance": leg["distance"]["text"], "distance_value": leg["distance"]["value"],
                    "duration": leg["duration"]["text"], "duration_value": leg["duration"]["value"],
                    "steps": [step["html_instructions"] for step in leg["steps"]], "maps_url": maps_url
                })
            return routes, None
        return None, f"Error finding route: {data['status']}"
    except Exception as e:
        return None, f"An error occurred: {e}"

def get_gemini_response(prompt):
    # (Your existing function - no changes needed)
    try:
        model = genai.GenerativeModel('gemini-1.5-flash-latest')
        response = model.generate_content(prompt)
        return response.text, None
    except Exception as e:
        return None, f"Gemini model error: {e}"

# --- NEW FUNCTION TO GET TRAIN DETAILS ---
def get_train_details(origin, destination):
    """
    Fetches train details between two stations using the Railofy API.
    """
    # Note: This API requires station codes (e.g., "NDLS" for New Delhi).
    # A full implementation would first convert city names to station codes.
    # For this example, we will assume the user types in station codes for simplicity.
    
    url = "https://indian-railway-api.p.rapidapi.com/trains/betweenStations"
    
    querystring = {"fromStationCode": origin, "toStationCode": destination}
    
    headers = {
        "X-RapidAPI-Key": RAPIDAPI_KEY,
        "X-RapidAPI-Host": "indian-railway-api.p.rapidapi.com"
    }
    
    try:
        response = requests.get(url, headers=headers, params=querystring)
        response.raise_for_status()
        data = response.json()
        
        if data.get("status") and data.get("data"):
            # Format the data into a readable string for the chatbot
            formatted_response = f"Found {len(data['data'])} trains from {origin} to {destination}:<br><br>"
            for train in data['data']:
                formatted_response += (
                    f"<strong>Train:</strong> {train['train_name']} ({train['train_number']})<br>"
                    f"<strong>Departure:</strong> {train['from_sta']} at {train['departure_time']}<br>"
                    f"<strong>Arrival:</strong> {train['to_sta']} at {train['arrival_time']}<br>"
                    f"<strong>Duration:</strong> {train['duration']}<br>"
                    f"<hr>"
                )
            return formatted_response, None
        else:
            return None, "Could not find train details. Please use station codes (e.g., VSKP for Visakhapatnam)."

    except Exception as e:
        print(f"Train API Error: {e}")
        return None, "Sorry, there was an error fetching train details."

# --- UPDATED FLASK ROUTE ---
@app.route("/api/route", methods=["POST"])
def get_route_api():
    data = request.json
    origin = data.get("origin")
    destination = data.get("destination")
    mode = data.get("mode", "driving")
    
    if mode == "transit":
        # -- THIS BLOCK IS CHANGED --
        # Instead of calling Gemini, we call our new function
        train_info, error = get_train_details(origin, destination)
        if train_info:
            return jsonify({"transit_info": train_info}), 200
        else:
            return jsonify({"error": error}), 500
            
    # This part for other modes remains the same
    route_data, error = get_route_info(GOOGLE_MAPS_API_KEY, origin, destination, mode)
    
    if route_data:
        return jsonify(route_data), 200
    else:
        return jsonify({"error": error}), 500

# ... (keep the rest of your Flask app code)
@app.route("/")
def home():
    return render_template("index.html")

@app.route("/api/chat", methods=["POST"])
def get_chat_response():
    data = request.json
    prompt = data.get("prompt")
    if not prompt: return jsonify({"error": "Prompt is required"}), 400
    response, error = get_gemini_response(prompt)
    if response: return jsonify({"response": response}), 200
    else: return jsonify({"error": error}), 500

if __name__ == "__main__":
    app.run(debug=True)