chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.type === "post_to_sheets") {

        fetch(message.url, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(message.data)
        })
        .then(res => res.text())
        .then(txt => {
            console.log("Sheets response:", txt);
            sendResponse({ success: true, response: txt });
        })
        .catch(err => {
            console.error("Sheets fetch failed:", err);
            sendResponse({ success: false, error: err.toString() });
        });

        return true; // Required for async sendResponse()
    }
});
