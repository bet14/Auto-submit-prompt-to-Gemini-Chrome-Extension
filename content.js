chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === "submitPrompt") {
    try {
      console.log('Bắt đầu xử lý prompt:', message.prompt);
      
      // Tìm input field (textarea hoặc contenteditable)
      let promptInput = findInputField();
      
      if (!promptInput) {
        console.error('Không tìm thấy input field');
        sendResponse({success: false, error: 'Không tìm thấy input field'});
        return true;
      }
      
      console.log('Đã tìm thấy input field:', promptInput.tagName);

      // Điền text vào input
      if (promptInput.tagName === 'INPUT' || promptInput.tagName === 'TEXTAREA') {
        promptInput.value = message.prompt;
        // Kích hoạt sự kiện input và change
        promptInput.dispatchEvent(new Event('input', { bubbles: true }));
        promptInput.dispatchEvent(new Event('change', { bubbles: true }));
      } else {
        promptInput.textContent = message.prompt;
        promptInput.dispatchEvent(new Event('input', { bubbles: true }));
      }
      
      console.log('Đã điền text vào input');
      
      // Focus vào input để đảm bảo UI được cập nhật
      promptInput.focus();
      
      // Tìm nút submit với độ trễ để đảm bảo UI đã cập nhật
      setTimeout(() => {
        let submitButton = findSubmitButton(promptInput);
        
        if (submitButton) {
          console.log('Đã tìm thấy nút submit:', submitButton.outerHTML.substring(0, 100));
          
          // Thử click nút với độ trễ nhỏ
          setTimeout(() => {
            try {
              console.log('Đang click nút submit...');
              submitButton.click();
              
              // Backup click bằng event
              submitButton.dispatchEvent(new MouseEvent('click', {
                bubbles: true,
                cancelable: true,
                view: window
              }));
              
              console.log('Đã click nút submit');
              sendResponse({success: true});
            } catch (error) {
              console.error('Lỗi khi click nút submit:', error);
              sendResponse({success: false, error: 'Lỗi khi click nút: ' + error.message});
            }
          }, 300);
        } else {
          console.error('Không tìm thấy nút submit');
          
          // Thử phương pháp khác: mô phỏng phím Enter
          try {
            console.log('Thử mô phỏng phím Enter...');
            promptInput.dispatchEvent(new KeyboardEvent('keydown', {
              key: 'Enter',
              code: 'Enter',
              keyCode: 13,
              which: 13,
              bubbles: true,
              cancelable: true
            }));
            console.log('Đã gửi sự kiện phím Enter');
            sendResponse({success: true, method: 'keypress'});
          } catch (enterError) {
            console.error('Không thể mô phỏng phím Enter:', enterError);
            sendResponse({success: false, error: 'Không thể tìm nút hoặc dùng phím Enter'});
          }
        }
      }, 500);
    } catch (error) {
      console.error('Lỗi:', error);
      sendResponse({success: false, error: error.message});
    }
    return true; // Giữ channel mở cho async response
  }
});

// Hàm tìm input field
function findInputField() {
  // Danh sách các selector ưu tiên
  const inputSelectors = [
    // Selector cụ thể cho Gemini
    'textarea[placeholder="Message Gemini"]', // Placeholder của Gemini
    'textarea[aria-label*="Message"]', // Aria-label chứa từ Message
    'div[contenteditable="true"][aria-label*="Message"]', // Contenteditable với aria-label
    
    // Selector chung
    'textarea:not([disabled])',
    'div[contenteditable="true"]:not([aria-hidden="true"])',
    'div[role="textbox"]:not([aria-hidden="true"])',
    'div[aria-multiline="true"]',
  ];
  
  // Tìm qua từng selector
  for (const selector of inputSelectors) {
    try {
      const elements = document.querySelectorAll(selector);
      
      // Lọc phần tử hiển thị
      for (const element of elements) {
        if (isVisible(element)) {
          console.log(`Tìm thấy input với selector: ${selector}`);
          return element;
        }
      }
    } catch (e) {
      console.warn(`Lỗi khi tìm với selector ${selector}:`, e);
    }
  }
  
  // Phương pháp tìm kiếm nâng cao: tìm theo vị trí và kích thước
  const potentialInputs = [
    ...document.querySelectorAll('textarea'),
    ...document.querySelectorAll('div[contenteditable="true"]'),
    ...document.querySelectorAll('[role="textbox"]')
  ];
  
  // Lọc các phần tử theo kích thước và vị trí
  const visibleInputs = potentialInputs.filter(el => {
    if (!isVisible(el)) return false;
    
    const rect = el.getBoundingClientRect();
    // Phải có kích thước hợp lý (đủ rộng và cao)
    return rect.width > 100 && rect.height > 20;
  });
  
  // Sắp xếp để ưu tiên phần tử ở phía dưới trang (thường là khung nhập)
  visibleInputs.sort((a, b) => {
    const rectA = a.getBoundingClientRect();
    const rectB = b.getBoundingClientRect();
    return rectB.bottom - rectA.bottom; // Sắp xếp từ dưới lên trên
  });
  
  if (visibleInputs.length > 0) {
    console.log(`Tìm thấy input dựa vào vị trí và kích thước: ${visibleInputs[0].tagName}`);
    return visibleInputs[0];
  }
  
  return null;
}

