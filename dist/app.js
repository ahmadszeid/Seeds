const samples = [
  {id:"playback-test",language:"en",age:"all",topic:"Facebook Reel",title:"Test in-app playback",body:"",creator:"Facebook",playback:"link",url:"https://www.facebook.com/reel/1493792209510255/"},
  {id:"transition-en",playback:"voice",demoNarration:true,language:"en",age:"2–4",topic:"Daily routines",title:"Give the playground a clear ending",body:"Before it’s time to leave, offer one last choice: one more slide or one more swing. Then say goodbye to the playground together."},
  {id:"math-ar",playback:"voice",demoNarration:true,language:"ar",age:"8–10",topic:"التعلّم",title:"عندما يقول طفلك «أنا ضعيف في الرياضيات»",body:"جرّب أن تقول: «أي خطوة صعُبت عليك؟ خلّينا ننظر إليها معًا». ابدأ معه بمسألة واحدة، ثم دعه يختار الخطوة التالية."},
  {id:"repair-en",playback:"voice",demoNarration:true,language:"en",age:"5–7",topic:"Family relationships",title:"Make room to try again",body:"After a tense moment, go back and name what you want to repair. Try: ‘I spoke sharply. I’m going to say that again more gently.’"},
  {id:"gratitude-ar",playback:"quote",language:"ar",age:"all",topic:"الإيمان في الحياة اليومية",title:"لحظة شكر قبل النوم",body:"اسأل طفلك عن شيء صغير أسعده اليوم، ثم شاركه شيئًا أسعدك أنت. يمكن أن تختموا الحديث بقول «الحمد لله» إن أحببتم."},
];

