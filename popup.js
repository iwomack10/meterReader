let isCapturing = false;
let currentCount = 0;

const ui = {
    toggleBtn: document.getElementById("toggleCaptureBtn"),
    statusIndicator: document.getElementById("statusIndicator"),
    statusText: document.getElementById("statusText"),
    countDisplay: document.getElementById("count"),
    flashOverlay: document.getElementById("flashOverlay"),
    downloadBtn: document.getElementById("downloadCsv"),
    clearBtn: document.getElementById("clearData")
};

function updateToggleUI() {
    if (isCapturing) {
        ui.toggleBtn.textContent = "Stop Manual Capture";
        ui.toggleBtn.classList.add("stop");
        ui.statusIndicator.classList.remove("inactive");
        ui.statusIndicator.classList.add("active");
        ui.statusText.textContent = "Recording";
    } else {
        ui.toggleBtn.textContent = "Start Manual Capture";
        ui.toggleBtn.classList.remove("stop");
        ui.statusIndicator.classList.remove("active");
        ui.statusIndicator.classList.add("inactive");
        ui.statusText.textContent = "Stopped";
    }
}

function updateCountUI(newCount, animate = false) {
    if (animate && newCount > currentCount) {
        ui.countDisplay.classList.add("bump");
        ui.flashOverlay.classList.remove("show"); // reset
        void ui.flashOverlay.offsetWidth; // trigger reflow
        ui.flashOverlay.classList.add("show");
        
        setTimeout(() => {
            ui.countDisplay.classList.remove("bump");
        }, 300);
    }
    
    currentCount = newCount;
    ui.countDisplay.innerText = currentCount;
}

// Initial Sync
chrome.storage.local.get(["capturing", "readings"], (res) => {
    isCapturing = !!res.capturing;
    updateToggleUI();
    
    const count = (res.readings || []).length;
    updateCountUI(count, false);
});

// Real-time synchronization
chrome.storage.onChanged.addListener((changes, namespace) => {
    if (namespace === "local") {
        if (changes.capturing !== undefined) {
            isCapturing = !!changes.capturing.newValue;
            updateToggleUI();
        }
        
        if (changes.readings !== undefined) {
            const newList = changes.readings.newValue || [];
            updateCountUI(newList.length, true);
        }
    }
});

// Actions
ui.toggleBtn.addEventListener("click", () => {
    chrome.storage.local.set({ capturing: !isCapturing });
});

ui.clearBtn.addEventListener("click", () => {
    chrome.storage.local.set({ readings: [] });
    ui.flashOverlay.classList.remove("show");
});

ui.downloadBtn.addEventListener("click", () => {
    chrome.storage.local.get(["readings"], (res) => {
        const rows = res.readings || [];
        if (rows.length === 0) return;

        let csv = "SystemID,SystemName,Reading,Timestamp\n";
        rows.forEach(r => {
            csv += `"${r.systemId}","${r.systemName}","${r.reading}","${r.timestamp}"\n`;
        });

        const blob = new Blob([csv], { type: "text/csv" });
        const url = URL.createObjectURL(blob);

        chrome.downloads.download({
            url: url,
            filename: "meter_readings.csv"
        });
    });
});

// Queue UI Logic
const queueUi = {
    urlInput: document.getElementById("urlInput"),
    queueStatus: document.getElementById("queueStatus"),
    startQueueBtn: document.getElementById("startQueueBtn"),
    stopQueueBtn: document.getElementById("stopQueueBtn")
};

function updateQueueUI(status) {
    if (status.isQueueRunning) {
        queueUi.startQueueBtn.classList.add("hidden");
        queueUi.stopQueueBtn.classList.remove("hidden");
        queueUi.urlInput.disabled = true;
        queueUi.queueStatus.innerText = `Running: ${status.index} / ${status.total}`;
        queueUi.queueStatus.style.color = "#3fb950"; // Green
    } else {
        queueUi.startQueueBtn.classList.remove("hidden");
        queueUi.stopQueueBtn.classList.add("hidden");
        queueUi.urlInput.disabled = false;
        
        if (status.total > 0 && status.index >= status.total) {
            queueUi.queueStatus.innerText = `Complete!`;
            queueUi.queueStatus.style.color = "#58a6ff"; // Blue
        } else {
            queueUi.queueStatus.innerText = `Idle`;
            queueUi.queueStatus.style.color = "#8b949e"; // Grey
        }
    }
}

// Request Initial Queue Status
chrome.runtime.sendMessage({ type: "get_queue_status" }, (res) => {
    if (res) updateQueueUI(res);
});

// Start Queue
queueUi.startQueueBtn.addEventListener("click", () => {
    const rawUrls = queueUi.urlInput.value.split("\n").map(u => u.trim()).filter(u => u.startsWith("http"));
    if (rawUrls.length === 0) {
        alert("Please enter at least one valid URL.");
        return;
    }
    
    // Auto-enable capture if they forgot
    if (!isCapturing) {
        chrome.storage.local.set({ capturing: true });
    }
    
    chrome.runtime.sendMessage({ type: "start_queue", urls: rawUrls }, (res) => {
        if (res && res.success) {
            updateQueueUI({ isQueueRunning: true, total: rawUrls.length, index: 0 });
        }
    });
});

queueUi.stopQueueBtn.addEventListener("click", () => {
    chrome.runtime.sendMessage({ type: "stop_queue" }, (res) => {
        if (res && res.success) {
            updateQueueUI({ isQueueRunning: false });
        }
    });
});

// Listen for background updates
chrome.runtime.onMessage.addListener((message) => {
    if (message.type === "queue_update") {
        updateQueueUI(message.status);
    }
});
