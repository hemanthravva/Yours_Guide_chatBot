// Helper function
function el(id) {
    return document.getElementById(id);
}

// --- THEME SWITCHER LOGIC ---
const themeToggle = el('theme-toggle');
const body = document.body;

// Function to apply the theme
function applyTheme(theme) {
    if (theme === 'dark') {
        body.classList.add('dark-mode');
        themeToggle.checked = true;
    } else {
        body.classList.remove('dark-mode');
        themeToggle.checked = false;
    }
}

// Event listener for the toggle
themeToggle.addEventListener('change', () => {
    const newTheme = themeToggle.checked ? 'dark' : 'light';
    localStorage.setItem('theme', newTheme); // Save preference
    applyTheme(newTheme);
});

// On page load, check for saved theme
document.addEventListener('DOMContentLoaded', () => {
    const savedTheme = localStorage.getItem('theme') || 'light'; // Default to light
    applyTheme(savedTheme);
});
// --- END OF THEME LOGIC ---


function appendMessage(html, who) {
    const box = el('chat-box');
    const wrap = document.createElement('div');
    wrap.className = (who === 'user' ? 'user-message' : 'bot-message');
    const bubble = document.createElement('div');
    bubble.className = 'message-text';
    bubble.innerHTML = html; 
    wrap.appendChild(bubble);
    box.appendChild(wrap);
    box.scrollTop = box.scrollHeight;
}

function parseFreeForm(text) {
    const routeRegex = /route\s+from\s+(.+?)\s+to\s+(.+)$/i;
    const match = text.trim().match(routeRegex);
    if (match) {
        return { type: 'route', origin: match[1].trim(), destination: match[2].trim() };
    }
    return { type: 'chat', query: text };
}

async function requestRoute(origin, destination, mode) {
    const res = await fetch('/api/route', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ origin, destination, mode })
    });
    
    const ct = res.headers.get('content-type') || '';
    if (!ct.includes('application/json')) {
        const txt = await res.text();
        throw new Error('Non-JSON response (' + res.status + '): ' + txt.slice(0, 200));
    }
    const data = await res.json();
    if (!res.ok || data.error) throw new Error(data.error || 'Route error');
    return data;
}

async function requestChatResponse(prompt) {
    const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt })
    });
    
    const ct = res.headers.get('content-type') || '';
    if (!ct.includes('application/json')) {
        const txt = await res.text();
        throw new Error('Non-JSON response (' + res.status + '): ' + txt.slice(0, 200));
    }
    const data = await res.json();
    if (!res.ok || data.error) throw new Error(data.error || 'Chat error');
    return data;
}

async function handleRequest(parsedRequest) {
    if (parsedRequest.type === 'route') {
        const { origin, destination } = parsedRequest;
        const mode = el('mode').value;
        appendMessage(`Finding directions from <strong>${origin}</strong> to <strong>${destination}</strong>...`, 'bot');
        try {
            const data = await requestRoute(origin, destination, mode);
            if (data.transit_info) {
                const out = `<strong>Train Details:</strong><br>${data.transit_info}`;
                appendMessage(out, 'bot');
            } else if (Array.isArray(data) && data.length > 0) {
                data.sort((a, b) => a.duration_value - b.duration_value);
                appendMessage(`I found ${data.length} route option(s) for you. Here is the fastest one first:`, 'bot');

                const routesHtml = data.map((route, index) => {
                    const stepsHtml = route.steps.map((s, i) => `<li>${s}</li>`).join("");
                    const isFastest = index === 0 ? ' <span class="tag">Fastest</span>' : '';
                    
                    return `<div class="route-option">
                                <strong>Route ${index + 1}</strong>${isFastest}<br>
                                Via: ${route.summary}<br>
                                <strong>Distance:</strong> ${route.distance}<br>
                                <strong>Time:</strong> ${route.duration}<br>
                                <a href="${route.maps_url}" target="_blank">View on Google Maps</a><br><br>
                                <strong>Directions:</strong><br>
                                <ol>${stepsHtml}</ol>
                            </div>`;
                }).join("");
                appendMessage(routesHtml, 'bot');
            } else {
                appendMessage("Sorry, I couldn't find any routes.", 'bot');
            }
        } catch (err) {
            appendMessage(String(err), 'bot');
        }
    } else if (parsedRequest.type === 'chat') {
        try {
            const data = await requestChatResponse(parsedRequest.query);
            appendMessage(data.response, 'bot');
        } catch (err) {
            appendMessage(String(err), 'bot');
        }
    }
}

function sendMessage() {
    const input = el('user-input');
    const text = input.value.trim();
    if (!text) return;
    appendMessage(text, 'user');
    const parsed = parseFreeForm(text);
    handleRequest(parsed);
    input.value = '';
}

function handleGoClick() {
    const origin = el('origin').value.trim();
    const destination = el('destination').value.trim();
    if (!origin || !destination) {
        appendMessage("Please provide both origin and destination.", 'bot');
        return;
    }
    handleRequest({ type: 'route', origin: origin, destination: destination });
}

function newChat() {
    el('chat-box').innerHTML = `
        <div class="bot-message">
            <div class="message-text">
                Hello! Type “route from Vizianagaram to Visakhapatnam” or use the fields below.
            </div>
        </div>
        <div class="panel">
            <input id="origin" placeholder="From (e.g., Vizianagaram)" />
            <input id="destination" placeholder="Destination (e.g., Visakhapatnam)" />
            <button id="go-btn" class="solid">Get route</button>
        </div>`;
    
    el('go-btn').addEventListener('click', handleGoClick);
    el('user-input').value = '';
}

// Initial event listeners
el('go-btn').addEventListener('click', handleGoClick);
el('new-chat-btn').addEventListener('click', newChat);
el('user-input').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') sendMessage();
});
el('send-btn').addEventListener('click', sendMessage);