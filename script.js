(() => {
  "use strict";

  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;

  const LS_NOTES = "mmVoiceNotes";
  const LS_LANG = "mmVoiceLang";
  const LS_THEME = "mmVoiceTheme";
  const LS_DRAFT = "mmVoiceDraft";

  const $ = (id) => document.getElementById(id);

  const els = {
    micBtn: $("micBtn"),
    statusPill: $("statusPill"),
    statusText: $("statusText"),
    langSelect: $("langSelect"),
    titleInput: $("titleInput"),
    editor: $("editor"),
    interim: $("interim"),
    wordCount: $("wordCount"),
    charCount: $("charCount"),
    saveBtn: $("saveBtn"),
    saveBtnLabel: $("saveBtnLabel"),
    copyBtn: $("copyBtn"),
    downloadBtn: $("downloadBtn"),
    clearBtn: $("clearBtn"),
    searchInput: $("searchInput"),
    notesList: $("notesList"),
    noteCount: $("noteCount"),
    themeBtn: $("themeBtn"),
    gearBtn: $("gearBtn"),
    banner: $("banner"),
    toast: $("toast"),
    modeSwitch: $("modeSwitch"),
    settingsOverlay: $("settingsOverlay"),
    apiKeyInput: $("apiKeyInput"),
    modelSelect: $("modelSelect"),
    settingsSaveBtn: $("settingsSaveBtn"),
    settingsCloseBtn: $("settingsCloseBtn"),
    micHint: document.querySelector(".mic-hint"),
  };

  let recognition = null;
  let listening = false;
  let wantListening = false;
  let restartTimer = null;
  let editingId = null;
  let toastTimer = null;
  let notes = [];

  const ICONS = {
    edit: '<svg viewBox="0 0 24 24"><path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a1 1 0 0 0 0-1.41l-2.34-2.34a1 1 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/></svg>',
    copy: '<svg viewBox="0 0 24 24"><path d="M16 1H4a2 2 0 0 0-2 2v14h2V3h12V1zm3 4H8a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2zm0 16H8V7h11v14z"/></svg>',
    trash: '<svg viewBox="0 0 24 24"><path d="M6 19a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z"/></svg>',
  };

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function loadNotes() {
    try {
      notes = JSON.parse(localStorage.getItem(LS_NOTES)) || [];
    } catch (_) {
      notes = [];
    }
    if (!Array.isArray(notes)) notes = [];
  }

  function persistNotes() {
    localStorage.setItem(LS_NOTES, JSON.stringify(notes));
  }

  function formatDate(ts) {
    const d = new Date(ts);
    try {
      return d.toLocaleString("my-MM", { dateStyle: "medium", timeStyle: "short" });
    } catch (_) {
      return d.toLocaleString();
    }
  }

  function showToast(msg, type) {
    clearTimeout(toastTimer);
    els.toast.textContent = msg;
    els.toast.className = "toast show" + (type ? " " + type : "");
    toastTimer = setTimeout(() => {
      els.toast.className = "toast";
    }, 2600);
  }

  function setStatus(text, isListening) {
    els.statusText.textContent = text;
    els.statusPill.classList.toggle("listening", !!isListening);
  }

  function updateCounts() {
    const text = els.editor.value.trim();
    els.charCount.textContent = [...text].length.toLocaleString();
    els.wordCount.textContent = (text ? text.split(/\s+/).filter(Boolean).length : 0).toLocaleString();
  }

  function appendFinal(text) {
    const piece = text.trim();
    if (!piece) return;
    const cur = els.editor.value;
    els.editor.value = cur && !/\s$/.test(cur) ? cur + " " + piece : cur + piece;
    els.editor.scrollTop = els.editor.scrollHeight;
  }

  function initRecognition() {
    recognition = new SR();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;
    recognition.lang = els.langSelect.value || "my-MM";

    recognition.onstart = () => {
      listening = true;
      els.micBtn.classList.add("listening");
      setStatus("နားထောင်နေဆဲ — ပြောပါ...", true);
    };

    recognition.onresult = (e) => {
      let finalChunk = "";
      let interimChunk = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        const txt = res[0].transcript;
        if (res.isFinal) finalChunk += txt;
        else interimChunk += txt;
      }
      if (finalChunk) appendFinal(finalChunk);
      if (interimChunk) {
        els.interim.textContent = interimChunk;
        els.interim.classList.remove("hidden");
      } else {
        els.interim.textContent = "";
        els.interim.classList.add("hidden");
      }
      updateCounts();
      saveDraft();
    };

    recognition.onerror = async (e) => {
      const code = e.error || "unknown";
      if (code === "not-allowed" || code === "service-not-allowed") {
        stopListening(true);
        const mic = await checkMic();
        if (mic === "ok") {
          setStatus("အသံစနစ် ပိတ်ထားသည်", false);
          if (isIOS && /CriOS/i.test(ua)) {
            setBanner("<strong>iPhone Chrome ကန့်သတ်ချက် —</strong> iPhone ရှိ Chrome app သည် အသံအသိအမှတ်ပြုမှုကို ခွင့်မပြုပါ (Apple စည်းမျဉ်း)။ <b>Safari</b> ဖြင့် ဖွင့်ပါ:" +
              "<ol><li>အောက်ဖြင့် Link ကော်ပီ ခလုတ်ကို နှိပ်ပါ</li><li>Safari app တွင် ကပ်၍ ဖွင့်ပါ</li><li>မိုက်ခရိုဖုန်း ခွင့်ပြုချက် <b>Allow</b> လုပ်ပါ</li></ol>" +
              "<button id='copyLinkBtn' class='banner-btn'>Link ကော်ပီယူ</button>");
            showToast("iPhone Chrome တွင် မဖြစ်နိုင်ပါ — Safari ဖြင့် ဖွင့်ပါ", "error");
          } else if (isIOS) {
            setBanner("<strong>iPhone ကန့်သတ်ချက် ဖြစ်နိုင်ပါသည် —</strong> Apple သည် မြန်မာဘာသာ အသံအသိအမှတ်ပြုမှုကို ထောက်ပံ့ခြင်း မရှိပါ။ စမ်းသပ်ကြည့်ရန်:" +
              "<ol><li>ဘာသာရွေးခန်းတွင် <b>English (US)</b> ရွေးကာ မိုက်ခလုတ် ထပ်နှိပ်ပါ</li><li>English ဖြင့် အလုပ်လုပ်ပါက — iPhone တွင် မြန်မာအသံ အသိအမှတ်ပြုခြင်း မရနိုင်ပါ (Android ဖုန်းတွင် မြန်မာ အလုပ်လုပ်မည်)</li><li>Settings → General → Keyboard → <b>Enable Dictation</b> ဖွင့်ထားမှန်း စစ်ပါ</li></ol>");
            showToast("iPhone တွင် မြန်မာအသံ မထောက်ပံ့ပါ — English ဖြင့် စမ်းကြည့်ပါ", "error");
          } else {
            setBanner("<strong>အသံစနစ်အမှား —</strong> မိုက်ခရိုဖုန်း ခွင့်ပြုချက် ရှိသော်လည်း အသံအသိအမှတ်ပြုမှု မအောင်မြင်ပါ။ Browser ကို အပြီးအပိုင် ပိတ်၍ ပြန်ဖွင့်ပါ၊ သို့မဟုတ် browser ကို နောက်ဆုံးဗားရှင်းသို့ မွမ်းမံပါ။");
            showToast("Browser ပိတ်၍ ပြန်ဖွင့်ပါ၊ သို့မဟုတ် မွမ်းမံပါ", "error");
          }
        } else {
          setStatus("ခွင့်ပြုချက် ပိတ်ထားသည်", false);
          showPermissionFix();
          showToast("မိုက်ခရိုဖုန်း ခွင့်ပြုချက် ပိတ်ထားသည် — အပေါ်မှာ ပြထားသော နည်းလမ်းအတိုင်း ပြင်ပါ", "error");
        }
      } else if (code === "language-not-supported") {
        stopListening(true);
        setStatus("ဘာသာ မထောက်ပံ့ပါ", false);
        showToast("ဤဖုန်းတွင် မြန်မာအသံ အသိအမှတ်ပြု မရနိုင်ပါ — ဘာသာရွေးခန်းတွင် English ရွေး၍ စမ်းကြည့်ပါ", "error");
      } else if (code === "audio-capture") {
        stopListening(true);
        setStatus("မိုက်မတွေ့ပါ (audio-capture)", false);
        showToast("မိုက်ခရိုဖုန်း မတွေ့ပါ။ ဖုန်းတွင် အခြား app က မသုံးစေရန် စစ်ပါ။", "error");
      } else if (code === "network") {
        stopListening(true);
        setStatus("ကွန်ရက်အမှား (network)", false);
        showToast("Google အသံဝန်ဆောင်မှု မရောက်ပါ — အင်တာနက်/VPN စစ်ပါ", "error");
      } else if (code === "aborted" || code === "no-speech") {
        setStatus(code === "aborted" ? "ရပ်တန့်သည်" : "အသံ မကြားပါ", false);
      } else {
        setStatus("အမှား: " + code, false);
        showToast("နည်းပညာအမှား: " + code, "error");
      }
    };

    recognition.onend = () => {
      listening = false;
      els.micBtn.classList.remove("listening");
      els.interim.textContent = "";
      els.interim.classList.add("hidden");
      if (wantListening) {
        setStatus("ဆက်လက် နားထောင်နေဆဲ...", true);
        clearTimeout(restartTimer);
        restartTimer = setTimeout(() => {
          try {
            recognition.lang = els.langSelect.value || "my-MM";
            recognition.start();
          } catch (_) {}
        }, 300);
      } else {
        setStatus("ရပ်တန့်ထားသည်", false);
      }
    };
  }

  function startListening() {
    if (!SR) return;
    if (!recognition) initRecognition();
    wantListening = true;
    try {
      recognition.lang = els.langSelect.value || "my-MM";
      recognition.start();
      setStatus("စတင်နေသည်...", true);
    } catch (_) {
      try { recognition.stop(); } catch (_e) {}
    }
  }

  function stopListening(resetWant) {
    if (resetWant) wantListening = false;
    clearTimeout(restartTimer);
    if (recognition) {
      try { recognition.stop(); } catch (_) {}
    }
    listening = false;
    els.micBtn.classList.remove("listening");
    els.interim.classList.add("hidden");
    if (!resetWant) setStatus("ရပ်တန့်ထားသည်", false);
  }

  function toggleMic() {
    if (!SR) {
    const savedAi = localStorage.getItem(LS_AIMODE);
    setAiMode(savedAi === null ? isIOS : savedAi === "1");

    updateStartupBanner();
      showToast("ဤဘရောက်ဇာတွင် အသံအသိအမှတ်ပြု မထောက်ပံ့ပါ။ Safari သို့မဟုတ် Chrome သုံးပါ။", "warn");
      return;
    }
    if (listening || wantListening) {
      stopListening(true);
      return;
    }
    startListening();
  }

  function saveDraft() {
    try {
      localStorage.setItem(LS_DRAFT, JSON.stringify({ t: els.titleInput.value, b: els.editor.value }));
    } catch (_) {}
  }

  function restoreDraft() {
    try {
      const d = JSON.parse(localStorage.getItem(LS_DRAFT));
      if (d) {
        els.titleInput.value = d.t || "";
        els.editor.value = d.b || "";
      }
    } catch (_) {}
  }

  function clearDraft() {
    localStorage.removeItem(LS_DRAFT);
  }

  function deriveTitle(text) {
    const words = text.split(/\s+/).filter(Boolean).slice(0, 5).join(" ");
    return words.length > 40 ? words.slice(0, 40) + "…" : words;
  }

  function saveNote() {
    const text = els.editor.value.trim();
    if (!text) {
      showToast("သိမ်းဆည်းရန် အကြောင်းအရာ မရှိသေးပါ။ အသံနှိပ်၍ ပြောပါ။", "warn");
      return;
    }
    let title = els.titleInput.value.trim() || deriveTitle(text);
    const now = Date.now();
    if (editingId) {
      const n = notes.find((x) => x.id === editingId);
      if (n) {
        n.title = title;
        n.text = text;
        n.updatedAt = now;
      }
      showToast("မှတ်စု ပြင်ဆင်ပြီးပါပြီ");
    } else {
      notes.unshift({ id: now + "-" + Math.random().toString(36).slice(2, 8), title, text, createdAt: now, updatedAt: now });
      showToast("မှတ်စု သိမ်းဆည်းပြီးပါပြီ");
    }
    persistNotes();
    resetComposer(false);
    renderNotes(els.searchInput.value);
  }

  function resetComposer(clearToastArea) {
    editingId = null;
    els.titleInput.value = "";
    els.editor.value = "";
    els.saveBtnLabel.textContent = "မှတ်စု သိမ်းဆည်း";
    els.interim.textContent = "";
    els.interim.classList.add("hidden");
    updateCounts();
    clearDraft();
    if (!clearToastArea) renderNotes(els.searchInput.value);
  }

  function renderNotes(filter) {
    const q = (filter || "").trim().toLowerCase();
    const shown = q
      ? notes.filter((n) => n.title.toLowerCase().includes(q) || n.text.toLowerCase().includes(q))
      : notes;
    els.noteCount.textContent = String(notes.length);

    if (!shown.length) {
      els.notesList.innerHTML =
        '<div class="empty-state">' +
        (q ? "ရှာဖွေမှုနှင့် ကိုက်ညီသော မှတ်စု မရှိပါ" : "မှတ်စု မရှိသေးပါ<br>မိုက်ခရိုဖုန်း နှိပ်ပြီး ပထမဆုံး မှတ်စုကို စတင်လိုက်ပါ") +
        "</div>";
      return;
    }

    els.notesList.innerHTML = shown
      .map(
        (n) =>
          '<article class="note-card' + (n.id === editingId ? " active" : "") + '" data-id="' + n.id + '">' +
          '<div class="note-title">' + escapeHtml(n.title || "ခေါင်းစဉ်မဲ့ မှတ်စု") + "</div>" +
          '<div class="note-text">' + escapeHtml(n.text) + "</div>" +
          '<div class="note-meta"><span>' + escapeHtml(formatDate(n.updatedAt)) + "</span>" +
          '<span class="note-actions">' +
          '<button class="icon-btn" data-action="edit" data-id="' + n.id + '" title="ပြင်ဆင်">' + ICONS.edit + "</button>" +
          '<button class="icon-btn" data-action="copy" data-id="' + n.id + '" title="ကော်ပီ">' + ICONS.copy + "</button>" +
          '<button class="icon-btn danger" data-action="delete" data-id="' + n.id + '" title="ဖျက်">' + ICONS.trash + "</button>" +
          "</span></div></article>"
      )
      .join("");
  }

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (_) {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      let ok = false;
      try {
        ok = document.execCommand("copy");
      } catch (_e) {
        ok = false;
      }
      document.body.removeChild(ta);
      return ok;
    }
  }

  function downloadNote() {
    const text = els.editor.value.trim();
    if (!text) {
      showToast("ဒေါင်းလုဒ် လုပ်ရန် စာသား မရှိပါ။", "warn");
      return;
    }
    const title = (els.titleInput.value.trim() || deriveTitle(text)).replace(/[\\/:*?"<>|]/g, "").slice(0, 50);
    const pad = (v) => String(v).padStart(2, "0");
    const d = new Date();
    const stamp = d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + "-" + pad(d.getHours()) + pad(d.getMinutes());
    const blob = new Blob(["\uFEFF" + text], { type: "text/plain;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "voice-note-" + stamp + ".txt";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    showToast("ဖိုင် ဒေါင်းလုဒ် ဆွဲပြီးပါပြီ");
  }

  function setTheme(t) {
    document.documentElement.setAttribute("data-theme", t);
    localStorage.setItem(LS_THEME, t);
  }

  const ua = navigator.userAgent || "";
  const isIOS = /iPhone|iPad|iPod/i.test(ua);
  const isAndroid = /Android/i.test(ua);
  const inAppBrowser = /FBAN|FBAV|FB_IAB|Instagram|Line\/|LinkedInApp|Snapchat|Telegram|Twitter|Pinterest|musical_ly|Bytedance|trill_|WebView|wv\)/i.test(ua);

  function setBanner(html) {
    els.banner.innerHTML = html;
    els.banner.classList.remove("hidden");
    const btn = document.getElementById("copyLinkBtn");
    if (btn) {
      btn.addEventListener("click", async () => {
        if (await copyText(location.href)) showToast("Link ကော်ပီ ယူပြီးပါပြီ — Chrome app တွင် ကပ်၍ ဖွင့်ပါ");
      });
    }
  }

  function hideBanner() {
    els.banner.classList.add("hidden");
  }

  function showPermissionFix() {
    let steps;
    if (isAndroid) {
      steps =
        "<ol>" +
        "<li>လိပ်စာတန်းရှိ <b>🔒 / ⚠ / ⓘ</b> သင်္ကေတကို နှိပ်ပါ</li>" +
        "<li><b>Permissions</b> → <b>Microphone</b> → <b>Allow</b> ရွေးပါ</li>" +
        "<li>စာမျက်နှာကို <b>Refresh</b> ပြန်လုပ်ပါ</li>" +
        "</ol>";
    } else if (isIOS) {
      steps =
        "<ol>" +
        "<li>iPhone Settings ကို ဖွင့်ပါ</li>" +
        "<li><b>Apps → Safari → Microphone</b> → <b>Allow</b> လုပ်ပါ</li>" +
        "<li>Safari ပြန်ဖွင့်၍ ဤစာမျက်နှာကို ပြန်ဖွင့်ပါ</li>" +
        "</ol>";
    } else {
      steps = "<ol><li>Address bar ရှိ 🔒 သင်္ကေတ → Site settings → Microphone → Allow</li><li>စာမျက်နှာကို Refresh ပြန်လုပ်ပါ</li></ol>";
    }
    let html = "<strong>မိုက်ခရိုဖုန်း ခွင့်ပြုချက် ပိတ်ထားပါသည် —</strong> အောက်ပါအတိုင်း ပြင်ပါ:";
    html += steps;
    if (inAppBrowser) {
      html += "<p style='margin-top:8px'><b>အရေးကြီး:</b> ဤနေရာမှ link ကို ကော်ပီယူပြီး <b>Chrome app</b> (Facebook/Messenger အတွင်း browser မဟုတ်) တွင် ဖွင့်ပါ။</p><button id='copyLinkBtn' class='banner-btn'>Link ကော်ပီယူ</button>";
    }
    setBanner(html);
  }

  function updateStartupBanner() {
    if (!SR) {
      setBanner("<strong>သတိပေးချက် —</strong> ဤဘရောက်ဇာသည် အသံအသိအမှတ်ပြုမှုကို ထောက်ပံ့မထားပါ။ Google Chrome သို့မဟုတ် Safari (iOS 14.5+) တွင် ဖွင့်ပါ။");
      return;
    }
    if (!window.isSecureContext) {
      setBanner("<strong>ချိတ်ဆက်မှု လုံခြုံမှု မရှိပါ —</strong> မိုက်ခရိုဖုန်း အလုပ်လုပ်ရန် HTTPS လိုအပ်သည်။ https:// ဖြင့် စတင်သော လင့်မှတဆင့် ဖွင့်ပါ။");
      return;
    }
    if (isIOS && /CriOS/i.test(ua)) {
      setBanner("<strong>iPhone Chrome ကန့်သတ်ချက် —</strong> iPhone ရှိ Chrome app သည် အသံအသိအမှတ်ပြုမှုကို ခွင့်မပြုပါ (Apple စည်းမျဉ်း)။ <b>Safari</b> ဖြင့် ဖွင့်ပါ:" +
        "<ol><li>အောက်ဖြင့် Link ကော်ပီ ခလုတ်ကို နှိပ်ပါ</li><li>Safari app တွင် ကပ်၍ ဖွင့်ပါ</li><li>မိုက်ခရိုဖုန်း ခွင့်ပြုချက် <b>Allow</b> လုပ်ပါ</li></ol>" +
        "<button id='copyLinkBtn' class='banner-btn'>Link ကော်ပီယူ</button>");
      return;
    }
    if (inAppBrowser) {
      setBanner("<strong>သတိပေးချက် —</strong> သင်သည် app အတွင်း browser (Facebook/Messenger/Telegram စသဖြင့်) ဖြင့် ဖွင့်ထားပါသည်။ မိုက်ခရိုဖုန်း အလုပ်လုပ်ရန် link ကို ကော်ပီယူပြီး <b>Chrome</b> app တွင် ဖွင့်ပါ။<br><button id='copyLinkBtn' class='banner-btn'>Link ကော်ပီယူ</button>");
      return;
    }
    hideBanner();
  }

  async function checkMic() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return "unsupported";
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((t) => t.stop());
      return "ok";
    } catch (e) {
      return e && e.name ? e.name : "error";
    }
  }

  const LS_KEY = "mmGeminiKey";
  const LS_MODEL = "mmGeminiModel";
  const LS_AIMODE = "mmAiMode";
  const MAX_REC_SECONDS = 300;

  let aiMode = false;
  let recording = false;
  let mediaStream = null;
  let audioCtx = null;
  let processorNode = null;
  let sourceNode = null;
  let recordedChunks = [];
  let recStartTime = 0;
  let recTimer = null;

  const LANG_NAMES = {
    "my-MM": "Burmese (Myanmar language)",
    "en-US": "American English",
    "en-GB": "British English",
    "en-IN": "Indian English",
    "th-TH": "Thai",
  };

  function setAiMode(on) {
    aiMode = !!on;
    localStorage.setItem(LS_AIMODE, aiMode ? "1" : "0");
    const btns = els.modeSwitch.querySelectorAll(".mode-btn");
    btns.forEach((b) => b.classList.toggle("active", b.dataset.mode === (aiMode ? "gemini" : "live")));
    if (aiMode) {
      els.micHint.textContent = "နှိပ်၍ ပြောပါ — ပြီးလျှင် ထပ်နှိပ်ပါ။ Gemini AI က မြန်မာစာ ပြန်ရေးပေးမည် (iPhone တွင် အလုပ်လုပ်သည်)";
    } else {
      els.micHint.textContent = "နှိပ်ပြီး ပြောပါ — ထိုးသွင်းထားသည့် စာသားများကို အောက်တွင် တွေ့မြင်ရမည်";
    }
  }

  function openSettings() {
    els.apiKeyInput.value = localStorage.getItem(LS_KEY) || "";
    const m = localStorage.getItem(LS_MODEL);
    if (m) {
      const has = [...els.modelSelect.options].some((o) => o.value === m);
      if (has) els.modelSelect.value = m;
    }
    els.settingsOverlay.classList.remove("hidden");
  }

  function closeSettings() {
    els.settingsOverlay.classList.add("hidden");
  }

  function saveSettings() {
    const key = els.apiKeyInput.value.trim();
    if (key) localStorage.setItem(LS_KEY, key);
    else localStorage.removeItem(LS_KEY);
    localStorage.setItem(LS_MODEL, els.modelSelect.value);
    closeSettings();
    showToast(key ? "Gemini settings သိမ်းဆည်းပြီးပါပြီ" : "API Key ဖျက်လိုက်ပါသည်");
  }

  async function startRecording() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      showToast("ဤဘရောက်ဇာတွင် အသံသွင်း မရနိုင်ပါ", "error");
      return;
    }
    try {
      mediaStream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } });
    } catch (e) {
      const n = e && e.name ? e.name : "";
      if (n === "NotAllowedError" || n === "SecurityError" || n === "PermissionDeniedError") {
        showPermissionFix();
        showToast("မိုက်ခရိုဖုန်း ခွင့်ပြုချက် ပိတ်ထားသည် — အပေါ်မှာ ပြထားသော နည်းလမ်းအတိုင်း ပြင်ပါ", "error");
      } else {
        showToast("မိုက်ခရိုဖုန်း မတွေ့ပါ", "error");
      }
      return;
    }
    try {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === "suspended") await audioCtx.resume();
      sourceNode = audioCtx.createMediaStreamSource(mediaStream);
      processorNode = audioCtx.createScriptProcessor(4096, 1, 1);
      recordedChunks = [];
      processorNode.onaudioprocess = (e) => {
        if (recording) recordedChunks.push(new Float32Array(e.inputBuffer.getChannelData(0)));
      };
      const silent = audioCtx.createGain();
      silent.gain.value = 0;
      sourceNode.connect(processorNode);
      processorNode.connect(silent);
      silent.connect(audioCtx.destination);
      recording = true;
      recStartTime = Date.now();
      els.micBtn.classList.add("listening");
      els.statusPill.classList.add("busy");
      recTimer = setInterval(() => {
        const sec = Math.floor((Date.now() - recStartTime) / 1000);
        if (sec >= MAX_REC_SECONDS) {
          stopAndTranscribe();
          return;
        }
        const mm = Math.floor(sec / 60);
        const ss = String(sec % 60).padStart(2, "0");
        setStatus("အသံသွင်းနေဆဲ " + mm + ":" + ss + " — ပြီးလျှင် ထပ်နှိပ်ပါ", true);
      }, 400);
      setStatus("အသံသွင်းနေဆဲ 0:00 — ပြီးလျှင် ထပ်နှိပ်ပါ", true);
    } catch (e) {
      cancelRecording();
      showToast("အသံသွင်းစတင်၍ မရပါ: " + (e && e.message ? e.message : "unknown"), "error");
    }
  }

  function teardownAudio() {
    clearInterval(recTimer);
    recording = false;
    try { if (processorNode) processorNode.disconnect(); } catch (_) {}
    try { if (sourceNode) sourceNode.disconnect(); } catch (_) {}
    try { if (mediaStream) mediaStream.getTracks().forEach((t) => t.stop()); } catch (_) {}
    try { if (audioCtx && audioCtx.state !== "closed") audioCtx.close(); } catch (_) {}
    processorNode = null;
    sourceNode = null;
    mediaStream = null;
    audioCtx = null;
    els.micBtn.classList.remove("listening");
    els.statusPill.classList.remove("busy");
  }

  function cancelRecording() {
    teardownAudio();
    recordedChunks = [];
    setStatus("ရပ်တန့်ထားသည်", false);
  }

  function downsample(f32, from, to) {
    if (from === to) return f32;
    const ratio = from / to;
    const len = Math.floor(f32.length / ratio);
    const out = new Float32Array(len);
    for (let i = 0; i < len; i++) {
      const pos = i * ratio;
      const i0 = Math.floor(pos);
      const i1 = Math.min(i0 + 1, f32.length - 1);
      const frac = pos - i0;
      out[i] = f32[i0] * (1 - frac) + f32[i1] * frac;
    }
    return out;
  }

  function encodeWav(samples, rate) {
    const buf = new ArrayBuffer(44 + samples.length * 2);
    const v = new DataView(buf);
    const ws = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    ws(0, "RIFF");
    v.setUint32(4, 36 + samples.length * 2, true);
    ws(8, "WAVE");
    ws(12, "fmt ");
    v.setUint32(16, 16, true);
    v.setUint16(20, 1, true);
    v.setUint16(22, 1, true);
    v.setUint32(24, rate, true);
    v.setUint32(28, rate * 2, true);
    v.setUint16(32, 2, true);
    v.setUint16(34, 16, true);
    ws(36, "data");
    v.setUint32(40, samples.length * 2, true);
    let o = 44;
    for (let i = 0; i < samples.length; i++, o += 2) {
      const s = Math.max(-1, Math.min(1, samples[i]));
      v.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    }
    return new Blob([buf], { type: "audio/wav" });
  }

  function blobToBase64(blob) {
    return new Promise((resolve, reject) => {
      const fr = new FileReader();
      fr.onload = () => resolve(String(fr.result).split(",")[1] || "");
      fr.onerror = () => reject(new Error("read failed"));
      fr.readAsDataURL(blob);
    });
  }

  function cleanTranscript(t) {
    let out = String(t || "").trim();
    out = out.replace(/^```[a-z]*\s*/i, "").replace(/```\s*$/i, "");
    out = out.replace(/^["'“”]+/, "").replace(/["'“”]+$/, "");
    return out.trim();
  }

  async function transcribeWithGemini(wavBlob) {
    const key = localStorage.getItem(LS_KEY);
    if (!key) {
      openSettings();
      showToast("Gemini API Key လိုအပ်ပါသည် — Settings တွင် ထည့်ပါ", "warn");
      return null;
    }
    const model = localStorage.getItem(LS_MODEL) || "gemini-2.5-flash";
    const b64 = await blobToBase64(wavBlob);
    const langName = LANG_NAMES[els.langSelect.value] || "Burmese (Myanmar language)";
    const isBurmese = els.langSelect.value === "my-MM";
    const sysText = "You are a precise speech-to-text transcription engine. You output only the exact transcript of the received audio. Never add commentary, never translate, never add quotes, never use markdown.";

    const makePrompt = (forceMyanmar) =>
      forceMyanmar
        ? "Transcribe this audio word-for-word in Burmese, written in Myanmar Unicode script (မြန်မာစာ). The speaker is speaking Burmese. Do NOT translate into English. Do NOT write romanized Latin transliteration. Do not add any of your own words. Output ONLY the transcript text."
        : "Transcribe the speech in this audio exactly as spoken. The spoken language is " + langName + ". Write natural continuous text without timestamps. Output ONLY the transcription text — no explanations, no quotes, no markdown.";

    async function callGemini(promptText) {
      const body = {
        system_instruction: { parts: [{ text: sysText }] },
        contents: [{ parts: [{ text: promptText }, { inline_data: { mime_type: "audio/wav", data: b64 } }] }],
        generationConfig: { temperature: 0 },
      };
      let res;
      try {
        res = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent?key=" + encodeURIComponent(key), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
      } catch (e) {
        showToast("အင်တာနက် ချိတ်ဆက်မှု စစ်ပါ", "error");
        return { fatal: true };
      }
      if (!res.ok) {
        let msg = "HTTP " + res.status;
        try {
          const err = await res.json();
          msg = (err.error && err.error.message) ? err.error.message : msg;
        } catch (_) {}
        if (res.status === 400 && /API key not valid|API_KEY_INVALID/i.test(msg)) showToast("API Key မမှန်ပါ — Settings တွင် ပြန်စစ်ပါ", "error");
        else if (res.status === 403) showToast("Key ကို ခွင့်ပြုချက် မရှိပါ (restrictions စစ်ပါ)", "error");
        else if (res.status === 429) showToast("နေ့စဉ် အသုံးပြုမှု ကန့်သတ်ချက် ပြည့်သွားပါပြီ — နက်ဖြန် ထပ်စမ်းပါ", "warn");
        else showToast("Gemini အမှား: " + msg, "error");
        return { fatal: true };
      }
      const data = await res.json();
      const cand = data.candidates && data.candidates[0];
      const parts = cand && cand.content && cand.content.parts ? cand.content.parts : [];
      const text = cleanTranscript(parts.map((p) => p.text || "").join(""));
      return { text, data, finishReason: cand && cand.finishReason };
    }

    let out = await callGemini(makePrompt(false));
    if (out.fatal) return null;

    if (isBurmese && (!out.text || !/[\u1000-\u109F]/.test(out.text))) {
      const second = await callGemini(makePrompt(true));
      if (!second.fatal && second.text) {
        if (!out.text || /[\u1000-\u109F]/.test(second.text)) out = second;
      }
    }

    if (!out.text) {
      if (out.finishReason && out.finishReason !== "STOP") showToast("Gemini ပြန်လာမှု: " + out.finishReason + " — ထပ်စမ်းပါ", "warn");
      else showToast("အသံ မတွေ့ပါ သို့မဟုတ် မရှင်းလင်းပါ — မိုက်ဖြင့် ကပ်၍ ရှင်းရှင်း ပြောပါ", "warn");
      return null;
    }

    try {
      console.log("Gemini raw response:", JSON.stringify(out.data).slice(0, 600));
    } catch (_) {}
    return out.text;
  }

  async function stopAndTranscribe() {
    const rate = audioCtx ? audioCtx.sampleRate : 48000;
    const merged = new Float32Array(recordedChunks.reduce((n, c) => n + c.length, 0));
    let off = 0;
    for (const c of recordedChunks) { merged.set(c, off); off += c.length; }
    teardownAudio();
    recordedChunks = [];
    if (merged.length < rate * 0.4) {
      setStatus("အသံ တိုလွန်းသည်", false);
      showToast("အသံ အလွန်တိုပါသည် — စကားနည်းနည်း ပြောပါ", "warn");
      return;
    }
    const wav = encodeWav(downsample(merged, rate, 16000), 16000);
    setStatus("Gemini AI ဖြင့် ပြန်ရေးနေဆဲ…", false);
    els.statusPill.classList.add("busy");
    const text = await transcribeWithGemini(wav);
    els.statusPill.classList.remove("busy");
    if (text === null) {
      setStatus("ရပ်တန့်ထားသည်", false);
      return;
    }
    appendFinal(text);
    updateCounts();
    saveDraft();
    setStatus("ပြီးပါပြီ — ဆက်ပြောရန် နှိပ်ပါ", false);
    showToast("Gemini မှ စာသား ထည့်ပြီးပါပြီ");
  }

  async function toggleAiRecording() {
    if (recording) {
      await stopAndTranscribe();
    } else {
      await startRecording();
    }
  }

  function bindEvents() {
    els.micBtn.addEventListener("click", () => {
      if (aiMode) toggleAiRecording();
      else toggleMic();
    });

    els.modeSwitch.querySelectorAll(".mode-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (listening || recording) {
          showToast("အသံသွင်းနေစဉ် မုဒ်ပြောင်း၍ မရနိုင်ပါ", "warn");
          return;
        }
        setAiMode(btn.dataset.mode === "gemini");
      });
    });

    els.gearBtn.addEventListener("click", openSettings);
    els.settingsSaveBtn.addEventListener("click", saveSettings);
    els.settingsCloseBtn.addEventListener("click", closeSettings);
    els.settingsOverlay.addEventListener("click", (e) => {
      if (e.target === els.settingsOverlay) closeSettings();
    });

    els.langSelect.addEventListener("change", () => {
      localStorage.setItem(LS_LANG, els.langSelect.value);
      if (listening) {
        stopListening(true);
        startListening();
      }
    });

    els.editor.addEventListener("input", () => {
      updateCounts();
      saveDraft();
    });

    els.titleInput.addEventListener("input", saveDraft);

    els.saveBtn.addEventListener("click", saveNote);

    els.copyBtn.addEventListener("click", async () => {
      const text = els.editor.value.trim();
      if (!text) {
        showToast("ကော်ပီ လုပ်ရန် စာသား မရှိပါ။", "warn");
        return;
      }
      if (await copyText(text)) showToast("စာသား ကော်ပီ ယူပြီးပါပြီ");
      else showToast("ကော်ပီ ယူ၍ မရပါ။", "error");
    });

    els.downloadBtn.addEventListener("click", downloadNote);

    els.clearBtn.addEventListener("click", () => {
      if (!els.editor.value.trim() && !els.titleInput.value.trim()) return;
      if (confirm("ရေးထားသမျှ အကြောင်းအရာများကို ရှင်းလင်းမှာလား?")) {
        resetComposer(false);
        showToast("ရှင်းလင်းပြီးပါပြီ");
      }
    });

    els.searchInput.addEventListener("input", () => renderNotes(els.searchInput.value));

    els.notesList.addEventListener("click", async (e) => {
      const btn = e.target.closest("[data-action]");
      const card = e.target.closest(".note-card");
      if (!card) return;
      const id = card.getAttribute("data-id");

      if (!btn) {
        const n = notes.find((x) => x.id === id);
        if (n) {
          editingId = id;
          els.titleInput.value = n.title;
          els.editor.value = n.text;
          els.saveBtnLabel.textContent = "ပြင်ဆင်မှု သိမ်းဆည်း";
          updateCounts();
          renderNotes(els.searchInput.value);
          window.scrollTo({ top: 0, behavior: "smooth" });
          els.editor.focus();
        }
        return;
      }

      const action = btn.getAttribute("data-action");
      const idx = notes.findIndex((x) => x.id === id);
      if (idx === -1) return;

      if (action === "delete") {
        if (confirm("ဤမှတ်စုကို အပြီးအပိုင် ဖျက်မှာလား?")) {
          if (editingId === id) resetComposer(false);
          notes.splice(idx, 1);
          persistNotes();
          renderNotes(els.searchInput.value);
          showToast("မှတ်စု ဖျက်လိုက်ပါပြီ");
        }
      } else if (action === "copy") {
        if (await copyText(notes[idx].text)) showToast("မှတ်စု ကော်ပီ ယူပြီးပါပြီ");
        else showToast("ကော်ပီ ယူ၍ မရပါ။", "error");
      } else if (action === "edit") {
        editingId = id;
        els.titleInput.value = notes[idx].title;
        els.editor.value = notes[idx].text;
        els.saveBtnLabel.textContent = "ပြင်ဆင်မှု သိမ်းဆည်း";
        updateCounts();
        renderNotes(els.searchInput.value);
        window.scrollTo({ top: 0, behavior: "smooth" });
        els.editor.focus();
      }
    });

    els.themeBtn.addEventListener("click", () => {
      const cur = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
      setTheme(cur);
    });

    document.addEventListener("keydown", (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "m") {
        e.preventDefault();
        toggleMic();
      }
      if (e.key === "Escape") {
        if (listening) stopListening(true);
        if (recording) cancelRecording();
      }
    });
  }

  function init() {
    const savedTheme = localStorage.getItem(LS_THEME);
    setTheme(savedTheme || (window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"));

    const savedLang = localStorage.getItem(LS_LANG);
    if (savedLang) {
      const has = [...els.langSelect.options].some((o) => o.value === savedLang);
      if (has) els.langSelect.value = savedLang;
    }

    updateStartupBanner();

    loadNotes();
    restoreDraft();
    updateCounts();
    renderNotes();
    bindEvents();

    if ("serviceWorker" in navigator && (location.protocol === "https:" || ["localhost", "127.0.0.1"].includes(location.hostname))) {
      navigator.serviceWorker.register("./sw.js").catch(() => {});
    }

    if (SR) setStatus("အသင့်ဖြစ်သည် — မိုက်ခရိုဖုန်း နှိပ်ပါ", false);
  }

  init();
})();
