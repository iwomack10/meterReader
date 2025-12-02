function captureReading() {
    chrome.storage.local.get(["capturing"], (res) => {
        if (!res.capturing) return; // Only run when capture mode is ON

        // ----- SYSTEM NAME -----
        const nameEl = document.querySelector("#title_bar .parent_level a");
        const systemName = nameEl ? nameEl.innerText.trim() : "";

        // ----- SYSTEM ID -----
        let systemId = "";
        try {
            const url = window.location.pathname;
            const match = url.match(/\/systems\/(\d+)/);
            if (match && match[1]) systemId = match[1];
        } catch (_) {}

        // ----- METER READING (Lifetime Production) -----
        const readingEl = document.querySelector("#energy_lifetime .formatted-value");
        const reading = readingEl
        // Gets the rounded value
            // ? readingEl.innerText.replace(/[^0-9.]/g, "") 
            // Gets the raw value
            ? readingEl.getAttribute("data-value")
            : "";

        if (!reading || !systemId || !systemName) return;

        // Save locally inside extension
        chrome.storage.local.get(["readings"], (res2) => {
            const list = res2.readings || [];

            const entry = {
                systemId: systemId,
                systemName: systemName,
                reading: reading,
                timestamp: new Date().toISOString()
            };

            list.push(entry);

            chrome.storage.local.set({ readings: list });

            // -----------------------------------------------------------
            //  SEND TO GOOGLE SHEETS (via background.js)
            // -----------------------------------------------------------
            chrome.runtime.sendMessage(
                {
                    type: "post_to_sheets",
                    url: "https://script.google.com/macros/s/AKfycbzchVwGBklsEt8gyTYDdHNGkZnpwVwAi1wp_RvrslcPHbvn5jrhjSxI1jrENGDnXeUr/exec",
                    data: entry
                },
                (response) => {
                    if (response && response.success) {
                        console.log("Sheets update OK:", response.response);
                    } else {
                        console.error("Sheets update FAILED:", response?.error);
                    }
                }
            );
        });
    });
}

// Run once on load after UI populates
window.addEventListener("load", () => {
    setTimeout(captureReading, 1500);
});
