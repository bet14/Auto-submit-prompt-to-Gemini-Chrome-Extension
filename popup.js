document.getElementById('submitBtn').addEventListener('click', () => {
  const promptText = document.getElementById('promptInput').value;
  if (promptText) {
    chrome.tabs.query({active: true, currentWindow: true}, (tabs) => {
      chrome.tabs.sendMessage(tabs[0].id, {
        action: "submitPrompt",
        prompt: promptText
      }, (response) => {
        if (response && response.success) {
          document.getElementById('promptInput').value = '';
        }
      });
    });
  }
});