// Update count on popup load
chrome.storage.local.get(["readings"], (res) => {
    const count = (res.readings || []).length;
    document.getElementById("count").innerText = `Readings: ${count}`;
});

// Start capture
document.getElementById("startCapture").addEventListener("click", () => {
    chrome.storage.local.set({ capturing: true });
});

// Stop capture
document.getElementById("stopCapture").addEventListener("click", () => {
    chrome.storage.local.set({ capturing: false });
});

// Clear all stored data
document.getElementById("clearData").addEventListener("click", () => {
    chrome.storage.local.set({ readings: [] });
    document.getElementById("count").innerText = "Readings: 0";
});

// Download CSV
document.getElementById("downloadCsv").addEventListener("click", () => {
    chrome.storage.local.get(["readings"], (res) => {
        const rows = res.readings || [];

        let csv = "SystemID,SystemName,Reading(MWh),Timestamp\n";
        rows.forEach(r => {
            csv += `${r.systemId},${r.systemName},${r.reading},${r.timestamp}\n`;
        });

        const blob = new Blob([csv], { type: "text/csv" });
        const url = URL.createObjectURL(blob);

        chrome.downloads.download({
            url: url,
            filename: "meter_readings.csv"
        });
    });
});
