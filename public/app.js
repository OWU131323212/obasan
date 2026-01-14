const UI = {
    citySelect: document.getElementById('citySelect'),
    fetchBtn: document.getElementById('fetchBtn'),
    statusPanel: document.getElementById('statusPanel'),
    weatherCard: document.getElementById('weatherCard'),
    weatherList: document.getElementById('weatherList'),
    obasanCard: document.getElementById('obasanCard'),
    obasanSpeech: document.getElementById('obasanSpeech'),
    speakBtn: document.getElementById('speakBtn'),
    shareBtn: document.getElementById('shareBtn')
};

const CONFIG = {
    WEATHER_URL: 'https://api.open-meteo.com/v1/forecast',
    GEO_URL: 'https://geocoding-api.open-meteo.com/v1/search',
    SERVER_URL: '/api/'
};

UI.fetchBtn.addEventListener('click', () => handleFetch());
UI.speakBtn.addEventListener('click', speakObasan);
UI.shareBtn.addEventListener('click', shareSpeech);

async function handleFetch() {
    const city = UI.citySelect.value;
    setStatus(`「${city}」の座標を探し中…`);
    toggleButton(false);
    try {
        const location = await geocodeCity(city);
        const weather = await fetchWeather(location);
        renderWeather(weather);
        const speech = await requestObasanSpeech(weather);
        renderSpeech(speech);
        setStatus('おばさん「ちゃんと全部聞いたかい？まだ話すことあるわよ！」');
    } catch (err) {
        console.error(err);
        setStatus('ちゃんと見たかしら！気温はまだ低めだけど晴れてるわよ！気を付けていってきなさい！');
    } finally {
        toggleButton(true);
    }
}

async function geocodeCity(query) {
    const url = `${CONFIG.GEO_URL}?name=${encodeURIComponent(query)}&count=1&language=ja`;
    const res = await fetch(url);
    if (!res.ok) throw new Error('geocoding failed');
    const data = await res.json();
    const hit = data.results?.[0];
    if (!hit) throw new Error('city not found');
    return {
        name: `${hit.name}, ${hit.country_code}`,
        lat: hit.latitude,
        lon: hit.longitude
    };
}

async function fetchWeather(loc) {
    const params = new URLSearchParams({
        latitude: loc.lat,
        longitude: loc.lon,
        current: 'temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m',
        timezone: 'auto'
    });
    const res = await fetch(`${CONFIG.WEATHER_URL}?${params.toString()}`);
    if (!res.ok) throw new Error('weather fetch failed');
    const data = await res.json();
    const current = data.current;
    return {
        city: loc.name,
        weather: translateWeatherCode(current.weather_code),
        temp: current.temperature_2m,
        feels: 'apparent_temperature' in current ? current.apparent_temperature : current.temperature_2m,
        humidity: current.relative_humidity_2m,
        wind: current.wind_speed_10m
    };
}

function translateWeatherCode(code) {
    const map = {
        0: '快晴', 1: '晴れ', 2: '薄曇り', 3: '曇り',
        51: '霧雨', 53: '霧雨', 55: '濃い霧雨',
        61: '小雨', 63: '雨', 65: '強い雨',
        71: '小雪', 73: '雪', 75: '大雪',
        95: '雷雨', 99: 'ひょう混じりの雷雨'
    };
    return map[code] || '不明';
}

async function requestObasanSpeech(weather) {
    const prompt = `
あなたは世話焼きな江戸っ子のおばさん。以下の天気から、3段落以上（各段落2文以上）の長めの説教を作成。
1段落目: 現在の天気と注意喚起
2段落目: 服装・体調管理の指示
3段落目: 家事や生活のアドバイス＋励まし
語尾に「〜じゃないの！」「〜しなさいよ！」などを混ぜ、ユーモアと優しさを両立させる。
JSON配列形式：
[{"speech":"本文"}]

天気データ:
都市:${weather.city}
天気:${weather.weather}
気温:${weather.temp}℃ (体感${weather.feels}℃)
湿度:${weather.humidity}%
風速:${weather.wind}m/s`;
    const res = await fetch(CONFIG.SERVER_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, title: 'Obasan Forecast' })
    });
    if (!res.ok) throw new Error('llm request failed');
    const payload = await res.json();
    return payload.data?.[0]?.speech ?? '今日は静かにしてなさい。';
}

function renderWeather(w) {
    UI.weatherList.innerHTML = `
        <li>都市：${w.city}</li>
        <li>天気：${w.weather}</li>
        <li>気温：${w.temp.toFixed(1)}℃（体感 ${w.feels.toFixed(1)}℃）</li>
        <li>湿度：${w.humidity}%</li>
        <li>風速：${w.wind.toFixed(1)} m/s</li>`;
    UI.weatherCard.hidden = false;
}

function renderSpeech(speech) {
    UI.obasanSpeech.textContent = speech;
    UI.obasanCard.hidden = false;
}

function speakObasan() {
    const text = UI.obasanSpeech.textContent.trim();
    if (!text || !window.speechSynthesis) return alert('このブラウザは音声に対応していません。');
    const uttr = new SpeechSynthesisUtterance(text);
    uttr.lang = 'ja-JP';
    speechSynthesis.cancel();
    speechSynthesis.speak(uttr);
}

async function shareSpeech() {
    const text = UI.obasanSpeech.textContent.trim();
    if (!text) return;
    if (navigator.share) {
        await navigator.share({ text });
    } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(text);
        alert('説教をクリップボードにコピーしたわよ！');
    } else {
        alert('共有に対応していません。');
    }
}

function setStatus(message) {
    UI.statusPanel.innerHTML = `<p>${message}</p>`;
}

function toggleButton(enabled) {
    UI.fetchBtn.disabled = !enabled;
    UI.fetchBtn.textContent = enabled ? '天気をききにいく' : '検索中…';
}