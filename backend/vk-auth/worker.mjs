import { handle } from './core.mjs';
export default {
  fetch(request, env) {
    return handle(request, env.VK_APP_SECRET, async () => {
      if (!env.LAUNCHES) throw new Error('missing rate limiter');
      return (await env.LAUNCHES.limit({key:'last-station:launch'})).success;
    });
  }
};
