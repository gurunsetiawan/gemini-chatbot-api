import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenerativeAI } from '@google/generative-ai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Validasi API key terlebih dahulu
if (!process.env.GEMINI_API_KEY) {
  console.error('❌ GEMINI_API_KEY tidak ditemukan di environment variables');
  console.log('📝 Pastikan file .env berisi: GEMINI_API_KEY=your_api_key_here');
  process.exit(1);
}

const app = express();
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

const GEMINI_MODEL = "gemini-2.5-flash";

// Middleware
app.use(cors({
  origin: '*',
  methods: ['GET', 'POST'],
  allowedHeaders: ['Content-Type']
}));

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Serve static files
app.use(express.static(path.join(__dirname, 'public')));

const PORT = process.env.PORT || 3000;

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({ 
    status: 'OK', 
    timestamp: new Date().toISOString(),
    env: process.env.NODE_ENV || 'development'
  });
});

// Root endpoint
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Chat API endpoint
app.post('/api/chat', async (req, res) => {
  console.log('📥 Received chat request:', req.body);
  
  try {
    const { messages } = req.body;
    
    // Validasi input
    if (!messages) {
      return res.status(400).json({ 
        error: 'Field "messages" diperlukan' 
      });
    }
    
    if (!Array.isArray(messages)) {
      return res.status(400).json({ 
        error: 'Field "messages" harus berupa array' 
      });
    }
    
    if (messages.length === 0) {
      return res.status(400).json({ 
        error: 'Array messages tidak boleh kosong' 
      });
    }

    // Validasi setiap message
    for (const msg of messages) {
      if (!msg.role || !msg.content) {
        return res.status(400).json({
          error: 'Setiap message harus memiliki "role" dan "content"'
        });
      }
    }

    // Get model
    const model = genAI.getGenerativeModel({ model: GEMINI_MODEL });

    // Jika hanya satu message (first message)
    if (messages.length === 1) {
      console.log('🚀 Sending single message to Gemini...');
      
      const result = await model.generateContent(messages[0].content);
      const response = await result.response;
      const text = response.text();
      
      console.log('✅ Received response from Gemini:', text.substring(0, 100) + '...');
      
      return res.json({ result: text });
    }

    // Untuk conversation history (multiple messages)
    console.log('🚀 Starting chat with history...');
    
    // Convert messages untuk Gemini format
    const history = [];
    for (let i = 0; i < messages.length - 1; i++) {
      const msg = messages[i];
      history.push({
        role: msg.role === 'user' ? 'user' : 'model',
        parts: [{ text: msg.content }]
      });
    }

    // Start chat dengan history
    const chat = model.startChat({
      history: history
    });

    // Send message terakhir
    const lastMessage = messages[messages.length - 1];
    const result = await chat.sendMessage(lastMessage.content);
    const response = await result.response;
    const text = response.text();
    
    console.log('✅ Received response from Gemini:', text.substring(0, 100) + '...');
    
    res.json({ result: text });

  } catch (error) {
    console.error('❌ Error in chat API:', error);
    
    // Handle specific errors
    if (error.message.includes('API_KEY')) {
      return res.status(401).json({ 
        error: 'API key tidak valid atau tidak ditemukan' 
      });
    }
    
    if (error.message.includes('quota') || error.message.includes('limit')) {
      return res.status(429).json({ 
        error: 'Quota API telah habis. Coba lagi nanti.' 
      });
    }
    
    if (error.message.includes('safety') || error.message.includes('blocked')) {
      return res.status(400).json({ 
        error: 'Pesan diblokir karena alasan keamanan' 
      });
    }
    
    // Generic error
    res.status(500).json({ 
      error: `Server error: ${error.message}` 
    });
  }
});

// Handle 404
app.use('*', (req, res) => {
  res.status(404).json({ 
    error: 'Endpoint tidak ditemukan',
    availableEndpoints: [
      'GET /',
      'GET /health', 
      'POST /api/chat'
    ]
  });
});

// Global error handler
app.use((error, req, res, next) => {
  console.error('💥 Unhandled error:', error);
  res.status(500).json({ 
    error: 'Internal server error',
    message: process.env.NODE_ENV === 'development' ? error.message : undefined
  });
});

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('🛑 SIGTERM received, shutting down gracefully');
  process.exit(0);
});

process.on('SIGINT', () => {
  console.log('🛑 SIGINT received, shutting down gracefully');
  process.exit(0);
});

app.listen(PORT, () => {
  console.log('🚀 Server started successfully!');
  console.log(`📡 Server running on: http://localhost:${PORT}`);
  console.log(`🏥 Health check: http://localhost:${PORT}/health`);
  console.log('💬 Chat API: POST /api/chat');
  console.log('🔑 Using Gemini API Key:', process.env.GEMINI_API_KEY ? '✅ Found' : '❌ Missing');
});