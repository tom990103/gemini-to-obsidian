(function (global) {
  const isFirefoxApi = typeof globalThis.browser !== "undefined";
  const ext = isFirefoxApi ? globalThis.browser : globalThis.chrome;

  async function sendRuntimeMessage(message) {
    if (isFirefoxApi) {
      return ext.runtime.sendMessage(message);
    }
    return new Promise((resolve, reject) => {
      try {
        ext.runtime.sendMessage(message, (response) => {
          const err = ext.runtime.lastError;
          if (err) reject(new Error(err.message));
          else resolve(response);
        });
      } catch (e) {
        reject(e);
      }
    });
  }

  global.GTO_RUNTIME = {
    isFirefoxApi,
    ext,
    sendRuntimeMessage,
  };
})(typeof globalThis !== "undefined" ? globalThis : window);
