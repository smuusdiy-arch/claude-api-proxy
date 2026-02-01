const express = require('express');
const fetch = require('node-fetch');

const app = express();
const PORT = process.env.PORT || 3000;

// CORS 설정 - origin null 포함 모든 도메인 허용
app.use((req, res, next) => {
  const origin = req.headers.origin;
  res.setHeader('Access-Control-Allow-Origin', origin || '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }
  next();
});
app.use(express.json({ limit: '50mb' }));

// 헬스체크 엔드포인트
app.get('/', (req, res) => {
  res.send('Claude API Proxy Server is running!');
});

// Claude API 호출 헬퍼
async function callClaude(apiKey, body) {
  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'anthropic-version': '2023-06-01',
      'x-api-key': apiKey,
      'content-type': 'application/json'
    },
    body: JSON.stringify(body)
  });
  return { status: response.status, data: await response.json() };
}

// Claude API 프록시 엔드포인트 (web_search 툴 루프 처리)
app.post('/api/claude', async (req, res) => {
  try {
    const { apiKey, data } = req.body;

    if (!apiKey || !data) {
      return res.status(400).json({
        error: { message: 'API key and data are required' }
      });
    }

    let messages = data.messages ? [...data.messages] : [];
    let requestBody = { ...data };
    const MAX_LOOP = 10;

    for (let i = 0; i < MAX_LOOP; i++) {
      requestBody.messages = messages;
      const { status, data: responseData } = await callClaude(apiKey, requestBody);

      // API 오류이면 바로 반환
      if (status !== 200) {
        return res.status(status).json(responseData);
      }

      // stop_reason이 tool_use가 아니면 최종 응답 → 클라이언트에 반환
      if (responseData.stop_reason !== 'tool_use') {
        return res.status(200).json(responseData);
      }

      // tool_use 블록이 있으면: assistant 응답을 메시지에 추가
      messages.push({ role: 'assistant', content: responseData.content });

      // 각 tool_use에 대해 tool_result를 붙여서 재요청
      const toolResults = responseData.content
        .filter(block => block.type === 'tool_use')
        .map(block => ({
          type: 'tool_result',
          tool_use_id: block.id,
          content: 'Search functionality is handled server-side. Please provide a general response based on your knowledge.',
          is_error: false
        }));

      messages.push({ role: 'user', content: toolResults });

      // thinking은 첫 요청만, 재요청 시 제거
      delete requestBody.thinking;
    }

    return res.status(500).json({
      error: { message: 'Tool use loop exceeded maximum iterations' }
    });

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
