/* ===========================================================
 * Steam 游戏速查面板 —— 内容脚本
 * 在 Steam 商店游戏页注入侧边面板，展示 7 项信息
 * =========================================================== */

(function () {
  "use strict";

  const PANEL_ID = "sip-panel";

  /* ---------- 从 URL 解析 appid ---------- */
  function getAppId() {
    const m = location.pathname.match(/\/(?:app|sub|bundle)\/(\d+)/);
    return m ? m[1] : null;
  }

  function getGameName() {
    const el =
      document.querySelector("#appHubAppName") ||
      document.querySelector(".apphub_AppName") ||
      document.querySelector("div.apphub_AppName");
    if (el && el.textContent.trim()) return el.textContent.trim();
    const og = document.querySelector('meta[property="og:title"]');
    if (og && og.content) return og.content.replace(/\s+on Steam$/, "").trim();
    return document.title.replace(/\s*[-—|]\s*Steam.*$/, "").trim();
  }

  const appid = getAppId();
  if (!appid) return;
  if (document.getElementById(PANEL_ID)) return;

  const gameName = getGameName();

  /* ---------- 工具 ---------- */
  const esc = (v) =>
    String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  function ask(type, payload) {
    return new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage(Object.assign({ type }, payload || {}), (r) => {
          resolve(r || { error: "无响应（请刷新页面重试）" });
        });
      } catch (e) {
        resolve({ error: String((e && e.message) || e) });
      }
    });
  }

  /* ---------- 面板骨架 ---------- */
  const ITEMS = [
    { key: "price", label: "史低价格", hint: "ITAD 国区史低 + Steam 当前价" },
    { key: "owned", label: "家庭库是否已有", hint: "Steam 库存 / 家庭共享判定" },
    { key: "dlc", label: "DLC 是否单独下载", hint: "DLC 清单与下载方式推断" },
    { key: "xgp", label: "是否在 XGP 会员库", hint: "Xbox Game Pass 目录比对" },
    { key: "drm", label: "是否有 D 加密", hint: "Denuvo / DRM 检测" },
    { key: "epic", label: "是否在 Epic 免费过", hint: "Epic 历史免费记录（ITAD 数据源）" },
    { key: "deck", label: "Steam Deck 帧数", hint: "Steam Deck 上玩家实测平均帧率" },
  ];

  const panel = document.createElement("div");
  panel.id = PANEL_ID;
  panel.innerHTML = `
    <div id="sip-head">
      <span class="sip-title">游戏速查面板</span>
      <span class="sip-toggle">▼</span>
    </div>
    <div id="sip-body">
      ${ITEMS.map(
        (it, i) => `
        <div class="sip-item" data-key="${it.key}">
          <div class="sip-row">
            <span class="sip-idx">${i + 1}</span>
            <span class="sip-main">
              <span class="sip-label">${esc(it.label)}</span>
              <span class="sip-sub" data-sub>${esc(it.hint)}</span>
            </span>
            <span class="sip-badge b-load" data-badge>检测中</span>
          </div>
          <div class="sip-detail" data-detail></div>
        </div>`
      ).join("")}
      <div id="sip-foot">
        <span>数据源：ITAD / Steam / PCGamingWiki / SteamDB / GamePass / Epic / Steam Deck 兼容性报告</span>
        <a href="#" id="sip-refresh" title="清除缓存并重新检测">重新检测</a>
        <a href="#" id="sip-set-toggle" title="面板内设置">⚙ 设置</a>
      </div>
      <div id="sip-set" class="sip-hide">
        <div class="sip-set-row">
          <span class="sip-set-label">ITAD API key</span>
          <input id="sip-itad" type="text" placeholder="填入你的 ITAD API key（免费申请见下方链接）" />
          <button id="sip-itad-save" class="sip-set-btn">保存</button>
        </div>
        <div class="sip-set-row">
          <a href="https://isthereanydeal.com/apps/my/" target="_blank" rel="noreferrer" title="登录 IsThereAnyDeal 后在 My Apps 里免费创建/查看 API key">↗ 免费申请 / 查看 ITAD API key（isthereanydeal.com/apps/my）</a>
        </div>
        <div class="sip-set-row">
          <button id="sip-clear" class="sip-set-btn">清除全部缓存</button>
          <button id="sip-open-options" class="sip-set-btn sip-set-btn2">完整设置页（仅浏览器）</button>
        </div>
        <div class="sip-set-row">
          <a id="sip-open-ext" class="sip-set-btn sip-set-btn-wide" href="chrome://extensions" target="_blank" rel="noreferrer" title="浏览器：点击直接打开；Steam 客户端：请在此按钮上右键 → 在新选项卡中打开链接">管理扩展 (chrome://extensions)</a>
        </div>
        <div class="sip-set-hint">Steam 客户端里请在此按钮上【右键 → 在新选项卡中打开链接】；或点它复制地址后在地址栏粘贴访问。</div>
        <div class="sip-set-sep">Epic 免费检测（显示「是否在 Epic 免费过」）</div>
        <div class="sip-set-stat">数据源：ITAD 赠送记录，覆盖 Epic 自 2018 年起每周喜加一历史，免登录。需在上方填入自己的 ITAD API key 后生效（免费申请链接见上）。</div>
        <div class="sip-set-stat" id="sip-set-stat">设置仅保存在本机，不会上传。</div>
      </div>
    </div>`;

  /* ---------- 插入页面 ---------- */
  function mount() {
    const host =
      document.querySelector("div.rightcol") ||
      document.querySelector("#game_meta_data") ||
      document.querySelector(".game_meta_data");
    if (host) {
      host.insertBefore(panel, host.firstChild);
      return;
    }
    // 兜底：固定到视口右侧
    Object.assign(panel.style, {
      position: "fixed",
      top: "80px",
      right: "16px",
      width: "320px",
      zIndex: "99999",
    });
    document.body.appendChild(panel);
  }

  mount();

  panel.querySelector("#sip-head").addEventListener("click", () => {
    panel.classList.toggle("sip-collapsed");
  });

  panel.querySelectorAll(".sip-row").forEach((row) => {
    row.addEventListener("click", () => row.parentElement.classList.toggle("sip-open"));
  });

  panel.querySelector("#sip-refresh").addEventListener("click", async (e) => {
    e.preventDefault();
    await ask("clearCache");
    runAll();
  });

  // 「打开 Steam 了解更多」链接（detail 里动态生成）→ 事件委托，捕获阶段阻止行折叠
  panel.addEventListener("click", async (e) => {
    const a = e.target && e.target.closest && e.target.closest("#sip-deck-open");
    if (!a) return;
    e.preventDefault();
    e.stopPropagation();
    const got = await autoReadLearnMore();
    // 【v1.1.7】无帧率时返回的是 { noFps:true }，不能当 FPS 回填成 "undefined FPS"
    if (got && got.fps != null) applyDeckFps(got.fps, got.updated);
  }, true);

  /* ---------- 面板内嵌设置 ----------
   * Steam 客户端（Millennium + Extendium / CEF）里没有浏览器标签页，
   * 点击「扩展程序选项」会让宿主崩溃。因此把常用设置搬进面板，
   * 该环境下用户无需打开选项页。 */
  const setBox = panel.querySelector("#sip-set");
  const setStat = panel.querySelector("#sip-set-stat");
  const itadInput = panel.querySelector("#sip-itad");

  async function loadSettingsIntoPanel() {
    try {
      const r = await ask("getSettings");
      const k = (r && r.settings && r.settings.itadKey) || "";
      itadInput.value = k;
      setStat.textContent = k
        ? "ITAD 已配置，国区史低走 ITAD，Epic 免费检测可用。"
        : "未配置 ITAD key：国区史低用本地观测，Epic 免费检测不可用。点上方链接免费申请。";
    } catch (e) {
      setStat.textContent = "读取设置失败：" + String((e && e.message) || e);
    }
  }

  panel.querySelector("#sip-set-toggle").addEventListener("click", (e) => {
    e.preventDefault();
    const hidden = setBox.classList.toggle("sip-hide");
    if (!hidden) {
      loadSettingsIntoPanel();
    }
  });

  panel.querySelector("#sip-itad-save").addEventListener("click", async (e) => {
    e.preventDefault();
    const v = String(itadInput.value || "").trim();
    setStat.textContent = "保存中…";
    try {
      await ask("setSettings", { settings: { itadKey: v } });
      setStat.textContent = v ? "已保存，点「重新检测」生效。" : "已清空 ITAD key，国区精确史低与 Epic 免费检测停用。";
    } catch (err) {
      setStat.textContent = "保存失败：" + String((err && err.message) || err);
    }
  });

  panel.querySelector("#sip-clear").addEventListener("click", async (e) => {
    e.preventDefault();
    const r = await ask("clearCache");
    setStat.textContent = "已清除 " + ((r && r.cleared) || 0) + " 条缓存，正在重新检测…";
    runAll();
  });

  // 完整设置页只对浏览器环境安全（Steam 客户端里点它可能崩），失败时给出内嵌设置的指引
  panel.querySelector("#sip-open-options").addEventListener("click", (e) => {
    e.preventDefault();
    const tip = "当前环境无法打开设置页，请直接用上方内嵌设置。";
    try {
      if (chrome.runtime && typeof chrome.runtime.openOptionsPage === "function") {
        chrome.runtime.openOptionsPage();
        setStat.textContent = "已尝试打开设置页…";
        setTimeout(() => {
          if (setStat.textContent === "已尝试打开设置页…") setStat.textContent = tip;
        }, 1500);
      } else {
        setStat.textContent = tip;
      }
    } catch (err) {
      setStat.textContent = tip;
    }
  });

  // 打开扩展管理页（chrome://extensions）
  //  · 浏览器：走扩展 API（chrome.tabs）新标签打开，最可靠
  //  · Steam 客户端（CEF）：无 chrome.tabs、渲染器也禁止导航到 chrome://，
  //    唯一放行通道是宿主的「右键 → 在新选项卡中打开链接」——本元素就是为此而生的真实 <a href>。
  //    点击时额外兜底：window.open 试一次 + 复制地址供地址栏粘贴（Steam 客户端地址栏已验证可访问）。
  panel.querySelector("#sip-open-ext").addEventListener("click", async (e) => {
    e.preventDefault(); // 交给我们自己控制；右键菜单项不受影响
    setStat.textContent = "正在尝试打开扩展管理页…";

    // ① 浏览器环境：扩展 API
    let apiErr = "";
    try {
      const r = await ask("openExtensions");
      if (r && r.ok) {
        setStat.textContent = "已在浏览器新标签打开 chrome://extensions。";
        return;
      }
      apiErr = (r && r.error) || "未知原因";
    } catch (err) {
      apiErr = String((err && err.message) || err);
    }

    // ② CEF 兜底：window.open 试一次（部分宿主会放行，等同“新选项卡打开链接”）
    let opened = false;
    try {
      opened = !!window.open("chrome://extensions", "_blank");
    } catch (_) {}

    // ③ 兜底：复制地址，供地址栏粘贴
    let copied = false;
    try {
      await navigator.clipboard.writeText("chrome://extensions");
      copied = true;
    } catch (_) {}

    setStat.textContent =
      (opened ? "已尝试在新选项卡打开；若未出现，请" : "当前环境无法由扩展直接打开，请") +
      "在本按钮上【右键 → 在新选项卡中打开链接】" +
      (copied
        ? "，或在地址栏（Ctrl+L）粘贴已复制的 chrome://extensions 访问。"
        : "，或在地址栏手动输入 chrome://extensions 访问。");
  });

  /* ---------- Epic 免费检测：免登录，无面板设置（逻辑在 background.js getEpicFree） ---------- */
  /* ---------- 渲染 ---------- */
  function render(key, badge, cls, sub, detailHtml) {
    const item = panel.querySelector(`.sip-item[data-key="${key}"]`);
    if (!item) return;
    item.querySelector("[data-badge]").textContent = badge;
    item.querySelector("[data-badge]").className = "sip-badge " + cls;
    item.querySelector("[data-sub]").innerHTML = sub;
    item.querySelector("[data-detail]").innerHTML = detailHtml || "";
  }

  /* ---------- 1. 史低价格 ---------- */
  async function loadPrice() {
    const r = await ask("price", { appid });
    if (r.error && !r.itad) {
      render("price", "失败", "b-warn", esc(r.error), "");
      return;
    }
    const itad = r.itad || null; // ITAD：Steam 商店国区史低
    const obs = r.observed || null; // 本地观测最低
    const cn = r.current && r.current.cn;
    const us = r.current && r.current.us;

    let sub = "";
    if (cn && cn.final) sub = `国区现价 <b>${esc(cn.final)}</b>${cn.discount ? "（-" + cn.discount + "%）" : ""}`;
    else if (cn && cn.free) sub = "Steam 国区：免费游戏";
    else if (us && us.final) sub = `美区现价 <b>${esc(us.final)}</b>`;
    else sub = "Steam 当前价不可得";

    // 国区史低：ITAD 优先，其次本地观测
    let cnLow = null;
    let cnLowSrc = "";
    if (itad && itad.cny != null) {
      cnLow = { cny: itad.cny, date: itad.date };
      // ITAD 的 storeLow=Steam 商店在国区的史低；historyLow.all=收录商店的全站史低（兜底）
      cnLowSrc = itad.scope === "all" ? "ITAD·全商店" : "ITAD·Steam";
    } else if (obs && obs.min != null) {
      cnLow = { cny: obs.min, date: obs.first };
      cnLowSrc = "本地观测";
    }

    let badge = "无史低",
      cls = "b-warn";
    if (cnLow) {
      badge = "国区史低 ¥" + Number(cnLow.cny).toFixed(2);
      cls = "b-info";
      sub += `　|　${cnLowSrc}${cnLow.date ? "（" + esc(cnLow.date) + "）" : ""}`;
    }

    const detail = `
      <div class="sip-kv"><span>国区史低</span><span>${
        cnLow
          ? `<b>¥${Number(cnLow.cny).toFixed(2)}</b>　来源：${cnLowSrc}${cnLow.date ? "　" + esc(cnLow.date) : ""}`
          : r.itadNote
          ? "未接入 ITAD（见下方说明）"
          : "—"
      }</span></div>
      ${
        itad && (itad.cur != null || itad.allCny != null || itad.discount != null)
          ? `<div class="sip-kv"><span>ITAD 国区</span><span>${[
              itad.cur != null ? `当前 ¥${Number(itad.cur).toFixed(2)}` : "",
              itad.discount ? `-${itad.discount}%` : "",
              itad.scope === "steam" && itad.allCny != null
                ? `全商店史低 ¥${Number(itad.allCny).toFixed(2)}`
                : "",
              itad.currency && itad.currency !== "CNY" ? `⚠ 币种为 ${esc(itad.currency)}` : "",
            ]
              .filter(Boolean)
              .join("　")}</span></div>`
          : ""
      }
      <div class="sip-kv"><span>本地观测</span><span>${
        obs ? `¥${Number(obs.min).toFixed(2)}（自 ${esc(obs.first)} 起，当前 ¥${Number(obs.cur).toFixed(2)}）` : "暂无"
      }</span></div>
      <div class="sip-kv"><span>国区现价</span><span>${
        cn && cn.final ? esc(cn.final) + (cn.initial && cn.discount ? `（原价 ${esc(cn.initial)}）` : "") : cn && cn.free ? "免费" : "—"
      }</span></div>
      <div class="sip-kv"><span>美区现价</span><span>${us && us.final ? esc(us.final) : "—"}</span></div>
      ${
        cn && cn.finalRaw && cnLow
          ? `<div class="sip-kv"><span>与史低差</span><span>${
              cn.finalRaw > cnLow.cny
                ? `国区现价高于史低 <b>¥${(cn.finalRaw - cnLow.cny).toFixed(2)}</b>`
                : "国区现价已接近/低于史低"
            }</span></div>`
          : ""
      }
      ${
        r.itadNote
          ? `<div style="margin-top:6px;color:#8ba6bd">${esc(
              r.itadNote
            )}：填入免费的 ITAD key 即可得到 Steam 商店国区精确史低，<a href="https://isthereanydeal.com/apps/my/" target="_blank" rel="noreferrer">点此申请 / 查看 key →</a></div>`
          : ""
      }
      <div style="margin-top:6px"><a href="https://steamdb.info/app/${appid}/" target="_blank" rel="noreferrer">在 SteamDB 查看完整价格曲线 →</a></div>
      ${r.errors && r.errors.length ? `<div class="sip-err">${r.errors.map(esc).join("<br>")}</div>` : ""}`;

    render("price", badge, cls, sub, detail);
  }

  /* ---------- 2. 家庭库是否已有 ---------- */
  function collectHints() {
    let t = "";
    const sel = [
      "#game_area_purchase",
      ".game_area_already_owned",
      ".already_in_library",
      ".game_area_purchase_game",
      "#purchaseGameWrapper",
    ];
    sel.forEach((s) => {
      const el = document.querySelector(s);
      if (el && el.innerText) t += "\n" + el.innerText;
    });
    return t.slice(0, 4000);
  }

  async function loadOwned() {
    const hints = collectHints();
    const r = await ask("owned", { appid, hints });

    let badge = "未拥有",
      cls = "b-warn",
      sub = "库中未检出该游戏";

    if (r.error && !r.logged) {
      badge = "失败";
      cls = "b-warn";
      sub = esc(r.error);
    } else if (!r.logged) {
      badge = "未登录";
      cls = "b-load";
      sub = "未读取到登录态，也未导入本地客户端数据";
    } else if (r.borrowed) {
      badge = "家庭库共享";
      cls = "b-info";
      sub = r.source === "local" ? "本地客户端数据判定为家庭共享借入" : "检出为家庭共享/借用入库，非本人直接购买";
    } else if (r.owned) {
      badge = "已拥有";
      cls = "b-ok";
      sub = r.source === "local" ? "本地客户端库中已包含该游戏" : "本账号库中已包含该游戏";
    }

    if (r.wishlist) sub += "　|　已在愿望单";

    const srcText =
      r.source === "local"
        ? `本地客户端数据（导入于 ${esc(String(r.localAt || "").slice(0, 10))}）`
        : r.source === "web"
        ? "网页登录态"
        : "—";

    const detail = `
      <div class="sip-kv"><span>数据来源</span><span>${srcText}</span></div>
      <div class="sip-kv"><span>本人拥有</span><span>${r.owned ? "<b>是</b>" : "否"}</span></div>
      <div class="sip-kv"><span>家庭共享</span><span>${r.borrowed ? "<b>是</b>" : "未检出"}</span></div>
      ${
        r.source === "local"
          ? `<div class="sip-kv"><span>本地库</span><span>本人 ${r.total || 0} 款 / 共享 ${r.localBorrowed || 0} 款${
              r.steamId ? "（ID " + esc(r.steamId) + "）" : ""
            }</span></div>`
          : ""
      }
      <div class="sip-kv"><span>愿望单</span><span>${r.wishlist ? "是" : "否"}</span></div>
      <div style="margin-top:6px">
        <a href="https://store.steampowered.com/account/licenses/" target="_blank" rel="noreferrer">我的授权与家庭库 →</a>
      </div>
      <div style="margin-top:4px;color:#6d8296">说明：在扩展选项页导入 Steam 客户端的 localconfig.vdf / packageinfo.vdf 后，可离线判定「本人拥有」与「家庭共享借入」（后者依据 package 的 owner 字段）。</div>`;

    render("owned", badge, cls, sub, detail);
  }

  /* ---------- 3. DLC 是否单独下载 ---------- */
  async function loadDlc() {
    const r = await ask("dlc", { appid });
    if (r.error && !r.count) {
      render("dlc", "失败", "b-warn", esc(r.error), "");
      return;
    }
    if (!r.count) {
      render("dlc", "无 DLC", "b-ok", "该游戏没有 DLC", "Steam 官方接口未返回任何 DLC 条目。");
      return;
    }
    // 三分类：新游戏内容 / 无内容解锁类 / 原画音频类
    const cat = (d) => d.category || (d.standAlone ? "media" : "content");
    const GROUPS = [
      { key: "content", label: "新游戏内容 DLC", note: "需增量下载", cls: "pack" },
      { key: "unlock", label: "无内容解锁类 DLC", note: "无文件，无需下载", cls: "unlock" },
      { key: "media", label: "原画音频类 DLC", note: "独立媒体文件", cls: "alone" },
    ];
    const nOf = (k) => r.list.filter((d) => cat(d) === k).length;

    const blocks = GROUPS.map((g) => {
      const arr = r.list.filter((d) => cat(d) === g.key);
      if (!arr.length) return "";
      return (
        `<div class="sip-dlc-gtitle"><span class="v ${g.cls}">${arr.length}</span>${esc(g.label)}<em>${esc(g.note)}</em></div>` +
        arr.map((d) => `<div class="sip-dlc-row"><span class="t">${esc(d.name)}</span></div>`).join("")
      );
    }).join("");

    const nC = nOf("content"),
      nU = nOf("unlock"),
      nM = nOf("media");
    const detail = `
      <div>共 <b>${r.count}</b> 个 DLC（已解析 ${r.list.length} 个）：新内容 <b>${nC}</b> · 解锁类 <b>${nU}</b> · 原画音频 <b>${nM}</b></div>
      <div class="sip-dlc">${blocks}</div>
      <div style="margin-top:6px">判定依据：Steam 未公开 depot 归属接口，此处按 DLC 类型与名称推断
        （<b>无内容解锁类</b>为命名启发式，可能有个别误判）；精确判定请查看
        <a href="https://steamdb.info/app/${appid}/dlc/" target="_blank" rel="noreferrer">SteamDB DLC 页</a>
        （若 DLC 的 depot 挂在本体 app 下，则随本体一起下载）。</div>`;

    render("dlc", r.count + " 个 DLC", "b-info", `新内容 ${nC} · 解锁类 ${nU} · 原画音频 ${nM}`, detail);
  }

  /* ---------- 4. XGP ---------- */
  async function loadXgp() {
    const r = await ask("xgp", { appid, name: gameName });
    let badge = "未在库",
      cls = "b-warn",
      sub = "Game Pass 目录中未匹配到该游戏";

    if (r.unknown) {
      badge = "待确认";
      cls = "b-load";
      sub = "未能拉取 Game Pass 目录，请手动核验";
    } else if (r.included) {
      badge = "在 XGP 库";
      cls = "b-ok";
      sub = "匹配到：" + esc(r.matched);
    }

    const detail = `
      <div class="sip-kv"><span>比对名称</span><span>${esc(gameName)}</span></div>
      <div class="sip-kv"><span>目录条目</span><span>${r.scanned || 0} 条${r.updated ? "（更新于 " + esc(r.updated) + "）" : ""}</span></div>
      <div class="sip-kv"><span>匹配结果</span><span>${r.included ? "<b>" + esc(r.matched) + "</b>" : "未匹配"}</span></div>
      <div class="sip-kv"><span>数据范围</span><span>Game Pass 主机目录（含跨平台作品）</span></div>
      <div style="margin-top:6px">
        <a href="https://www.xbox.com/zh-CN/Search/Results?q=${encodeURIComponent(gameName)}" target="_blank" rel="noreferrer">在 Xbox 官网搜索 →</a>
      </div>
      ${r.unknown ? `<div class="sip-err">目录接口未返回数据（可能被网络或地区限制），请以官网搜索结果为准。</div>` : ""}`;

    render("xgp", badge, cls, sub, detail);
  }

  /* ---------- 5. D 加密（读 Steam 官方披露节点，零网络） ---------- */
  // Steam 商店页是 React 异步渲染：等元数据区就绪，并给 DRM 披露节点留渲染时间，避免误判「未披露」
  async function waitDrmReady(timeout) {
    const SHOP = "#category_block, .game_meta_data, .rightcol, #game_area_purchase";
    const NODE = ".DRM_notice, .drm_notice, [class*='DRM_notice'], [class*='drm_notice']";
    const t0 = Date.now();
    let shopAt = 0;
    const lim = timeout || 4500;
    while (Date.now() - t0 < lim) {
      if (document.querySelector(NODE)) return; // 已出现披露节点，立即开扫
      if (!shopAt && document.querySelector(SHOP)) shopAt = Date.now();
      if (shopAt && Date.now() - shopAt > 1500) return; // 主体就绪但仍无披露节点 → 判定未披露
      await new Promise((r) => setTimeout(r, 150));
    }
  }

  function scanDomDrm() {
    // Steam 商店页右侧元数据区原生就带一块官方披露：div.DRM_notice
    //   中文：「包含第三方 DRM: Denuvo」  英文：「Incorporates 3rd-party DRM: Denuvo Anti-tamper」
    // 该字段由 Valve 强制要求发行商填写，读到即官方结论；无此节点 = Steam 未披露任何第三方 DRM。
    // 内容脚本本就在商店页上，零网络，浏览器与 Steam 客户端（CEF）均可用。
    const norm = (s) => (s || "").replace(/\s+/g, " ").trim();

    // 页面就绪判定：商店页主体（右侧元数据区）已渲染才可信，否则交给后台走兜底源
    const ready = !!document.querySelector(
      "#category_block, .game_meta_data, .rightcol, #game_area_purchase"
    );

    const SEL = [
      ".DRM_notice",
      ".drm_notice",
      "#game_area_drm_notice",
      ".game_area_drm_notice",
      "[class*='DRM_notice']",
      "[class*='drm_notice']",
    ];
    const seen = new Set();
    const notices = [];
    for (const s of SEL) {
      let nodes = [];
      try {
        nodes = document.querySelectorAll(s);
      } catch (e) {
        nodes = [];
      }
      nodes.forEach((el) => {
        const t = norm(el.innerText || el.textContent || "");
        // 只认 DRM 类披露（同页还有 EULA_notice 等相邻块，别混进来）
        if (t && /DRM/i.test(t) && !seen.has(t)) {
          seen.add(t);
          notices.push(t);
        }
      });
    }

    // 布局变动兜底：在右侧元数据区找含「包含第三方 DRM / 3rd-Party DRM」的最小文本块
    if (!notices.length && ready) {
      const scope =
        document.querySelector("#category_block") ||
        document.querySelector(".rightcol") ||
        document.querySelector(".game_meta_data");
      if (scope) {
        const all = scope.querySelectorAll("div, p, span, li");
        for (const el of all) {
          const t = norm(el.innerText || "");
          if (!t || t.length > 200) continue;
          if (/包含第三方\s*DRM|3rd-?Party\s*DRM|Incorporates\s+3rd/i.test(t)) {
            if (!seen.has(t)) {
              seen.add(t);
              notices.push(t);
            }
            break;
          }
        }
      }
    }

    const raw = notices.join(" ｜ ");
    const present = notices.length > 0;

    // 解析具体 DRM 名称（Steam 官方文本里通常直接写明品牌）
    const drms = [];
    const KNOWN = ["Denuvo", "SecuROM", "Arxan", "VMProtect", "StarForce", "SolidShield", "Tagès", "Rovi"];
    for (const k of KNOWN) {
      const re = new RegExp(k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      if (re.test(raw) && drms.indexOf(k) === -1) drms.push(k);
    }
    if (!drms.length && present) {
      const m = raw.match(/(?:DRM)\s*[:：]\s*([^,，｜]+)/i);
      if (m && m[1]) drms.push(norm(m[1]).slice(0, 40));
    }

    const denuvo = /denuvo/i.test(raw);

    return {
      checked: true,
      ready,
      present,
      denuvo,
      thirdParty: present,
      drms,
      raw,
      snippet: raw.slice(0, 240),
    };
  }

  async function loadDrm() {
    await waitDrmReady();
    const dom = scanDomDrm();
    const r = await ask("drm", { appid, name: gameName, dom });
    // 其他 DRM = 除 Denuvo 外的第三方 DRM（Denuvo 已单列一行，避免重复展示）
    const otherDrms = (r.drms || []).filter((d) => !/denuvo/i.test(d));
    let badge = "未知",
      cls = "b-load",
      sub = "未能获取 DRM 信息";

    if (r.denuvo) {
      badge = "含 D 加密";
      cls = "b-bad";
      sub = "检出 Denuvo Anti-Tamper";
    } else if (r.official) {
      badge = "无 D 加密";
      cls = "b-ok";
      sub = "Steam 商店页未披露第三方 DRM";
    } else if (r.source) {
      badge = "无 D 加密";
      cls = "b-ok";
      sub = "未检出 Denuvo";
    }

    const detail = `
      <div class="sip-kv"><span>数据来源</span><span>${esc(r.source || "—")}</span></div>
      <div class="sip-kv"><span>条目校验</span><span>${
        r.official
          ? "官方披露（本页节点）"
          : r.appMatch === false
          ? "名称命中，appid 未校验"
          : r.appMatch
          ? "Steam appid 已核对"
          : "—"
      }</span></div>
      <div class="sip-kv"><span>Denuvo</span><span>${r.denuvo ? "<b style='color:#e05a5a'>是</b>" : "否"}</span></div>
      <div class="sip-kv"><span>其他 DRM</span><span>${otherDrms.length ? otherDrms.map(esc).join("、") : "—"}</span></div>
      ${r.evidence ? `<div style="margin-top:6px;color:#8ba6bd">${r.official ? "Steam 官方披露原文" : "证据片段"}：${esc(r.evidence.slice(0, 220))}</div>` : ""}
      ${
        r.wikiUrl
          ? `<div style="margin-top:6px"><a href="${esc(r.wikiUrl)}" target="_blank" rel="noreferrer">查看来源页 →</a></div>`
          : ""
      }
      ${r.note ? `<div style="margin-top:6px;color:#e0a85a">提示：${esc(r.note)}</div>` : ""}
      ${r.errors && r.errors.length ? `<div class="sip-err">${r.errors.map(esc).join("<br>")}</div>` : ""}`;

    render("drm", badge, cls, sub, detail);
  }

  /* ---------- 6. Epic 免费过 ---------- */
  function fmtEpicDate(s) {
    if (!s) return "—";
    const d = new Date(s);
    if (isNaN(d.getTime())) return String(s).slice(0, 10);
    const p = (n) => String(n).padStart(2, "0");
    return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
  }
  async function loadEpic() {
    const r = await ask("epic", { appid, name: gameName });
    let badge = "未在 Epic 免费",
      cls = "b-warn",
      sub = "Epic 历史免费记录未匹配到该游戏";
    if (r.givenAway) {
      const tag = r.status === "now" ? "（当前免费中）" : r.status === "soon" ? "（即将免费）" : "（曾免费 " + (r.count || 1) + " 次）";
      badge = "Epic 曾免费" + tag;
      cls = "b-ok";
      const win = r.latest ? fmtEpicDate(r.latest.publish) + " ~ " + fmtEpicDate(r.latest.expiry) : "—";
      sub = "最近一次免费：" + esc(win);
    }

    const listHtml = r.list && r.list.length
      ? r.list.map((g) => `
          <div class="sip-kv"><span>${esc(fmtEpicDate(g.publish))}</span><span>${g.url ? `<a href="${esc(g.url)}" target="_blank" rel="noreferrer">${esc(g.title || "领取记录")}</a>` : esc(g.title || "领取记录")}</span></div>`).join("")
      : "";

    const detail = `
      <div class="sip-kv"><span>比对名称</span><span>${esc(gameName)}</span></div>
      <div class="sip-kv"><span>免费次数</span><span>${r.count || 0} 次</span></div>
      <div class="sip-kv"><span>最近时段</span><span>${r.latest ? esc(fmtEpicDate(r.latest.publish) + " ~ " + fmtEpicDate(r.latest.expiry)) : "—"}</span></div>
      <div class="sip-kv"><span>数据范围</span><span>Epic 历史免费（ITAD 赠送记录，免登录）</span></div>
      ${listHtml}
      <div style="margin-top:6px">
        <a href="https://store.epicgames.com/zh-CN/browse?q=${encodeURIComponent(gameName)}" target="_blank" rel="noreferrer">在 Epic 商店搜索 →</a>
      </div>
      ${r.errors && r.errors.length ? `<div class="sip-err">${r.errors.map(esc).join("<br>")}</div>` : ""}`;

    render("epic", badge, cls, sub, detail);
  }

  /* ---------- 7. Steam Deck 帧数（读商店页 DOM，零网络） ---------- */
  // Steam 商店页是 React 异步渲染：等 Deck 兼容性区块就绪（含帧率展示）
  async function waitDeckReady(timeout) {
    const NODE =
      ".steamdeck_compat, #steamDeckCompat, [class*='deck_compat'], [class*='DeckCompat'], " +
      ".deck_verdict, #deckCompatSection, .game_area_deck_compat";
    const t0 = Date.now();
    const lim = timeout || 2000;
    while (Date.now() - t0 < lim) {
      if (document.querySelector(NODE)) return;
      await new Promise((r) => setTimeout(r, 150));
    }
  }

  // 抓商店页上 Steam 实际渲染的平均帧率文本（如「平均帧率为 58 FPS」）。
  // 【v1.1.4 关键修复】此前用 document.documentElement.textContent，把扩展自己注入的
  // #sip-panel 也算进去了（面板被插在 rightcol 最前面，文字排在全页最靠前），导致：
  //   · 等待/解析探针命中面板自己的「平均帧率 / Steam Deck 帧数」字样 → 秒返回、锚点被抢占；
  //   · 诊断片段里全是面板文字，看不到 Steam 真实文本。
  // 现在改用 TreeWalker 式遍历：跳过 #sip-panel 与 script/style/noscript/template，
  // 只收集页面可见文本节点并用空格拼接，从根上排除自污染与内联脚本源码干扰。
  function collectVisibleText(root) {
    const parts = [];
    const stack = [root];
    const SKIP = /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|IFRAME)$/;
    while (stack.length) {
      const n = stack.pop();
      if (!n) continue;
      if (n.nodeType === 3) {
        if (n.nodeValue) parts.push(n.nodeValue);
        continue;
      }
      if (n.nodeType !== 1) continue;
      if (n.id === PANEL_ID) continue; // 排除扩展自身面板
      if (SKIP.test(n.tagName || "")) continue; // 排除脚本/样式源码文本
      const kids = n.childNodes;
      for (let i = kids.length - 1; i >= 0; i--) stack.push(kids[i]);
    }
    return parts.join(" ").replace(/\s+/g, " ").trim();
  }

  // withIframes=true 时把同源 iframe 内的文本也并进来（Steam 兼容性弹窗可能是 iframe）
  function getDeckFullText(withIframes) {
    let s = collectVisibleText(document.body || document.documentElement);
    if (withIframes) {
      for (const f of document.querySelectorAll("iframe")) {
        try {
          const d = f.contentDocument;
          if (d && d.body) s += " " + collectVisibleText(d.body);
        } catch (e) { /* 跨域 iframe 忽略 */ }
      }
    }
    return s;
  }

  // 从「干净」全页文本中抽取 Steam Deck 平均帧率数值。
  // 【v1.1.4】遍历所有「平均/帧率/帧数/Average frame rate」锚点（不再只取第一个，
  // 避免个别无数值的锚点抢占），每个锚点后 200 字符内找「数字 FPS」；再走语境兜底。
  // 仍不采信系统需求里的「60 FPS」：语境必须出现 平均/帧率/帧数/fps/frame/deck 任一关键词。
  function parseDeckFps(full) {
    let fps = null, fpsText = null;

    // 锚点1：遍历所有帧率语境锚点，各取其后 200 字符内第一个「数字 FPS」
    const anchorRe = /平均.{0,12}(?:帧率|帧数|fps|frame\s*rate)|average\s*frame\s*rate/gi;
    let am;
    while ((am = anchorRe.exec(full))) {
      const seg = full.slice(am.index, am.index + 200);
      const m = seg.match(/(\d{1,4}(?:\.\d+)?)\s*FPS/i);
      if (m) { fps = Number(m[1]); fpsText = m[0]; break; }
    }

    // 锚点2：任意「数字 FPS」，其前 80 字符出现 平均/帧率/帧数/fps/frame/deck 语境才采信
    if (fps == null) {
      const re = /(\d{1,4}(?:\.\d+)?)\s*FPS/gi;
      let mm;
      while ((mm = re.exec(full))) {
        const before = full.slice(Math.max(0, mm.index - 80), mm.index);
        if (/(平均|帧率|帧数|fps|frame|deck|steam\s*deck)/i.test(before)) {
          fps = Number(mm[1]); fpsText = mm[0]; break;
        }
      }
    }

    return { fps, fpsText };
  }

  function parseDeckDate(full) {
    const dm =
      full.match(/最后更新[于在]?\s*[:：]?\s*(\d{4}年\d{1,2}月\d{1,2}日|\d{4}[-/.]\d{1,2}[-/.]\d{1,2})/i) ||
      full.match(/last\s*updated\s*[:：]?\s*(\d{4}[-/.]\d{1,2}[-/.]\d{1,2})/i);
    return dm ? dm[1] : null;
  }

  /* ---------- 7b. 「了解更多」弹窗：帧率数字的真正所在（v1.1.5） ----------
   * Valve 2026-11-10 起，Steam Deck 平均帧率只在点击商店页
   * 「Steam Deck 兼容性 → 了解更多」后的弹窗里异步渲染，主页面 DOM 里没有。
   * 文案形如：「玩家在 Steam Deck LCD 上玩此游戏时，平均帧率为 48 FPS」
   *          「最后更新于 2026年11月12日」
   * 官方 ajaxgetdeckappcompatibilityreport 接口只返回设备兼容性结论，不含 FPS 数值，
   * 因此这里不猜接口，直接让扩展点开弹窗、读 Steam 自己渲染出来的数字，再关掉。
   * ---------------------------------------------------------------------- */
  const MODAL = {
    tried: false, clicked: false, btnText: null, opened: false,
    fps: null, updated: null, snippet: "", reason: "", closed: false,
    fromCache: false, closeWay: "", noFpsReason: null, elapsed: 0,
  };

  // 找「了解更多」按钮：只在 Steam Deck 兼容性区块内找，并排除真实导航链接。
  // 【v1.1.8-pre】此前全页兜底会误点 Steam 评测筛选面板里的说明链接：
  //   <a href=".../news/app/593110/view/4326355263805583415">Learn More</a>
  // 程序化 click 该 <a> 会让商店页直接跳转。现在无 Deck 区块就宁可不点。
  function findLearnMoreBtn() {
    const ROOT =
      ".steamdeck_compat, #steamDeckCompat, [class*='deck_compat'], [class*='DeckCompat'], " +
      ".deck_verdict, #deckCompatSection, .game_area_deck_compat";
    const roots = Array.from(document.querySelectorAll(ROOT));
    if (!roots.length) return null; // 没有 Deck 区块：不点任何「了解更多」
    const SEL = "a, button, [role='button'], [class*='btn'], [class*='Btn'], [class*='button']";
    const hit = (t) => /了解更多|Learn\s*More|更多資訊|更多详情|Mehr\s*erfahren|Voir\s*plus/i.test(t || "");
    for (const root of roots) {
      if (root.closest && root.closest("#" + PANEL_ID)) continue;
      for (const el of root.querySelectorAll(SEL)) {
        if (el.closest && el.closest("#" + PANEL_ID)) continue; // 排除扩展自己的按钮
        // 带真实 href 的 <a> 是导航链接，程序化 click 会触发跳转，绝不点。
        const href = el.getAttribute && el.getAttribute("href");
        if (href && !/^(#|javascript:)/i.test(href.trim())) continue;
        const t = (el.textContent || "").trim();
        if (t && t.length <= 30 && hit(t)) return el;
      }
    }
    return null;
  }

  // 判断弹窗是否已渲染出帧率数字（含 iframe 内文本）
  function readModalFps() {
    const full = getDeckFullText(true);
    const f = parseDeckFps(full);
    if (f.fps == null) return null;
    const d = parseDeckDate(full);
    return { fps: f.fps, fpsText: f.fpsText, updated: d, full };
  }

  /* ---------- 7c. 无帧率页面快速收尾（v1.1.7） ----------
   * 「Steam Deck 不支持」和「帧率样本仍在统计」这两类游戏，弹窗里根本不会出现
   * 「平均帧率 X FPS」。旧逻辑一直轮询到 9s 超时才关窗，看起来像卡住很久；
   * 有帧率的游戏反而几百毫秒就拿到数字。这里改为：只在弹窗容器内取文本，
   * 一旦明确是这两种状态、或报告主体渲染完且文本稳定仍无数字，就立刻关窗。
   * -------------------------------------------------------------- */
  const MODAL_SEL = "[class*='ModalDialog'], [class*='newmodal'], [class*='modal_dialog'], [role='dialog'], [class*='Modal']";

  // 只取弹窗内的可见文本（主文档 + 同源 iframe）。匹配不到容器时依次回退到
  // iframe 全文、全页文本，保证 Steam 改版后也不会因为取不到文本而误判。
  function getModalText() {
    const docs = [document];
    for (const f of document.querySelectorAll("iframe")) {
      try { if (f.contentDocument) docs.push(f.contentDocument); } catch (e) {}
    }
    const parts = [];
    for (const d of docs) {
      let nodes = [];
      try { nodes = Array.from(d.querySelectorAll(MODAL_SEL)); } catch (e) {}
      for (const dlg of nodes) {
        if (dlg.closest && dlg.closest("#" + PANEL_ID)) continue;
        const t = collectVisibleText(dlg);
        if (t) parts.push(t);
      }
    }
    if (parts.length) return { text: parts.join(" ").replace(/\s+/g, " ").trim(), scoped: true };
    let s = "";
    for (const f of document.querySelectorAll("iframe")) {
      try {
        const d = f.contentDocument;
        if (d && d.body) s += " " + collectVisibleText(d.body);
      } catch (e) {}
    }
    if (s.trim()) return { text: s.replace(/\s+/g, " ").trim(), scoped: true };
    // 未锁定弹窗范围：返回全页文本但标记 scoped=false，早退时给足渲染宽限，避免误杀慢渲染
    return { text: getDeckFullText(true), scoped: false };
  }

  // 弹窗明确写出「不会有帧率数值」的两种官方状态，返回 unsupported / collecting / null。
  // 必须带 Steam Deck / 兼容性语境才判定，避免误命中页面其它模块的「不支持 / 暂无数据」。
  function detectNoFpsReason(txt) {
    if (!txt) return null;
    const t = txt.slice(0, 4000);
    if (!/Steam\s*Deck|兼容性|帧率|frame\s*rate|compatib|此游戏|平均帧/i.test(t)) return null;

    // 「不支持反作弊 / 不支持某些功能」只是测试说明项，与「游戏在 Deck 上不支持」无关。
    // v1.1.4 曾把 UnsupportedAntiCheatConfiguration 误读成无帧率，用户明确纠正过，这里必须排除。
    const functionalOnly = /反作弊|anti[\s-]?cheat|不支持(某些|部分|该)?(功能|特性)|not\s+supported\s+(feature|anti)/i.test(t);
    const gameLevel = /不支持此游戏|此游戏不受支持|无法在\s*Steam\s*Deck|Steam\s*Deck[^。；;]{0,20}不(受)?支持|兼容性[^。；;]{0,20}不受支持|Unsupported\s+on\s+Steam\s*Deck|not\s+supported\s+on\s+Steam\s*Deck/i.test(t);
    const labelUnsupported = /(?:兼容性|验证结果|评级|测试结果)\s*[:：]?\s*不(受)?支持|\bUnsupported\b|\bnot\s+supported\b/i.test(t);
    // 含「反作弊 / 功能不支持」说明项时，只认明确的游戏级结论，不认宽泛的「不支持」标签
    const gameLevelStrict = /不支持此游戏|此游戏不受支持|游戏[^。；;]{0,10}不受支持|无法在/i.test(t);
    if (gameLevelStrict || (!functionalOnly && (gameLevel || labelUnsupported))) return "unsupported";

    if (/(仍)?(在)?(统计|收集)中|仍在(统计|收集)|样本(不足|过少|较少|未达)|没有足够的(数据|玩家|样本)|尚无(足够)?(的)?(帧率)?数据|暂无(足够)?(的)?(帧率)?数据|数据不足|数据量不足|帧率数据(仍)?(在)?(收集|统计)|not\s+enough\s+data|don'?t\s+have\s+enough|haven'?t\s+collected\s+enough|insufficient\s+data|still\s+(collecting|gathering)|collecting\s+(frame\s*rate\s*)?data|no\s+(frame\s*rate\s*)?data\s+(yet|available)/i.test(t)) return "collecting";
    return null;
  }

  // 关掉 Steam 弹窗：主文档 + 同源 iframe 都找关闭按钮，再补 Escape / 全局关闭函数
  function closeLearnMoreModal() {
    const CLOSE = [
      ".newmodal_close", ".modal_close", "[class*='ModalDialog'] [class*='close']",
      "[class*='closeButton'], [class*='CloseButton'], [class*='dialog'] [class*='close']",
      "[aria-label='Close'], [aria-label*='关闭'], [title='Close']",
      "[class*='close'], [class*='Close']",
    ].join(", ");
    const DIALOG = MODAL_SEL;
    const docs = [document];
    for (const f of document.querySelectorAll("iframe")) {
      try { if (f.contentDocument) docs.push(f.contentDocument); } catch (e) {}
    }
    for (const d of docs) {
      try {
        const dialogs = d.querySelectorAll(DIALOG);
        for (const dlg of dialogs) {
          if (dlg.closest && dlg.closest("#" + PANEL_ID)) continue;
          const btn = dlg.querySelector(CLOSE);
          if (btn) {
            btn.click();
            MODAL.closed = true; MODAL.closeWay = "关闭按钮";
            return true;
          }
        }
        // 没有明确 dialog 容器时，退而求其次找全局关闭按钮（排除扩展面板）
        const c = d.querySelector(CLOSE);
        if (c && !(c.closest && c.closest("#" + PANEL_ID))) {
          c.click(); MODAL.closed = true; MODAL.closeWay = "全局关闭按钮"; return true;
        }
      } catch (e) { /* 跨域或选择器异常，继续 */ }
    }
    // 兜底：Escape + Steam 客户端内置关闭函数
    try {
      for (const d of docs) {
        d.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", keyCode: 27, bubbles: true }));
      }
      if (typeof window.HideModalDialog === "function") { window.HideModalDialog(); MODAL.closeWay = "HideModalDialog"; }
      else if (typeof window.CloseModal === "function") { window.CloseModal(); MODAL.closeWay = "CloseModal"; }
      if (!MODAL.closeWay) MODAL.closeWay = "Escape（可能未关净）";
    } catch (e) { MODAL.closeWay = "关闭异常：" + (e && e.message); }
    return false;
  }

  // 自动点开「了解更多」→ 轮询等帧率渲染 → 读取 → 关弹窗
  // 【v1.1.7】有帧率仍走「读到即关」快速路径（通常 0.2~1s）；无帧率的游戏不再
  // 傻等满 9s 超时：状态文案连续两轮命中、或报告文本稳定仍无数字，就提前关窗。
  // 早退返回 { noFps:true, reason }，由后台做 6h 短期缓存，避免每次访问都弹一下。
  async function autoReadLearnMore(lim) {
    lim = lim || 5000;
    MODAL.tried = true;
    const btn = findLearnMoreBtn();
    if (!btn) { MODAL.reason = "未找到「了解更多」按钮（Steam 页面结构可能已变）"; return null; }
    MODAL.btnText = (btn.textContent || "").trim().slice(0, 30);
    try { btn.click(); MODAL.clicked = true; }
    catch (e) { MODAL.reason = "点击失败：" + (e && e.message); return null; }

    const t0 = Date.now();
    const POLL = 200;

    const success = (got) => {
      MODAL.opened = true;
      MODAL.fps = got.fps;
      MODAL.updated = got.updated;
      MODAL.elapsed = Date.now() - t0;
      const idx = got.full.search(/平均帧率|average\s*frame\s*rate/i);
      MODAL.snippet = idx >= 0
        ? got.full.slice(Math.max(0, idx - 60), idx + 140)
        : ("…" + got.full.slice(Math.max(0, (got.full.indexOf(got.fpsText) || 0) - 60), (got.full.indexOf(got.fpsText) || 0) + 80));
      closeLearnMoreModal();
      return { fps: got.fps, fpsText: got.fpsText, updated: got.updated, elapsed: MODAL.elapsed };
    };

    const finishNoFps = (reason, how) => {
      const last = readModalFps(); // 关窗前最后确认一次，防止误杀慢渲染的帧率
      if (last) return success(last);
      MODAL.opened = true;
      MODAL.noFpsReason = reason;
      MODAL.elapsed = Date.now() - t0;
      MODAL.reason = "弹窗无帧率数值（" + (reason === "unsupported" ? "Steam Deck 不支持" : "帧率样本统计中") +
        "），" + how + "，已提前关闭（" + MODAL.elapsed + "ms）";
      closeLearnMoreModal();
      return { noFps: true, reason, elapsed: MODAL.elapsed };
    };

    let lastText = "", stable = 0, lastReason = null, reasonHits = 0;
    while (Date.now() - t0 < lim) {
      const got = readModalFps();
      if (got) return success(got);

      const mo = getModalText();
      const mt = mo.text;
      stable = (mt && mt === lastText) ? stable + 1 : 0;
      lastText = mt;

      const reason = detectNoFpsReason(mt);
      reasonHits = (reason && reason === lastReason) ? reasonHits + 1 : (reason ? 1 : 0);
      lastReason = reason;

      // ① 弹窗明确写出「不支持 / 统计中」：连续两轮 + 过了最短渲染窗口才收尾。
      //    未锁定弹窗范围（全页文本回退）时放宽到 1.2s，防止误命中页面其它模块文案。
      const minWait = mo.scoped ? 500 : 1200;
      if (reasonHits >= 2 && Date.now() - t0 >= minWait && mt.length >= 40) {
        return finishNoFps(reason, "检测到官方状态文案");
      }
      // ② 已锁定弹窗范围：报告主体渲染完（长文本 + 兼容性语境）且连续 3 轮文本不变，仍无数字
      if (mo.scoped && stable >= 3 && mt.length >= 80 && Date.now() - t0 >= 700 &&
          /Steam\s*Deck|兼容性|此游戏|测试|报告|frame\s*rate|compatib/i.test(mt)) {
        return finishNoFps(reason || "collecting", "弹窗内容已稳定但无帧率");
      }
      await new Promise((r) => setTimeout(r, POLL));
    }
    MODAL.reason = "已点击「了解更多」，但 " + Math.round(lim / 1000) + "s 内弹窗未渲染出「平均帧率 X FPS」";
    MODAL.noFpsReason = "collecting";
    MODAL.elapsed = Date.now() - t0;
    closeLearnMoreModal();
    return { noFps: true, reason: "collecting", elapsed: MODAL.elapsed, timeout: true };
  }

  // 常驻监听：用户此后手动点开「了解更多」时，自动把帧率回填到面板第 7 项
  let modalObserver = null;
  function watchLearnMoreModal() {
    if (modalObserver || !window.MutationObserver) return;
    let timer = null;
    modalObserver = new MutationObserver(() => {
      if (MODAL.fps != null) { modalObserver.disconnect(); return; }
      clearTimeout(timer);
      timer = setTimeout(() => {
        // 只在页面上真的出现 Steam 弹窗时才解析，避免误扫主 DOM
        const dlg = document.querySelector(MODAL_SEL);
        if (!dlg) return;
        const got = readModalFps();
        if (!got) return;
        MODAL.opened = true; MODAL.fps = got.fps; MODAL.updated = got.updated;
        modalObserver.disconnect();
        applyDeckFps(got.fps, got.updated);
      }, 260);
    });
    try { modalObserver.observe(document.body, { childList: true, subtree: true }); } catch (e) {}
  }

  // 把「了解更多」里读到的帧率直接更新到第 7 项徽标/副标题/详情
  function applyDeckFps(fps, updated) {
    // 手动点开弹窗读到帧率时，同步刷新后台缓存并清掉「无帧率」负结论
    ask("deckSetFps", { appid, fps, updated });
    const item = panel.querySelector('.sip-item[data-key="deck"]');
    if (!item) return;
    const badge = item.querySelector("[data-badge]");
    const sub = item.querySelector("[data-sub]");
    if (badge) { badge.textContent = fps + " FPS"; badge.className = "sip-badge b-ok"; }
    if (sub) sub.textContent = "Steam Deck 平均帧率 " + fps + " FPS" + (updated ? "（最后更新 " + updated + "）" : "");
    const detail = item.querySelector("[data-detail]");
    if (detail) {
      detail.innerHTML = detail.innerHTML
        .replace(/<span>平均帧率<\/span><span>[^<]*<\/span>/,
          "<span>平均帧率</span><span><b>" + fps + " FPS</b>" + (updated ? "（最后更新 " + esc(updated) + "）" : "") + " <em style='color:#8ba6bd'>了解更多弹窗</em></span>");
    }
  }

  function scanDomDeck() {
    const full = getDeckFullText();
    const { fps, fpsText } = parseDeckFps(full);
    const updated = parseDeckDate(full);
    const hasHistogram =
      /帧率分布|fps\s*分布|histogram|分布图|分布直方图/i.test(full) ||
      !!document.querySelector("canvas, [class*='histogram'], [class*='Histogram'], [class*='bar_chart'], [class*='barchart']");
    const vm = full.match(/(通过验证|已验证|可玩|不支持|未评级|Verified|Playable|Unsupported)/i);
    const found = /Steam\s*Deck\s*兼容性|Deck\s*兼容性|平均帧率|帧率/i.test(full) || fps != null || updated != null;
    return { found, fps, fpsText, updated, hasHistogram, verdict: vm ? vm[1] : null };
  }

  async function loadDeck() {
    await waitDeckReady();
    // 【v1.1.5】帧率数字只在「了解更多」弹窗里，主 DOM 通常没有。
    // 【v1.1.7】缓存三态：有帧率（24h，直接复用）／已确认无帧率（6h，跳过弹窗）／无缓存（点开弹窗）。
    const peek = await ask("deckPeek", { appid });
    const dom = scanDomDeck();
    let fromModal = null;
    let noFps = null;

    if (peek && peek.cached && peek.fps != null) {
      dom.fps = peek.fps;
      dom.fpsText = peek.fps + " FPS";
      dom.found = true;
      dom.hasHistogram = true;
      if (peek.updated) dom.updated = peek.updated;
      MODAL.fromCache = true;
      MODAL.fps = peek.fps;
      MODAL.updated = peek.updated || null;
    } else if (peek && peek.cached && peek.noFps) {
      // 上次已确认弹窗里没有帧率数值（不支持 / 样本统计中），短时间内不再自动弹窗
      noFps = { reason: peek.reason || "collecting", cached: true };
      MODAL.fromCache = true;
      MODAL.noFpsReason = noFps.reason;
    } else if (dom.fps == null) {
      fromModal = await autoReadLearnMore();
      if (fromModal && fromModal.fps != null) {
        dom.fps = fromModal.fps;
        dom.fpsText = fromModal.fpsText;
        dom.found = true;
        if (fromModal.updated) dom.updated = fromModal.updated;
        dom.hasHistogram = true; // 弹窗里带直方图
      } else if (fromModal && fromModal.noFps) {
        noFps = { reason: fromModal.reason, cached: false, elapsed: fromModal.elapsed };
        dom.noFpsReason = noFps.reason; // 交给后台做 6h 短期负结论缓存
      }
    }
    watchLearnMoreModal(); // 之后用户手动点开也能自动回填
    const r = await ask("deck", { appid, dom });

    const cat = r.categoryText || (r.domVerdict || "");
    const noFpsReason = r.noFpsReason || (noFps && noFps.reason) || null;
    const deckUnsupported = noFpsReason === "unsupported" || r.category === 1;
    const deckCollecting = !deckUnsupported && noFpsReason === "collecting";
    let badge = "无数据",
      cls = "b-load",
      sub = "Steam 未提供 Deck 帧率";

    if (r.fps != null) {
      badge = r.fps + " FPS";
      cls = "b-ok";
      sub = "Steam Deck 平均帧率 " + r.fps + " FPS" + (cat ? "（兼容性：" + cat + "）" : "");
    } else if (deckUnsupported) {
      badge = "不支持";
      cls = "b-bad";
      sub = "Steam Deck 不支持此游戏 · 无平均帧率数据";
    } else if (deckCollecting) {
      badge = "统计中";
      cls = "b-info";
      sub = "帧率样本仍在统计 · Steam 暂未显示平均帧率";
    } else if (r.categoryText) {
      badge = r.categoryText;
      cls = r.category === 3 ? "b-ok" : r.category === 2 ? "b-info" : r.category === 1 ? "b-bad" : "b-load";
      sub = "Deck 兼容性：" + r.categoryText + " · 帧率见商店页「了解更多」弹窗";
    } else if (r.tested === false) {
      badge = "未评级";
      cls = "b-load";
      sub = "Steam 未提供该游戏的 Deck 兼容性 / 帧率数据";
    }

    const fpsCell = r.fps != null
      ? `<b>${r.fps} FPS</b>${r.updated ? "（最后更新 " + esc(r.updated) + "）" : ""}${fromModal ? " <em style='color:#8ba6bd'>了解更多弹窗</em>" : ""}`
      : deckUnsupported ? "Steam 未提供（Deck 不支持）"
      : deckCollecting ? "Steam 暂未公布（样本统计中）"
      : "见商店页「了解更多」弹窗";

    const detail = `
      <div class="sip-kv"><span>兼容性</span><span>${r.categoryText ? esc(r.categoryText) : (r.domVerdict ? esc(r.domVerdict) : "未评级 / 未提供")}</span></div>
      <div class="sip-kv"><span>平均帧率</span><span>${fpsCell}</span></div>
      <div class="sip-kv"><span>帧率分布</span><span>${r.hasHistogram ? "有直方图" : "无 / 未检出"}</span></div>
      <div class="sip-kv"><span>最后更新</span><span>${r.updated ? esc(r.updated) : "—"}</span></div>
      <div class="sip-kv"><span>数据来源</span><span>${r.fps != null && fromModal ? "Steam 商店「了解更多」弹窗（官方渲染）" : (r.source ? esc(r.source) : "Steam Deck 兼容性报告")}</span></div>
      ${noFpsReason
        ? `<div style="margin-top:6px;color:#8ba6bd">已确认「了解更多」弹窗内无帧率数值并立即关闭${noFps && !noFps.cached && noFps.elapsed ? "（本次 " + noFps.elapsed + "ms）" : ""}；结论缓存 6 小时，期间不再弹窗。可点「重新检测」复查。</div>`
        : (r.note ? `<div style="margin-top:6px;color:#e0a85a">提示：${esc(r.note)}</div>` : "")}
      <div style="margin-top:6px"><a href="#" id="sip-deck-open" title="自动点开 Steam 的「了解更多」弹窗并读取帧率">↗ 打开 Steam「了解更多」查看帧率直方图</a></div>
      ${r.errors && r.errors.length ? `<div class="sip-err">${r.errors.map(esc).join("<br>")}</div>` : ""}`;

    render("deck", badge, cls, sub, detail);
  }

  /* ---------- 执行 ---------- */
  async function runAll() {
    ITEMS.forEach((it) => {
      const item = panel.querySelector(`.sip-item[data-key="${it.key}"]`);
      if (!item) return;
      item.querySelector("[data-badge]").textContent = "检测中";
      item.querySelector("[data-badge]").className = "sip-badge b-load";
    });
    loadPrice();
    loadOwned();
    loadDlc();
    loadXgp();
    loadDrm();
    loadEpic();
    loadDeck();
  }

  runAll();
})();
