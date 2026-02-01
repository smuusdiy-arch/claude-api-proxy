const express = require('express');
const cors = require('cors');
const fetch = require('node-fetch');

const app = express();
const PORT = process.env.PORT || 3000;

// CORS 설정 - 모든 도메인 허용
app.use(cors());
app.use(express.json({ limit: '50mb' }));

// 헬스체크 엔드포인트
app.get('/', (req, res) => {
  res.send('Claude API Proxy Server is running!');
});

// Claude API 프록시 엔드포인트
app.post('/api/claude', async (req, res) => {
  try {
    const { apiKey, data } = req.body;
    
    if (!apiKey || !data) {
      return res.status(400).json({ 
        error: { message: 'API key and data are required' } 
      });
    }

    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'anthropic-version': '2023-06-01',
        'x-api-key': apiKey,
        'content-type': 'application/json'
      },
      body: JSON.stringify(data)
    });

    const responseData = await response.json();
    
    res.status(response.status).json(responseData);
  } catch (error) {
    console.error('Error:', error);
    res.status(500).json({ 
      error: { message: error.message } 
    });
  }
});

app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});