const byId = id => document.getElementById(id);
const storageKey = "parenting.today.v1";
function readState() {
  try {
    const stored = JSON.parse(localStorage.getItem(storageKey));
    if (Array.isArray(stored?.items) && Array.isArray(stored?.saved)) return stored;
  } catch {}
  return {items:[],saved:[]};
}
let state = readState();
const connected = false;
let editorSignedIn = false;
let serverPosts = [];
let hostedPosts = globalThis.parentingInitialFeed ?? [];
async function api(path, method = "GET", payload) {
  const response = await fetch("/api/" + path, {
    method, headers: payload ? {"Content-Type":"application/json"} : undefined,
    body: payload ? JSON.stringify(payload) : undefined,
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "Request failed.");
  return result;
}
async function syncPosts() {
  serverPosts = (await api("feed")).items;
  if (editorSignedIn) state.items = (await api("editor/posts")).items;
}
async function storeCard(item, items) {
  if (!connected) return commit({...state,items});
  try {
    await api("editor/posts","POST",item);
    await syncPosts();
    return true;
  } catch (error) {
    byId("notice").textContent = error.message;
    return false;
  }
}
let view = "today";
let editing = null;
let stopActive = null;

function stopPlayback() {
  stopActive?.();
  stopActive = null;
}
function mountPlayer(article, label, player) {
  stopPlayback();
  article.append(player);
  label.setAttribute("aria-expanded","true");
  stopActive = () => {
    player.pause?.();
    player.remove();
    label.setAttribute("aria-expanded","false");
  };
}
function addMedia(article, item, arabic, format = "all") {
  const audioUrl = sourceUrl(item.audioUrl);
  const videoUrl = sourceUrl(item.videoUrl);
  const externalVideo = item.playback !== "voice" && embeddedVideo(sourceUrl(item.url));
  if (!audioUrl && !videoUrl && !externalVideo && !item.demoNarration) return;
  const controls = element("div","",article);
  controls.className = "actions media-actions";
  if (format !== "video" && (audioUrl || item.demoNarration)) {
    const listen = action(controls,arabic ? "استمع" : "Listen",() => {
      if (listen.getAttribute("aria-expanded") === "true") {
        stopPlayback();
        return;
      }
      if (audioUrl) {
        const player = document.createElement("audio");
        player.controls = true;
        player.src = audioUrl.href;
        mountPlayer(controls,listen,player);
        player.play().catch(() => {});
        return;
      }
      stopPlayback();
      if (!("speechSynthesis" in window) || !("SpeechSynthesisUtterance" in window)) {
        note.textContent = arabic ? "القراءة الصوتية غير متاحة في هذا المتصفح." : "Spoken narration is unavailable in this browser.";
        return;
      }
      const speech = new SpeechSynthesisUtterance(item.body);
      speech.lang = arabic ? "ar" : "en";
      listen.setAttribute("aria-expanded","true");
      listen.textContent = arabic ? "إيقاف" : "Stop";
      const reset = () => {
        listen.setAttribute("aria-expanded","false");
        listen.textContent = arabic ? "استمع" : "Listen";
      };
      stopActive = () => { speechSynthesis.cancel(); reset(); };
      speech.onend = reset;
      speech.onerror = event => {
        reset();
        if (!["canceled","interrupted"].includes(event.error)) {
          note.textContent = arabic ? "تعذّر تشغيل القراءة الصوتية." : "Spoken narration could not play on this device.";
        }
      };
      speechSynthesis.speak(speech);
    });
    listen.setAttribute("aria-expanded","false");
  }
  if (format !== "audio" && (videoUrl || externalVideo)) {
    const watch = action(controls,arabic ? "شاهد" : "Watch",() => {
      if (watch.getAttribute("aria-expanded") === "true") {
        stopPlayback();
        return;
      }
      const player = document.createElement(videoUrl ? "video" : "iframe");
      if (videoUrl) {
        player.controls = true;
        player.playsInline = true;
        player.src = videoUrl.href;
      } else {
        player.title = item.title;
        player.src = externalVideo.url;
        player.allow = "autoplay; encrypted-media; picture-in-picture";
        if (externalVideo.vertical) player.style.aspectRatio = "9 / 16";
        player.allowFullscreen = true;
        player.referrerPolicy = "strict-origin-when-cross-origin";
      }
      mountPlayer(controls,watch,player);
      if (videoUrl) player.play().catch(() => {});
    });
    watch.setAttribute("aria-expanded","false");
    watch.className = "video-preview";
    watch.textContent = "";
    watch.setAttribute("aria-label",(arabic ? "شاهد " : "Watch ") + item.title);
    const youtube = youtubeId(sourceUrl(item.url));
    if (youtube) {
      const thumbnail = element("img","",watch);
      thumbnail.src = "https://i.ytimg.com/vi/" + youtube + "/hqdefault.jpg";
      thumbnail.alt = "";
      thumbnail.loading = "lazy";
      thumbnail.addEventListener("error",() => thumbnail.remove());
    }
    const play = element("span","▶",watch);
    play.className = "video-play";
    play.setAttribute("aria-hidden","true");
    const close = element("span",arabic ? "إغلاق الفيديو" : "Close video",watch);
    close.className = "video-close";
  }
  const note = element("small",item.demoNarration ?
    (arabic ? "قراءة آلية للنص التجريبي" : "Device narration of sample text") : "",controls);
  note.className = "media-note";
  note.setAttribute("role","status");
}

function commit(next) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(connected ? {...next,items:[]} : next));
    state = next;
    return true;
  } catch {
    window.alert("This browser couldn’t save the change. Check your storage settings and try again.");
    return false;
  }
}
function element(tag, value, parent) {
  const node = document.createElement(tag);
  node.textContent = value;
  parent.append(node);
  return node;
}
function action(parent, label, callback) {
  const button = element("button", label, parent);
  button.type = "button";
  button.addEventListener("click", callback);
  return button;
}
function sourceUrl(input) {
  try {
    const url = new URL(input);
    return url.protocol === "https:" && !url.username && !url.password ? url : null;
  } catch { return null; }
}
function youtubeId(url) {
  if (!url) return null;
  const [route, segment] = url.pathname.split("/").filter(Boolean);
  const candidate = url.hostname === "youtu.be" ? route :
    ["youtube.com","www.youtube.com","m.youtube.com"].includes(url.hostname)
      ? route === "watch" ? url.searchParams.get("v") : ["shorts","embed"].includes(route) ? segment : null
      : null;
  return /^[\w-]{11}$/.test(candidate ?? "") ? candidate : null;
}
function embeddedVideo(url) {
  const youtube = youtubeId(url);
  if (youtube) return {url:"https://www.youtube-nocookie.com/embed/" + youtube};
  if (!url || !["facebook.com","www.facebook.com","m.facebook.com","fb.watch"].includes(url.hostname)) return null;
  const reel = url.pathname.match(/^\/reels?\/(\d+)\/?$/);
  const watch = url.pathname.replace(/\/$/,"") === "/watch" && /^\d+$/.test(url.searchParams.get("v") ?? "");
  const video = /^\/(?:[^/]+\/)?videos\/\d+\/?$/.test(url.pathname);
  const short = url.hostname === "fb.watch" && /^\/[A-Za-z0-9_-]+\/?$/.test(url.pathname);
  if (!(reel || watch || video || short)) return null;
  const original = reel ? "https://www.facebook.com/reel/" + reel[1] + "/" :
    url.origin + url.pathname + (watch ? "?v=" + url.searchParams.get("v") : "");
  const params = new URLSearchParams({href:original,show_text:"false"});
  return {url:"https://www.facebook.com/plugins/video.php?" + params,vertical:Boolean(reel)};
}
function card(item, format) {
  const article = document.createElement("article");
  const arabic = item.language === "ar";
  article.lang = item.language;
  article.dir = arabic ? "rtl" : "ltr";
  addMedia(article,item,arabic,format);
  element("small", [item.topic, item.age === "all" ? (arabic ? "كل الأعمار" : "All ages") : item.age].join(" · "), article);
  element("h3", item.title, article);
  const isQuote = item.playback === "quote";
  article.className = isQuote ? "quote-card" : ["voice","video","youtube"].includes(item.playback) ? "media-card" : "";
  if (item.body) element(isQuote ? "blockquote" : "p", item.body, article);
  if (item.sourceDescription) {
    const details = element("details","",article);
    element("summary",arabic ? "وصف الفيديو من المصدر" : "Creator’s video description",details);
    const excerpt = element("p",item.sourceDescription,details);
    excerpt.dir = "auto";
    excerpt.style.whiteSpace = "pre-line";
  }
  element("small", item.creator || (arabic ? "محتوى تجريبي" : "Sample editorial content"), article);
  const controls = element("div", "", article);
  controls.className = "actions";
  const isSaved = state.saved.includes(item.id);
  const save = action(controls, isSaved ? (arabic ? "إلغاء الحفظ" : "Remove from saved") : (arabic ? "حفظ" : "Save"), () => {
    const saved = isSaved ? state.saved.filter(id => id !== item.id) : [...state.saved,item.id];
    if (commit({...state,saved})) {
      renderReader();
      document.getElementById("save-" + item.id)?.focus();
    }
  });
  save.id = "save-" + item.id;
  save.setAttribute("aria-pressed", String(isSaved));
  const url = sourceUrl(item.url);
  if (url) {
    const link = element("a", arabic ? "المصدر الأصلي" : "Open original", controls);
    link.href = url.href;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
  }
  return article;
}
function renderReader() {
  stopPlayback();
  const format = byId("media-format").value;
  const published = (connected ? serverPosts : state.items).filter(item => item.status === "published").sort((a,b) => b.publishedAt - a.publishedAt);
  const normalize = value => value.toLowerCase().normalize("NFKD").replace(/\p{M}/gu,"")
    .replace(/[أإآٱ]/g,"ا").replace(/ى/g,"ي").replace(/ـ/g,"");
  const query = view === "explore" ? normalize(byId("search").value.trim()) : "";
  const visible = [...published,...hostedPosts,...samples].filter(item =>
    (format === "all" ||
      (format === "audio" && (sourceUrl(item.audioUrl) || item.demoNarration)) ||
      (format === "video" && (sourceUrl(item.videoUrl) || (item.playback !== "voice" && embeddedVideo(sourceUrl(item.url)))))) &&
    (!query || normalize([item.title,item.body,item.topic,item.sourceDescription].join(" ")).includes(query)) &&
    (view !== "saved" || state.saved.includes(item.id)));
  byId("cards").replaceChildren(...visible.map(item=>card(item,format)));
  byId("end").textContent = visible.length ? (view === "today" ? "You’re caught up." : "") :
    view === "saved" ? "No saved items match these filters." : "No ideas match these filters.";
}
function renderQueue() {
  const queue = byId("queue");
  queue.replaceChildren();
  if (!state.items.length) element("p","No drafts or published cards yet.",queue);
  for (const item of state.items) {
    const row = element("article","",queue);
    const title = element("h3",item.title,row);
    title.dir = "auto";
    element("p", item.status === "published" ? "Published" : "Draft",row);
    const controls = element("div","",row);
    controls.className = "actions";
    action(controls,"Edit",() => {
      editing = item.id;
      const form = byId("draft");
      form.elements.url.value = item.url || item.audioUrl || item.videoUrl || "";
      form.elements.body.value = item.body ?? "";
      form.elements.format.value = item.playback === "voice" ? "audio" : "video";
      form.elements.audioVersion.value = item.playback === "voice" ? "" : item.audioUrl ?? "";
      form.querySelector('button[type="submit"]').textContent = "Save changes";
      form.elements.url.focus();
    });
    action(controls,item.status === "published" ? "Withdraw" : "Publish",async () => {
      const publish = item.status !== "published";
      const items = state.items.map(entry => entry.id === item.id
        ? {...entry,status:publish ? "published" : "draft",publishedAt:publish ? Date.now() : null} : entry);
      if (await storeCard(items.find(entry => entry.id === item.id),items)) {
        renderQueue();
        byId("notice").textContent = publish ? "Published to Today." : "Withdrawn from Today.";
      }
    });
  }
}
async function showEditor() {
  byId("editor-tools").hidden = connected && !editorSignedIn;
  byId("sign-in").hidden = !connected || editorSignedIn;
  byId("sign-out").hidden = !connected;
  byId("moderation").hidden = !connected;
  if (connected && !editorSignedIn) return;
  renderQueue();
  byId("follow-sources").hidden = !connected;
  if (!connected) return;
  renderSources();
  renderListingEditor();
  renderReports();
  const reports = byId("reports");
  try {
    const {items} = await api("editor/moderation");
    reports.replaceChildren();
    if (!items.length) element("p","No submissions.",reports);
    for (const item of items) {
      const row = element("article","",reports);
      element("small",item.topic + " · " + item.status,row);
      element("p",item.body,row);
      for (const status of ["approved","removed"]) {
        if (status === item.status) continue;
        action(row,status === "approved" ? "Approve" : "Remove",async () => {
          try { await api("editor/moderation","POST",{id:item.id,status}); await showEditor(); }
          catch (error) { byId("notice").textContent = error.message; }
        });
      }
    }
  } catch (error) { reports.textContent = error.message; }
}
byId("sign-in").addEventListener("submit",async event => {
  event.preventDefault();
  const form = event.currentTarget;
  try {
    await api("session","POST",{key:form.elements.key.value});
    editorSignedIn = true;
    form.reset();
    await syncPosts();
    await showEditor();
  } catch (error) { byId("auth-status").textContent = error.message; }
});
byId("sign-out").addEventListener("click",async () => {
  try {
    await api("session","DELETE");
    editorSignedIn = false;
    state.items = [];
    editing = null;
    byId("draft").reset();
    byId("draft").querySelector('button[type="submit"]').textContent = "Save draft";
    await showEditor();
  } catch (error) { byId("notice").textContent = error.message; }
});
document.querySelectorAll("[data-view]").forEach(button => button.addEventListener("click",() => {
  stopPlayback();
  byId("hosted-sources").hidden = true;
  view = button.dataset.view;
  document.querySelectorAll("[data-view]").forEach(tab => tab.setAttribute("aria-pressed",String(tab === button)));
  const reader = ["today","saved","explore"].includes(view);
  byId("editor").hidden = view !== "editor";
  byId("reader").hidden = !reader;
  byId("feature").hidden = reader || view === "editor";
  byId("feature").replaceChildren();
  byId("search-label").hidden = view !== "explore";
  byId("heading").textContent = {saved:"Saved",explore:"Explore",today:"Today"}[view] || "Today";
  byId("description").textContent = view === "saved" ? "Ideas you want to come back to." :
    view === "explore" ? "Find a topic in English or Arabic." :
    "Practical ideas for raising children, grounded in Muslim tradition and open to every family.";
  if (view === "editor") showEditor();
  else if (reader) renderReader();
  else renderFeature(view);
}));
byId("search").addEventListener("input",renderReader);
byId("media-format").addEventListener("change",renderReader);
byId("draft").addEventListener("submit",async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const values = Object.fromEntries(Array.from(new FormData(form),([key,value]) => [key,value.trim()]));
  const url = sourceUrl(values.url);
  const notice = byId("notice");
  if (!url) {
    notice.textContent = "Enter a valid HTTPS link.";
    return;
  }
  const previous = state.items.find(item => item.id === editing);
  const original = previous?.url || previous?.audioUrl || previous?.videoUrl;
  const unchanged = original === url.href && (previous?.playback === "voice" ? "audio" : "video") === values.format;
  const youtube = youtubeId(url);
  const directVideo = /\.(mp4|webm|ogv|mov)$/i.test(url.pathname);
  const knownVideoHost = /(^|\.)(youtube\.com|youtu\.be|facebook\.com|linkedin\.com|instagram\.com)$/.test(url.hostname);
  if (!unchanged && values.format === "audio" && knownVideoHost) {
    notice.textContent = "For Audio, paste a direct link to an audio file you have permission to share.";
    return;
  }
  const audioVersion = sourceUrl(values.audioVersion);
  if (values.format === "video" && values.audioVersion && (!audioVersion || /(^|\.)(youtube\.com|youtu\.be|facebook\.com|fb\.watch|linkedin\.com|instagram\.com)$/.test(audioVersion.hostname))) {
    notice.textContent = "For Listen, enter a direct audio file URL you have permission to share.";
    return;
  }
  const creator = url.hostname.replace(/^www\./,"");
  const kind = values.format === "audio" ? "voice" : youtube ? "youtube" : directVideo ? "video" : "link";
  const media = unchanged ? {} : {sourceDescription:"",url:url.href,creator,title:(values.format === "audio" ? "Audio from " : "Video from ") + creator.slice(0,100),
    playback:kind,audioUrl:kind === "voice" ? url.href : "",videoUrl:kind === "video" ? url.href : ""};
  const item = {id:crypto.randomUUID(),status:"draft",age:"all",topic:"Parenting",
    ...previous,...media,...(values.format === "video" ? {audioUrl:audioVersion?.href ?? ""} : {}),body:values.body,language:previous?.language ?? (/[\u0600-\u06ff]/.test(values.body) ? "ar" : "en")};
  if (connected && kind === "youtube" && (!unchanged || !item.sourceDescription)) {
    try {
      const details = await api("editor/video-details?id=" + encodeURIComponent(youtube));
      if (details.title) item.title = details.title;
      if (details.creator) item.creator = details.creator;
      if (details.sourceDescription) item.sourceDescription = details.sourceDescription;
    } catch { /* A source lookup should never prevent saving. */ }
  }
  const items = previous ? state.items.map(entry => entry.id === item.id ? item : entry) : [item,...state.items];
  if (!await storeCard(item,items)) return;
  editing = null;
  form.reset();
  form.querySelector('button[type="submit"]').textContent = "Save draft";
  notice.textContent = previous?.status === "published" ? "Published card updated." : "Draft saved.";
  renderQueue();
});
renderReader();

