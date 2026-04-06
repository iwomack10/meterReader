let queueList = [];
let queueIndex = 0;
let queueTabId = null;
let isQueueRunning = false;

function broadcastQueueUpdate() {
    chrome.runtime.sendMessage({
        type: "queue_update",
        status: { isQueueRunning, total: queueList.length, index: queueIndex }
    }).catch(() => {}); // catch error if popup is closed
}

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
        return true; 
    }

    if (message.type === "start_queue") {
        queueList = message.urls;
        queueIndex = 0;
        isQueueRunning = true;
        processNextInQueue();
        sendResponse({ success: true });
        broadcastQueueUpdate();
        return true;
    }

    if (message.type === "stop_queue") {
        isQueueRunning = false;
        if (queueTabId) {
            chrome.tabs.remove(queueTabId).catch(()=>{});
            queueTabId = null;
        }
        sendResponse({ success: true });
        broadcastQueueUpdate();
        return true;
    }

    if (message.type === "get_queue_status") {
        sendResponse({ isQueueRunning, total: queueList.length, index: queueIndex });
        return true;
    }

    // Pinged by content script upon successful sheet post
    if (message.type === "capture_complete") {
        // Did this come from our active queue tab?
        if (isQueueRunning && sender.tab && sender.tab.id === queueTabId) {
            // Close the current tab automatically
            chrome.tabs.remove(queueTabId).catch(()=>{});
            queueTabId = null;
            queueIndex++;
            broadcastQueueUpdate();
            
            // Advance to the next one
            setTimeout(() => {
                processNextInQueue();
            }, 1000);
        }
        sendResponse({ success: true });
        return true;
    }
});

function processNextInQueue() {
    if (!isQueueRunning) return;

    if (queueIndex >= queueList.length) {
        // Complete
        isQueueRunning = false;
        queueTabId = null;
        broadcastQueueUpdate();
        return;
    }

    const url = queueList[queueIndex];
    // Open in a background tab so it doesn't steal focus
    chrome.tabs.create({ url: url, active: false }, (tab) => {
        queueTabId = tab.id;
    });
}
