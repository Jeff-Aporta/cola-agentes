import{define as c}from"https://cdn.jsdelivr.net/gh/Jeff-Aporta/is-webcomponents@bf4028d1d8f538a32ad7b5b30e16e8fb465c581b/dist/cdn/core/iswc-element.min.mjs";import{IswcReactive as l}from"https://cdn.jsdelivr.net/gh/Jeff-Aporta/is-webcomponents@bf4028d1d8f538a32ad7b5b30e16e8fb465c581b/dist/cdn/core/iswc-reactive.min.mjs";var r=":host{display:block;padding:1em;color:var(--iswc-text, inherit);font-family:var(--iswc-sans, inherit);font-size:1em}:host *{box-sizing:border-box}.block{display:grid;gap:.5em;border:.0625em solid var(--iswc-border, rgba(127, 127, 127, .25));border-radius:.5em;padding:.75em;margin-block-end:.75em}h2{margin:0;font-size:1.05em;font-weight:600}.row{display:flex;gap:.75em;align-items:center;flex-wrap:wrap}.key{display:grid;grid-template-columns:10em 1fr 12em;gap:.75em;align-items:center;padding-block:.35em}.quotas{display:flex;gap:1em;align-items:center;flex-wrap:wrap}.value{color:var(--iswc-text-soft, inherit);font-size:.9em}small{font-size:.85em;opacity:.8}input,textarea{font:inherit;color:inherit;background:transparent;border:.0625em solid var(--iswc-border, rgba(127, 127, 127, .25));border-radius:.25em;padding:.25em .5em}textarea{width:100%;min-height:4em;resize:vertical}code{font-size:.9em}.notice{margin:0 0 .75em;padding:.5em .75em;border-radius:.35em;border:.0625em solid var(--iswc-color-warning, rgba(127, 127, 127, .25));background:var(--iswc-bg-soft, transparent);font-size:.9em}.notice[hidden]{display:none}iswc-data-grid{display:block;width:100%}";var d=document.createElement("template");d.innerHTML=`
  <p id="notice" class="notice" hidden></p>
  <section class="block control">
    <h2>Control</h2>
    <div class="row">
      <label>L\xEDmite en paralelo <input id="limit" type="number" min="0" size="4"></label>
      <iswc-button id="pause">Pausa global</iswc-button>
      <span id="pause-state" class="value"></span>
      <label>Token admin <input id="token" type="password" placeholder="si el servidor lo exige"></label>
    </div>
  </section>
  <section class="block window" id="window-section" hidden>
    <h2>Franja autom\xE1tica</h2>
    <div class="row">
      <label><input id="window-active" type="checkbox"> activa</label>
      <label>desde <input id="window-from" size="5"></label>
      <label>hasta <input id="window-to" size="5"></label>
      <iswc-button id="window-save">Guardar</iswc-button>
    </div>
  </section>
  <section class="block enqueue">
    <h2>Encolar</h2>
    <textarea id="brief" placeholder="brief del agente"></textarea>
    <div class="row">
      <label>prioridad <input id="priority" type="number" value="0" size="4"></label>
      <label>depende de <input id="depends-on" placeholder="t1,t2"></label>
      <label>nodo <input id="node" size="8"></label>
      <iswc-button id="enqueue">Encolar</iswc-button>
    </div>
  </section>
  <section class="block keys">
    <h2>Llaves</h2>
    <div id="keys"></div>
  </section>
  <section class="block nodes">
    <h2>Nodos</h2>
    <div id="nodes"></div>
  </section>
  <section class="block queue">
    <h2>Cola</h2>
    <iswc-data-grid id="queue"></iswc-data-grid>
  </section>
  <section class="block api">
    <h2>API</h2>
    <div id="api"></div>
  </section>
`;var a=class extends l{static tag="cola-panel";static css=r;static template=d;static deps=["iswc-button","iswc-slider","iswc-tag","iswc-data-grid"];static observed=["api-base"];#a=null;#r=[];#s=null;onConnected(){this.#u(),this.#c(),this.#l()}onDisconnected(){this.#s?.close(),this.#s=null}get#d(){return(this.getAttribute("api-base")??"").replace(/\/+$/,"")}#n(e){return`${this.#d}${e}`}async#t(e,t={}){let i={"content-type":"application/json"},s=this.#i("#token");s&&(i.authorization=`Bearer ${s}`);let o=await fetch(this.#n(e),{method:"POST",headers:i,body:JSON.stringify(t)}),n=await o.json();if(!o.ok)throw new Error(String(n.error??o.status));return n}#c(){this.#s?.close(),this.#s=new EventSource(this.#n("/events")),this.#s.onmessage=e=>{this.#a=JSON.parse(e.data),this.#m()},this.#s.onerror=()=>{this.#o("Se perdi\xF3 el flujo de eventos con el servidor de la cola.")}}async#l(){try{let e=await fetch(this.#n("/api"));this.#r=await e.json(),this.#f()}catch(e){this.#o(`No se pudo leer la API del servidor: ${e instanceof Error?e.message:String(e)}`)}}#i(e){return this.shadowRoot?.querySelector(e)?.value??""}#o(e){let t=this.shadowRoot?.querySelector("#notice");t&&(t.textContent=e,t.hidden=!1)}#u(){let e=this.shadowRoot;e&&(e.addEventListener("click",t=>{let i=t.target.closest?.("[data-action]");i&&this.#p(i.dataset.action??"",i.dataset.value??"")}),e.addEventListener("change",t=>{let i=t.target.closest?.("iswc-slider[data-key]");i&&this.#h(i.dataset.key??"",i.dataset.k??"",Number(i.value))}),e.querySelector("#limit")?.addEventListener("change",()=>{this.#t("/limit",{limit:Number(this.#i("#limit"))})}),e.querySelector("#pause")?.addEventListener("click",()=>{let t=this.shadowRoot?.querySelector("#pause-state")?.textContent==="pausada";this.#t("/pause",{pause:!t})}),e.querySelector("#window-save")?.addEventListener("click",()=>{let t=this.shadowRoot?.querySelector("#window-active")?.checked??!1;this.#t("/time-window",{active:t,from:this.#i("#window-from"),to:this.#i("#window-to")})}),e.querySelector("#enqueue")?.addEventListener("click",()=>{let t=this.#i("#depends-on").split(",").map(s=>s.trim()).filter(Boolean),i=this.#i("#node");this.#t("/queue",{brief:this.#i("#brief"),priority:Number(this.#i("#priority")),dependsOn:t,node:i||null})}))}async#p(e,t){try{if(e==="suspend"&&await this.#t(`/keys/${encodeURIComponent(t)}/suspend`),e==="resume"&&await this.#t(`/keys/${encodeURIComponent(t)}/resume`,{force:!0}),e==="test"){let i=await this.#t(`/nodes/${encodeURIComponent(t)}/test`),s=i.ok===!0;this.#o(s?`Conexi\xF3n correcta con el nodo ${t}.`:`Sin conexi\xF3n con el nodo ${t}: ${String(i.error??i.code??"")}`)}}catch(i){this.#o(i instanceof Error?i.message:String(i))}}async#h(e,t,i){try{await this.#t(`/keys/${encodeURIComponent(e)}/quota`,{[t]:i})}catch(s){this.#o(s instanceof Error?s.message:String(s))}}#m(){let e=this.#a,t=this.shadowRoot;if(!e||!t)return;let i=t.querySelector("#limit");i&&t.activeElement!==i&&(i.value=String(e.limit??""));let s=t.querySelector("#pause-state");s&&(s.textContent=e.globalPause?"pausada":"activa"),this.#w(e.timeWindow),this.#v(e.keys),this.#b(e.nodes),this.#g(e.jobs)}#w(e){let t=this.shadowRoot;if(!t)return;let i=t.querySelector("#window-section");if(i&&(i.hidden=!e,!!e&&!t.querySelector("#window-section")?.contains(t.activeElement))){let s=t.querySelector("#window-active");s&&(s.checked=!!e.active);let o=t.querySelector("#window-from");o&&(o.value=e.from);let n=t.querySelector("#window-to");n&&(n.value=e.to)}}#v(e){let t=this.shadowRoot?.querySelector("#keys");t&&(t.innerHTML=e.map(i=>`
      <div class="key">
        <span class="value"><b>${this.#e(i.name)}</b> <small>${this.#e(i.provider)}</small></span>
        <div class="quotas">
          5 h <iswc-slider data-key="${this.#e(i.name)}" data-k="fiveHours" level="${i.usage.fiveHours}" value="${i.quota.fiveHours}" track="none" step="5" min="0" max="100"></iswc-slider>
          semana <iswc-slider data-key="${this.#e(i.name)}" data-k="weekly" level="${i.usage.weekly}" value="${i.quota.weekly}" track="none" step="5" min="0" max="100"></iswc-slider>
        </div>
        <span>${i.suspension?`<iswc-tag>${this.#e(i.suspension.status)}: ${this.#e(i.suspension.reason)}</iswc-tag> <iswc-button data-action="resume" data-value="${this.#e(i.name)}">Reanudar</iswc-button>`:`<iswc-button data-action="suspend" data-value="${this.#e(i.name)}">Suspender</iswc-button>`}</span>
      </div>`).join("")||'<p class="value">Sin llaves configuradas.</p>')}#b(e){let t=this.shadowRoot?.querySelector("#nodes");t&&(t.innerHTML=e.map(i=>`
      <div class="row value">
        <b>${this.#e(i.id)}</b> ${this.#e(i.type)} ${i.busy}/${i.limit} ${i.lend?"(presta)":""}
        <iswc-button data-action="test" data-value="${this.#e(i.id)}">Probar</iswc-button>
      </div>`).join("")||'<p class="value">Sin nodos dados de alta.</p>')}#g(e){let t=this.shadowRoot?.querySelector("iswc-data-grid");if(!t)return;let i=e.filter(s=>s.status!=="retirado").map(s=>({id:s.id,status:s.status,priority:s.priority,dependsOn:s.dependsOn.join(","),node:s.assignedNode??s.node??"",key:s.key??"",brief:s.brief.slice(0,80)}));t.columns=["id","status","priority","dependsOn","node","key","brief"].map(s=>({field:s,header:s})),t.rows=i,t.data=i}#f(){let e=this.shadowRoot?.querySelector("#api");e&&(e.innerHTML=this.#r.map(t=>`
      <div class="value"><code>${this.#e(t.method)} ${this.#e(t.path)}</code> \u2014 ${this.#e(t.description)}</div>`).join(""))}#e(e){return String(e??"").replace(/[&<>"']/g,t=>`&#${t.charCodeAt(0)};`)}};c(a,"QueuePanel");