const lessons = [
  ["Set one clear expectation","Choose one moment you want to make easier, such as getting shoes on. Describe what happens next in one sentence."],
  ["Offer a choice you can honor","Give two options that both work for you. Try asking whether your child wants to carry their shoes to the door or put them on now."],
  ["Practice at a calm time","Walk through the routine once when you have time. Let your child take the lead on a step they already know."],
  ["Make room for repair","If the moment gets tense, come back to it when you are both ready. Say what you want to do differently next time."],
  ["Keep what worked","Pick one change that helped. Try it again this week and see whether it still fits your family."],
];

function featureHeader(root, title, description) {
  const hero = element("div","",root);
  hero.className = "hero";
  element("h1",title,hero);
  element("p",description,hero);
}
async function renderCourse(root) {
  featureHeader(root,"Courses","Sample course · Calmer daily transitions");
  const status = element("p","",root);
  status.setAttribute("role","status");
  const course = element("div","",root);
  let progress;
  try {
    progress = connected ? await api("course") : {
      unlocked:localStorage.getItem("parenting.course.preview") === "unlocked",
      completed:JSON.parse(localStorage.getItem("parenting.course.progress") || "[]"),
    };
  } catch (error) { status.textContent = error.message; return; }

  async function change(actionName, lesson) {
    if (connected) return api("course","POST",{action:actionName,lesson});
    if (actionName === "complete") {
      localStorage.setItem("parenting.course.progress",JSON.stringify([...new Set([...progress.completed,lesson])]));
    } else {
      localStorage.setItem("parenting.course.preview",actionName === "simulate-purchase" ? "unlocked" : "locked");
    }
  }
  async function update(actionName, lesson) {
    try {
      await change(actionName,lesson);
      if (view !== "courses") return;
      stopPlayback();
      root.replaceChildren();
      await renderCourse(root);
    } catch (error) { status.textContent = error.message; }
  }
  action(course,progress.unlocked ? "Simulate refund" : "Simulate free test purchase",() =>
    update(progress.unlocked ? "simulate-refund" : "simulate-purchase"));
  const list = element("div","",course);
  list.className = "queue";
  lessons.forEach(([title,body],index) => {
    const row = element("article","",list);
    element("h3",title,row);
    if (index === 0 || progress.unlocked) {
      addMedia(row,{title,body,demoNarration:true},false);
      element("p",body,row);
      const complete = action(row,progress.completed.includes(index) ? "Completed" : "Mark complete",() => update("complete",index));
      complete.disabled = progress.completed.includes(index);
    } else element("small","Available after a test purchase.",row);
  });
}
const listings = [
  {title:"Arabic story circle",age:"5–7",language:"Arabic",format:"Online"},
  {title:"Drawing from nature",age:"8–10",language:"English",format:"Bay Area"},
  {title:"Family rhythm workshop",age:"Parents",language:"English",format:"Online"},
];
async function renderMarket(root) {
  featureHeader(root,"Marketplace","Find online and Bay Area activities.");
  let directory = listings;
  if (connected) {
    try {
      const {items} = await api("listings");
      directory = [...items,...listings];
    } catch { element("p","The shared directory is unavailable. Showing examples.",root); }
  }
  const form = element("div","",root);
  form.className = "filters";
  const filters = [["Format","format",["Online","Bay Area"]],["Language","language",["English","Arabic"]],
    ["Age","age",["5–7","8–10","Parents"]]];
  const selections = filters.map(([label,key,choices]) => {
    const wrapper = element("label",label,form);
    const select = element("select","",wrapper);
    for (const option of ["All",...choices]) element("option",option,select);
    return [key,select];
  });
  const cards = element("div","",root);
  cards.className = "cards";
  function update() {
    cards.replaceChildren();
    const items = directory.filter(item => selections.every(([key,select]) => select.value === "All" || item[key] === select.value));
    if (!items.length) element("p","No sample listings match.",cards);
    for (const item of items) {
      const row = element("article","",cards);
      element("h3",item.title,row);
      element("p",[item.age,item.language,item.format].join(" · "),row);
      if (item.provider) {
        element("small",item.provider + " · Listing checked by editor",row);
        const link = element("a","Visit provider",element("p","",row));
        link.href = item.url;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
      } else element("small","Example listing",row);
    }
  }
  selections.forEach(([,select]) => select.addEventListener("change",update));
  update();
}
const discussionTopics = ["General parenting","Daily rhythms","Learning at home","Family relationships"];
function discussionField(form,label,key,{multiline=false,maxLength,required=false}={}) {
  const control = element(multiline ? "textarea" : "input","",element("label",label,form));
  control.name = key;
  control.required = required;
  control.dir = "auto";
  if (maxLength) control.maxLength = maxLength;
  if (multiline) control.rows = 4;
  return control;
}
function discussionPost(root,post,heading) {
  const card = element("article","",root);
  if (heading) element("h2",post.title,card).dir = "auto";
  element("small",[post.displayName,post.topic,new Date(post.createdAt).toLocaleDateString()].filter(Boolean).join(" · "),card).dir = "auto";
  const text = element("p",post.body,card);
  text.dir = "auto";
  text.style.whiteSpace = "pre-wrap";
  return card;
}
async function openQuestion(root,id) {
  root.replaceChildren();
  action(root,"Back to questions",()=>renderCommunity(root));
  const status = element("p","Loading question…",root);
  status.setAttribute("role","status");
  try {
    const {question,answers} = await api("questions/"+id);
    status.textContent = "";
    discussionPost(root,question,true);
    element("h2","Answers",root);
    const replies = element("div","",root);
    replies.className = "queue";
    if (!answers.length) element("p","Be the first to answer.",replies);
    for (const answer of answers) discussionPost(replies,answer,false);
    const form = element("form","",root);
    discussionField(form,"Display name (optional)","displayName",{maxLength:40});
    discussionField(form,"Your answer","body",{multiline:true,maxLength:3000,required:true});
    const submit = element("button","Post answer",form);
    submit.type = "submit";
    form.addEventListener("submit",async event => {
      event.preventDefault();
      submit.disabled = true;
      try {
        await api("questions/"+id,"POST",Object.fromEntries(new FormData(form)));
        await openQuestion(root,id);
      } catch (error) { status.textContent = error.message; submit.disabled = false; }
    });
  } catch (error) { status.textContent = error.message; }
}
async function renderCommunity(root) {
  root.replaceChildren();
  featureHeader(root,"Community","Ask a parenting question and hear how other parents approach it.");
  const status = element("p","",root);
  status.setAttribute("role","status");
  const composer = element("details","",root);
  element("summary","Ask a question",composer);
  const form = element("form","",composer);
  discussionField(form,"Question title","title",{maxLength:120,required:true});
  discussionField(form,"Details","body",{multiline:true,maxLength:3000,required:true});
  discussionField(form,"Display name (optional)","displayName",{maxLength:40});
  const topic = element("select","",element("label","Topic",form));
  topic.name = "topic";
  for (const name of discussionTopics) element("option",name,topic);
  const submit = element("button","Post question",form);
  submit.type = "submit";
  form.addEventListener("submit",async event=>{
    event.preventDefault();
    submit.disabled = true;
    try {
      const {question} = await api("questions","POST",Object.fromEntries(new FormData(form)));
      await openQuestion(root,question.id);
    } catch (error) { status.textContent = error.message; submit.disabled = false; }
  });
  element("h2","Recent questions",root);
  const list = element("div","",root);
  list.className = "queue";
  try {
    const {items} = await api("questions");
    if (!items.length) element("p","No questions yet.",list);
    for (const item of items) {
      const card = discussionPost(list,{...item,body:item.body.length > 220 ? item.body.slice(0,220)+"…" : item.body},true);
      action(card,"Open question",()=>openQuestion(root,item.id));
    }
  } catch (error) { status.textContent = error.message; }
}
function renderFeature(nextView) {
  const root = element("div","",byId("feature"));
  if (nextView === "courses") renderCourse(root);
  if (nextView === "marketplace") renderMarket(root);
  if (nextView === "community") renderCommunity(root);
}

