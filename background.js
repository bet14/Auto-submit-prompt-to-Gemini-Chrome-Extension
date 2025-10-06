// Xử lý khi extension được cài đặt
chrome.runtime.onInstalled.addListener(() => {
  console.log('Extension đã được cài đặt thành công');
});

// Lắng nghe message từ popup
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === "injectScript") {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs.length === 0) {
        sendResponse({ success: false, error: "Không tìm thấy tab đang hoạt động" });
        return;
      }
      
      const activeTab = tabs[0];
      
      // Tiêm script vào trang
      chrome.scripting.executeScript({
        target: { tabId: activeTab.id },
        function: findAndInteractWithElements,
        args: [message.text]
      })
      .then(results => {
        if (results && results[0]) {
          sendResponse({ success: true, result: results[0].result });
        } else {
          sendResponse({ success: false, error: "Không nhận được kết quả từ script" });
        }
      })
      .catch(error => {
        console.error("Lỗi khi chạy script:", error);
        sendResponse({ success: false, error: error.message });
      });
    });
    
    return true; // Giữ kết nối mở cho sendResponse bất đồng bộ
  }
});

// Hàm được tiêm vào trang để tìm và tương tác với các phần tử
function findAndInteractWithElements(text) {
  const log = [];
  
  try {
    log.push("Bắt đầu tìm phần tử nhập prompt...");
    
    // Danh sách các selector có thể cho phần tử nhập prompt
    const promptSelectors = [
      // Selector cụ thể cho Gemini
      'textarea[placeholder="Message Gemini"]',
      'textarea[placeholder="Nhắn tin với Gemini"]',
      'textarea[aria-label*="Message"]',
      'textarea[aria-label*="Nhắn tin"]',
      'div[contenteditable="true"][aria-label*="Message"]',
      'div[contenteditable="true"][aria-label*="Nhắn tin"]',
      
      // Selector phổ biến cho các phần tử nhập liệu
      'textarea:not([disabled])',
      'div[contenteditable="true"]:not([aria-hidden="true"])',
      'div[role="textbox"]:not([aria-hidden="true"])',
      'div[aria-multiline="true"]',
      'rich-textarea div',
      'p[contenteditable="true"]',
      'div.textarea'
    ];
    
    // Tìm phần tử nhập prompt
    let promptInput = null;
    
    // Thử tất cả các selector
    for (const selector of promptSelectors) {
      try {
        const elements = document.querySelectorAll(selector);
        
        for (const element of elements) {
          // Chỉ xem xét các phần tử có thể nhìn thấy
          if (isVisible(element)) {
            promptInput = element;
            log.push(`Tìm thấy phần tử nhập prompt với selector: ${selector}`);
            break;
          }
        }
        
        if (promptInput) break;
      } catch (e) {
        log.push(`Lỗi khi tìm với selector ${selector}: ${e.message}`);
      }
    }
    
    // Nếu không tìm thấy, thử các phương pháp khác
    if (!promptInput) {
      log.push("Không tìm thấy phần tử với các selector thông thường, thử các phương pháp khác...");
      
      // Tìm kiếm dựa trên vị trí và kích thước
      const potentialInputs = [
        ...document.querySelectorAll('textarea'),
        ...document.querySelectorAll('div[contenteditable="true"]'),
        ...document.querySelectorAll('[role="textbox"]')
      ];
      
      // Lọc các phần tử theo kích thước và vị trí
      // Thường khung nhập prompt sẽ lớn và nằm ở phía dưới trang
      const visibleInputs = potentialInputs.filter(el => {
        if (!isVisible(el)) return false;
        
        const rect = el.getBoundingClientRect();
        // Phải có kích thước và phải visible
        return rect.width > 100 && rect.height > 20;
      });
      
      // Sắp xếp để ưu tiên phần tử ở phía dưới trang (thường là khung nhập)
      visibleInputs.sort((a, b) => {
        const rectA = a.getBoundingClientRect();
        const rectB = b.getBoundingClientRect();
        return rectB.bottom - rectA.bottom; // Sắp xếp từ dưới lên trên
      });
      
      if (visibleInputs.length > 0) {
        promptInput = visibleInputs[0];
        log.push(`Tìm thấy phần tử nhập dựa vào vị trí và kích thước: ${promptInput.tagName}`);
      }
    }
    
    // Nếu vẫn không tìm thấy, báo lỗi
    if (!promptInput) {
      log.push("Không tìm thấy phần tử nhập prompt");
      return { success: false, log, error: "Không tìm thấy phần tử nhập prompt" };
    }
    
    // Ghi log thông tin về phần tử
    log.push(`Loại phần tử: ${promptInput.tagName}, ID: ${promptInput.id}, Classes: ${promptInput.className}`);
    
    // Nhập text vào phần tử
    if (promptInput.tagName.toLowerCase() === 'textarea' || promptInput.tagName.toLowerCase() === 'input') {
      log.push("Nhập text vào textarea/input");
      promptInput.value = text;
      promptInput.dispatchEvent(new Event('input', { bubbles: true }));
      promptInput.dispatchEvent(new Event('change', { bubbles: true }));
    } else {
      log.push("Nhập text vào div/contenteditable");
      promptInput.textContent = text;
      promptInput.dispatchEvent(new Event('input', { bubbles: true }));
    }
    
    // Focus vào phần tử nhập
    try {
      promptInput.focus();
      log.push("Đã focus vào phần tử nhập");
    } catch (e) {
      log.push(`Không thể focus: ${e.message}`);
    }
    
    log.push("Đã nhập text vào phần tử");
    
    // Tìm nút submit
    log.push("Bắt đầu tìm nút submit...");
    
    // ====================== Tìm nút submit ======================
    let submitButton = null;
    
    // 1. Tìm theo selector cụ thể cho Gemini
    const submitSelectors = [
      'button[aria-label="Send message"]',
      'button[aria-label="Gửi tin nhắn"]',
      'button.send-button',
      'button[mattooltip="Send message"]',
      'button.primary[aria-label*="send" i]',
      'button.primary[aria-label*="gửi" i]',
      'button[aria-label*="send" i]:not([disabled])',
      'button[aria-label*="gửi" i]:not([disabled])',
      'button.send:not([disabled])'
    ];
    
    for (const selector of submitSelectors) {
      try {
        const buttons = document.querySelectorAll(selector);
        for (const button of buttons) {
          if (isVisible(button)) {
            submitButton = button;
            log.push(`Tìm thấy nút submit với selector: ${selector}`);
            break;
          }
        }
        if (submitButton) break;
      } catch (e) {
        log.push(`Lỗi khi tìm với selector ${selector}: ${e.message}`);
      }
    }
    
    // 2. Tìm nút gần khung nhập
    if (!submitButton) {
      log.push("Tìm nút theo vị trí so với input...");
      const inputRect = promptInput.getBoundingClientRect();
      const buttons = document.querySelectorAll('button:not([disabled])');
      
      // Mảng nút ứng viên
      const candidateButtons = [];
      
      for (const button of buttons) {
        if (isVisible(button)) {
          const buttonRect = button.getBoundingClientRect();
          
          // Nút nằm bên phải hoặc dưới input
          const isRightOfInput = buttonRect.left >= inputRect.left && 
                                Math.abs(buttonRect.top - inputRect.top) < 100;
          const isBelowInput = buttonRect.top >= inputRect.top && 
                             Math.abs(buttonRect.left - inputRect.left) < 200;
          
          if (isRightOfInput || isBelowInput) {
            // Kiểm tra thêm các đặc điểm của nút submit
            const hasIcon = button.querySelector('svg') !== null;
            const hasNoText = button.textContent.trim() === '';
            const hasArrow = button.textContent.includes('>') || button.textContent.includes('→');
            
            if (hasIcon || hasNoText || hasArrow) {
              candidateButtons.push({
                element: button,
                distance: Math.hypot(
                  inputRect.left + inputRect.width/2 - buttonRect.left - buttonRect.width/2,
                  inputRect.top + inputRect.height/2 - buttonRect.top - buttonRect.height/2
                ),
                hasIcon,
                hasNoText,
                hasArrow
              });
            }
          }
        }
      }
      
      // Sắp xếp theo khoảng cách và đặc điểm (ưu tiên nút có icon, không có text)
      candidateButtons.sort((a, b) => {
        // Ưu tiên nút có icon và không có text
        if (a.hasIcon && a.hasNoText && !(b.hasIcon && b.hasNoText)) return -1;
        if (b.hasIcon && b.hasNoText && !(a.hasIcon && a.hasNoText)) return 1;
        // Sau đó xét theo khoảng cách
        return a.distance - b.distance;
      });
      
      if (candidateButtons.length > 0) {
        submitButton = candidateButtons[0].element;
        log.push('Tìm thấy nút submit dựa trên vị trí và đặc điểm');
      }
    }
    
    // 3. Tìm nút có icon gửi (loại trừ các nút menu và collapse)
    if (!submitButton) {
      log.push("Tìm các nút có icon nhưng loại trừ nút menu và collapse...");
      
      const iconButtons = document.querySelectorAll('button:has(svg)');
      for (const button of iconButtons) {
        if (isVisible(button)) {
          // Loại trừ các nút menu và collapse thường có vị trí cụ thể
          const buttonRect = button.getBoundingClientRect();
          const isNotMenu = buttonRect.left > 200; // Thường menu nằm bên trái
          const isNotCollapse = buttonRect.top > 100; // Collapse thường nằm ở trên cùng
          
          if (isNotMenu && isNotCollapse) {
            submitButton = button;
            log.push('Tìm thấy nút có icon gửi');
            break;
          }
        }
      }
    }
    
    // Nếu vẫn không tìm thấy nút submit, thử tạo sự kiện Enter
    if (!submitButton) {
      log.push("Không tìm thấy nút submit, thử mô phỏng phím Enter");
      
      // Mô phỏng nhấn phím Enter để submit
      promptInput.dispatchEvent(new KeyboardEvent('keydown', {
        key: 'Enter',
        code: 'Enter',
        keyCode: 13,
        which: 13,
        bubbles: true,
        cancelable: true
      }));
      
      // Trả về kết quả thành công nhưng ghi chú là đã dùng phương pháp phím Enter
      return { success: true, log, usedEnterKey: true };
    }
    
    // Loại bỏ các nút collapse menu hoặc nút điều hướng
    const buttonRect = submitButton.getBoundingClientRect();
    const buttonPosition = `X: ${Math.round(buttonRect.left)}, Y: ${Math.round(buttonRect.top)}`;
    const buttonSize = `W: ${Math.round(buttonRect.width)}, H: ${Math.round(buttonRect.height)}`;
    
    // Check if the button is too high in the UI (likely a menu/navigation button)
    if (buttonRect.top < 100 && buttonRect.left < 200) {
      log.push(`Cảnh báo: Nút có vị trí nghi ngờ (${buttonPosition}) có thể là nút menu hoặc collapse`);
      
      // Thử tìm nút khác phù hợp hơn
      const otherButtons = document.querySelectorAll('button:not([disabled])');
      const inputRect = promptInput.getBoundingClientRect();
      
      for (const button of otherButtons) {
        if (isVisible(button) && button !== submitButton) {
          const rect = button.getBoundingClientRect();
          
          // Kiểm tra vị trí so với input
          if (rect.top > inputRect.top - 50 && rect.left > 100) {
            submitButton = button;
            log.push(`Đã thay đổi sang nút khác có vị trí tốt hơn: X: ${Math.round(rect.left)}, Y: ${Math.round(rect.top)}`);
            break;
          }
        }
      }
    }
    
    // Ghi log thông tin về nút
    log.push(`Nút submit: Text: "${submitButton.textContent.trim()}", ID: ${submitButton.id}, Classes: ${submitButton.className}`);
    log.push(`Vị trí nút: ${buttonPosition}, Kích thước: ${buttonSize}`);
    
    // Click nút
    log.push("Đang click nút submit...");
    
    try {
      // Thử các cách khác nhau để click
      
      // Cách 1: Click thông thường
      submitButton.click();
      log.push("Đã click nút (cách 1)");
      
      // Cách 2: Dispatch sự kiện
      setTimeout(() => {
        if (document.contains(submitButton)) {
          try {
            ['mousedown', 'mouseup', 'click'].forEach(eventType => {
              submitButton.dispatchEvent(new MouseEvent(eventType, {
                bubbles: true,
                cancelable: true,
                view: window
              }));
            });
            log.push("Đã click nút (cách 2)");
          } catch (e) {
            log.push(`Lỗi khi click (cách 2): ${e.message}`);
          }
        }
      }, 300);
    } catch (e) {
      log.push(`Lỗi khi click nút: ${e.message}`);
      
      // Nếu không thể click, thử mô phỏng phím Enter trên phần tử nhập
      try {
        promptInput.dispatchEvent(new KeyboardEvent('keydown', {
          key: 'Enter',
          code: 'Enter',
          keyCode: 13,
          which: 13,
          bubbles: true,
          cancelable: true
        }));
        log.push("Đã thử mô phỏng phím Enter");
      } catch (enterError) {
        log.push(`Không thể mô phỏng phím Enter: ${enterError.message}`);
      }
    }
    
    return { success: true, log };
  } catch (error) {
    log.push(`Lỗi chung: ${error.message}`);
    return { success: false, log, error: error.message };
  }
}

// Hàm kiểm tra phần tử có hiển thị không
function isVisible(element) {
  if (!element) return false;
  
  const style = window.getComputedStyle(element);