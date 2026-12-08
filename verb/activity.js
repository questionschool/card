'use strict';
const CollectionActivity = (() => {
  const idKey = 'life-verb.activity.browser';
  const shareKey = 'life-verb.activity.shared';
  let identity, shared = false, visitors = 0, sharers = 0;

  function browserId() {
    let id = localStorage.getItem(idKey);
    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem(idKey,id);
    }
    return id;
  }

  async function sync(didShare = false) {
    shared ||= didShare;
    try {
      // First visits in two tabs should use the same identifier.
      identity ??= Promise.resolve().then(() => navigator.locks
        ? navigator.locks.request(idKey,browserId) : browserId()).catch(() => null);
      const browser = await identity;
      if (browser) {
        if (didShare) localStorage.setItem(shareKey,browser);
        shared ||= localStorage.getItem(shareKey) === browser;
      }
      const counts = await requestVerbApi('/stats', browser ? {
        method:'POST', body:{browser,event:shared?'share':'visit'}, keepalive:true
      } : {});
      // Concurrent visits and shares can deliver replies in either order.
      visitors = Math.max(visitors,counts.visitors);
      sharers = Math.max(sharers,counts.sharers);
      $('visitor-count').textContent = visitors.toLocaleString('ko-KR')+'명';
      $('sharer-count').textContent = sharers.toLocaleString('ko-KR')+'명';
    } catch { /* The next visit or reconnection retries the pending share. */ }
  }
  return {sync};
})();