// Hàm tìm nút submit
function findSubmitButton(inputElement) {
  // Danh sách các selector cụ thể cho nút gửi
  const submitSelectors = [
    // Selector cụ thể cho Gemini
    'button[aria-label="Send message"]',
    'button[aria-label="Gửi tin nhắn"]',
    'button.send-button',
    'button[mattooltip="Send message"]',
    'button.primary[aria-label*="send" i]',
    'button.primary[aria-label*="gửi" i]',
    
    // Selector chung
    'button[aria-label*="send" i]:not([disabled])',
    'button[aria-label*="gửi" i]:not([disabled])',
    'button.send:not([disabled])',
    'button svg[aria-label*="send" i]'
  ];
  
  // Thử từng selector
  for (const selector of submitSelectors) {
    try {
      const buttons = document.querySelectorAll(selector);
      for (const button of buttons) {
        if (isVisible(button)) {
          console.log(`Tìm thấy nút submit với selector: ${selector}`);
          return button;
        }
      }
    } catch (e) {
      console.warn(`Lỗi khi tìm với selector ${selector}:`, e);
    }
  }
  
  // Tìm nút có chứa icon gửi
  const svgButtons = document.querySelectorAll('button:has(svg)');
  for (const button of svgButtons) {
    if (isVisible(button) && button.textContent.trim() === '') {
      // Kiểm tra vị trí của nút (nên ở gần input)
      if (inputElement && isNearInput(inputElement, button)) {
        console.log('Tìm thấy nút submit có chứa SVG gần input');
        return button;
      }
    }
  }
  
  // Tìm nút theo vị trí so với input
  if (inputElement) {
    const inputRect = inputElement.getBoundingClientRect();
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
          candidateButtons.push({
            element: button,
            distance: Math.hypot(
              inputRect.left + inputRect.width/2 - buttonRect.left - buttonRect.width/2,
              inputRect.top + inputRect.height/2 - buttonRect.top - buttonRect.height/2
            )
          });
        }
      }
    }
    
    // Sắp xếp theo khoảng cách
    candidateButtons.sort((a, b) => a.distance - b.distance);
    
    if (candidateButtons.length > 0) {
      console.log('Tìm thấy nút submit dựa trên vị trí gần input');
      return candidateButtons[0].element;
    }
  }
  
  return null;
}

// Kiểm tra xem element có hiển thị không
function isVisible(element) {
  if (!element) return false;
  
  const style = window.getComputedStyle(element);
  
  return element.offsetParent !== null && 
         style.display !== 'none' &&
         style.visibility !== 'hidden' &&
         style.opacity !== '0' &&
         element.getBoundingClientRect().width > 0 &&
         element.getBoundingClientRect().height > 0;
}

// Kiểm tra xem nút có gần input không
function isNearInput(input, button) {
  const inputRect = input.getBoundingClientRect();
  const buttonRect = button.getBoundingClientRect();
  
  // Ưu tiên nút nằm bên phải hoặc dưới input, không quá xa
  const horizontalDistance = Math.abs(buttonRect.left - inputRect.right);
  const verticalDistance = Math.abs(buttonRect.top - inputRect.bottom);
  
  // Nút gần hơn theo chiều ngang (bên phải)
  const isCloseHorizontally = horizontalDistance < 100 && 
                             Math.abs(buttonRect.top - inputRect.top) < 50;
  
  // Nút gần hơn theo chiều dọc (bên dưới)
  const isCloseVertically = verticalDistance < 50 && 
                           buttonRect.left >= inputRect.left - 50 &&
                           buttonRect.left <= inputRect.right + 50;
  
  return isCloseHorizontally || isCloseVertically;
}