(() => {
  "use strict";

  const DETAIL_ZOOM = 13;
  const MAX_VISIBLE_CELLS = 30;
  const TAIWAN_BOUNDS = L.latLngBounds([20.5, 118.0], [26.5, 123.8]);
  const mapStatus = document.querySelector("#map-status");
  const resultContainer = document.querySelector("#search-results");
  const recordCount = document.querySelector("#record-count");
  const snapshotDate = document.querySelector("#snapshot-date");
  const searchForm = document.querySelector("#search-form");
  const searchInput = document.querySelector("#search-input");
  const locationButton = document.querySelector("#location-button");

  const map = L.map("map", {
    center: [23.7, 121.0],
    zoom: 7,
    minZoom: 6,
    maxZoom: 18,
    preferCanvas: true,
    worldCopyJump: false,
  });
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: "&copy; OpenStreetMap contributors",
  }).addTo(map);

  const overviewLayer = L.layerGroup().addTo(map);
  const loadedCellLayers = new Map();
  let manifest = null;
  let searchIndex = null;
  let locationLayer = null;
  let highlightedMarker = null;

  const setStatus = (message) => {
    mapStatus.textContent = message;
  };

  const formatSnapshotDate = (value) => {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "資料快照";
    return new Intl.DateTimeFormat("zh-TW", {
      year: "numeric",
      month: "short",
      day: "numeric",
      timeZone: "Asia/Taipei",
    }).format(date);
  };

  const boundsIntersect = (cellBounds, viewport) => {
    const [south, west, north, east] = cellBounds;
    return !(
      north < viewport.getSouth() ||
      south > viewport.getNorth() ||
      east < viewport.getWest() ||
      west > viewport.getEast()
    );
  };

  const popupContent = (record) => {
    const container = document.createElement("div");
    container.className = "toilet-popup";
    const title = document.createElement("strong");
    title.textContent = record.name;
    const address = document.createElement("span");
    address.textContent = record.address || "地址未提供";
    const link = document.createElement("a");
    link.href = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
      `${record.latitude},${record.longitude}`,
    )}`;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = "在 Google Maps 開啟座標";
    container.append(title, address, link);
    return container;
  };

  const markerForRecord = (record) =>
    L.circleMarker([record.latitude, record.longitude], {
      radius: 5,
      weight: 1.5,
      color: "#ffffff",
      fillColor: "#0d675b",
      fillOpacity: 0.88,
    }).bindPopup(popupContent(record));

  const showOverview = () => {
    if (!manifest || overviewLayer.getLayers().length) return;
    const regions = new Map();
    manifest.cells.forEach((cell) => {
      const [south, west, north, east] = cell.bounds;
      const regionSouth = Math.floor(((south + north) / 2) * 2) / 2;
      const regionWest = Math.floor(((west + east) / 2) * 2) / 2;
      const key = `${regionSouth}_${regionWest}`;
      const region = regions.get(key) || {
        bounds: [regionSouth, regionWest, regionSouth + 0.5, regionWest + 0.5],
        count: 0,
      };
      region.count += cell.count;
      regions.set(key, region);
    });
    regions.forEach((region) => {
      const [south, west, north, east] = region.bounds;
      const center = [(south + north) / 2, (west + east) / 2];
      const marker = L.marker(center, {
        icon: L.divIcon({
          className: "cell-label",
          html: region.count.toLocaleString("zh-TW"),
          iconSize: [34, 34],
          iconAnchor: [17, 17],
        }),
        keyboard: true,
        title: `${region.count} 筆公廁資料；點擊放大`,
      });
      marker.on("click", () => map.fitBounds([[south, west], [north, east]], { maxZoom: 13 }));
      marker.addTo(overviewLayer);
    });
  };

  const loadCell = async (cell) => {
    if (loadedCellLayers.has(cell.key)) return;
    const layer = L.layerGroup();
    loadedCellLayers.set(cell.key, layer);
    try {
      const response = await fetch(cell.file);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const records = await response.json();
      records.forEach((record) => markerForRecord(record).addTo(layer));
      layer.addTo(map);
    } catch (error) {
      loadedCellLayers.delete(cell.key);
      console.error("Unable to load archive cell", cell.key, error);
      setStatus("部分分區資料載入失敗，請稍後重試或縮放地圖。");
    }
  };

  const updateVisibleCells = async () => {
    if (!manifest) return;
    if (map.getZoom() < DETAIL_ZOOM) {
      for (const layer of loadedCellLayers.values()) map.removeLayer(layer);
      loadedCellLayers.clear();
      overviewLayer.addTo(map);
      setStatus(`放大到第 ${DETAIL_ZOOM} 級即可查看目前視野的公廁標記。`);
      return;
    }

    map.removeLayer(overviewLayer);
    const visibleCells = manifest.cells.filter((cell) =>
      boundsIntersect(cell.bounds, map.getBounds()),
    );
    if (visibleCells.length > MAX_VISIBLE_CELLS) {
      setStatus("目前視野涵蓋太多資料分區，請再放大地圖。");
      return;
    }

    const visibleKeys = new Set(visibleCells.map((cell) => cell.key));
    for (const [key, layer] of loadedCellLayers) {
      if (!visibleKeys.has(key)) {
        map.removeLayer(layer);
        loadedCellLayers.delete(key);
      }
    }
    const markerTotal = visibleCells.reduce((total, cell) => total + cell.count, 0);
    setStatus(`正在顯示目前視野的 ${markerTotal.toLocaleString("zh-TW")} 筆公廁資料。`);
    await Promise.all(visibleCells.map(loadCell));
  };

  const showRecord = (row) => {
    const record = {
      id: row[0],
      name: row[1],
      address: row[2],
      latitude: row[3],
      longitude: row[4],
    };
    map.setView([record.latitude, record.longitude], 16);
    if (highlightedMarker) map.removeLayer(highlightedMarker);
    highlightedMarker = markerForRecord(record).addTo(map).openPopup();
    document.querySelector("#map").focus({ preventScroll: true });
  };

  const renderSearchResults = (rows, query) => {
    resultContainer.replaceChildren();
    resultContainer.hidden = false;
    if (!rows.length) {
      const empty = document.createElement("p");
      empty.textContent = `找不到包含「${query}」的政府公廁快照。`;
      resultContainer.append(empty);
      return;
    }
    rows.forEach((row) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "search-result";
      const name = document.createElement("strong");
      name.textContent = row[1];
      const address = document.createElement("span");
      address.textContent = row[2] || "地址未提供";
      button.append(name, address);
      button.addEventListener("click", () => showRecord(row));
      resultContainer.append(button);
    });
  };

  searchForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const query = searchInput.value.trim();
    if (query.length < 2) {
      renderSearchResults([], query);
      return;
    }
    try {
      if (!searchIndex) {
        setStatus("第一次搜尋正在下載靜態索引…");
        const response = await fetch("data/search.json");
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        searchIndex = await response.json();
      }
      const normalizedQuery = query.toLocaleLowerCase("zh-TW");
      const matches = searchIndex
        .filter((row) => `${row[1]} ${row[2]}`.toLocaleLowerCase("zh-TW").includes(normalizedQuery))
        .slice(0, 30);
      renderSearchResults(matches, query);
      setStatus(`搜尋完成；顯示前 ${matches.length} 筆符合結果。`);
    } catch (error) {
      console.error("Unable to load search index", error);
      setStatus("搜尋索引載入失敗，地圖仍可繼續使用。");
    }
  });

  locationButton.addEventListener("click", () => {
    if (!window.isSecureContext || !navigator.geolocation) {
      setStatus("此瀏覽器無法使用安全定位；請直接拖曳或搜尋地圖。");
      return;
    }
    locationButton.disabled = true;
    setStatus("正在向瀏覽器要求一次性定位…");
    navigator.geolocation.getCurrentPosition(
      (position) => {
        locationButton.disabled = false;
        const { latitude, longitude, accuracy } = position.coords;
        const point = L.latLng(latitude, longitude);
        if (!TAIWAN_BOUNDS.contains(point) || !Number.isFinite(accuracy) || accuracy > 5000) {
          setStatus(
            "定位結果不在臺灣範圍或精確度不足，因此未移動地圖；請使用搜尋或手動拖曳。",
          );
          return;
        }
        if (locationLayer) map.removeLayer(locationLayer);
        locationLayer = L.layerGroup([
          L.circle(point, {
            radius: accuracy,
            color: "#0d675b",
            fillColor: "#0d675b",
            fillOpacity: 0.08,
            weight: 1,
          }),
          L.circleMarker(point, {
            radius: 7,
            color: "#ffffff",
            fillColor: "#0d675b",
            fillOpacity: 1,
            weight: 2,
          }).bindTooltip(`目前位置（瀏覽器估計誤差約 ${Math.round(accuracy)} 公尺）`),
        ]).addTo(map);
        map.setView(point, 14);
        setStatus(`目前位置已顯示；瀏覽器估計誤差約 ${Math.round(accuracy)} 公尺。`);
      },
      (error) => {
        locationButton.disabled = false;
        const messages = {
          1: "定位權限未允許；地圖與搜尋仍可使用。",
          2: "瀏覽器目前無法取得位置；請使用搜尋或手動拖曳。",
          3: "定位逾時；請稍後重試。",
        };
        setStatus(messages[error.code] || "定位失敗；請使用搜尋或手動拖曳。");
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 },
    );
  });

  map.on("moveend zoomend", updateVisibleCells);

  fetch("data/index.json")
    .then((response) => {
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return response.json();
    })
    .then((data) => {
      manifest = data;
      recordCount.textContent = data.records_exported.toLocaleString("zh-TW");
      snapshotDate.textContent = formatSnapshotDate(data.snapshot_at);
      showOverview();
      updateVisibleCells();
    })
    .catch((error) => {
      console.error("Unable to load archive manifest", error);
      setStatus("政府公廁快照載入失敗；專題說明內容仍可閱讀。");
    });
})();
