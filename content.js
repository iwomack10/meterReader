let lastCapturedReading = null;

function captureReading() {
    chrome.storage.local.get(["capturing"], (res) => {
        if (!res.capturing) return; // Only run when capture mode is ON

        const isSolarEdge = window.location.hostname.includes('solaredge.com');
        let systemId = "";
        let systemName = "";
        let reading = "";

        if (isSolarEdge) {
            // ----- SYSTEM ID -----
            const match = window.location.href.match(/siteId=(\d+)/);
            if (match && match[1]) {
                systemId = match[1];
            }

            // ----- PERIOD CHECK -----
            const periodBtn = document.querySelector("#period-button");
            const periodText = periodBtn ? (periodBtn.innerText || periodBtn.getAttribute("aria-label") || "") : "";
            
            if (!periodText.includes("Lifetime")) {
                console.log("Not in Lifetime period. Skipping SolarEdge capture.");
                return;
            }

            // ----- METER READING -----
            let valueEl = document.querySelector(".production-only-value") || document.querySelector(".production-value-units-value") || document.querySelector(".production-value");
            let unitsEl = document.querySelector(".production-only-units") || document.querySelector(".production-only-unit") || document.querySelector(".production-value-units-units") || document.querySelector(".production-value-units-unit") || document.querySelector(".production-units");
            
            if (!valueEl) {
                const altParent = document.querySelector(".production-value-units");
                if (altParent) {
                    valueEl = altParent.querySelector("[class*='value']");
                    unitsEl = altParent.querySelector("[class*='unit']");
                }
            }

            if (valueEl) {
                const val = valueEl.innerText.trim();
                const unit = unitsEl ? unitsEl.innerText.trim() : "";
                reading = unit ? `${val} ${unit}` : val;
            }
            systemName = "SolarEdge";
        } else {
            // ----- SYSTEM NAME -----
            const nameEl = document.querySelector("#title_bar .parent_level a");
            systemName = nameEl ? nameEl.innerText.trim() : "";

            // ----- SYSTEM ID -----
            try {
                const url = window.location.pathname;
                const match = url.match(/\/systems\/(\d+)/);
                if (match && match[1]) systemId = match[1];
            } catch (_) {}

            // ----- METER READING (Lifetime Production) -----
            const readingEl = document.querySelector("#energy_lifetime .formatted-value");
            reading = readingEl
                // Gets the rounded value
                // ? readingEl.innerText.replace(/[^0-9.]/g, "") 
                // Gets the raw value
                ? readingEl.getAttribute("data-value")
                : "";
        }

        if (!reading || !systemId || (!systemName && !isSolarEdge)) return;

        // Prevent duplicate captures for the same system/reading in a single session
        const captureKey = `${systemId}-${reading}`;
        if (lastCapturedReading === captureKey) {
            return;
        }
        lastCapturedReading = captureKey;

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

// Continuously poll for changes (e.g. user toggling to Lifetime period)
// We prevent duplicates using the lastCapturedReading state
setInterval(captureReading, 2000);
