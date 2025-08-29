document.addEventListener('DOMContentLoaded', () => {
  const chatForm = document.getElementById('chat-form');
  const userInput = document.getElementById('user-input');
  const chatBox = document.getElementById('chat-box');
  
  // Array untuk menyimpan history conversation
  let conversationHistory = [];
  let isTyping = false; // Flag untuk mencegah spam request

  chatForm.addEventListener('submit', async (e) => {
    e.preventDefault();

    const userMessage = userInput.value.trim();
    if (!userMessage || isTyping) {
      return;
    }

    // Set typing flag
    isTyping = true;

    // Disable form sementara untuk mencegah multiple submit
    const submitButton = chatForm.querySelector('button[type="submit"]');
    const originalButtonText = submitButton.textContent;
    submitButton.disabled = true;
    submitButton.textContent = 'Sending...';
    
    // Disable input field
    userInput.disabled = true;

    // Add user's message to the chat box
    addMessageToChatBox(userMessage, 'user');

    // Add user message to conversation history
    conversationHistory.push({ role: 'user', content: userMessage });

    // Clear the input field immediately
    userInput.value = '';

    // Show typing indicator with animation
    const thinkingMessageElement = addTypingIndicator();

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messages: conversationHistory // Kirim seluruh conversation history
        }),
      });

      // Remove typing indicator
      removeTypingIndicator(thinkingMessageElement);

      // Handle different response status
      if (!response.ok) {
        let errorMessage = 'Failed to get response from server.';
        
        try {
          const errorData = await response.json();
          if (errorData.error) {
            errorMessage = errorData.error;
          }
        } catch (parseError) {
          console.error('Error parsing error response:', parseError);
        }
        
        addMessageToChatBox(errorMessage, 'bot', true); // true untuk error
        showNotification('Error: ' + errorMessage, 'error');
        return;
      }

      const data = await response.json();

      if (data && data.result) {
        // Add AI response with typing animation
        await typeMessage(data.result, 'bot');
        
        // Add AI response to conversation history
        conversationHistory.push({ role: 'assistant', content: data.result });
        
        // Limit conversation history to prevent it from getting too long
        if (conversationHistory.length > 20) {
          conversationHistory = conversationHistory.slice(-20);
        }
        
        // Save conversation to localStorage (optional)
        saveConversationHistory();
        
      } else {
        // If no result is received, show an error message
        addMessageToChatBox('Sorry, no response received.', 'bot', true);
        showNotification('No response received', 'error');
      }
    } catch (error) {
      console.error('Error fetching chat response:', error);
      
      // Remove typing indicator if still present
      removeTypingIndicator(thinkingMessageElement);
      
      // Show more specific error message
      let errorMessage = 'Failed to get response from server.';
      if (error.name === 'TypeError' && error.message.includes('fetch')) {
        errorMessage = 'Network error. Please check your connection.';
      }
      
      addMessageToChatBox(errorMessage, 'bot', true);
      showNotification('Connection error', 'error');
      
    } finally {
      // Re-enable form
      isTyping = false;
      submitButton.disabled = false;
      submitButton.textContent = originalButtonText;
      userInput.disabled = false;
      
      // Focus back to input
      userInput.focus();
      
      // Reset input height
      userInput.style.height = 'auto';
    }
  });

  // Enhanced message adding function
  function addMessageToChatBox(message, sender, isError = false) {
    const messageElement = document.createElement('div');
    const timestamp = new Date().toLocaleTimeString('id-ID', { 
      hour: '2-digit', 
      minute: '2-digit' 
    });
    
    // Add classes for styling based on the sender
    messageElement.classList.add('chat-message', `${sender}-message`);
    
    if (isError) {
      messageElement.classList.add('error-message');
    }
    
    // Create message content with timestamp
    const messageContent = document.createElement('div');
    messageContent.classList.add('message-content');
    
    // Handle markdown-like formatting
    let formattedMessage = message
      .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>') // Bold
      .replace(/\*(.*?)\*/g, '<em>$1</em>') // Italic
      .replace(/`(.*?)`/g, '<code>$1</code>') // Code
      .replace(/\n/g, '<br>'); // Line breaks
    
    messageContent.innerHTML = formattedMessage;
    
    const timeElement = document.createElement('div');
    timeElement.classList.add('message-time');
    timeElement.textContent = timestamp;
    
    messageElement.appendChild(messageContent);
    messageElement.appendChild(timeElement);
    
    chatBox.appendChild(messageElement);
    
    // Smooth scroll to bottom
    scrollToBottom();
    
    return messageElement;
  }

  // Typing indicator
  function addTypingIndicator() {
    const typingElement = document.createElement('div');
    typingElement.classList.add('chat-message', 'bot-message', 'typing-indicator');
    typingElement.innerHTML = `
      <div class="message-content">
        <div class="typing-dots">
          <span></span>
          <span></span>
          <span></span>
        </div>
      </div>
    `;
    
    chatBox.appendChild(typingElement);
    scrollToBottom();
    
    return typingElement;
  }

  function removeTypingIndicator(element) {
    if (element && element.parentNode) {
      element.parentNode.removeChild(element);
    }
  }

  // Type message with animation effect
  async function typeMessage(message, sender) {
    const messageElement = addMessageToChatBox('', sender);
    const messageContent = messageElement.querySelector('.message-content');
    
    // Format message
    let formattedMessage = message
      .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
      .replace(/\*(.*?)\*/g, '<em>$1</em>')
      .replace(/`(.*?)`/g, '<code>$1</code>')
      .replace(/\n/g, '<br>');
    
    // Typing animation (optional - bisa di-disable jika terlalu lambat)
    if (message.length < 200) { // Only animate short messages
      let i = 0;
      const typingSpeed = 30; // milliseconds per character
      
      const typeInterval = setInterval(() => {
        const currentText = message.substring(0, i + 1);
        const formattedCurrentText = currentText
          .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
          .replace(/\*(.*?)\*/g, '<em>$1</em>')
          .replace(/`(.*?)`/g, '<code>$1</code>')
          .replace(/\n/g, '<br>');
        
        messageContent.innerHTML = formattedCurrentText + '<span class="cursor">|</span>';
        scrollToBottom();
        
        i++;
        if (i >= message.length) {
          clearInterval(typeInterval);
          messageContent.innerHTML = formattedMessage; // Remove cursor
        }
      }, typingSpeed);
    } else {
      // For long messages, show immediately
      messageContent.innerHTML = formattedMessage;
    }
  }

  // Smooth scrolling function
  function scrollToBottom() {
    chatBox.scrollTo({
      top: chatBox.scrollHeight,
      behavior: 'smooth'
    });
  }

  // Notification system
  function showNotification(message, type = 'info') {
    // Remove existing notification
    const existingNotification = document.querySelector('.notification');
    if (existingNotification) {
      existingNotification.remove();
    }

    const notification = document.createElement('div');
    notification.className = `notification notification-${type}`;
    notification.textContent = message;
    
    document.body.appendChild(notification);
    
    // Auto remove after 3 seconds
    setTimeout(() => {
      if (notification.parentNode) {
        notification.remove();
      }
    }, 3000);
  }

  // Enhanced keyboard shortcuts
  userInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !isTyping) {
      e.preventDefault();
      chatForm.dispatchEvent(new Event('submit'));
    }
    
    // Ctrl/Cmd + L to clear chat
    if ((e.ctrlKey || e.metaKey) && e.key === 'l') {
      e.preventDefault();
      clearChat();
      showNotification('Chat cleared', 'info');
    }
  });

  // Auto-resize input
  userInput.addEventListener('input', () => {
    userInput.style.height = 'auto';
    userInput.style.height = Math.min(userInput.scrollHeight, 120) + 'px';
  });

  // Save conversation to localStorage
  function saveConversationHistory() {
    try {
      localStorage.setItem('chatHistory', JSON.stringify(conversationHistory));
    } catch (error) {
      console.warn('Could not save conversation history:', error);
    }
  }

  // Load conversation from localStorage
  function loadConversationHistory() {
    try {
      const saved = localStorage.getItem('chatHistory');
      if (saved) {
        conversationHistory = JSON.parse(saved);
        
        // Restore messages in chat box
        conversationHistory.forEach(msg => {
          addMessageToChatBox(msg.content, msg.role === 'user' ? 'user' : 'bot');
        });
      }
    } catch (error) {
      console.warn('Could not load conversation history:', error);
      conversationHistory = [];
    }
  }

  // Clear chat functionality
  function clearChat() {
    chatBox.innerHTML = '';
    conversationHistory = [];
    localStorage.removeItem('chatHistory');
  }

  // Export conversation (optional feature)
  function exportConversation() {
    const conversation = conversationHistory.map(msg => 
      `${msg.role === 'user' ? 'You' : 'AI'}: ${msg.content}`
    ).join('\n\n');
    
    const blob = new Blob([conversation], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `chat_export_${new Date().toISOString().split('T')[0]}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    
    showNotification('Conversation exported!', 'success');
  }

  // Expose functions globally
  window.clearChat = clearChat;
  window.exportConversation = exportConversation;

  // Load conversation on page load (optional)
  // loadConversationHistory();

  // Add welcome message
  setTimeout(() => {
    addMessageToChatBox('Hello! I\'m your AI assistant. How can I help you today?', 'bot');
  }, 500);
});