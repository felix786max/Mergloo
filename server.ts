import express from 'express';
import path from 'path';
import dotenv from 'dotenv';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { createServer as createViteServer } from 'vite';

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;

function createGenAIClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  app.post('/api/hint', async (req, res) => {
    const ai = createGenAIClient();
    if (!ai) {
      res.status(503).json({ error: 'Gemini API key is not configured.' });
      return;
    }

    const { board, moves, score, goal } = req.body ?? {};
    if (
      !Array.isArray(board) ||
      board.length !== 7 ||
      board.some((row) => !Array.isArray(row) || row.length !== 6)
    ) {
      res.status(400).json({ error: 'Invalid board state.' });
      return;
    }

    const safeMoves = typeof moves === 'number' ? moves : 0;
    const safeScore = typeof score === 'number' ? score : 0;
    const safeGoal = typeof goal === 'number' && goal > 0 ? goal : 'none';

    const prompt =
      `You are the hint engine of a hexagon tile-merge puzzle. Grid: 7 rows x 6 columns, row 0 is the top. Cell values (0 = empty):\n` +
      `${JSON.stringify(board)}\n` +
      `Hex layout: odd rows (1,3,5) are shifted half a tile to the right. Neighbours of (r,c): even r -> (r,c-1),(r,c+1),(r-1,c-1),(r-1,c),(r+1,c-1),(r+1,c); odd r -> (r,c-1),(r,c+1),(r-1,c),(r-1,c+1),(r+1,c),(r+1,c+1). ` +
      `A chain is 2+ distinct cells, each a neighbour of the previous one, all with the same number. A chain of n tiles of value v becomes v*2^floor(log2 n) on the last cell; score = result*n*2. Tiles then fall down. Moves left: ${safeMoves}, score ${safeScore} / goal ${safeGoal}. ` +
      `Choose a high-scoring valid chain that also sets up future merges, and return one short friendly tip sentence.`;

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              chain: {
                type: Type.ARRAY,
                items: {
                  type: Type.ARRAY,
                  items: { type: Type.INTEGER },
                },
                description: 'Ordered list of [row, col] coordinates forming a valid matching chain.',
              },
              tip: {
                type: Type.STRING,
                description: 'One short friendly sentence explaining the suggested move.',
              },
            },
            required: ['chain', 'tip'],
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      const cleaned = rawText.replace(/```json|```/g, '').trim();
      const parsed = JSON.parse(cleaned);
      res.json(parsed);
    } catch (err: unknown) {
      const rawMessage = err instanceof Error ? err.message : 'Hint generation failed.';
      let message = rawMessage;
      let status = 500;
      try {
        const parsed = JSON.parse(rawMessage) as { error?: { code?: number; message?: string } };
        if (parsed?.error?.message) {
          message = parsed.error.message;
        }
        if (typeof parsed?.error?.code === 'number') {
          status = parsed.error.code;
        }
      } catch {
        // Not JSON, keep rawMessage
      }
      if (rawMessage.includes('429') || rawMessage.includes('RESOURCE_EXHAUSTED')) {
        status = 429;
        message = 'rate limit, wait a minute';
      } else if (status === 503 || rawMessage.includes('UNAVAILABLE')) {
        status = 503;
        message = 'temporarily busy';
      }
      res.status(status).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Mergloo server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
