/// <reference lib="webworker" />
import { setMeasuredFits } from '../../data/assets/measuredFits';
import { itemBuffers, itemData, type ItemReply, type ItemRequest } from './itemBuild';

/** Builds the long items (the ape head, the mask) off the main thread, on the fits sent with each request. */
const ctx = self as unknown as DedicatedWorkerGlobalScope;
ctx.onmessage = (e: MessageEvent<ItemRequest>) => {
  const { seq, key, bodyKey, fits } = e.data;
  try {
    if (bodyKey) setMeasuredFits(bodyKey, fits);
    const data = itemData(key, bodyKey || undefined);
    const reply: ItemReply = { seq, data };
    ctx.postMessage(reply, itemBuffers(data));
  } catch (err) {
    const reply: ItemReply = { seq, error: err instanceof Error ? err.message : String(err) };
    ctx.postMessage(reply);
  }
};
