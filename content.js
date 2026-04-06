let lastCapturedReading = null;
let hasAttemptedPeriodSwitch = false;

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

                if (!hasAttemptedPeriodSwitch) {
                    hasAttemptedPeriodSwitch = true;
                    console.log("Waiting 3 seconds for page events to load before auto-switching...");
                    
                    setTimeout(() => {
                        const activePeriodBtn = document.querySelector("#period-button");
                        if (activePeriodBtn) {
                            try {
                                // React/Material UI often expects the full mouse event cycle to open menus properly
                                const startEvents = ['mousedown', 'mouseup', 'click'];
                                startEvents.forEach(ev => {
                                    activePeriodBtn.dispatchEvent(new MouseEvent(ev, {
                                        view: window,
                                        bubbles: true,
                                        cancelable: true,
                                        buttons: 1
                                    }));
                                });
                            } catch (e) {
                                console.error("Failed to dispatch events to periodBtn", e);
                            }
                            
                            let switchAttempts = 0;
                            const switchInterval = setInterval(() => {
                                try {
                                    switchAttempts++;
                                    
                                    // Look broadly but target interactive items
                                    const elements = document.querySelectorAll("[role='menuitem'], .MuiMenuItem-root, li, .MuiButtonBase-root");
                                    let found = null;
                                    
                                    for (let el of elements) {
                                        if (el !== activePeriodBtn && el.textContent) {
                                            const text = el.textContent.trim();
                                            
                                            // Match text containing Lifetime, handle cases where spaces or icons are attached
                                            if (text.includes("Lifetime")) {
                                                // Check height to make sure the dropdown actually animated in
                                                if (el.getBoundingClientRect().height > 0) {
                                                    found = el;
                                                    break;
                                                }
                                            }
                                        }
                                    }
                                    
                                    if (found) {
                                        console.log("Auto-clicked Lifetime option.", found);
                                        
                                        const endEvents = ['mousedown', 'mouseup', 'click'];
                                        endEvents.forEach(ev => {
                                            found.dispatchEvent(new MouseEvent(ev, {
                                                view: window,
                                                bubbles: true,
                                                cancelable: true,
                                                buttons: 1
                                            }));
                                        });
                                        
                                        clearInterval(switchInterval);
                                    } else if (switchAttempts >= 20) {
                                        console.log("Failed to find Lifetime option to click after 10 seconds.");
                                        clearInterval(switchInterval);
                                    }
                                } catch (err) {
                                    console.error("Error during auto-switch polling:", err);
                                    clearInterval(switchInterval);
                                }
                            }, 500);
                        }
                    }, 3000); // 3 second delay to ensure React listeners are hydrated
                }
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
            } catch (_) { }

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
                        chrome.runtime.sendMessage({ type: "capture_complete" });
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