if (connected) {
  api("session").then(async result => {
    editorSignedIn = result.editor;
    await syncPosts();
    if (["today","saved","explore"].includes(view)) renderReader();
    if (view === "editor") await showEditor();
  }).catch(() => {
    if (view === "today") byId("end").textContent = "The shared feed is unavailable. Sample items are shown above.";
  });
}

async function renderListingEditor() {
  const root = byId("listing-editor");
  root.hidden = false;
  root.replaceChildren();
  element("h2","Marketplace listings",root);
  const form = element("form","",root);
  const fields = [
    ["title","Listing title"],["provider","Provider name"],["url","Provider HTTPS link"],
    ["age","Age",["5–7","8–10","Parents"]],["language","Language",["English","Arabic"]],
    ["format","Format",["Online","Bay Area"]],["status","Status",["draft","published"]],
  ];
  for (const [key,label,choices] of fields) {
    const wrapper = element("label",label,form);
    const control = element(choices ? "select" : "input","",wrapper);
    control.name = key;
    control.required = true;
    if (key === "url") control.type = "url";
    if (choices) choices.forEach(choice => element("option",choice,control));
  }
  const checked = element("input","",element("label","Listing details checked",form));
  checked.type = "checkbox";
  element("button","Save listing",form).type = "submit";
  const feedback = element("p","",root);
  feedback.setAttribute("role","status");
  let id;
  form.addEventListener("submit",async event => {
    event.preventDefault();
    try {
      const fields = Object.fromEntries(new FormData(form));
      await api("editor/listings","POST",{...fields,id:id ?? crypto.randomUUID(),checked:checked.checked});
      await renderListingEditor();
    } catch (error) { feedback.textContent = error.message; }
  });
  const queue = element("div","",root);
  queue.className = "queue";
  try {
    const {items} = await api("editor/listings");
    for (const item of items) {
      const row = element("article","",queue);
      element("h3",item.title,row);
      element("small",item.provider + " · " + item.status,row);
      action(row,"Edit listing",() => {
        id = item.id;
        for (const [key] of fields) form.elements[key].value = item[key];
        checked.checked = item.checked;
        form.elements.title.focus();
      });
    }
  } catch (error) { feedback.textContent = error.message; }
}

