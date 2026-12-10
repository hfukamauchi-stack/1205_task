
// ======================================
// 1. 港の情報
// ======================================

const ports = {
  hayama: {
    name: "葉山新港",
    english: "HAYAMA NEW PORT",
    lat: 35.2850,
    lon: 139.5700
  },

  enoshima: {
    name: "江の島ヨットハーバー",
    english: "ENOSHIMA YACHT HARBOR",
    lat: 35.3000,
    lon: 139.4800
  }
};


// ======================================
// 2. 地図の初期設定
// ======================================

const map = L.map("map").setView([35.295, 139.525], 11);

L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
  attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
}).addTo(map);


// 港のマーカーを保存
const markers = {};


// 港ごとにマーカーを設置
Object.entries(ports).forEach(([id, port]) => {

  const marker = L.marker([port.lat, port.lon]).addTo(map);

  marker.bindPopup(`<strong>${port.name}</strong><br>クリックして風況を確認`);

  marker.on("click", () => {
    selectPort(id);
  });

  markers[id] = marker;

});


// ======================================
// 3. 港を選択する
// ======================================

let selectedPort = null;

document.querySelectorAll(".location-btn").forEach(button => {

  button.addEventListener("click", () => {

    const portId = button.dataset.port;

    selectPort(portId);

  });

});


function selectPort(portId) {

  selectedPort = portId;

  const port = ports[portId];

  // 港の位置に地図を移動
  map.flyTo([port.lat, port.lon], 12);

  // マーカーのポップアップ表示
  markers[portId].openPopup();

  // 選択中のボタンのデザイン変更
  document.querySelectorAll(".location-btn").forEach(button => {

    button.classList.toggle(
      "active",
      button.dataset.port === portId
    );

  });

  // 港の名前を表示
  document.getElementById("port-name").textContent = port.name;

  document.getElementById("port-en").textContent = port.english;

  // 風速データを取得
  getWeather(portId);

}


// ======================================
// 4. 気象庁データの取得
// ======================================

const JMA_BASE = --------------------------------
async function fetchJMA(url) {

  const response = await fetch(url, {
    cache: "no-store"
  });

  if (!response.ok) {
    throw new Error("気象庁データを取得できませんでした。");
  }

  return await response.json();
}


// 最新の観測時刻を取得
async function getLatestTime() {

  const response = await fetch(
    `${JMA_BASE}/data/latest_time.txt`,
    { cache: "no-store" }
  );

  if (!response.ok) {
    throw new Error("最新観測時刻を取得できませんでした。");
  }

  const text = await response.text();

  return text.trim();
}


// ======================================
// 5. 観測所の緯度・経度を変換
// ======================================

function convertCoordinate(value) {

  // アメダスの座標は [度, 分] 形式
  if (!Array.isArray(value)) {
    return Number(value);
  }

  return Number(value[0]) + Number(value[1]) / 60;

}


// ======================================
// 6. 2地点間の距離を計算
// ======================================

function calculateDistance(lat1, lon1, lat2, lon2) {

  const R = 6371;

  const toRad = degree => degree * Math.PI / 180;

  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);

  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) *
    Math.cos(toRad(lat2)) *
    Math.sin(dLon / 2) ** 2;

  const c = 2 * Math.atan2(
    Math.sqrt(a),
    Math.sqrt(1 - a)
  );

  return R * c;

}


// ======================================
// 7. 最寄りの風速観測所を探す
// ======================================

function findNearestStation(port, stationTable, weatherData) {

  const candidates = [];

  Object.entries(stationTable).forEach(([id, station]) => {

    // 風速データが存在するか確認
    const observation = weatherData[id];

    if (
      !observation ||
      !Array.isArray(observation.wind) ||
      typeof observation.wind[0] !== "number" ||
      !Number.isFinite(observation.wind[0])
    ) {
      return;
    }

    // 観測所の座標を取得
    const lat = convertCoordinate(station.lat);
    const lon = convertCoordinate(station.lon);

    if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
      return;
    }

    // 港から観測所までの距離
    const distance = calculateDistance(
      port.lat,
      port.lon,
      lat,
      lon
    );

    candidates.push({
      id: id,
      name: station.kjName || station.enName || id,
      distance: distance,
      windSpeed: observation.wind[0],
      windDirection: observation.wind[1]
    });

  });

  // 距離の近い順に並べる
  candidates.sort((a, b) => a.distance - b.distance);

  return candidates[0] || null;

}


// ======================================
// 8. 風向を日本語に変換
// ======================================

