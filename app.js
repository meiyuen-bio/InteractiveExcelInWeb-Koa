require('dotenv').config();

const Koa = require('koa');
const { Router } = require('@koa/router');
const bodyParser = require('koa-bodyparser');
const cors = require('@koa/cors');
const { OpenAI } = require('openai');

// 初始化OpenAI客户端
const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
  baseURL: process.env.OPENAI_BASE_URL
});

// 创建Koa应用和路由
const app = new Koa();
const router = new Router();

// 配置跨域中间件
app.use(cors({
  origin: 'http://localhost:5173',
  allowHeaders: ['Content-Type', 'Authorization'],
  credentials: true
}));

// 配置中间件
app.use(bodyParser());

// 错误处理中间件
app.use(async (ctx, next) => {
  try {
    await next();
  } catch (error) {
    console.error('Error:', error);
    ctx.status = error.status || 500;
    ctx.body = {
      error: {
        message: error.message,
        type: error.type || 'server_error'
      }
    };
  }
});

// 健康检查路由
router.get('/health', (ctx) => {
  ctx.body = {
    status: 'ok',
    message: 'Koa OpenAI Proxy is running'
  };
});

// 通用OpenAI API转发路由
router.post('/api/:endpoint', async (ctx) => {
  const { endpoint } = ctx.params;
  const requestBody = ctx.request.body;
  
  console.log(`Received request to /api/${endpoint}`);
  
  try {
    // 根据不同的endpoint调用不同的OpenAI API方法
    let response;
    
    switch (endpoint) {
      case 'chat':
        response =  await openai.chat.completions.create({
          model: "qwen-turbo",
          messages: [
            {
              role: "user",
              content: requestBody.html
            },
            {
              role: "assistant",
              content: "你应该提取html中的重要信息，并汇总为表格，仅返回JSON形式的表格数据"
            }
          ]
        });
        break;
      case 'completions':
        response = await openai.completions.create(requestBody);
        break;
      case 'embeddings':
        response = await openai.embeddings.create(requestBody);
        break;
      case 'images':
        response = await openai.images.generate(requestBody);
        break;
      case 'audio/transcriptions':
        response = await openai.audio.transcriptions.create(requestBody);
        break;
      case 'audio/translations':
        response = await openai.audio.translations.create(requestBody);
        break;
      default:
        // 对于未明确处理的endpoint，尝试直接调用
        response = await openai.request({
          method: 'POST',
          url: `/${endpoint}`,
          data: requestBody
        });
    }
    
    ctx.body = JSON.parse(response.choices[0].message.content);
  } catch (error) {
    console.error(`Error in /api/${endpoint}:`, error);
    ctx.status = error.status || 500;
    ctx.body = {
      error: {
        message: error.message,
        type: error.type || 'api_error',
        code: error.code
      }
    };
  }
});

// 应用路由
app.use(router.routes()).use(router.allowedMethods());

// 启动服务器
const PORT = 3001;
app.listen(PORT, () => {
  console.log(`Koa OpenAI Proxy server is running on http://localhost:${PORT}`);
  console.log(`Health check: http://localhost:${PORT}/health`);
  console.log(`API endpoints: http://localhost:${PORT}/api/*`);
});