async function renderReports() {
  const queue = byId("flagged");
  queue.replaceChildren();
  try {
    const {items} = await api("editor/reports");
    if (!items.length) element("p","No reports.",queue);
    for (const item of items) {
      const row = element("article","",queue);
      element("p",item.reason,row);
      element("small",item.status === "resolved" ? "Resolved · " + item.outcome : "Pending",row);
      if (item.status !== "pending") continue;
      for (const [outcome,label] of [["dismiss","Dismiss report"],["remove","Remove reported post"]]) {
        action(row,label,async () => {
          try {
            await api("editor/reports","POST",{id:item.id,outcome});
            await showEditor();
          } catch (error) { byId("notice").textContent = error.message; }
        });
      }
    }
  } catch (error) { queue.textContent = error.message; }
}

async function renderSources() {
  const list = byId("source-list");
  const notice = byId("source-status");
  try {
    const {items} = await api("editor/sources");
    list.replaceChildren();
    for (const source of items) {
      const row = element("p","",list);
      const link = element("a", source.url, row);
      link.href = source.url;
      element("span", source.error ? " · " + source.error :
        source.lastChecked ? " · Last checked " + new Date(source.lastChecked).toLocaleTimeString() : " · Waiting for first check", row);
      action(row,"Unfollow",async () => {
        try {
          await api("editor/sources/remove","POST",{id:source.id});
          notice.textContent = "Unfollowed. Previously imported posts are still in Today.";
          await renderSources();
        } catch (error) { notice.textContent = error.message; }
      });
    }
  } catch (error) { notice.textContent = error.message; }
}
byId("follow-form").addEventListener("submit",async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const notice = byId("source-status");
  try {
    await api("editor/sources","POST",{url:form.elements.url.value.trim()});
    form.reset();
    notice.textContent = "Channel followed. Recent uploads will appear after the next check.";
    await renderSources();
  } catch (error) { notice.textContent = error.message; }
});
if (connected) setInterval(async () => {
  try {
    const {items} = await api("feed");
    if (JSON.stringify(items) !== JSON.stringify(serverPosts) && !stopActive) {
      serverPosts = items;
      if (["today","saved","explore"].includes(view)) renderReader();
    }
    if (view === "editor" && editorSignedIn) {
      const {items} = await api("editor/posts");
      if (JSON.stringify(items) !== JSON.stringify(state.items)) {
        state.items = items;
        renderQueue();
      }
      await renderSources();
    }
  } catch { /* The next refresh retries. */ }
}, 15_000);

