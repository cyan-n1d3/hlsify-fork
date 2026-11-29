const hlsJSURL = browser.runtime.getURL("hls.js");
const addonName = browser.i18n.getMessage("HLSify++") || "HLSify++";

const messages = {
  addonName: addonName,
  attempt: browser.i18n.getMessage("hlsjsAttempt") || "Loading hls.js...",
  loaded: browser.i18n.getMessage("hlsjsLoaded") || "hls.js loaded.",
  loadError: browser.i18n.getMessage("hlsjsLoadError") || "Error loading hls.js.",
  manifest: browser.i18n.getMessage("hlsjsManifestLoaded") || "Manifest loaded.",
  attached: browser.i18n.getMessage("hlsjsAttached") || "Media attached.",
  error: browser.i18n.getMessage("hlsjsError") || "HLS Error:"
};

const pageContextLogic = (hlsUrl, msgs) => {
  (function() {
    const channel = new MessageChannel();
    window.postMessage({ type: "HLSIFY_PORT", port: channel.port2 }, "*", [channel.port2]);

    const HLSJSXHRs = new WeakMap();
    let NextXHRID = 1;

    class HLSJSXHR {
      constructor() {
        this.data = { id: NextXHRID++, headers: {} };
        HLSJSXHRs[this.data.id] = this;
      }
      open(method, url) {
        this.data.method = method;
        this.data.url = url;
      }
      setRequestHeader(name, value) {
        this.data.headers[name] = value;
      }
      send() {
        this.data.responseType = this.responseType;
        channel.port1.postMessage({ send: this.data });
      }
      abort() {
        channel.port1.postMessage({ abort: this.data.id });
      }
    }

    channel.port1.onmessage = (e) => {
      const msg = e.data;
      const xhr = HLSJSXHRs[msg.id];
      if (!xhr) return;

      const props = ["readyState", "response", "responseText", "status", "statusText"];
      props.forEach(prop => {
        if (msg[prop] !== undefined) xhr[prop] = msg[prop];
      });

      if (msg.progress && xhr.onprogress) {
        xhr.onprogress({
          target: xhr,
          currentTarget: xhr,
          lengthComputable: msg.progress.lengthComputable,
          loaded: msg.progress.loaded,
          total: msg.progress.total,
        });
      } else if (msg.readystatechange && xhr.onreadystatechange) {
        xhr.onreadystatechange({ target: xhr, currentTarget: xhr });
      }
    };

    // Start listening right away: a <source> with an unsupported type fails while the
    // page is still parsing, long before hls.js has finished loading.
    const hlsReady = fetch(hlsUrl)
      .then(response => response.text())
      .then(scriptText => {
        const modifiedScript = scriptText.replace(/new XMLHttpRequest/g, "new HLSJSXHR");
        const scriptEl = document.createElement('script');
        scriptEl.textContent = `(() => { const HLSJSXHR = ${HLSJSXHR.toString()}; ${modifiedScript} })();`;
        (document.head || document.documentElement).appendChild(scriptEl);
        scriptEl.remove();
        return true;
      })
      .catch(err => console.error(msgs.addonName, msgs.loadError, err));

    setupAutoDetection();

    function setupAutoDetection() {
      const handled = new WeakSet();

      function getHLSSource(node) {
        try {
          if (!node.src) return null;
          const type = (node.getAttribute("type") || "").toLowerCase();
          if (new URL(node.src).pathname.toLowerCase().endsWith(".m3u8") ||
              type.includes("mpegurl")) {
            return node.src;
          }
        } catch (e) {}
        return null;
      }

      document.addEventListener("error", (e) => {
        if (!(e.target instanceof Element)) return;
        const mediaElement = e.target.closest("video") || e.target.closest("audio");
        if (!mediaElement || handled.has(mediaElement)) return;
        
        if (mediaElement.canPlayType("application/vnd.apple.mpegurl")) return;

        const src = getHLSSource(e.target);
        if (!src) return;

        handled.add(mediaElement);
        console.info(`${msgs.addonName}: ${msgs.attempt}`);

        hlsReady.then(() => {
          if (window.Hls && Hls.isSupported()) {
            initHls(mediaElement, src);
          }
        });
      }, true);
    }

    function initHls(mediaElement, src) {
        const hls = new Hls();
        hls.on(Hls.Events.ERROR, (event, data) => {
            console.error(`${msgs.addonName}: ${msgs.error}`, event, data);
        });
        hls.on(Hls.Events.MEDIA_ATTACHED, () => {
            console.info(`${msgs.addonName}: ${msgs.attached}`);
            hls.loadSource(src);
        });
        hls.on(Hls.Events.MANIFEST_PARSED, (event, data) => {
            console.info(`${msgs.addonName}: ${msgs.manifest}`);
            if (mediaElement.autoplay) mediaElement.play();
        });
        hls.attachMedia(mediaElement);
    }
  })();
};

const script = document.createElement('script');
script.textContent = `(${pageContextLogic.toString()})("${hlsJSURL}", ${JSON.stringify(messages)});`;
(document.head || document.documentElement).appendChild(script);
script.remove();

const XHRs = {};

window.addEventListener("message", (e) => {
  if (e.data && e.data.type === "HLSIFY_PORT" && e.ports[0]) {
    const port = e.ports[0];
    
    port.onmessage = (evt) => {
      const msg = evt.data;
      
      if (msg.abort) {
        if (XHRs[msg.abort]) {
            try { XHRs[msg.abort].abort(); } catch(e) {}
            delete XHRs[msg.abort];
        }
      } else if (msg.send) {
        const { id, method, url, responseType, headers } = msg.send;
        const xhr = new XMLHttpRequest();
        XHRs[id] = xhr;
        
        xhr.open(method, url);
        if (responseType) xhr.responseType = responseType;
        
        if (headers) {
          for (const [key, value] of Object.entries(headers)) {
            xhr.setRequestHeader(key, value);
          }
        }

        xhr.onreadystatechange = () => {
          let responseMsg = { id, readystatechange: true, readyState: xhr.readyState };
          if (xhr.readyState === 4) {
            responseMsg = {
              ...responseMsg,
              status: xhr.status,
              statusText: xhr.statusText,
              responseType: xhr.responseType,
              response: xhr.responseType === "arraybuffer" ? xhr.response : undefined,
              responseText: xhr.responseType !== "arraybuffer" ? xhr.responseText : undefined,
            };
          }
          port.postMessage(responseMsg);
        };

        xhr.onprogress = (p) => {
          port.postMessage({
            id, 
            progress: {
              lengthComputable: p.lengthComputable,
              loaded: p.loaded,
              total: p.total,
            }
          });
        };

        xhr.onloadend = () => {
          delete XHRs[id];
        };

        xhr.send();
      }
    };
  }
});