function getWindDirection(direction) {

  const directions = {
    0: "静穏",
    1: "北北東",
    2: "北東",
    3: "東北東",
    4: "東",
    5: "東南東",
    6: "南東",
    7: "南南東",
    8: "南",
    9: "南南西",
    10: "南西",
    11: "西南西",
    12: "西",
    13: "西北西",
    14: "北西",
    15: "北北西",
    16: "北"
  };

  return directions[direction] ?? "--";

}


// ======================================
// 9. 風速から旗を判定
// ======================================

function judgeFlag(speed) {

  if (speed >= 10) {

    return {
      flag: "赤旗",
      icon: "赤",
      status: "出艇不可",
      description: "平均風速が10m/s以上です。出艇不可の判定です。",
      className: "status-red",
      label: "RED FLAG"
    };

  } else if (speed >= 8) {

    return {
      flag: "黄旗",
      icon: "黄",
      status: "注意",
      description: "平均風速が8m/s以上です。慎重な判断が必要です。",
      className: "status-yellow",
      label: "YELLOW FLAG"
    };

  } else {

    return {
      flag: "緑旗",
      icon: "緑",
      status: "風速基準上は通常",
      description: "平均風速は8m/s未満です。他の気象条件も確認してください。",
      className: "status-green",
      label: "GREEN FLAG"
    };

  }

}


// ======================================
// 10. 画面に結果を表示
// ======================================

function displayResult(station, port) {

  const speed = station.windSpeed;

  const result = judgeFlag(speed);

  // 旗の判定
  document.getElementById("flag-icon").textContent = result.icon;

  document.getElementById("status-title").textContent =
    result.status;

  document.getElementById("status-description").textContent =
    result.description;

  document.getElementById("status-label").textContent =
    result.label;

  // カードの色を変更
  const card = document.getElementById("result-card");

  card.classList.remove(
    "status-red",
    "status-yellow",
    "status-green"
  );

  card.classList.add(result.className);

  // 風速
  document.getElementById("wind-speed").textContent =
    speed.toFixed(1);

  // 風向
  document.getElementById("wind-direction").textContent =
    getWindDirection(station.windDirection);

  // 観測所
  document.getElementById("station-name").textContent =
    station.name;

  // 観測所からの距離
  document.getElementById("station-distance").textContent =
    station.distance.toFixed(1) + " km";

  // データ取得状況
  document.getElementById("data-status").textContent =
    "取得成功";

}


// ======================================
// 11. 天気データをまとめて取得
// ======================================

async function getWeather(portId) {

  const port = ports[portId];

  document.getElementById("data-status").textContent =
    "データ取得中...";

  document.getElementById("update-time").textContent =
    "LOADING...";

  try {

    // 最新観測時刻を取得
    const latestTime = await getLatestTime();

    // YYYYMMDDHHMMSS に変換
    const match = latestTime.match(
      /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})/
    );

    if (!match) {
      throw new Error("観測時刻の形式が不正です。");
    }

    const timestamp =
      match[1] +
      match[2] +
      match[3] +
      match[4] +
      match[5] +
      match[6];

    // 観測所一覧と最新の全国データを取得
    const [stationTable, weatherData] = await Promise.all([

      fetchJMA(`${JMA_BASE}/const/amedastable.json`),

      fetchJMA(`${JMA_BASE}/data/map/${timestamp}.json`)

    ]);

    // 最寄りの観測所を検索
    const station = findNearestStation(
      port,
      stationTable,
      weatherData
    );

    if (!station) {
      throw new Error("近隣の風速データが見つかりません。");
    }

    // 結果を表示
    displayResult(station, port);

    // 観測時刻を表示
    const date = new Date(latestTime);

    document.getElementById("update-time").textContent =
      "OBSERVED : " +
      date.toLocaleString("ja-JP");

  } catch (error) {

    console.error(error);

    document.getElementById("data-status").textContent =
      "取得エラー";

    document.getElementById("update-time").textContent =
      "DATA ERROR";

    document.getElementById("flag-icon").textContent = "？";

    document.getElementById("status-title").textContent =
      "データ取得不可";

    document.getElementById("status-description").textContent =
      "観測データを取得できませんでした。時間をおいて再度お試しください。";

    document.getElementById("wind-speed").textContent = "--";

    document.getElementById("wind-direction").textContent = "--";

    document.getElementById("station-name").textContent = "--";

    document.getElementById("station-distance").textContent = "--";

    document.getElementById("status-label").textContent =
      "NO DATA";

    const card = document.getElementById("result-card");

    card.classList.remove(
      "status-red",
      "status-yellow",
      "status-green"
    );

  }

}


// ======================================
// 12. 自動更新
// ======================================

// 10分ごとに最新データを取得
setInterval(() => {

  if (selectedPort) {

    getWeather(selectedPort);

  }

}, 10 * 60 * 1000);