async function updateHostedFeed() {
  try {
    hostedPosts = (await api("hosted-feed")).items;
    if (["today","saved","explore"].includes(view) && !stopActive) renderReader();
  } catch { /* Keep the server-rendered feed when refresh is unavailable. */ }
}
async function showChannels() {
  const {items} = await api("channels");
  const list = byId("channel-list");
  list.replaceChildren();
  if (!items.length) element("p","No sources followed yet.",list);
  for (const item of items) {
    const row = element("article","",list);
    const link = element("a",item.name || item.url,row);
    link.href = item.url;
    const checked = item.checkedAt ? new Date(item.checkedAt).toLocaleString() : "";
    element("p",item.error || (checked ? "Last checked " + checked : "Waiting for first check"),row);
    action(row,"Unfollow",async () => {
      await channelAction("channels/remove",{id:item.id},"Source unfollowed.");
    });
  }
}
async function channelAction(path,body,message) {
  const status = byId("channel-status");
  status.textContent = "Working…";
  try {
    await api(path,"POST",body);
    await showChannels();
    await updateHostedFeed();
    status.textContent = message;
  } catch (error) { status.textContent = error.message; }
}
byId("open-sources").addEventListener("click",() => {
  stopPlayback();
  view = "sources";
  document.querySelectorAll("[data-view]").forEach(tab => tab.setAttribute("aria-pressed","false"));
  for (const id of ["reader","editor","feature"]) byId(id).hidden = true;
  byId("hosted-sources").hidden = false;
  showChannels().catch(error => { byId("channel-status").textContent = error.message; });
});
byId("channel-form").addEventListener("submit",async event => {
  event.preventDefault();
  const form = event.currentTarget;
  await channelAction("channels",{url:form.elements.url.value},"Source saved. Check its status below.");
});
byId("refresh-channels").addEventListener("click",() => channelAction("refresh",{},"Source check finished."));
updateHostedFeed();
setInterval(updateHostedFeed,60_000);
