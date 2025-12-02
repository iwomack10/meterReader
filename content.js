function captureReading() {
    chrome.storage.local.get(["capturing"], (res) => {
        if (!res.capturing) return; // Do nothing if capture mode off

        // SYSTEM NAME
        const nameEl = document.querySelector("#title_bar .parent_level a");
        const systemName = nameEl ? nameEl.innerText.trim() : "";

        // SYSTEM ID
        let systemId = "";
        try {
            const url = window.location.pathname;
            const match = url.match(/\/systems\/(\d+)/);
            if (match && match[1]) systemId = match[1];
        } catch (_) {}

        // METER READING (lifetime)
        const readingEl = document.querySelector(
            "#energy_lifetime .formatted-value"
        );

        const reading = readingEl
            ? readingEl.innerText.replace(/[^0-9.]/g, "")
            : "";

        if (!reading || !systemId || !systemName) return;

        // Save to storage
        chrome.storage.local.get(["readings"], (res2) => {
            const list = res2.readings || [];

            list.push({
                systemId: systemId,
                systemName: systemName,
                reading: reading,
                timestamp: new Date().toISOString()
            });

            chrome.storage.local.set({ readings: list });
        });
    });
}

// Run once on load
window.addEventListener("load", () => {
    setTimeout(captureReading, 1500);  // let the Enphase UI finish loading
});
