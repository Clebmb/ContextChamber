/**
 * speaker — the one place the engine meets the network.
 *
 * Kept out of `chamber.ts` so the loop can be tested without a server, and out
 * of the store so it can be swapped for a fake in a future "rehearse offline"
 * mode without touching either.
 *
 * The summariser lives here too: it is the same endpoint, the same stream, and
 * the only difference is that nobody is waiting on the words.
 */

import { streamChat } from '../llm/client';
import type { Speaker } from './chamber';
import { extractiveSummary, summaryMessages } from './corruption';
import type { Turn } from './types';

export function endpointSpeaker(endpoint: { baseUrl: string; apiKey?: string }): Speaker {
  return async ({ model, messages, sampling, signal, onDelta, onReasoning }) => {
    let text = '';
    let chunks = 0;
    let thinking = '';
    const result = await streamChat({
      endpoint,
      model,
      messages,
      sampling,
      signal,
      onEvent: (event) => {
        if (event.type === 'token') {
          text += event.text;
          chunks += 1;
          onDelta(text, chunks);
          return;
        }
        // Thinking is not speech, but it is progress, and it is shown: the
        // counter moves, and the reasoning streams into its own panel.
        if (event.type === 'thinking') {
          thinking += event.text;
          onDelta(text, event.tokens);
          onReasoning?.(thinking, event.tokens);
        }
      },
    });
    // A turn spent entirely inside the model's head still produced text, and the
    // room is told which kind it was rather than being handed silence.
    const final = text.trim().length > 0 ? text : result.text;
    return {
      text: final,
      tokens: result.tokens,
      ms: result.ms,
      ...(result.reasoningOnly ? { reasoningOnly: true } : {}),
    };
  };
}

/**
 * Compress a block of turns into the room's memory, using the loaded model. If
 * the model answers with nothing, the deterministic extractive summary stands in
 * so the run keeps its shape.
 */
export function endpointSummariser(
  endpoint: { baseUrl: string; apiKey?: string },
  model: string,
  nameOf: (seatId: number) => string,
): (input: { previous: string | null; turns: Turn[] }) => Promise<string> {
  return async ({ previous, turns }) => {
    let text = '';
    await streamChat({
      endpoint,
      model,
      messages: summaryMessages(previous, turns, nameOf),
      sampling: { temperature: 0.3, maxTokens: 200 },
      onEvent: (event) => {
        if (event.type === 'token') text += event.text;
      },
    });
    return text.trim().length > 0 ? text.trim() : extractiveSummary(turns);
  };
}
