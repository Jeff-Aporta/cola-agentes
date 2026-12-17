import{define as c}from"https://cdn.jsdelivr.net/gh/Jeff-Aporta/is-webcomponents@cdada0caa90addd486967538e29685e0fb2ac17f/dist/cdn/core/iswc-element.min.mjs";import{IswcReactive as l}from"https://cdn.jsdelivr.net/gh/Jeff-Aporta/is-webcomponents@cdada0caa90addd486967538e29685e0fb2ac17f/dist/cdn/core/iswc-reactive.min.mjs";var r=":host{display:block;padding:1em;color:var(--iswc-text, inherit);font-family:var(--iswc-sans, inherit);font-size:1em}:host *{box-sizing:border-box}.bloque{display:grid;gap:.5em;border:.0625em solid var(--iswc-border, rgba(127, 127, 127, .25));border-radius:.5em;padding:.75em;margin-block-end:.75em}h2{margin:0;font-size:1.05em;font-weight:600}.fila{display:flex;gap:.75em;align-items:center;flex-wrap:wrap}.llave{display:grid;grid-template-columns:10em 1fr 12em;gap:.75em;align-items:center;padding-block:.35em}.cuotas{display:flex;gap:1em;align-items:center;flex-wrap:wrap}.dato{color:var(--iswc-text-soft, inherit);font-size:.9em}small{font-size:.85em;opacity:.8}input,textarea{font:inherit;color:inherit;background:transparent;border:.0625em solid var(--iswc-border, rgba(127, 127, 127, .25));border-radius:.25em;padding:.25em .5em}textarea{width:100%;min-height:4em;resize:vertical}code{font-size:.9em}.aviso{margin:0 0 .75em;padding:.5em .75em;border-radius:.35em;border:.0625em solid var(--iswc-color-warning, rgba(127, 127, 127, .25));background:var(--iswc-bg-soft, transparent);font-size:.9em}.aviso[hidden]{display:none}iswc-data-grid{display:block;width:100%}";var d=document.createElement("template");d.innerHTML=`
  <p id="aviso" class="aviso" hidden></p>
  <section class="bloque control">
    <h2>Control</h2>
    <div class="fila">
      <label>Tope en paralelo <input id="tope" type="number" min="0" size="4"></label>
      <iswc-button id="pausa">Pausa global</iswc-button>
      <span id="estado-pausa" class="dato"></span>
      <label>Token admin <input id="token" type="password" placeholder="si el servidor lo exige"></label>
    </div>
  </section>
  <section class="bloque franja" id="franja-sec" hidden>
    <h2>Franja autom\xE1tica</h2>
    <div class="fila">
      <label><input id="franja-activa" type="checkbox"> activa</label>
      <label>desde <input id="franja-desde" size="5"></label>
      <label>hasta <input id="franja-hasta" size="5"></label>
      <iswc-button id="franja-guardar">Guardar</iswc-button>
    </div>
  </section>
  <section class="bloque encolar">
    <h2>Encolar</h2>
    <textarea id="brief" placeholder="brief del agente"></textarea>
    <div class="fila">
      <label>prioridad <input id="prioridad" type="number" value="0" size="4"></label>
      <label>depende de <input id="depende" placeholder="t1,t2"></label>
      <label>nodo <input id="nodo" size="8"></label>
      <iswc-button id="encolar">Encolar</iswc-button>
    </div>
  </section>
  <section class="bloque llaves">
    <h2>Llaves</h2>
    <div id="llaves"></div>
  </section>
  <section class="bloque nodos">
    <h2>Nodos</h2>
    <div id="nodos"></div>
  </section>
  <section class="bloque cola">
    <h2>Cola</h2>
    <iswc-data-grid id="cola"></iswc-data-grid>
  </section>
  <section class="bloque api">
    <h2>API</h2>
    <div id="api"></div>
  </section>
`;var n=class extends l{static tag="cola-panel";static css=r;static template=d;static deps=["iswc-button","iswc-slider","iswc-tag","iswc-data-grid"];static observed=["api-base"];#n=null;#r=[];#s=null;onConnected(){this.#u(),this.#c(),this.#l()}onDisconnected(){this.#s?.close(),this.#s=null}get#d(){return(this.getAttribute("api-base")??"").replace(/\/+$/,"")}#o(e){return`${this.#d}${e}`}async#t(e,t={}){let a={"content-type":"application/json"},s=this.#a("#token");s&&(a.authorization=`Bearer ${s}`);let i=await fetch(this.#o(e),{method:"POST",headers:a,body:JSON.stringify(t)}),o=await i.json();if(!i.ok)throw new Error(String(o.error??i.status));return o}#c(){this.#s?.close(),this.#s=new EventSource(this.#o("/eventos")),this.#s.onmessage=e=>{this.#n=JSON.parse(e.data),this.#m()},this.#s.onerror=()=>{this.#i("Se perdi\xF3 el flujo de eventos con el servidor de la cola.")}}async#l(){try{let e=await fetch(this.#o("/api"));this.#r=await e.json(),this.#w()}catch(e){this.#i(`No se pudo leer la API del servidor: ${e instanceof Error?e.message:String(e)}`)}}#a(e){return this.shadowRoot?.querySelector(e)?.value??""}#i(e){let t=this.shadowRoot?.querySelector("#aviso");t&&(t.textContent=e,t.hidden=!1)}#u(){let e=this.shadowRoot;e&&(e.addEventListener("click",t=>{let a=t.target.closest?.("[data-accion]");a&&this.#p(a.dataset.accion??"",a.dataset.valor??"")}),e.addEventListener("change",t=>{let a=t.target.closest?.("iswc-slider[data-llave]");a&&this.#h(a.dataset.llave??"",a.dataset.k??"",Number(a.value))}),e.querySelector("#tope")?.addEventListener("change",()=>{this.#t("/tope",{tope:Number(this.#a("#tope"))})}),e.querySelector("#pausa")?.addEventListener("click",()=>{let t=this.shadowRoot?.querySelector("#estado-pausa")?.textContent==="pausada";this.#t("/pausa",{pausa:!t})}),e.querySelector("#franja-guardar")?.addEventListener("click",()=>{let t=this.shadowRoot?.querySelector("#franja-activa")?.checked??!1;this.#t("/franja",{activa:t,desde:this.#a("#franja-desde"),hasta:this.#a("#franja-hasta")})}),e.querySelector("#encolar")?.addEventListener("click",()=>{let t=this.#a("#depende").split(",").map(s=>s.trim()).filter(Boolean),a=this.#a("#nodo");this.#t("/cola",{brief:this.#a("#brief"),prioridad:Number(this.#a("#prioridad")),depende:t,nodo:a||null})}))}async#p(e,t){try{if(e==="suspender"&&await this.#t(`/llaves/${encodeURIComponent(t)}/suspender`),e==="reanudar"&&await this.#t(`/llaves/${encodeURIComponent(t)}/reanudar`,{forzar:!0}),e==="probar"){let a=await this.#t(`/nodos/${encodeURIComponent(t)}/probar`),s=a.ok===!0;this.#i(s?`Conexi\xF3n correcta con el nodo ${t}.`:`Sin conexi\xF3n con el nodo ${t}: ${String(a.error??a.codigo??"")}`)}}catch(a){this.#i(a instanceof Error?a.message:String(a))}}async#h(e,t,a){try{await this.#t(`/llaves/${encodeURIComponent(e)}/cota`,{[t]:a})}catch(s){this.#i(s instanceof Error?s.message:String(s))}}#m(){let e=this.#n,t=this.shadowRoot;if(!e||!t)return;let a=t.querySelector("#tope");a&&t.activeElement!==a&&(a.value=String(e.tope??""));let s=t.querySelector("#estado-pausa");s&&(s.textContent=e.pausaGlobal?"pausada":"activa"),this.#v(e.franja),this.#b(e.llaves),this.#f(e.nodos),this.#g(e.trabajos)}#v(e){let t=this.shadowRoot;if(!t)return;let a=t.querySelector("#franja-sec");if(a&&(a.hidden=!e,!!e&&!t.querySelector("#franja-sec")?.contains(t.activeElement))){let s=t.querySelector("#franja-activa");s&&(s.checked=!!e.activa);let i=t.querySelector("#franja-desde");i&&(i.value=e.desde);let o=t.querySelector("#franja-hasta");o&&(o.value=e.hasta)}}#b(e){let t=this.shadowRoot?.querySelector("#llaves");t&&(t.innerHTML=e.map(a=>`
      <div class="llave">
        <span class="dato"><b>${this.#e(a.nombre)}</b> <small>${this.#e(a.proveedor)}</small></span>
        <div class="cuotas">
          5 h <iswc-slider data-llave="${this.#e(a.nombre)}" data-k="cincoHoras" level="${a.uso.cincoHoras}" value="${a.cota.cincoHoras}" track="none" step="5" min="0" max="100"></iswc-slider>
          semana <iswc-slider data-llave="${this.#e(a.nombre)}" data-k="semanal" level="${a.uso.semanal}" value="${a.cota.semanal}" track="none" step="5" min="0" max="100"></iswc-slider>
        </div>
        <span>${a.suspension?`<iswc-tag>${this.#e(a.suspension.estado)}: ${this.#e(a.suspension.motivo)}</iswc-tag> <iswc-button data-accion="reanudar" data-valor="${this.#e(a.nombre)}">Reanudar</iswc-button>`:`<iswc-button data-accion="suspender" data-valor="${this.#e(a.nombre)}">Suspender</iswc-button>`}</span>
      </div>`).join("")||'<p class="dato">Sin llaves configuradas.</p>')}#f(e){let t=this.shadowRoot?.querySelector("#nodos");t&&(t.innerHTML=e.map(a=>`
      <div class="fila dato">
        <b>${this.#e(a.id)}</b> ${this.#e(a.tipo)} ${a.ocupados}/${a.tope} ${a.prestar?"(presta)":""}
        <iswc-button data-accion="probar" data-valor="${this.#e(a.id)}">Probar</iswc-button>
      </div>`).join("")||'<p class="dato">Sin nodos dados de alta.</p>')}#g(e){let t=this.shadowRoot?.querySelector("iswc-data-grid");if(!t)return;let a=e.filter(s=>s.estado!=="retirado").map(s=>({id:s.id,estado:s.estado,prioridad:s.prioridad,depende:s.depende.join(","),nodo:s.nodoAsignado??s.nodo??"",llave:s.llave??"",brief:s.brief.slice(0,80)}));t.columns=["id","estado","prioridad","depende","nodo","llave","brief"].map(s=>({field:s,header:s})),t.rows=a,t.data=a}#w(){let e=this.shadowRoot?.querySelector("#api");e&&(e.innerHTML=this.#r.map(t=>`
      <div class="dato"><code>${this.#e(t.metodo)} ${this.#e(t.ruta)}</code> \u2014 ${this.#e(t.descripcion)}</div>`).join(""))}#e(e){return String(e??"").replace(/[&<>"']/g,t=>`&#${t.charCodeAt(0)};`)}};c(n,"ColaPanel");
