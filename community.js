/* PastPost: community layer.
   Sign in (email link), profile, add a photo, community pins, reporting, and an admin review queue.
   Loaded after the main map script; uses its globals (map, L, dnav, dpanel, buildNav, openPanel, IC, esc, toast, closeDrawer, openDrawer). */
(function () {
  const SB = 'https://iurancbmhdizoafdhctq.supabase.co';
  const KEY = 'sb_publishable_bdXBpE0UULjIjYDNrHg83g_DsW0WUsb';
  const PUB = SB + '/storage/v1/object/public/uploads/';
  // Sign-in options shown on the login screen. Apple and Facebook turn on once they're set up in Supabase.
  const SSO = { apple: false, google: true, facebook: false };
  const ALOGO = '<svg width="18" height="18" viewBox="0 0 814 1000" aria-hidden="true"><path fill="#000" d="M788 340c-6 4-108 62-108 190 0 148 130 200 134 202-1 3-21 72-69 142-43 62-88 124-156 124s-86-40-164-40c-77 0-104 41-166 41s-106-57-156-128C44 788 0 668 0 554 0 371 119 274 236 274c62 0 114 41 153 41 37 0 95-43 166-43 27 0 124 2 188 93zM554 159c29-35 50-83 50-131 0-7-1-14-2-19-48 2-104 32-138 72-27 30-52 78-52 127 0 7 1 15 2 17 3 1 8 1 13 1 43 0 97-29 127-67z"/></svg>';
  const FLOGO = '<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path fill="#0866FF" d="M24 12a12 12 0 1 0-13.9 11.9v-8.4H7.1V12h3V9.4c0-3 1.8-4.7 4.5-4.7 1.3 0 2.7.2 2.7.2v2.9h-1.5c-1.5 0-2 .9-2 1.9V12h3.4l-.5 3.5h-2.9v8.4A12 12 0 0 0 24 12z"/><path fill="#fff" d="M16.7 15.5l.5-3.5h-3.4V9.7c0-1 .5-1.9 2-1.9h1.5V4.9s-1.4-.2-2.7-.2c-2.8 0-4.5 1.7-4.5 4.7V12h-3v3.5h3v8.4a12 12 0 0 0 3.7 0v-8.4z"/></svg>';
  const SUPPORT_ON = true; // set by build_pages.py when a Stripe link exists
  const NATIVE = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
  const APP_CB = 'com.petesamuel.pastpost://auth';
  const backTo = () => NATIVE ? APP_CB : location.origin + location.pathname;
  const C = { sb: null, user: null, prof: null, posts: [], layer: null, mode: 'archive', pending: 0 };
  const ADD = { kind: '', other: '', ymode: 'year', file: null, preview: '', title: '', year: '', approx: false, desc: '', rights: '', place: '', ll: null, method: '' };
  let KINDS = [['p', 'Photo'], ['c', 'Postcard'], ['i', 'Illustration or print'], ['m', 'Map'], ['b', 'Blueprint or plan'], ['d', 'Document'], ['f', 'Film or TV still']];
  const BUILTIN = new Set(['p', 'c', 'i', 'm', 'b', 'd', 'f', 'o']);
  // Types come from the post_types table once it exists: built-ins, Other, and any new type Pete approves.
  const typesReady = fetch(SB + '/rest/v1/post_types?select=code,label,sort&order=sort', { headers: { apikey: KEY } }).then(r => r.ok ? r.json() : null).then(rows => {
    if (!rows || !rows.length) return;
    KINDS = rows.map(t => [t.code, t.label]);
    const sel = document.getElementById('kind');   // the map's Type filter
    if (sel) rows.filter(t => !BUILTIN.has(t.code)).forEach(t => { if (!sel.querySelector(`option[value="${t.code}"]`)) sel.add(new Option(t.label, t.code)); });
  }).catch(() => {});
  const kindLabel = p => p.kind === 'o' ? (p.kind_other || 'Other') : ((KINDS.find(k => k[0] === p.kind) || [0, ''])[1]);
  const yearLabel = (p, around) => !p.year_taken ? '' : p.year_decade ? p.year_taken + 's' : (p.year_approx ? around : '') + p.year_taken;
  const DECADES = Array.from({ length: 19 }, (_, i) => 1830 + i * 10);
  const RIGHTS = [['own_photo', 'I took this photo'], ['family_photo', 'It is from my family’s collection'], ['permission', 'I have the owner’s permission'], ['public_domain', 'It is in the public domain']];
  const ICU = '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/></svg>';
  const ICP = '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="15" rx="2"/><circle cx="12" cy="12.5" r="3.5"/><path d="M8 5l1.5-2h5L16 5"/></svg>';
  const ICM = '<svg viewBox="0 0 24 24"><path d="M4 5h16v11H9l-5 4z"/><path d="M8 9h8M8 12.5h5"/></svg>';
  const ICSEND = '<svg viewBox="0 0 24 24"><path d="M20 4L3 11l7 2.5L12.5 21z"/><path d="M10 13.5L20 4"/></svg>';
  const ICS = '<svg viewBox="0 0 24 24"><path d="M12 3l2.5 5 5.5.8-4 3.9.9 5.5-4.9-2.6-4.9 2.6.9-5.5-4-3.9 5.5-.8z"/></svg>';

  // ---------- styles ----------
  document.head.insertAdjacentHTML('beforeend', `<style>
  .cf{display:grid;gap:12px;padding:8px 20px 20px}
  .cf label{display:grid;gap:5px;font-size:13px;font-weight:600;color:var(--ink)}
  .cf label small{font-weight:400;color:var(--muted)}
  .cf input[type=text],.cf input[type=email],.cf input[type=number],.cf input[type=url],.cf select,.cf textarea{width:100%;box-sizing:border-box;min-height:40px;border:1px solid var(--line);border-radius:12px;padding:9px 12px;font:inherit;font-size:15px;background:var(--paper);color:var(--ink)}
  .cf textarea{min-height:80px;resize:vertical}
  .cf .chk{display:flex;gap:8px;align-items:center;font-weight:400}
  .cf .row{display:flex;gap:8px;flex-wrap:wrap}
  .cf .note{font-size:13px;color:var(--muted);line-height:1.5;margin:0}
  .cf .ok{background:var(--soft);border-radius:12px;padding:12px;font-size:14px;line-height:1.5}
  .cf .err{color:#b3261e;font-size:13px}
  .cdrop{display:grid;place-items:center;gap:6px;border:2px dashed var(--line);border-radius:12px;min-height:150px;cursor:pointer;color:var(--muted);font-size:14px;text-align:center;overflow:hidden;background:var(--soft)}
  .cdrop svg{width:34px;height:34px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.cdrop img{width:100%;max-height:260px;object-fit:contain;background:#000}
  .cpill{display:inline-block;font-size:11.5px;font-weight:600;padding:2px 8px;border-radius:12px;background:var(--soft);color:var(--muted);margin-left:6px}
  .cpill.approved{background:#e3f4e8;color:#1b6b36}.cpill.rejected,.cpill.removed{background:#fbe4e2;color:#a3261d}
  #cpick{position:fixed;inset:0;z-index:3400;pointer-events:none}
  #cpick .x{position:absolute;left:50%;top:50%;width:34px;height:34px;margin:-34px 0 0 -17px}
  #cpick .bar{pointer-events:auto;position:absolute;left:12px;right:12px;bottom:calc(16px + env(safe-area-inset-bottom));max-width:440px;margin:0 auto;background:var(--paper);border-radius:12px;box-shadow:var(--shadow);padding:14px;display:grid;gap:10px;font-size:14px}
  #cpick .bar div{display:flex;gap:8px}
  #cmode{position:fixed;z-index:1000;left:50%;transform:translateX(-50%);bottom:calc(16px + env(safe-area-inset-bottom));display:flex;background:var(--paper);border-radius:12px;box-shadow:var(--shadow);padding:3px}
  #cmode button{border:0;background:none;font:600 13px Figtree,sans-serif;color:var(--muted);height:34px;padding:0 14px;border-radius:9px;cursor:pointer}
  #cmode button.on{background:var(--ink);color:var(--paper)}
  .pop .cby{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:4px 0 2px;padding-top:10px;border-top:1px solid var(--line)}
  .pop .cby [data-prof]{display:flex;align-items:center;gap:8px;border:0;background:none;padding:0;font:inherit;font-size:14px;font-weight:600;color:var(--ink);cursor:pointer;min-width:0}
  .pop .cby [data-prof] span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .pop .cby .crep{border:0;background:none;padding:6px 0;font:inherit;font-size:12.5px;color:var(--muted);cursor:pointer}
  .pop .cby .crep:hover{color:var(--ink)}
  .cpopw .leaflet-popup-content-wrapper{background:var(--paper);color:var(--ink)}
  .cpopw .leaflet-popup-content{width:min(calc(100vw - 48px),320px)!important}
  .cpop{padding:12px}
  .cpop .row{gap:10px}
  .cpop img{width:100%;max-height:220px;object-fit:cover;border-radius:12px;display:block;background:var(--soft)}
  .cpop b{display:block;margin:8px 0 2px;font-size:14px}.cpop span{font-size:12.5px;color:var(--muted)}
  .cpop .row{display:flex;justify-content:space-between;margin-top:8px;font-size:12.5px}
  .cpop button{border:0;background:none;color:var(--muted);font:inherit;font-size:12.5px;text-decoration:underline;cursor:pointer;padding:0}
  .cadm{padding:12px 20px}
  .cadm img{width:100%;max-height:240px;object-fit:contain;background:#000;border-radius:12px}
  .cadm b{display:block;margin-top:8px}.cadm p{margin:4px 0;font-size:13px;color:var(--muted)}
  .cadm .row{display:flex;gap:8px;margin-top:8px}
  .cmsg{padding:12px 20px;font-size:13.5px;line-height:1.45}
  .cmsg small{color:var(--muted);display:block}
  #cadd{position:fixed;inset:0;z-index:3500;background:var(--paper);display:flex;flex-direction:column}
  #cadd[hidden]{display:none}
  #cadd header{display:grid;grid-template-columns:44px 1fr 44px;align-items:center;height:calc(54px + env(safe-area-inset-top));padding:env(safe-area-inset-top) 6px 0;border-bottom:1px solid var(--line);font-weight:700;font-size:16px;text-align:center;color:var(--ink)}
  #cadd header button{width:44px;height:44px;border:0;background:none;color:var(--ink);cursor:pointer;display:grid;place-items:center;border-radius:12px}
  #cadd .cb{flex:1;overflow:auto;-webkit-overflow-scrolling:touch;width:100%;max-width:560px;margin:0 auto;padding-bottom:calc(24px + env(safe-area-inset-bottom))}
  .cfab{width:40px;height:40px;border-radius:12px;border:0;background:var(--accent,#f2b705);color:#1d1c1a;box-shadow:var(--shadow);display:grid;place-items:center;cursor:pointer;padding:0}
  .cfab:active{transform:scale(.96)}
  .cfab:focus-visible{outline:3px solid var(--ink);outline-offset:2px}
  .acts{flex-wrap:wrap}
  #cprof{position:fixed;inset:0;z-index:6000;background:rgba(0,0,0,.45);display:flex;align-items:flex-end;justify-content:center}
  #cprof[hidden]{display:none}
  #cprof .sh{background:var(--paper);color:var(--ink);width:100%;max-width:520px;max-height:92dvh;min-height:60dvh;border-radius:12px 12px 0 0;display:flex;flex-direction:column;padding-bottom:env(safe-area-inset-bottom)}
  @media (min-width:700px){#cprof{align-items:center}#cprof .sh{border-radius:12px;max-height:75vh}}
  #cprof header{display:flex;align-items:center;justify-content:center;position:relative;height:50px;border-bottom:1px solid var(--line);font-weight:700}
  #cprof header button{position:absolute;right:8px;top:7px;width:36px;height:36px;border:0;background:none;color:var(--ink);border-radius:12px;cursor:pointer;display:grid;place-items:center}
  #cprof .pb{overflow:auto;padding:16px}
  .ph{display:flex;gap:14px;align-items:center}.ph b{display:block;font-size:18px}.ph small{color:var(--muted);font-size:13px}
  .av.lg{width:64px;height:64px;font-size:26px;border-radius:50%;background:var(--soft);display:grid;place-items:center;font-weight:700;flex:none}
  .pbio{font-size:14px;line-height:1.5;margin:12px 0 0;white-space:pre-wrap}
  .pst{font-size:13px;color:var(--muted);margin:10px 0 0;display:flex;align-items:center;gap:6px}.pst svg{width:14px;height:14px}
  .pgrid{display:grid;grid-template-columns:repeat(3,1fr);gap:2px;margin:0 -16px}
  .phx{display:flex;align-items:center;gap:20px}
  .phx .pav{box-shadow:0 0 0 3px var(--paper),0 0 0 4px var(--line)}
  .phx .pstats{flex:1;display:flex;justify-content:space-around;gap:4px;margin:0}
  .phx .pstat{flex:1;background:none;border-radius:12px;padding:6px 2px;gap:0}
  .phx .pstat:not(:disabled):hover{background:var(--soft)}
  .phx .pstat b{font-size:19px;font-weight:700;line-height:1.15}
  .phx .pstat span{font-size:12.5px;color:var(--muted)}
  .pnm{font-size:19px;font-weight:700;line-height:1.25;margin:14px 0 0}
  .phd{font-size:14px;color:var(--muted);margin-top:1px}
  .pacts{display:flex;gap:8px;margin:14px 0 0}
  .pacts .fbtn{flex:1;width:auto;height:40px;border-radius:12px;font-size:14.5px;font-weight:600}
  .pshare{flex:0 0 40px;width:40px;height:40px;border-radius:12px;border:1px solid var(--line);background:var(--paper);color:var(--ink);display:grid;place-items:center;cursor:pointer;padding:0}
  .pshare svg,.pst svg,.ptabs svg{fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
  .pshare svg{width:18px;height:18px}
  .pgrid button{border:0;padding:0;aspect-ratio:1;background:var(--soft);cursor:pointer;overflow:hidden}
  .pgrid img{width:100%;height:100%;object-fit:cover;display:block}
  .pfoot{text-align:center;margin:16px 0 0}.pfoot button,.cpop [data-prof]{border:0;background:none;padding:0;font:inherit;color:inherit;cursor:pointer}
  .pfoot button{color:var(--muted);font-size:12.5px;text-decoration:underline}
  .cpop [data-prof]{font-weight:600;text-decoration:none!important;color:var(--ink)!important}
  .row2 .rm{margin-left:auto;flex:none}
  .ahead{display:flex;align-items:center;gap:14px;padding:16px 20px 8px}
  .ahead .av{width:52px;height:52px;border-radius:50%;background:var(--soft);color:var(--ink);display:grid;place-items:center;font-size:21px;font-weight:700;flex:0 0 52px}
  .ahead b{display:block;font-size:17px;line-height:1.3}.ahead span{font-size:14px;color:var(--muted)}
  .aset .ditem .v{margin-left:auto;color:var(--muted);font-size:14px;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:55%}
  .aset .ditem .chev{width:18px;height:18px;flex:0 0 18px;margin-left:auto;margin-right:-4px}.aset .ditem .v+.chev{margin-left:2px}
  .aset .ditem.red{color:#b3261e}
  .aset .ditem{white-space:nowrap}
  .cf .btn:disabled{opacity:.35;cursor:default}
  .cf input:disabled{color:var(--muted);background:var(--soft)}
  .uname{display:flex;align-items:center;border:1px solid var(--line);border-radius:12px;background:var(--paper);padding-left:12px;min-height:40px}
  .uname span{color:var(--muted);font-size:15px}
  .uname input{flex:1;min-width:0;border:0!important;background:none!important;min-height:38px!important;padding:9px 12px 9px 2px!important;font:inherit;font-size:15px;color:var(--ink);outline:none;box-shadow:none!important}
  .uname:focus-within{border-color:var(--ink);box-shadow:0 0 0 1px var(--ink)}
  .ustat{font-size:13px;color:var(--muted);margin-top:6px;min-height:18px}.ustat.good{color:#1b6b36}.ustat.bad{color:#b3261e}
  #cauth .uname{border-color:#b0b0b0;min-height:48px;padding-left:14px}#cauth .uname span{font-size:16px;color:#6a6a6a}#cauth .uname input{height:46px;font-size:16px}#cauth .uname:focus-within{border-color:#222;box-shadow:0 0 0 1px #222}
  #cauth .ustat{color:#6a6a6a}#cauth .ustat.good{color:#1b6b36}#cauth .ustat.bad{color:#c13515}
  #cauth .cl{display:block;font-size:13px;font-weight:600;margin:14px 0 6px}
  .pav{display:inline-grid;place-items:center;border-radius:50%;overflow:hidden;flex:none;vertical-align:middle;background:var(--soft)}
  .pav img{width:100%;height:100%;object-fit:cover;display:block}
  .pav svg{fill:none;stroke:#f6efe2;stroke-linecap:round;stroke-linejoin:round;display:block}
  .pav.ini{color:var(--ink);font-weight:700;line-height:1}
  .ditem .pav.mi{margin:-1.5px 0}
  .pedit{display:flex;flex-direction:column;align-items:center;gap:8px;padding:4px 0}
  .pavb{border:0;background:none;padding:0;cursor:pointer;border-radius:50%}
  .lnkb{border:0;background:none;padding:4px 0;font:inherit;font-size:14px;font-weight:600;color:var(--ink);cursor:pointer;text-decoration:underline;text-underline-offset:3px;justify-self:center}
  .cf .upl{display:grid;place-items:center;cursor:pointer;box-sizing:border-box;width:100%;font-size:15px;color:var(--ink)}
  .avgrid{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:4px;justify-items:center}
  .avgrid button{width:100%;max-width:52px;box-sizing:border-box}.avgrid .pav{width:100%!important;height:auto!important;aspect-ratio:1}.avgrid .pav svg{width:92%;height:92%}
  .avgrid button{border:0;background:none;padding:3px;border-radius:50%;cursor:pointer;box-shadow:0 0 0 2px transparent}
  .avgrid button.on{box-shadow:0 0 0 2px var(--ink)}
  .cmav,.cmn{border:0;background:none;padding:0;font:inherit;color:inherit;cursor:pointer}.cmav{border-radius:50%;align-self:flex-start}.cmn{font-weight:700;font-size:13.5px}
  .cpop [data-prof]{display:inline-flex;align-items:center;gap:6px}
  #cprof header .pback{left:8px;right:auto}
  .pstats{display:flex;gap:6px;margin:14px 0 12px}
  .pstat{flex:1;border:0;background:var(--soft);border-radius:12px;padding:9px 4px;font:inherit;color:var(--ink);cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:1px}
  .pstat:disabled{cursor:default;color:var(--ink)}.pstat b{font-size:16px;line-height:1.2}.pstat span{font-size:12.5px;color:var(--muted)}
  .fbtn{width:100%;box-sizing:border-box}
  .btn.sm{height:32px;padding:0 14px;font-size:13.5px;width:auto;flex:none}
  .flist{margin:-6px -16px}
  .frow{display:flex;align-items:center;gap:12px;padding:8px 16px;cursor:pointer}
  .frow:hover{background:var(--soft)}
  .frow .fn{flex:1;min-width:0}.frow .fn b{display:block;font-size:14.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.frow .fn span{display:block;font-size:13px;color:var(--muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .cask p{white-space:pre-line}
  .cf .note a{color:var(--ink)}
  .cdanger{border:0;background:none;padding:0;font:inherit;font-size:14px;color:#b3261e;cursor:pointer;text-decoration:underline}
  .cstats{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;padding:12px 20px}
  .cstats div{background:var(--soft);border-radius:12px;padding:10px;display:grid;gap:2px}
  .cstats b{font-size:20px}.cstats span{font-size:12px;color:var(--muted)}.cstats small{font-size:11px;color:#1b6b36}
  .cask{position:fixed;inset:0;z-index:7000;background:rgba(0,0,0,.45);display:flex;align-items:flex-end;justify-content:center;padding:0 8px calc(8px + env(safe-area-inset-bottom))}
  @media (min-width:700px){.cask{align-items:center}}
  .cask .box{width:100%;max-width:400px;display:grid;gap:8px}
  .cask .box>h3,.cask .box>p,.cask .box>textarea,.cask .opts{background:var(--paper);color:var(--ink)}
  .cask h3{margin:0;padding:16px 16px 0;border-radius:12px 12px 0 0;font-size:15px;text-align:center}
  .cask h3+p,.cask h3+.opts{margin-top:-8px}
  .cask p{margin:0;padding:6px 16px 14px;font-size:13px;color:var(--muted)!important;text-align:center;line-height:1.45}
  .cask textarea{margin-top:-8px;border:0;border-top:1px solid var(--line);padding:12px 16px;font:inherit;font-size:15px;resize:none}
  .cask .opts{margin-top:-8px;border-radius:0 0 12px 12px;overflow:hidden;display:grid}
  .cask .box>.opts:first-child{margin-top:0;border-radius:12px}
  .cask .opts button,.cask .cn{border:0;border-top:1px solid var(--line);background:var(--paper);color:#0a66c2;font:inherit;font-size:16px;height:50px;cursor:pointer}
  .cask .opts button.dg{color:#c62828;font-weight:600}
  .cask .cn{border:0;border-radius:12px;font-weight:600;color:var(--ink)}
  #ccm{position:fixed;inset:0;z-index:6000;background:rgba(0,0,0,.45);display:flex;align-items:flex-end;justify-content:center}
  #ccm[hidden]{display:none}
  #ccm .sh{background:var(--paper);color:var(--ink);width:100%;max-width:520px;max-height:80vh;border-radius:12px 12px 0 0;display:flex;flex-direction:column;padding-bottom:env(safe-area-inset-bottom)}
  @media (min-width:700px){#ccm{align-items:center}#ccm .sh{border-radius:12px;max-height:70vh}}
  #ccm header{display:flex;align-items:center;justify-content:center;position:relative;height:50px;border-bottom:1px solid var(--line);font-weight:700}
  #ccm header button{position:absolute;right:8px;top:7px;width:36px;height:36px;border:0;background:none;color:var(--ink);border-radius:12px;cursor:pointer;display:grid;place-items:center}
  #ccm .cl{flex:1;overflow:auto;padding:6px 0}
  .cm{display:flex;gap:10px;padding:10px 16px}
  .cm .av{width:32px;height:32px;border-radius:50%;background:var(--soft);display:grid;place-items:center;font-weight:700;font-size:13px;flex:none}
  .cmb{flex:1;min-width:0}.cmb b{font-size:13.5px}.cmb small{color:var(--muted);font-size:12px}
  .cmb p{margin:2px 0 0;font-size:14px;line-height:1.45;white-space:pre-wrap;word-wrap:break-word}
  .cma{display:flex;gap:12px;margin-top:4px}.cma button{border:0;background:none;padding:0;color:var(--muted);font:inherit;font-size:12px;font-weight:600;cursor:pointer}
  #ccm footer{border-top:1px solid var(--line);padding:10px 12px}
  .cin{display:flex;gap:8px;align-items:flex-end}
  .cin textarea{flex:1;resize:none;border:1px solid var(--line);border-radius:12px;padding:9px 14px;font:inherit;font-size:15px;max-height:120px;background:var(--paper);color:var(--ink)}
  .cin button{border:0;background:none;color:#0a66c2;font:inherit;font-weight:700;font-size:15px;padding:9px 6px;cursor:pointer}
  .cin button:disabled{color:var(--muted);opacity:.6;cursor:default}
  .cfoot-login{width:100%;height:44px;border:0;border-radius:12px;background:var(--ink);color:var(--paper);font:inherit;font-weight:600;cursor:pointer}
  #cauth{position:fixed;inset:0;z-index:6100;background:rgba(0,0,0,.5);display:flex;align-items:center;justify-content:center;padding:16px}
  #cauth[hidden]{display:none}
  #cauth .box{background:#fff;color:#222;width:100%;max-width:420px;border-radius:12px;box-shadow:0 10px 40px rgba(0,0,0,.25);overflow:hidden;font-family:Figtree,system-ui,sans-serif}
  #cauth header{position:relative;display:flex;align-items:center;justify-content:center;height:56px;border-bottom:1px solid #ebebeb;font-weight:700;font-size:16px}
  #cauth header button{position:absolute;left:12px;top:10px;width:36px;height:36px;border:0;background:none;border-radius:12px;cursor:pointer;display:grid;place-items:center}
  #cauth header button:hover{background:#f2f2f2}
  #cauth .in{padding:24px}
  #cauth h2{font-size:22px;margin:0 0 6px;font-weight:700}
  #cauth p{margin:0 0 18px;font-size:14px;color:#6a6a6a;line-height:1.45}
  .sso{display:grid;gap:10px}
  .gbtn-g{display:flex;align-items:center;justify-content:center;gap:10px;width:100%;height:44px;border:1px solid #747775;border-radius:12px;background:#fff;color:#1f1f1f;font:500 14px Roboto,Arial,sans-serif;cursor:pointer}
  .gbtn-g:hover{background:#f8f9fa;box-shadow:0 1px 2px rgba(60,64,67,.3)}
  .gbtn-g svg{width:20px;height:20px}
  #cauth .or{display:flex;align-items:center;gap:12px;margin:18px 0;color:#6a6a6a;font-size:12px}
  #cauth .or:before,#cauth .or:after{content:"";flex:1;height:1px;background:#ebebeb}
  #cauth input{width:100%;box-sizing:border-box;height:48px;border:1px solid #b0b0b0;border-radius:12px;padding:0 14px;font:inherit;font-size:16px}
  #cauth input:focus{outline:none;border-color:#222;box-shadow:0 0 0 1px #222}
  #cauth .pri{width:100%;height:48px;margin-top:12px;border:0;border-radius:12px;background:#1d1c1a;color:#fff;font:inherit;font-weight:600;font-size:15px;cursor:pointer}
  #cauth .pri:disabled{opacity:.5}
  #cauth .fine{font-size:12px;color:#6a6a6a;margin:16px 0 0;line-height:1.5}
  #cauth .fine a,#cauth p a{color:#222}
  #cauth .err{color:#c13515;font-size:13px;margin-top:8px}
  #cauth .lnk{border:0;background:none;padding:0;font:inherit;font-size:14px;font-weight:600;text-decoration:underline;cursor:pointer;color:#222}
  html[data-theme=dark] #cauth .box{background:var(--paper);color:var(--ink)}
  html[data-theme=dark] #cauth header{border-bottom-color:var(--line)}html[data-theme=dark] #cauth header button{color:var(--ink)}html[data-theme=dark] #cauth header button svg{stroke:currentColor}html[data-theme=dark] #cauth header button:hover{background:var(--soft)}
  html[data-theme=dark] #cauth p,html[data-theme=dark] #cauth .fine,html[data-theme=dark] #cauth .or{color:var(--muted)}
  html[data-theme=dark] #cauth .or:before,html[data-theme=dark] #cauth .or:after{background:var(--line)}
  html[data-theme=dark] #cauth input{background:var(--soft);color:var(--ink);border-color:#55555b}html[data-theme=dark] #cauth input:focus{border-color:var(--ink);box-shadow:0 0 0 1px var(--ink)}
  html[data-theme=dark] #cauth .pri{background:var(--ink);color:var(--paper)}
  html[data-theme=dark] #cauth .fine a,html[data-theme=dark] #cauth p a,html[data-theme=dark] #cauth .lnk,html[data-theme=dark] #cauth p b{color:var(--ink)!important}
  html[data-theme=dark] .gbtn-g{background:#131314;border-color:#8e918f;color:#e3e3e3}html[data-theme=dark] .gbtn-g:hover{background:#1f1f21}
  @media (max-width:560px){#cauth{align-items:flex-end;padding:0}#cauth .box{max-width:none;border-radius:12px 12px 0 0;padding-bottom:env(safe-area-inset-bottom)}}
  @media (prefers-reduced-motion:reduce){#cmode button{transition:none}}
  .ptabs{display:flex;gap:0;margin:18px -16px 2px;border-bottom:1px solid var(--line);background:none;padding:0;border-radius:0}
  .ptabs button{flex:1;height:46px;border:0;border-bottom:2px solid transparent;margin-bottom:-1px;border-radius:0;background:transparent;color:var(--muted);font:inherit;font-size:13.5px;font-weight:600;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:6px}
  .ptabs svg{width:18px;height:18px}
  .ptabs button.on{color:var(--ink);border-bottom-color:var(--ink);box-shadow:none;background:transparent}
  .ptabs button small{color:var(--muted);font-weight:500;margin-left:0}
  .pnote{font-size:12.5px;color:var(--muted);margin:10px 0 0;text-align:center}
  .nb{margin-left:auto;min-width:20px;height:20px;padding:0 6px;border-radius:10px;background:#e63946;color:#fff;font-size:12px;font-weight:700;line-height:20px;text-align:center;box-sizing:border-box}
  .pacts .nb{margin-left:4px;display:inline-block;vertical-align:1px}
  #menuBtn{position:relative}
  #menuBtn.hasn::after{content:"";position:absolute;top:7px;right:7px;width:9px;height:9px;border-radius:50%;background:#e63946;box-shadow:0 0 0 2px var(--paper,#fff)}
  .dmload{display:grid;place-items:center;padding:48px 0}
  .dmload .spin{border-color:var(--line);border-top-color:var(--ink);box-shadow:none}
  .dmempty{text-align:center;padding:40px 16px;color:var(--muted)}
  .dmempty svg{width:44px;height:44px;fill:none;stroke:var(--ink);stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round}
  .dmempty b{display:block;color:var(--ink);font-size:17px;margin:10px 0 4px}
  .dmempty p{margin:0;font-size:14px;line-height:1.5}
  .dml{margin:-8px -16px}
  .dmr{display:flex;align-items:center;gap:12px;width:100%;padding:10px 16px;border:0;background:none;color:var(--ink);text-align:left;cursor:pointer;font:inherit}
  .dmr:hover{background:var(--soft)}
  .dmr .fn{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}
  .dmr .fn b{font-size:15px;font-weight:600}
  .dmr .fn>span{display:flex;gap:4px;font-size:13.5px;color:var(--muted);min-width:0}
  .dmr .fn em{font-style:normal;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}
  .dmr .fn small{flex:none;font-size:13.5px}
  .dmr.un .fn b,.dmr.un .fn em{font-weight:700;color:var(--ink)}
  .udot{flex:none;width:10px;height:10px;border-radius:50%;background:#e63946}
  .dmt{display:flex;flex-direction:column;min-height:100%}
  .dmwho{display:flex;flex-direction:column;align-items:center;gap:4px;border:0;background:none;color:var(--ink);cursor:pointer;padding:8px 0 18px;font:inherit}
  .dmwho b{font-size:16px;margin-top:6px}
  .dmwho span{font-size:13px;color:var(--muted)}
  .dmm{display:flex;flex-direction:column;gap:2px;padding-bottom:8px}
  .dmday{align-self:center;font-size:12px;color:var(--muted);margin:12px 0 6px}
  .dmnote{text-align:center;color:var(--muted);font-size:14px;line-height:1.5;margin:16px 8px}
  .bub{max-width:78%;align-self:flex-start;background:var(--soft);color:var(--ink);padding:9px 13px;border-radius:18px;font-size:15px;line-height:1.4;white-space:pre-wrap;overflow-wrap:anywhere;cursor:pointer}
  .bub.me{align-self:flex-end;background:var(--ink);color:var(--paper)}
  .bub.end{margin-bottom:6px}
  .bub.tmp{opacity:.55}
  .dmseen{align-self:flex-end;font-size:12px;color:var(--muted);margin:-2px 4px 4px}
  .dmc{display:flex;align-items:flex-end;gap:8px;padding:10px 12px;border-top:1px solid var(--line);background:var(--paper)}
  .dmc textarea{flex:1;resize:none;border:1px solid var(--line);border-radius:20px;padding:9px 14px;font:inherit;font-size:16px;line-height:1.35;max-height:120px;background:var(--paper);color:var(--ink);box-sizing:border-box}
  .dmc button{flex:none;width:40px;height:40px;border-radius:50%;border:0;background:var(--accent,#f2b705);color:#1d1c1a;display:grid;place-items:center;cursor:pointer;padding:0}
  .dmc button:disabled{opacity:.4;cursor:default}
  .dmc button svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;margin:1px 1px 0 0}
  #cprof .pcont .empty{text-align:center;padding:28px 12px;color:var(--muted)}
  .done{display:flex;flex-direction:column;align-items:center;text-align:center;padding:36px 24px 24px;gap:6px}
  .done .dk{width:56px;height:56px;border-radius:50%;background:#1b6b36;color:#fff;display:flex;align-items:center;justify-content:center;margin-bottom:10px}
  .done .dk svg{width:28px;height:28px;fill:none;stroke:currentColor;stroke-width:2.6;stroke-linecap:round;stroke-linejoin:round}
  .done h3{margin:0;font-size:20px;font-weight:700}
  .done p{margin:0 0 14px;font-size:14.5px;line-height:1.5;color:var(--muted);max-width:320px}
  .done .row{display:flex;gap:8px;flex-wrap:wrap;justify-content:center}
  #cnotice{position:fixed;z-index:4200;left:50%;top:calc(12px + env(safe-area-inset-top));transform:translateX(-50%);width:min(420px,calc(100vw - 20px));background:var(--paper);color:var(--ink);border-radius:12px;box-shadow:0 8px 30px rgba(0,0,0,.22);padding:12px 12px 12px 14px;display:flex;gap:12px;align-items:center}
  #cnotice .ni{flex:0 0 36px;width:36px;height:36px;border-radius:12px;display:flex;align-items:center;justify-content:center;background:#e3f4e8;color:#1b6b36}
  #cnotice.bad .ni{background:#fbe4e2;color:#a3261d}
  #cnotice .ni svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round}
  #cnotice .nt{flex:1;min-width:0;font-size:13.5px;line-height:1.4}#cnotice .nt b{display:block;font-size:14px}
  #cnotice .btn{height:34px;padding:0 12px;font-size:13px;flex:none}
  #cnotice .nx{flex:none;width:30px;height:30px;border:0;background:none;color:var(--muted);border-radius:12px;cursor:pointer;display:flex;align-items:center;justify-content:center}
  #cnotice .nx svg{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:2.2;stroke-linecap:round}
  html[data-theme=dark] #cnotice .ni{background:#1f3a28;color:#8fd6a5}html[data-theme=dark] #cnotice.bad .ni{background:#4a2421;color:#f2a49c}
  </style>`);


  // ---------- standard confirm / choice sheet (replaces browser confirm and prompt boxes) ----------
  function ask(o) {
    return new Promise(res => {
      const el = document.createElement('div'); el.className = 'cask'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
      const opts = o.options || [{ label: o.ok || 'OK', value: true, danger: o.danger }];
      el.innerHTML = `<div class="box">${o.title ? `<h3>${esc(o.title)}</h3>` : ''}${o.message ? `<p>${esc(o.message)}</p>` : ''}
        ${o.input ? `<textarea rows="2" maxlength="300" placeholder="${esc(o.input.placeholder || '')}">${esc(o.input.value || '')}</textarea>` : ''}
        <div class="opts">${opts.map((x, i) => `<button type="button" data-i="${i}" class="${x.danger ? 'dg' : ''}">${esc(x.label)}</button>`).join('')}</div>
        ${o.info ? '' : '<button type="button" class="cn">Cancel</button>'}</div>`;
      document.body.appendChild(el);
      const done = v => { el.remove(); document.removeEventListener('keydown', key, true); res(v); };
      const key = e => { if (e.key === 'Escape') { e.stopPropagation(); done(null); } };
      document.addEventListener('keydown', key, true);
      el.addEventListener('click', e => {
        if (e.target === el || e.target.closest('.cn')) return done(null);
        const b = e.target.closest('[data-i]'); if (!b) return;
        const v = opts[+b.dataset.i].value; const ta = el.querySelector('textarea');
        done(o.input ? { value: v, text: ta.value.trim() } : v);
      });
      setTimeout(() => (el.querySelector('textarea') || el.querySelector('[data-i]')).focus(), 30);
    });
  }

  // ---------- supabase ----------
  function loadSB() {
    if (C.sbP) return C.sbP;
    C.sbP = new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'vendor/supabase.js'; s.onload = res; s.onerror = rej; document.head.appendChild(s); })
      .then(() => {
        C.sb = supabase.createClient(SB, KEY, { auth: { persistSession: true, detectSessionInUrl: true, flowType: 'implicit' } });
        C.sb.auth.onAuthStateChange((ev, session) => { C.user = session ? session.user : null; if (C.user) loadProfile(); else { C.prof = null; refreshNav(); } });
        return C.sb.auth.getSession().then(({ data }) => { C.user = data.session ? data.session.user : null; if (C.user) return loadProfile(); });
      }).then(() => C.sb);
    return C.sbP;
  }
  async function loadProfile() {
    const { data } = await C.sb.from('profiles').select('*').eq('id', C.user.id).single();
    C.prof = data;
    if (C.prof && AUTO_NAME.test(C.prof.username || '')) setTimeout(pickName, 0);
    adminCount(); unreadCount();
    refreshNav(); syncDown(); notifyStatus();
    if (location.hash.includes('access_token')) { history.replaceState(null, '', location.pathname + location.search); toast('You’re signed in'); }
    if (!C.resumed) { C.resumed = true; resumeAfterLogin(); }
  }
  function refreshNav() { if (!dpanel.hidden) return; buildNav(); }
  const BLK = { get() { try { return JSON.parse(localStorage.getItem('cblocked') || '[]'); } catch (e) { return []; } }, has(id) { return this.get().includes(id); },
    add(id) { const a = this.get(); if (!a.includes(id)) a.push(id); try { localStorage.setItem('cblocked', JSON.stringify(a)); } catch (e) {} if (typeof touchPrefs === 'function') touchPrefs(); } };
  const signedIn = () => !!C.user || hasSession();
  // Remember the photo someone was looking at when a like, save or comment asked them to log in,
  // so after logging in (by code, email link or Google) they land back on it and the action finishes.
  function remember(act, cur) {
    try { cur = cur || (window.PP_curShot && window.PP_curShot()); if (!cur || !window.PP_shareHash) return;
      localStorage.setItem('pp.resume', JSON.stringify({ h: window.PP_shareHash(cur), act, t: Date.now() })); } catch (e) {}
  }
  function resumeAfterLogin() {
    let r = null; try { r = JSON.parse(localStorage.getItem('pp.resume') || 'null'); localStorage.removeItem('pp.resume'); } catch (e) {}
    const fresh = C.user && C.user.last_sign_in_at && Date.now() - Date.parse(C.user.last_sign_in_at) < 15 * 60e3;
    if (!r || !r.h || !fresh || Date.now() - r.t > 3600e3 || !window.PP_resume) return;
    closeAuth(true); setTimeout(() => window.PP_resume(r.h, r.act), 300);
  }
  function hasSession() { try { return Object.keys(localStorage).some(k => k.startsWith('sb-') && k.endsWith('-auth-token')); } catch (e) { return false; } }
  // public reads without the SDK
  const rest = (path) => fetch(SB + '/rest/v1/' + path, { headers: { apikey: KEY } }).then(r => r.ok ? r.json() : []);

  // ---------- menu ----------
  const _buildNav = buildNav;
  buildNav = function () {
    _buildNav();
    const who = C.prof ? (C.prof.display_name || '@' + C.prof.username) : '';
    const top = `<button class="ditem" data-p="account">${C.prof ? avatar(C.prof, 24, 'mi') : ICU}${C.user ? esc(who) : 'Log in or sign up'}</button>
      ${C.user && C.dm !== false ? `<button class="ditem" data-p="messages">${ICM}Messages${C.unread ? `<span class="nb" aria-label="${C.unread} unread">${C.unread > 99 ? '99+' : C.unread}</span>` : ''}</button>` : ''}
      ${C.prof && C.prof.role === 'admin' ? `<div class="dhd">Admin</div><a class="ditem" href="admin/">${ICS}Admin console${C.adminN ? `<span class="nb" aria-label="${C.adminN} need a look">${C.adminN > 99 ? '99+' : C.adminN}</span>` : ''}</a>` : ''}`;
    dnav.insertAdjacentHTML('afterbegin', top);
    const IOS = NATIVE && window.Capacitor.getPlatform && window.Capacitor.getPlatform() === 'ios';
    if (SUPPORT_ON && !IOS) { const item = `<a class="ditem" href="support/">${IC.heart || ''}Support PastPost</a>`; const h = [...dnav.querySelectorAll('.dhd')].find(x => /help and info/i.test(x.textContent)); if (h) h.insertAdjacentHTML('afterend', item); else { const f = dnav.querySelector('.dfoot'); (f || dnav).insertAdjacentHTML(f ? 'beforebegin' : 'beforeend', item); } } // first item under Help and info
  };
  const _openPanel = openPanel;
  openPanel = function (p) {
    document.getElementById('dback').onclick = showNav;
    if (p === 'addphoto') { openAdd(); return; }
    if (['saved', 'liked', 'places'].includes(p) && !signedIn()) { openAuth(p); return; }
    if (p === 'account' && !C.user && !hasSession()) { openAuth(''); return; }
    if (p === 'admin') { location.href = 'admin/'; return; }
    if (p === 'messages') { closeDrawer(); openInbox(); return; }
    if (p === 'account') {
      const body = dpanel.querySelector('.dbody'), title = dpanel.querySelector('.back span');
      dnav.hidden = true; dpanel.hidden = false;
      body.innerHTML = '<p class="empty">Loading…</p>';
      loadSB().then(() => accountPanel(body, title))
        .catch(() => { body.innerHTML = '<p class="empty">Couldn’t connect. Check your connection and try again.</p>'; });
      return;
    }
    _openPanel(p);
  };

  // ---------- account ----------
  const GLOGO = '<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>';
  const XICO = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="#222" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  let AUTH = null;
  // What the login screen says depends on why it opened, like other apps do
  const AUTH_CTX = {
    post: { title: 'Post your photos of the city', text: 'Log in to post your own photos and pin them to the corner where they were taken.' },
    like: { title: 'Like what you find', text: 'Log in to like photos and find all of them again in one place.' },
    liked: { title: 'Your liked photos', text: 'Log in to like photos and see them here on any device.' },
    save: { title: 'Save it for later', text: 'Log in to save photos and find them again on your phone or computer.' },
    saved: { title: 'Your saved photos', text: 'Log in to save photos and see them here on any device.' },
    places: { title: 'Save your addresses', text: 'Log in to save places you care about, like home or a block you love, and jump back to them.' },
    report: { title: 'Report a problem', text: 'Log in to report a photo, comment or profile. Rights holders can also use the <a href="contact/#removal">removal request form</a> without an account.' },
    follow: { title: 'Follow people you like', text: 'Log in to follow people and keep up with the photos they post.' },
    comment: { title: 'Join the conversation', text: 'Log in to comment on posts and share what you know about a place.' },
    '': { title: 'Welcome to PastPost', text: 'Log in to post your own photos of the city and see them on the map.' }
  };
  function openAuth(why) {
    const cx = AUTH_CTX[why] || Object.assign({}, AUTH_CTX[''], why ? { text: why } : {});
    closeDrawer();
    if (!AUTH) {
      AUTH = document.createElement('div'); AUTH.id = 'cauth'; AUTH.setAttribute('role', 'dialog'); AUTH.setAttribute('aria-modal', 'true'); AUTH.setAttribute('aria-label', 'Log in or sign up');
      document.body.appendChild(AUTH);
      AUTH.addEventListener('click', e => { if (e.target === AUTH) closeAuth(); });
      document.addEventListener('keydown', e => { if (e.key === 'Escape' && AUTH && !AUTH.hidden) closeAuth(); });
    }
    AUTH.hidden = false;
    AUTH.innerHTML = `<div class="box"><header><button type="button" data-x aria-label="Close">${XICO}</button>Log in or sign up</header><div class="in">
      <h2>${cx.title}</h2>
      <p>${cx.text}</p>
      <div class="sso">${SSO.apple ? `<button type="button" class="gbtn-g" data-sso="apple">${ALOGO}<span>Continue with Apple</span></button>` : ''}${SSO.google ? `<button type="button" class="gbtn-g" data-sso="google">${GLOGO}<span>Continue with Google</span></button>` : ''}${SSO.facebook ? `<button type="button" class="gbtn-g" data-sso="facebook">${FLOGO}<span>Continue with Facebook</span></button>` : ''}</div>
      <div class="or">or</div>
      <label for="cEmail" style="position:absolute;left:-9999px">Email</label>
      <input type="email" id="cEmail" autocomplete="email" placeholder="Email" inputmode="email">
      <button type="button" class="pri" data-email>Continue with email</button>
      <div class="err" id="cErr" role="alert"></div>
      <p class="fine">New to PastPost? Continuing creates your free account. No password needed.</p>
      <p class="fine">By continuing, you agree to the <a href="terms/">Terms of Use</a> and acknowledge the <a href="privacy/">Privacy Policy</a>.</p>
    </div></div>`;
    AUTH.querySelector('[data-x]').onclick = closeAuth;
    AUTH.querySelectorAll('[data-sso]').forEach(b => b.onclick = async () => {
      await loadSB();
      const { data, error } = await C.sb.auth.signInWithOAuth({ provider: b.dataset.sso, options: { redirectTo: backTo(), skipBrowserRedirect: NATIVE } });
      if (error) { AUTH.querySelector('#cErr').textContent = error.message; return; }
      if (NATIVE && data && data.url) window.Capacitor.Plugins.Browser.open({ url: data.url, presentationStyle: 'popover' });
    });
    const go = async () => {
      const email = AUTH.querySelector('#cEmail').value.trim(), errEl = AUTH.querySelector('#cErr'), btn = AUTH.querySelector('[data-email]');
      if (!/^\S+@\S+\.\S+$/.test(email)) { errEl.textContent = 'Enter a valid email address.'; return; }
      btn.disabled = true; errEl.textContent = '';
      await loadSB();
      const { error } = await C.sb.auth.signInWithOtp({ email, options: { emailRedirectTo: backTo() } });
      btn.disabled = false;
      if (error) { errEl.textContent = /rate limit/i.test(error.message) ? 'We can\u2019t send more emails right now. Try Continue with Google, or try again later.' : error.message; return; }
      AUTH.querySelector('.in').innerHTML = `<h2>Check your email</h2><p>We sent a sign-in link and a 6-digit code to <b>${esc(email)}</b>. Tap the link, or enter the code here. It can take a minute, and might land in spam.</p><input type="text" id="cCode" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="6-digit code" style="text-align:center;font-size:20px"><button type="button" class="pri" data-code>Sign in</button><div class="err" id="cErr" role="alert"></div><p class="fine"><button type="button" class="lnk" data-back>Use a different email</button></p>`;
      const codeEl = AUTH.querySelector('#cCode'), codeBtn = AUTH.querySelector('[data-code]');
      const verify = async () => {
        const token = codeEl.value.replace(/\D/g, ''), err = AUTH.querySelector('#cErr');
        if (token.length !== 6) { err.textContent = 'Enter the 6-digit code from the email.'; return; }
        codeBtn.disabled = true; err.textContent = '';
        const { error } = await C.sb.auth.verifyOtp({ email, token, type: 'email' });
        codeBtn.disabled = false;
        if (error) { err.textContent = /expired|invalid/i.test(error.message) ? 'That code didn\u2019t work or has expired. Check the newest email, or go back and send a new one.' : error.message; return; }
        closeAuth();
      };
      codeBtn.onclick = verify;
      codeEl.oninput = () => { codeEl.value = codeEl.value.replace(/\D/g, '').slice(0, 6); codeEl.style.letterSpacing = codeEl.value ? '6px' : ''; if (codeEl.value.length === 6) verify(); };
      setTimeout(() => codeEl.focus(), 50);
      AUTH.querySelector('[data-back]').onclick = () => openAuth(why);
    };
    AUTH.querySelector('[data-email]').onclick = go;
    AUTH.querySelector('#cEmail').onkeydown = e => { if (e.key === 'Enter') go(); };
    if (!(window.matchMedia && matchMedia('(pointer:coarse)').matches)) setTimeout(() => { const f = AUTH.querySelector('[data-sso]'); if (f) f.focus(); }, 50);
  }
  function closeAuth(force) { if (!AUTH || (AUTH.dataset.lock && force !== true)) return; delete AUTH.dataset.lock; AUTH.hidden = true; }
  function signInForm(body, why) { showNavSafe(); openAuth(why); }
  function showNavSafe() { try { document.getElementById('dback').click(); } catch (e) {} }

  // Vintage avatars: [label, color, transform that centers the drawing, its scale, line art]
  const AVS = {
    tophat: ["Top hat", '#3d4a5c', 'translate(1.78 2.83) scale(0.926)', 0.9259, '<path d="M18.5 31.5C18 25 17.6 18 18.2 12.6c3.6-1.3 8-1.3 11.6 0 .6 5.4.2 12.4-.3 18.9"/><path d="M18.3 26.6c3.8 1.1 7.6 1.1 11.4 0"/><path d="M10.5 29.5c2.5 3.6 8 4.6 13.5 4.6s11-1 13.5-4.6"/>'],
    bowler: ["Bowler hat", '#6b4f3a', 'translate(3.31 3.27) scale(0.862)', 0.8621, '<path d="M15.5 30.5c-.6-8.6 3.2-14.2 8.5-14.2s9.1 5.6 8.5 14.2"/><path d="M15.7 26.6c5.4 1.4 11.2 1.4 16.6 0"/><path d="M9.5 29.8c3.2 3.6 8.6 4.7 14.5 4.7s11.3-1.1 14.5-4.7"/><path d="M24 16.3c0-1.4.6-2.4 1.6-2.7"/>'],
    bowtie: ["Bow tie", '#8a3b3b', 'translate(-1.05 -1.05) scale(1.044)', 1.0438, '<path d="M21.6 24c-3.6-4-8.4-6.6-10.8-5.2-2.2 1.3-2.2 9.1 0 10.4 2.4 1.4 7.2-1.2 10.8-5.2z"/><path d="M26.4 24c3.6-4 8.4-6.6 10.8-5.2 2.2 1.3 2.2 9.1 0 10.4-2.4 1.4-7.2-1.2-10.8-5.2z"/><path d="M24 21.2c1.9 0 2.6 1.3 2.6 2.8s-.7 2.8-2.6 2.8-2.6-1.3-2.6-2.8.7-2.8 2.6-2.8z"/>'],
    lamp: ["Street lamp", '#2f4858', 'translate(4.58 4.54) scale(0.809)', 0.8091, '<path d="M24 39.5V22.5"/><path d="M19.5 39.5h9"/><path d="M20.2 22.5h7.6l1.6-6.3H18.6z"/><path d="M17.6 16.2c1.4-3.2 3.8-4.8 6.4-4.8s5 1.6 6.4 4.8"/><path d="M24 11.4c0-1.6.9-2.8 2.2-2.8 1 0 1.6.7 1.6 1.5"/><path d="M24 27.5c-2.4 0-4.4 1.2-4.4 3 0 1 .8 1.7 1.7 1.7"/>'],
    watch: ["Pocket watch", '#8a6d3b', 'translate(-1.12 0.86) scale(0.977)', 0.9766, '<circle cx="22.5" cy="27" r="9.5"/><path d="M22.5 17.5v-2.2"/><path d="M22.5 15.3c-1.6 0-2.5-1-2.5-2.2s.9-2.2 2.5-2.2 2.5 1 2.5 2.2"/><path d="M25 13.1c4.4-3.3 12.6-2.6 13.4 3.3.5 3.6-2.6 5.4-4.6 3.8"/><path d="M22.5 21.5V27l3.6 2.4"/>'],
    mustache: ["Handlebar mustache", '#4a3b33', 'translate(0.09 1.18) scale(0.996)', 0.9964, '<path d="M24 22.6c-2.8-2.8-7.6-3.2-10.4 0-1.4 1.6-3.4 2.2-4.6 1.1-1-.9-.6-2.6.8-2.6"/><path d="M24 22.6c-2.4 3.4-7.2 4.2-10.4 0"/><path d="M24 22.6c2.8-2.8 7.6-3.2 10.4 0 1.4 1.6 3.4 2.2 4.6 1.1 1-.9.6-2.6-.8-2.6"/><path d="M24 22.6c2.4 3.4 7.2 4.2 10.4 0"/>'],
    bicycle: ["Penny-farthing", '#7a4b4b', 'translate(5.11 4.52) scale(0.799)', 0.7987, '<circle cx="19" cy="26" r="11"/><circle cx="36.5" cy="34.2" r="2.8"/><path d="M19 26l2.4-13.2"/><path d="M18.6 12.8c2.2-1.4 5-1.4 7 .2"/><path d="M23.4 13c5.4 2.2 10 10.2 11.8 18.6"/>'],
    trolley: ["Trolley car", '#9c5a3c', 'translate(3.87 4.54) scale(0.839)', 0.8389, '<path d="M12.5 33.5h23c1.4 0 2.5-1.1 2.5-2.5v-9.5c0-2.8-2.2-5-5-5H15c-2.8 0-5 2.2-5 5V31c0 1.4 1.1 2.5 2.5 2.5z"/><path d="M10.5 24h27"/><path d="M17 16.5v7.5M24 16.5v7.5M31 16.5v7.5"/><circle cx="16.5" cy="36.2" r="1.9"/><circle cx="31.5" cy="36.2" r="1.9"/><path d="M24 16.5c-1.2-3.6-3.8-6.6-7.4-8.2"/>'],
    camera: ["Box camera", '#3f3f46', 'translate(2.57 1.59) scale(0.893)', 0.8929, '<path d="M13.2 18h21.6c1.8 0 3.2 1.4 3.2 3.2v11.6c0 1.8-1.4 3.2-3.2 3.2H13.2c-1.8 0-3.2-1.4-3.2-3.2V21.2c0-1.8 1.4-3.2 3.2-3.2z"/><circle cx="24" cy="27" r="5.4"/><circle cx="24" cy="27" r="1.6"/><path d="M15 18c0-2.6 1.2-3.8 3-3.8s3 1.2 3 3.8"/><path d="M32.5 22.2h.01"/>'],
    gramophone: ["Gramophone", '#7b5e3c', 'translate(2.82 2.56) scale(0.868)', 0.8681, '<path d="M11.5 32.5h17c.8 0 1.5.7 1.5 1.5v3.5c0 .8-.7 1.5-1.5 1.5h-17c-.8 0-1.5-.7-1.5-1.5V34c0-.8.7-1.5 1.5-1.5z"/><path d="M19.5 32.5v-3.6c0-1.6 1.2-2.4 2.6-2.4 2 0 2.6-1.4 2.2-3"/><path d="M24.4 23.4c2.6-3.4 4-7.6 4.2-13 5.4.6 9.6 4.6 10.2 10.2-5.2-.2-9.6 1-13 3.6"/>'],
    pipe: ["Smoking pipe", '#2e3a33', 'translate(-0.08 1.65) scale(0.965)', 0.9653, '<path d="M12 22.5h9.5v5.2c0 4-2.2 6.8-4.8 6.8s-4.7-2.8-4.7-6.8z"/><path d="M21.5 26.2c5.2.2 9.8-1.6 14-5.2l2.4 2"/><path d="M14.5 18.6c-1.6-1.4-.2-2.6.8-3.4 1-.8 1.2-2.2-.2-3.4"/><path d="M19 18.6c-1.6-1.4-.2-2.6.8-3.4 1-.8 1.2-2.2-.2-3.4"/>'],
    typewriter: ["Typewriter", '#4b4453', 'translate(5.52 5.32) scale(0.770)', 0.7701, '<path d="M15.5 22.5V14c0-.8.7-1.5 1.5-1.5h14c.8 0 1.5.7 1.5 1.5v8.5"/><path d="M11.6 22.5h24.8c.9 0 1.6.6 1.8 1.4l2 10.4c.2 1-.6 1.7-1.5 1.7H9.3c-.9 0-1.7-.7-1.5-1.7l2-10.4c.2-.8.9-1.4 1.8-1.4z"/><path d="M13.5 28.5h.01M18.8 28.5h.01M24 28.5h.01M29.2 28.5h.01M34.5 28.5h.01"/><path d="M17 32.5h14"/>'],
    steamship: ["Steamship", '#2b4c6f', 'translate(5.95 5.91) scale(0.755)', 0.7553, '<path d="M8.5 28.5h31l-3.4 6.6c-.4.8-1.2 1.4-2.1 1.4H14c-.9 0-1.7-.6-2.1-1.4z"/><path d="M14 28.5v-4.2c0-.8.7-1.5 1.5-1.5h17c.8 0 1.5.7 1.5 1.5v4.2"/><path d="M21 22.8v-6.6h5v6.6"/><path d="M23.5 16.2c-1-2.6.2-4.6 2.4-5 2-.4 3-2 2.4-3.8"/><path d="M8 40.5c2.6 0 2.6-1.6 5.3-1.6s2.6 1.6 5.3 1.6 2.6-1.6 5.3-1.6 2.6 1.6 5.3 1.6 2.6-1.6 5.3-1.6 2.6 1.6 5.3 1.6"/>'],
    bridge: ["Brooklyn Bridge", '#5a5f6e', 'translate(9.37 8.60) scale(0.610)', 0.6098, '<path d="M15.5 39.5V12.2c0-.6.5-1.2 1.2-1.2h14.6c.7 0 1.2.6 1.2 1.2v27.3"/><path d="M18.4 39.5V24.6c0-3 1.2-5.2 2.8-6.6 1.6 1.4 2.8 3.6 2.8 6.6v14.9"/><path d="M24 39.5V24.6c0-3 1.2-5.2 2.8-6.6 1.6 1.4 2.8 3.6 2.8 6.6v14.9"/><path d="M15.5 11.5C12.6 19.6 8.6 25.6 3.5 28.6M32.5 11.5c2.9 8.1 6.9 14.1 12 17.1"/><path d="M3.5 32h41"/>'],
    flatiron: ["Flatiron Building", '#8c6a4f', 'translate(4.00 3.39) scale(0.833)', 0.8333, '<path d="M12 39.5V17c0-.6.3-1.1.8-1.4l9.4-5.4c.5-.3 1.2-.3 1.7 0l11.3 4.6c.5.2.8.7.8 1.3v23.4"/><path d="M22.6 10.6v28.9"/><path d="M16 21v1.2M19.2 19.2v1.2M16 27.4v1.2M19.2 25.6v1.2M16 33.8V35M19.2 32v1.2M26.6 18.8V20M31.4 20.6v1.2M26.6 25.2v1.2M31.4 27v1.2M26.6 31.6v1.2M31.4 33.4v1.2"/><path d="M9 39.5h30"/>']
  };
  // One avatar for everyone: a vintage icon (a:key), an uploaded photo (storage key), or their initial
  function avatar(pr, px, cls) {
    pr = pr || {}; const k = pr.avatar_key || '', st = `width:${px}px;height:${px}px`;
    if (k.startsWith('a:') && AVS[k.slice(2)]) { const [n, c, t, S] = AVS[k.slice(2)], sw = (px >= 60 ? 2.3 : px >= 40 ? 1.5 : 1.15) * 48 / (px * .92) / S;
      return `<span class="pav ${cls || ''}" style="${st};background:${c}" role="img" aria-label="${esc(n)}"><svg viewBox="0 0 48 48" width="${Math.round(px * .92)}" height="${Math.round(px * .92)}"><g transform="${t}" stroke-width="${sw.toFixed(2)}">${AVS[k.slice(2)][4]}</g></svg></span>`; }
    if (k && !k.startsWith('a:')) return `<span class="pav ${cls || ''}" style="${st}"><img src="${PUB + esc(k)}" alt=""></span>`;
    const ini = ((pr.display_name || pr.username || '?').trim()[0] || '?').toUpperCase();
    return `<span class="pav ini ${cls || ''}" style="${st};font-size:${Math.round(px * .4)}px">${esc(ini)}</span>`;
  }
  // Uploaded photos are cropped square and shrunk to 256px before upload, about 15 KB each
  async function smallSquare(file) {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(file); });
    const s = Math.min(img.naturalWidth, img.naturalHeight), N = 256, cv = document.createElement('canvas'); cv.width = cv.height = N;
    const g = cv.getContext('2d'); g.imageSmoothingQuality = 'high';
    g.drawImage(img, (img.naturalWidth - s) / 2, (img.naturalHeight - s) / 2, s, s, 0, 0, N, N); URL.revokeObjectURL(img.src);
    return new Promise(res => cv.toBlob(res, 'image/jpeg', .82));
  }
  async function setAvatar(key) {
    const old = C.prof.avatar_key;
    const { error } = await C.sb.from('profiles').update({ avatar_key: key }).eq('id', C.user.id);
    if (error) return false;
    C.prof.avatar_key = key;
    if (old && !old.startsWith('a:') && old !== key) C.sb.storage.from('uploads').remove([old]).catch(() => {});
    return true;
  }

  // ---------- usernames ----------
  const AUTO_NAME = /^user_[0-9a-f]{6,}$/;
  const RESERVED = ['admin', 'administrator', 'root', 'mod', 'moderator', 'staff', 'team', 'official', 'support', 'help', 'hello', 'privacy', 'terms', 'about', 'feedback', 'api', 'www', 'mail', 'null', 'undefined', 'system', 'me', 'you'];
  function nameRule(u) {
    if (u.length < 3) return 'At least 3 characters.';
    if (u.length > 24) return '24 characters at most.';
    if (!/^[a-z0-9_]+$/.test(u)) return 'Only lowercase letters, numbers and _';
    if (AUTO_NAME.test(u) || RESERVED.includes(u) || u.includes('pastpost')) return 'That username isn’t available.';
    return '';
  }
  function suggestName() {
    const base = ((C.user.user_metadata && (C.user.user_metadata.full_name || C.user.user_metadata.name)) || (C.user.email || '').split('@')[0] || '')
      .toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 20);
    return base.length >= 3 ? base : '';
  }
  // A username box that checks availability as you type. onState(ok, name) fires on every change.
  function nameField(root, initial, onState) {
    root.innerHTML = `<div class="uname"><span>@</span><input type="text" id="uIn" maxlength="24" autocapitalize="off" autocomplete="username" autocorrect="off" spellcheck="false" value="${esc(initial || '')}" aria-describedby="uMsg"></div><div class="ustat" id="uMsg" aria-live="polite"></div>`;
    const inp = root.querySelector('#uIn'), msg = root.querySelector('#uMsg');
    let t = 0, seq = 0;
    const set = (cls, text, ok) => { msg.className = 'ustat ' + cls; msg.textContent = text; onState(ok, inp.value); };
    const check = async () => {
      const u = inp.value, mine = C.prof && C.prof.username === u && !AUTO_NAME.test(u);
      if (!u) { set('', '3 to 24 lowercase letters, numbers or _', false); return; }
      const rule = nameRule(u); if (rule) { set('bad', rule, false); return; }
      if (mine) { set('', 'This is your current username.', false); return; }
      const n = ++seq; set('', 'Checking…', false);
      const { data, error } = await C.sb.from('profiles').select('id').eq('username', u).maybeSingle();
      if (n !== seq) return;
      if (error) { set('bad', 'Couldn’t check right now. Try again.', false); return; }
      data && data.id !== C.user.id ? set('bad', '@' + u + ' is taken.', false) : set('good', '@' + u + ' is available', true);
    };
    inp.oninput = () => { const v = inp.value.toLowerCase().replace(/\s+/g, '_'); if (v !== inp.value) inp.value = v; clearTimeout(t); t = setTimeout(check, 300); };
    check();
    return inp;
  }
  async function saveName(u) {
    const { error } = await C.sb.from('profiles').update({ username: u }).eq('id', C.user.id);
    if (error) return error.code === '23505' ? '@' + u + ' was just taken. Try another.' : 'Couldn’t save. Check your connection and try again.';
    C.prof.username = u; return '';
  }
  // New accounts start with a placeholder name, so everyone picks a real one first
  function pickName() {
    if (AUTH && !AUTH.hidden && AUTH.dataset.lock) return;
    closeDrawer(); openAuth(''); AUTH.setAttribute('aria-label', 'Choose a username'); AUTH.dataset.lock = '1';
    const sug = suggestName();
    AUTH.innerHTML = `<div class="box"><header>Create your profile</header><div class="in">
      <h2>Choose a username</h2><p>This is how people will see you on PastPost. You can change it later in your account.</p>
      <label class="cl" for="nName">Name</label><input type="text" id="nName" maxlength="60" autocomplete="name" value="${esc(C.prof.display_name || '')}" placeholder="Your name">
      <label class="cl" for="uIn">Username</label><div id="nU"></div>
      <button type="button" class="pri" data-go disabled>Continue</button><div class="err" id="cErr" role="alert"></div>
      <p class="fine">Signed in as ${esc(C.user.email || '')}. <button type="button" class="lnk" data-out>Log out</button></p></div></div>`;
    const go = AUTH.querySelector('[data-go]'), err = AUTH.querySelector('#cErr');
    let ok = false;
    const inp = nameField(AUTH.querySelector('#nU'), sug, v => { ok = v; go.disabled = !v; });
    const done = async () => {
      if (!ok) return; go.disabled = true; err.textContent = '';
      const nm = AUTH.querySelector('#nName').value.trim();
      if (nm !== (C.prof.display_name || '')) { await C.sb.from('profiles').update({ display_name: nm || null }).eq('id', C.user.id); C.prof.display_name = nm || null; }
      const e = await saveName(inp.value); if (e) { err.textContent = e; go.disabled = false; return; }
      closeAuth(true); refreshNav(); toast('Welcome, @' + inp.value);
    };
    if (!(window.matchMedia && matchMedia('(pointer:coarse)').matches)) setTimeout(() => inp.focus(), 60);
    go.onclick = done; inp.onkeydown = e => { if (e.key === 'Enter') done(); };
    AUTH.querySelector('[data-out]').onclick = async () => { await C.sb.auth.signOut({ scope: 'local' }); C.user = null; C.prof = null; SYNC.ready = false; closeAuth(true); buildNav(); };
  }

  // ---------- account ----------
  const CHEV = '<svg class="chev" viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>';
  function subView(title, label, back) { title.textContent = label; document.getElementById('dback').onclick = back; }
  async function accountPanel(body, title) {
    if (!C.user) { title.textContent = 'Sign in'; signInForm(body); return; }
    title.textContent = 'Your account'; document.getElementById('dback').onclick = showNav;
    const p = C.prof || {}, home = () => accountPanel(body, title);
    const [{ count }, nFr, nFg] = await Promise.all([C.sb.from('posts').select('id', { count: 'exact', head: true }).eq('user_id', C.user.id), countOf(`follows?followee_id=eq.${C.user.id}`), countOf(`follows?follower_id=eq.${C.user.id}`)]);
    const nm = p.display_name || '@' + p.username;
    const google = (C.user.identities || []).some(i => i.provider === 'google') || (C.user.app_metadata && C.user.app_metadata.provider === 'google');
    body.innerHTML = `<div class="ahead">${avatar(p, 56)}<div><b>${esc(nm)}</b><span>@${esc(p.username || '')}</span></div></div>
      <div class="dnav aset">
      <button class="ditem" data-v="profile">Edit profile${CHEV}</button>
      <button class="ditem" data-v="public">View public profile${CHEV}</button>
      <button class="ditem" data-v="followers">Followers<span class="v">${nFr === null ? '' : nFr}</span>${CHEV}</button>
      <button class="ditem" data-v="following">Following<span class="v">${nFg === null ? '' : nFg}</span>${CHEV}</button>
      <button class="ditem" data-v="username">Username<span class="v">@${esc(p.username || '')}</span>${CHEV}</button>
      <button class="ditem" data-v="email">Email<span class="v">${esc(C.user.email || '')}</span>${CHEV}</button>
      <button class="ditem" data-v="posts">Your posts<span class="v">${count || ''}</span>${CHEV}</button>
      <div class="dsep"></div>
      <button class="ditem" data-v="out">Log out</button>
      <button class="ditem red" data-v="delete">Delete account</button></div>`;
    const V = {
      profile() {
        subView(title, 'Edit profile', home);
        body.innerHTML = `<div class="cf">
          <div class="pedit"><button type="button" class="pavb" data-pic aria-label="Change profile picture">${avatar(p, 72)}</button><button type="button" class="lnkb" data-pic>Change picture</button></div>
          <label>Name<input type="text" id="pName" maxlength="60" value="${esc(p.display_name || '')}" autocomplete="name"></label>
          <label>Neighborhood <small>optional</small><input type="text" id="pHood" maxlength="60" value="${esc(p.neighborhood || '')}" placeholder="e.g. Bed-Stuy"></label>
          <label>About you <small>optional</small><textarea id="pBio" maxlength="300" placeholder="What you shoot, collect or love about the city">${esc(p.bio || '')}</textarea></label>
          <button class="btn" id="pSave">Save</button><div id="pMsg"></div></div>`;
        body.querySelectorAll('[data-pic]').forEach(b => b.onclick = V.picture);
        body.querySelector('#pSave').onclick = async () => {
          const upd = { display_name: body.querySelector('#pName').value.trim() || null, neighborhood: body.querySelector('#pHood').value.trim() || null, bio: body.querySelector('#pBio').value.trim() || null };
          const { error } = await C.sb.from('profiles').update(upd).eq('id', C.user.id);
          if (error) { body.querySelector('#pMsg').innerHTML = '<p class="err">Couldn’t save. Check your connection and try again.</p>'; return; }
          Object.assign(C.prof, upd); toast('Profile saved'); home();
        };
      },
      picture() {
        subView(title, 'Profile picture', V.profile);
        const cur = p.avatar_key || '';
        body.innerHTML = `<div class="cf"><div class="pedit">${avatar(p, 88)}</div>
          <label class="btn ghost upl">Upload a photo<input type="file" accept="image/*" hidden id="avFile"></label>
          <p class="note">Or pick a classic</p>
          <div class="avgrid">${Object.keys(AVS).map(k => `<button type="button" data-av="${k}" class="${cur === 'a:' + k ? 'on' : ''}" aria-label="${esc(AVS[k][0])}" title="${esc(AVS[k][0])}">${avatar({ avatar_key: 'a:' + k }, 46)}</button>`).join('')}</div>
          ${cur ? '<button type="button" class="lnkb" data-none>Remove picture</button>' : ''}<div id="pMsg"></div></div>`;
        const msg = body.querySelector('#pMsg');
        body.querySelectorAll('[data-av]').forEach(b => b.onclick = async () => { if (await setAvatar('a:' + b.dataset.av)) { toast('Picture updated'); V.picture(); } else msg.innerHTML = '<p class="err">Couldn\u2019t save. Try again.</p>'; });
        const none = body.querySelector('[data-none]'); if (none) none.onclick = async () => { if (await setAvatar(null)) { toast('Picture removed'); V.picture(); } };
        body.querySelector('#avFile').onchange = async e => {
          const f = e.target.files[0]; if (!f) return;
          msg.innerHTML = '<p class="note">Uploading\u2026</p>';
          try {
            const blob = await smallSquare(f); const key = `${C.user.id}/avatar-${Date.now()}.jpg`;
            const { error } = await C.sb.storage.from('uploads').upload(key, blob, { contentType: 'image/jpeg', cacheControl: '31536000' });
            if (error || !await setAvatar(key)) throw error || new Error('save');
            toast('Picture updated'); V.picture();
          } catch (err) { msg.innerHTML = '<p class="err">Couldn\u2019t use that photo. Try a JPG or PNG.</p>'; }
        };
      },
      public() { closeDrawer(); openProfile(C.user.id); },
      followers() { closeDrawer(); PRV.hidden = false; followList(C.user.id, p.username, 'followers', () => openProfile(C.user.id)); },
      following() { closeDrawer(); PRV.hidden = false; followList(C.user.id, p.username, 'following', () => openProfile(C.user.id)); },
      username() {
        subView(title, 'Username', home);
        body.innerHTML = `<div class="cf"><p class="note">Your username shows on your posts and comments. If you change it, your old username can be taken by someone else.</p><div id="uBox"></div><button class="btn" id="uSave" disabled>Save</button><div id="pMsg"></div></div>`;
        const btn = body.querySelector('#uSave'); let ok = false;
        const inp = nameField(body.querySelector('#uBox'), p.username, v => { ok = v; btn.disabled = !v; });
        const save = async () => { if (!ok) return; btn.disabled = true; const e = await saveName(inp.value); if (e) { body.querySelector('#pMsg').innerHTML = `<p class="err">${esc(e)}</p>`; return; } toast('Username changed to @' + inp.value); home(); };
        btn.onclick = save; inp.onkeydown = e => { if (e.key === 'Enter') save(); };
      },
      email() {
        subView(title, 'Email', home);
        body.innerHTML = `<div class="cf">
          <label>Current email<input type="email" value="${esc(C.user.email || '')}" disabled></label>
          <p class="note">${google ? 'You sign in with Google. You can also sign in with a one-time code sent to this email.' : 'You sign in with a one-time code we email you.'} PastPost doesn’t use passwords, so there’s no password to remember, change or have stolen.</p>
          <label>New email<input type="email" id="eNew" autocomplete="email" inputmode="email" placeholder="name@example.com"></label>
          <button class="btn" id="eSave">Change email</button><div id="pMsg"></div></div>`;
        body.querySelector('#eSave').onclick = async () => {
          const em = body.querySelector('#eNew').value.trim(), msg = body.querySelector('#pMsg');
          if (!/^\S+@\S+\.\S+$/.test(em)) { msg.innerHTML = '<p class="err">Enter a valid email address.</p>'; return; }
          if (em.toLowerCase() === (C.user.email || '').toLowerCase()) { msg.innerHTML = '<p class="err">That’s already your email.</p>'; return; }
          const { error } = await C.sb.auth.updateUser({ email: em }, { emailRedirectTo: backTo() });
          if (error) { msg.innerHTML = `<p class="err">${/already|registered|exists/i.test(error.message) ? 'That email is already used by another account.' : /rate limit/i.test(error.message) ? 'Too many emails sent. Try again in a little while.' : 'Couldn’t send the confirmation. Try again.'}</p>`; return; }
          msg.innerHTML = `<p class="ok">Almost done. We sent a confirmation link to <b>${esc(em)}</b> and to your current email. Open both links to finish the change.</p>`;
        };
      },
      async posts() {
        subView(title, 'Your posts', home);
        body.innerHTML = '<p class="empty">Loading…</p>';
        const { data: mine } = await C.sb.from('posts').select('id,title,status,thumb_key,image_key,created_at,mod_note,lat,lon').eq('user_id', C.user.id).order('created_at', { ascending: false });
        body.innerHTML = (mine || []).length ? mine.map(m => `<div class="row2" data-cpost="${m.id}"><img src="${PUB + esc(m.thumb_key || m.image_key)}" alt=""><div><b>${esc(m.title)}<span class="cpill ${m.status}">${{ pending: 'In review', approved: 'Live', rejected: 'Not approved', removed: 'Removed' }[m.status]}</span></b><span>${new Date(m.created_at).toLocaleDateString()}${m.mod_note ? ' · ' + esc(m.mod_note) : ''}</span></div><button class="ico x" data-delpost="${m.id}" aria-label="Delete post">${IC.x}</button></div>`).join('') : '<p class="empty">Photos you post show up here. <a href="#" data-goadd>Post your first photo</a>.</p>';
        const ga = body.querySelector('[data-goadd]'); if (ga) ga.onclick = e => { e.preventDefault(); openAdd(); };
        body.querySelectorAll('[data-delpost]').forEach(b => b.onclick = async e => {
          e.stopPropagation();
          if (!await ask({ title: 'Delete this post?', message: 'It will be removed from the map. This can’t be undone.', ok: 'Delete', danger: true })) return;
          const m = mine.find(x => x.id === b.dataset.delpost);
          const { error } = await C.sb.from('posts').delete().eq('id', m.id);
          if (error) { toast('Couldn’t delete it'); return; }
          await C.sb.storage.from('uploads').remove([m.image_key, m.thumb_key].filter(Boolean));
          C.posts = C.posts.filter(x => x.id !== m.id); if (C.layer) drawPosts();
          b.closest('.row2').remove(); toast('Post deleted');
        });
        body.querySelectorAll('[data-cpost]').forEach(r => r.onclick = () => { const m0 = (mine || []).find(x => x.id === r.dataset.cpost); const post = C.posts.find(x => x.id === r.dataset.cpost) || m0; if (post) { closeDrawer(); setMode(C.mode === 'archive' ? 'both' : C.mode); map.setView([post.lat, post.lon], 18); } });
      },
      async out() { await C.sb.auth.signOut({ scope: 'local' }); C.user = null; C.prof = null; SYNC.ready = false; toast('Logged out'); showNav(); buildNav(); },
      async delete() {
        if (!await ask({ title: 'Delete your account?', message: 'This permanently removes your profile, your posts, your comments and your saved shots. This can’t be undone.', ok: 'Delete account', danger: true })) return;
        try {
          const { data: files } = await C.sb.storage.from('uploads').list(C.user.id, { limit: 1000 });
          if (files && files.length) await C.sb.storage.from('uploads').remove(files.map(f => C.user.id + '/' + f.name));
        } catch (e) {}
        const { error } = await C.sb.rpc('delete_my_account');
        if (error) {
          await C.sb.from('feedback').insert({ user_id: C.user.id, email: C.user.email, type: 'Delete my account', message: 'Please delete my account and everything I posted.' });
          toast('Request sent. Your account will be deleted soon.');
        } else toast('Your account was deleted');
        await C.sb.auth.signOut({ scope: 'local' }); C.user = null; C.prof = null; SYNC.ready = false; closeDrawer(); buildNav();
      }
    };
    body.querySelectorAll('[data-v]').forEach(b => b.onclick = () => V[b.dataset.v]());
  }

  // ---------- add a photo ----------
  function addPanel(body, title) {
    title.textContent = 'New post';
    if (!C.user) { signInForm(body, 'post'); return; }
    body.innerHTML = `<div class="cf">
      <p class="note">Post an old photo of the city from 2010 or earlier. Film and TV stills can be from any year. It goes on the map after a quick review. <a href="#" id="aRules">What can I post?</a></p>
      <label class="cdrop" id="aDrop">${ADD.preview ? `<img src="${ADD.preview}" alt="">` : `${ICP}<span>Choose a photo<br><small>JPG, PNG or WebP</small></span>`}<input type="file" id="aFile" accept="image/jpeg,image/png,image/webp" hidden></label>
      <label>Title<input type="text" id="aTitle" maxlength="120" value="${esc(ADD.title)}" placeholder="e.g. Coney Island boardwalk"></label>
      <label>What is it?<select id="aKind"><option value="">Choose a type</option>${KINDS.map(([v, l]) => `<option value="${v}" ${ADD.kind === v ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>
      ${ADD.kind === 'o' ? `<label>What type of image is it?<input type="text" id="aOther" maxlength="40" value="${esc(ADD.other)}" placeholder="e.g. Stereograph, matchbook, slide"></label>` : ''}
      <div class="row"><label style="flex:0 0 130px">When<select id="aYMode"><option value="year" ${ADD.ymode === 'year' ? 'selected' : ''}>Year</option><option value="decade" ${ADD.ymode === 'decade' ? 'selected' : ''}>Decade</option></select></label>
      ${ADD.ymode === 'decade'
        ? `<label style="flex:1">Decade<select id="aDecade"><option value="">Choose a decade</option>${DECADES.concat(ADD.kind === 'f' ? [2020] : []).map(d => `<option value="${d}" ${String(ADD.year) === String(d) ? 'selected' : ''}>${d}s</option>`).join('')}</select></label>`
        : `<label style="flex:1">Year taken<input type="number" id="aYear" min="1830" max="2100" inputmode="numeric" value="${esc(ADD.year)}" placeholder="1978"></label>
      <label class="chk" style="align-self:end;padding-bottom:10px"><input type="checkbox" id="aApprox" ${ADD.approx ? 'checked' : ''}>Roughly</label>`}</div>
      <label>Where was it taken?<input type="text" id="aPlace" value="${esc(ADD.place)}" placeholder="Address or cross streets. Outside NYC? Add the town"></label>
      <div class="row"><button class="btn ghost" id="aFind">Find it</button><button class="btn ghost" id="aPick">Pick on the map</button><button class="btn ghost" id="aHere">Use my location</button></div>
      <p class="note" id="aWhere">${ADD.ll ? `Pinned at ${ADD.ll[0].toFixed(5)}, ${ADD.ll[1].toFixed(5)}. <a href="#" id="aAdjust">Adjust on the map</a>` : 'No spot chosen yet.'}</p>
      <label>Caption <small>optional</small><textarea id="aDesc" maxlength="2000" placeholder="What's happening in the photo, who's in it, what's there now">${esc(ADD.desc)}</textarea></label>
      <label>Photographer or collection <small>optional</small><input type="text" id="aBy" maxlength="120" value="${esc(ADD.by || '')}" placeholder="e.g. My grandfather, Sal Russo"></label>
      <label>Link to the original <small>optional</small><input type="url" id="aSrc" maxlength="500" inputmode="url" value="${esc(ADD.src || '')}" placeholder="https://"></label>
      <label>Whose photo is this?<select id="aRights"><option value="">Choose one</option>${RIGHTS.map(([v, l]) => `<option value="${v}" ${ADD.rights === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <label class="chk"><input type="checkbox" id="aReal" ${ADD.real ? 'checked' : ''}>This is a real photo or scan. It wasn't made or changed with AI.</label>
      <p class="note">Only post photos you have the right to share. By posting, you let PastPost show it on the map, credited to your username. You can delete it any time.</p>
      <button class="btn" id="aSend">Post</button>
      <div id="aMsg"></div></div>`;
    const $ = s => body.querySelector(s);
    const keep = () => { const m0 = ADD.ymode; ADD.kind = $('#aKind').value; ADD.other = $('#aOther') ? $('#aOther').value : ADD.other; ADD.ymode = $('#aYMode').value; ADD.title = $('#aTitle').value; const yEl = $('#aDecade') || $('#aYear'); if (ADD.ymode === m0 && yEl && (yEl.id === 'aDecade') === (ADD.ymode === 'decade')) { ADD.year = yEl.value; ADD.approx = ADD.ymode === 'decade' || !!($('#aApprox') && $('#aApprox').checked); } else if (ADD.ymode !== m0) ADD.year = ''; ADD.place = $('#aPlace').value; ADD.desc = $('#aDesc').value; ADD.rights = $('#aRights').value; ADD.by = $('#aBy').value; ADD.src = $('#aSrc').value; ADD.real = $('#aReal').checked; };
    const layout = () => [ADD.kind === 'o', ADD.ymode, ADD.ymode === 'decade' && ADD.kind === 'f'].join();
    const shown = layout();
    body.oninput = body.onchange = () => { keep(); if (layout() !== shown) addPanel(body, title); };
    $('#aFile').onchange = e => { const f = e.target.files[0]; if (!f) return; if (f.size > 25e6) { $('#aMsg').innerHTML = '<p class="err">That file is too big. Try one under 25 MB.</p>'; return; } ADD.file = f; ADD.preview = URL.createObjectURL(f); keep(); addPanel(body, title); };
    const setLL = (ll, method) => { ADD.ll = ll; ADD.method = method; keep(); addPanel(body, title); };
    $('#aFind').onclick = async () => {
      keep(); const q = ADD.place.trim(); if (!q) { $('#aMsg').innerHTML = '<p class="err">Type an address or two cross streets first.</p>'; return; }
      $('#aWhere').textContent = 'Looking…';
      const isX = /\s(&|and|at|\/)\s/i.test(q);
      const qq = q.replace(/\s(&|at|\/)\s/i, ' and ');
      try {
        // NYC first; if nothing matches there, search everywhere (type the town for places outside NYC)
        let r = await fetch('https://nominatim.openstreetmap.org/search?format=json&limit=1&viewbox=-74.27,40.92,-73.68,40.49&bounded=1&q=' + encodeURIComponent(qq + ', New York City'));
        let d = await r.json();
        if (!d[0]) { r = await fetch('https://nominatim.openstreetmap.org/search?format=json&limit=1&q=' + encodeURIComponent(qq)); d = await r.json(); }
        if (d[0]) { setLL([+d[0].lat, +d[0].lon], isX ? 'intersection' : 'address'); map.setView(ADD.ll, 17); }
        else $('#aWhere').innerHTML = 'Couldn’t find that. Try another spelling, or <a href="#" id="aPick2">pick it on the map</a>.';
        const p2 = $('#aPick2'); if (p2) p2.onclick = e => { e.preventDefault(); pick(); };
      } catch (e) { $('#aWhere').textContent = 'Search isn’t working right now. Pick the spot on the map instead.'; }
    };
    const pick = () => { keep(); startPick(ADD.ll, ll => { setLL(ll, 'manual'); }); };
    $('#aPick').onclick = pick;
    const adj = $('#aAdjust'); if (adj) adj.onclick = e => { e.preventDefault(); pick(); };
    $('#aHere').onclick = () => { keep(); locate(ll => { setLL(ll, 'manual'); startPick(ll, l2 => setLL(l2, 'manual')); }); };
    $('#aSend').onclick = () => { keep(); submit($, body, title); };
    $('#aRules').onclick = e => { e.preventDefault(); showRules(); };
  }
  function showRules() {
    ask({ title: 'What can I post?', message: 'Real photos, postcards, maps and documents from 2010 or earlier, in New York or anywhere else. Film and TV stills can be from any year.\n\nNo AI images, no photos edited to change what was there, no photos you found online and don’t have the right to share, no private people in private moments without consent, and nothing offensive.\n\nPin it to the spot it was taken, as close as you can, and add the year. If you know where it came from, add a link.', ok: 'Got it', info: true });
  }
  function startPick(start, done) {
    ADDV.hidden = true; document.body.style.overflow = '';
    if (start) map.setView(start, 18);
    const el = document.createElement('div'); el.id = 'cpick';
    el.innerHTML = `<svg class="x" viewBox="0 0 24 34"><path d="M12 33s11-12.4 11-21A11 11 0 0 0 1 12c0 8.6 11 21 11 21z" fill="#1d1c1a" stroke="#fff" stroke-width="2"/><circle cx="12" cy="12" r="4" fill="#f2b705"/></svg>
      <div class="bar"><span>Move the map so the pin sits where the photo was taken.</span><div><button class="btn" id="cpOk">Use this spot</button><button class="btn ghost" id="cpNo">Cancel</button></div></div>`;
    document.body.appendChild(el);
    const end = ok => { const c = map.getCenter(); el.remove(); ADDV.hidden = false; document.body.style.overflow = 'hidden'; if (ok) done([c.lat, c.lng]); else addPanel(ADDB, ADDT); };
    el.querySelector('#cpOk').onclick = () => end(true);
    el.querySelector('#cpNo').onclick = () => end(false);
  }
  function shrink(file, max, q) {
    return new Promise((res, rej) => {
      const img = new Image(); img.onload = () => {
        const s = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
        const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        c.toBlob(b => b ? res({ blob: b, w: c.width, h: c.height }) : rej(new Error('Could not read the photo')), 'image/jpeg', q);
      }; img.onerror = () => rej(new Error('Could not read the photo')); img.src = URL.createObjectURL(file);
    });
  }
  async function submit($, body, title) {
    const msg = $('#aMsg'), err = t => { msg.innerHTML = `<p class="err">${t}</p>`; };
    if (!ADD.file) return err('Choose a photo first.');
    if (!ADD.title.trim()) return err('Give it a title.');
    if (!ADD.kind) return err('Choose what type of image it is.');
    if (ADD.kind === 'o' && (ADD.other || '').trim().length < 2) return err('Tell us what type of image it is.');
    if (!ADD.ll) return err('Choose where it was taken.');
    if (!ADD.rights) return err('Tell us whose photo it is.');
    const yr = ADD.year ? parseInt(ADD.year, 10) : null;
    if (!yr) return err(ADD.ymode === 'decade' ? 'Choose the decade it was taken.' : 'Add the year it was taken, or switch to Decade if you\u2019re not sure.');
    if (yr < 1830 || yr > new Date().getFullYear()) return err('Check the year.');
    if (yr > 2010 && ADD.kind !== 'f') return err('PastPost collects photos from 2010 or earlier. Film and TV stills can be from any year.');
    const src = (ADD.src || '').trim();
    if (src && !/^https?:\/\/\S+\.\S+/i.test(src)) return err('The link should start with https://');
    if (!ADD.real) return err('Confirm the photo is real and not made with AI.');
    const btn = $('#aSend'); btn.disabled = true; btn.textContent = 'Posting…';
    try {
      const big = await shrink(ADD.file, 2000, 0.86), small = await shrink(ADD.file, 480, 0.8);
      const id = crypto.randomUUID(), key = `${C.user.id}/${id}.jpg`, tkey = `${C.user.id}/${id}_t.jpg`;
      let r = await C.sb.storage.from('uploads').upload(key, big.blob, { contentType: 'image/jpeg', upsert: false }); if (r.error) throw r.error;
      r = await C.sb.storage.from('uploads').upload(tkey, small.blob, { contentType: 'image/jpeg', upsert: false }); if (r.error) throw r.error;
      const row = { user_id: C.user.id, title: ADD.title.trim(), description: ADD.desc.trim() || null, year_taken: yr, year_approx: ADD.approx, lat: ADD.ll[0], lon: ADD.ll[1], place_label: ADD.place.trim() || null, pin_method: ADD.method || 'manual', image_key: key, thumb_key: tkey, width: big.w, height: big.h, rights: ADD.rights, kind: ADD.kind, year_decade: ADD.ymode === 'decade', kind_other: ADD.kind === 'o' ? ADD.other.trim() : null };
      const extra = { source_url: src || null, photographer: (ADD.by || '').trim() || null, not_ai: true };
      r = await C.sb.from('posts').insert({ ...row, ...extra });
      // before the decade and Other columns exist, save without them
      if (r.error && /year_decade|kind_other|schema cache/i.test(r.error.message || '')) { delete row.year_decade; delete row.kind_other; r = await C.sb.from('posts').insert({ ...row, ...extra }); }
      // until the new columns exist, keep the photographer and link in the caption
      if (r.error && /source_url|photographer|not_ai|schema cache/i.test(r.error.message || '')) r = await C.sb.from('posts').insert({ ...row, kind: row.kind === 'f' ? 'p' : row.kind, description: [row.description, (ADD.by || '').trim() && 'Photo: ' + ADD.by.trim(), src && 'Source: ' + src].filter(Boolean).join('\n') || null });
      if (r.error) throw r.error;
      Object.assign(ADD, { kind: '', other: '', ymode: 'year', file: null, preview: '', title: '', year: '', approx: false, desc: '', rights: '', place: '', ll: null, method: '' });
      body.innerHTML = `<div class="done" role="status"><span class="dk"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span><h3>Submitted</h3><p>Thanks for sharing it. I review every photo, usually within a day or two. You’ll see a notice here when it’s live on the map.</p><div class="row"><button class="btn" id="aMore">Post another</button><button class="btn ghost" id="aAcct">See your posts</button></div></div>`;
      body.querySelector('#aMore').onclick = () => addPanel(ADDB, ADDT);
      body.querySelector('#aAcct').onclick = () => { closeAdd(); if (C.user) openProfile(C.user.id); else { openDrawer(); openPanel('account'); } };
      if (C.prof && C.prof.role === 'admin') adminCount();
    } catch (e) { btn.disabled = false; btn.textContent = 'Post'; err(esc(e.message || 'Couldn\u2019t post. Try again.')); }
  }


  // ---------- full screen "New post" + plus button ----------
  const ADDV = document.createElement('div'); ADDV.id = 'cadd'; ADDV.hidden = true; ADDV.setAttribute('role', 'dialog'); ADDV.setAttribute('aria-modal', 'true'); ADDV.setAttribute('aria-label', 'New post');
  ADDV.innerHTML = `<header><button type="button" data-x aria-label="Close"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button><span>New post</span><i></i></header><div class="cb"></div>`;
  document.body.appendChild(ADDV);
  const ADDB = ADDV.querySelector('.cb'), ADDT = ADDV.querySelector('header span');
  ADDV.querySelector('[data-x]').onclick = () => closeAdd();
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !ADDV.hidden) closeAdd(); });
  function openAdd() {
    if (!C.user && !hasSession()) { openAuth('post'); return; }
    closeDrawer(); ADDV.hidden = false; document.body.style.overflow = 'hidden';
    ADDB.innerHTML = '<p class="empty">Loading\u2026</p>';
    loadSB().then(() => { ADDT.textContent = 'New post'; if (!C.user) { closeAdd(); openAuth('post'); return; } addPanel(ADDB, ADDT); ADDT.textContent = 'New post'; });
  }
  function closeAdd() { ADDV.hidden = true; document.body.style.overflow = ''; }
  const Fab = L.Control.extend({ options: { position: 'bottomright' }, onAdd() {
    const b = L.DomUtil.create('button', 'cfab'); b.type = 'button'; b.setAttribute('aria-label', 'Post a photo'); b.title = 'Post a photo';
    b.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>';
    L.DomEvent.disableClickPropagation(b); L.DomEvent.on(b, 'click', e => { L.DomEvent.preventDefault(e); openAdd(); }); return b; } });
  const fab = new Fab().addTo(map); const corner = fab.getContainer().parentNode; corner.appendChild(fab.getContainer());

  // ---------- community pins + mode switch ----------
  const CM = document.createElement('div'); CM.id = 'cmode'; CM.setAttribute('role', 'group'); CM.setAttribute('aria-label', 'What to show');
  CM.innerHTML = '<button data-m="archive" class="on">Archive</button><button data-m="community">Community</button><button data-m="both">Both</button>';
  document.body.appendChild(CM);
  CM.onclick = e => { const b = e.target.closest('button'); if (b) setMode(b.dataset.m); };
  function archivePanes(show) { document.querySelectorAll('.leaflet-overlay-pane canvas, .leaflet-marker-pane, .leaflet-shadow-pane').forEach(el => { if (!el.closest('#cpick')) el.style.visibility = show ? '' : 'hidden'; }); }
  function setMode(m) {
    C.mode = m; CM.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.m === m));
    archivePanes(m !== 'community');
    if (m === 'archive') { if (C.layer) C.layer.remove(); return; }
    loadPosts().then(() => { if (!C.layer) C.layer = L.layerGroup(); C.layer.addTo(map); if (m === 'community' && !C.posts.length) toast('No community posts yet. Be the first: tap + to post a photo'); });
  }
  async function loadPosts() {
    if (C.loaded) return; C.loaded = true;
    C.posts = await rest('posts?select=*,profiles(username,display_name,avatar_key)&status=eq.approved&order=created_at.desc&limit=5000');
    // type corrections from the image check agent: { post id: kind }
    try { const fix = await (await fetch('kindfix.json', { cache: 'no-cache' })).json(); C.posts.forEach(p => { if (fix[p.id]) p.kind = fix[p.id]; }); } catch (e) {}
    window.PP_POSTKINDS = () => { const c = {}; (C.posts || []).forEach(p => { const k = p.kind || 'p'; c[k] = (c[k] || 0) + 1; }); return c; };
    drawPosts();
  }
  function drawPosts() {
    if (!C.layer) C.layer = L.layerGroup();
    C.layer.clearLayers();
    C.shown = C.posts.filter(p => postOk(p) && !BLK.has(p.user_id));
    C.shown.forEach(p => {
      const m = L.circleMarker([p.lat, p.lon], Object.assign({ pane: 'cpane', color: '#f2b705', fillColor: '#1d1c1a', fillOpacity: 1 }, cmSize()));
      m.bindPopup(() => postPopup(p), { maxWidth: 600, minWidth: 260, autoPanPaddingTopLeft: [12, 124], autoPanPaddingBottomRight: [12, 24], className: 'wide' });
      m.on('popupopen', e => { try { OPENPOP = e.popup; } catch (x) {} wirePost(e.popup, p); });
      C.layer.addLayer(m);
    });
  }
  if (typeof render === 'function') { const _aa = render; render = function () { const r = _aa.apply(this, arguments); if (C.loaded && C.posts.length) drawPosts(); return r; }; }
  map.createPane('cpane'); map.getPane('cpane').style.zIndex = 640;
  function openPostLink() {
    const m = location.hash.match(/^#post=([\w-]+)/); if (!m) return;
    if (C.mode === 'archive') setMode('both');
    loadPosts().then(() => { setTimeout(() => {
      const p = C.posts.find(x => String(x.id) === m[1]); if (!p) return;
      map.setView([p.lat, p.lon], Math.max(map.getZoom(), 17), { animate: false });
      C.layer.eachLayer(l => { const ll = l.getLatLng(); if (Math.abs(ll.lat - p.lat) < 1e-9 && Math.abs(ll.lng - p.lon) < 1e-9) l.openPopup(); });
    }, 300); });
  }
  setTimeout(openPostLink, 1200); addEventListener('hashchange', openPostLink);
  // the map's filters apply to community posts too
  // community pin size: follows the Pin size setting and the zoom, a touch bigger than archive pins so they stand out
  function cmSize() {
    const s = typeof PS === 'function' ? PS() : 1, z = map.getZoom(), k = z >= 16 ? 1 : z >= 14 ? .85 : z >= 12 ? .7 : .55;
    return { radius: Math.max(3, (2.2 + 2.4 * s) * k), weight: Math.max(1.2, (1 + .7 * s) * k) };
  }
  map.on('zoomend', () => { if (C.layer) C.layer.eachLayer(l => { if (l.setStyle) l.setStyle(cmSize()); }); });
  function postOk(p) {
    const ks = (typeof KINDSEL !== 'undefined') ? KINDSEL : new Set();
    if (ks.size && !ks.has(p.kind || 'p')) return false;
    if (typeof DECSEL !== 'undefined' && DECSEL.size && !decOk(p.year_taken || 0, DECSEL)) return false;
    if ((typeof FILMSEL !== 'undefined' && FILMSEL.size) || (typeof SRCSEL !== 'undefined' && SRCSEL.size)) return false;
    const qe = document.getElementById('q'), q = qe ? qe.value.trim().toLowerCase() : '';
    if (q && !([p.title, p.description, p.place_label, p.photographer, p.profiles && p.profiles.display_name, p.profiles && p.profiles.username].filter(Boolean).join(' ').toLowerCase().includes(q))) return false;
    return true;
  }
  // a post shaped like an archive photo, so likes, saves, share and full screen all work the same way
  function postItem(p) {
    if (p._it) return p._it;
    const by = p.profiles ? (p.profiles.display_name || '@' + p.profiles.username) : 'a contributor';
    return p._it = { cm: p, h: 1, t: p.title, i: PUB + (p.image_key || ''), u: 'post:' + p.id, d: p.description || '', y: p.year_taken || 0, k: p.kind, l: p.place_label || '',
      cmMeta: [kindLabel(p), yearLabel(p, 'around '), p.place_label].filter(Boolean).join(' · '),
      cmCredit: ['Posted by ' + by, p.photographer ? 'Photo: ' + p.photographer : ''].filter(Boolean).join(' · '),
      cmSrc: p.source_url && /^https?:\/\//i.test(p.source_url) ? p.source_url : '' };
  }
  const FS_ICON = '<svg viewBox="0 0 24 24"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg>';
  function postPopup(p) {
    const it = postItem(p), thumb = PUB + esc(p.thumb_key || p.image_key);
    const d = document.createElement('div');
    d.innerHTML = `<div class="pop">
      <div class="tw"><span class="spin tws" aria-hidden="true"></span><img class="thumb ld" data-lb="1" src="${PUB + esc(p.image_key)}" alt="${esc(p.title)}" onload="this.classList.remove('ld');if(window.popFit)popFit()" onerror="this.src='${thumb}'"><button class="fsbtn" data-lb="1" aria-label="Full screen">${FS_ICON}</button></div>
      <div class="body">
        <div class="film">${esc(p.title)}</div>
        ${it.cmMeta ? `<div class="addr">${esc(it.cmMeta)}</div>` : ''}
        ${p.description ? `<p class="snip">${esc(p.description)}</p>` : ''}
        ${p.photographer ? `<div class="scene">Photo: ${esc(p.photographer)}</div>` : ''}
        ${it.cmSrc ? `<a class="go" href="${esc(it.cmSrc)}" target="_blank" rel="noopener nofollow ugc">See the original source</a>` : ''}
        ${actsHTML(it)}
        <div class="cby"><button data-prof>${avatar(p.profiles, 24)}<span>${esc(p.profiles ? (p.profiles.display_name || '@' + p.profiles.username) : 'a contributor')}</span></button><button class="crep" data-rep>Report</button></div>
      </div></div>`;
    return d.firstElementChild;
  }
  function wirePost(pop, p) {
    const el = pop.getElement(); if (!el || el._wired) return; el._wired = 1;
    L.DomEvent.disableClickPropagation(el); L.DomEvent.disableScrollPropagation(el);
    el.addEventListener('click', ev => {
      const t = ev.target.closest && ev.target.closest('[data-lb],[data-like],[data-save],[data-share],[data-cmt],[data-prof],[data-rep]'); if (!t) return;
      ev.preventDefault(); ev.stopPropagation();
      const it = postItem(p);
      if (t.dataset.prof !== undefined) return openProfile(p.user_id);
      if (t.dataset.rep !== undefined) return report('post', p.id);
      if (t.dataset.lb) {   // full screen: this post first, then the nearest posts that match the filters
        const list = (C.shown || [p]).map(q => ({ it: postItem(q), ll: [q.lat, q.lon], d: (q.lat - p.lat) ** 2 + ((q.lon - p.lon) * Math.cos(p.lat * Math.PI / 180)) ** 2 })).sort((a, b) => a.d - b.d);
        return window.PP_openLBList(list, 0);
      }
      doAct(t, it, [p.lat, p.lon]);
    });
  }
  function postPopupOld(p) {
    const by = p.profiles ? (p.profiles.display_name || '@' + p.profiles.username) : 'a contributor';
    const yr = yearLabel(p, 'around ');
    const d = document.createElement('div'); d.className = 'cpop';
    d.innerHTML = `<a href="${PUB + esc(p.image_key)}" target="_blank" rel="noopener"><img src="${PUB + esc(p.thumb_key || p.image_key)}" alt="${esc(p.title)}"></a>
      <b>${esc(p.title)}</b><span>${[kindLabel(p), yr, p.place_label].filter(Boolean).map(esc).join(' · ')}</span>
      ${p.description ? `<p style="font-size:13px;margin:6px 0 0;line-height:1.45">${esc(p.description)}</p>` : ''}
      ${p.photographer || p.source_url ? `<p style="font-size:12.5px;margin:6px 0 0;color:var(--muted)">${p.photographer ? 'Photo: ' + esc(p.photographer) : ''}${p.photographer && p.source_url ? ' · ' : ''}${p.source_url && /^https?:\/\//i.test(p.source_url) ? `<a href="${esc(p.source_url)}" target="_blank" rel="noopener nofollow ugc">Original source</a>` : ''}</p>` : ''}
      <div class="row"><span><button data-prof>${avatar(p.profiles, 22)}${esc(by)}</button></span><span><button data-cm>Comments</button> · <button data-rep>Report</button></span></div>`;
    d.querySelector('[data-rep]').onclick = () => report('post', p.id);
    d.querySelector('[data-cm]').onclick = () => openComments('post', p.id);
    d.querySelector('[data-prof]').onclick = () => openProfile(p.user_id);
    return d;
  }
  async function report(type, id, details) {
    const r0 = await ask({ title: 'Why are you reporting this?', message: type === 'message' ? 'A copy of this message goes to PastPost so it can be reviewed.' : 'Your report is anonymous to the person who posted it.', options: [['wrong_location', 'Wrong location'], ['copyright', 'It\u2019s my photo or copyrighted'], ['offensive', 'Offensive or hateful'], ['spam', 'Spam'], ['privacy', 'Shows private information'], ['other', 'Something else']].filter(o => type !== 'message' || !['wrong_location', 'copyright'].includes(o[0])).map(([value, label]) => ({ value, label })) });
    if (!r0) return; const reason = r0;
    const r = await fetch(SB + '/rest/v1/reports', { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json', Prefer: 'return=minimal', ...(C.sb && C.user ? { Authorization: 'Bearer ' + (await C.sb.auth.getSession()).data.session.access_token } : {}) }, body: JSON.stringify({ target_type: type, target_id: id, reason, reporter_id: C.user ? C.user.id : null, ...(details ? { details: String(details).slice(0, 1900) } : {}) }) });
    toast(r.ok ? 'Thanks, I’ll take a look' : 'Couldn’t send the report');
  }


  // ---------- comments ----------
  const ICC = '<svg viewBox="0 0 24 24"><path d="M4 5h16v11H9l-5 4z"/></svg>';
  const ago = d => { const s = (Date.now() - new Date(d)) / 1000; if (s < 60) return 'now'; if (s < 3600) return Math.floor(s / 60) + 'm'; if (s < 86400) return Math.floor(s / 3600) + 'h'; if (s < 604800) return Math.floor(s / 86400) + 'd'; return new Date(d).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: s > 31536000 ? 'numeric' : undefined }); };
  const CMV = document.createElement('div'); CMV.id = 'ccm'; CMV.hidden = true; CMV.setAttribute('role', 'dialog'); CMV.setAttribute('aria-modal', 'true'); CMV.setAttribute('aria-label', 'Comments');
  CMV.innerHTML = `<div class="sh"><header><span>Comments</span><button type="button" data-x aria-label="Close"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button></header><div class="cl"></div><footer></footer></div>`;
  document.body.appendChild(CMV);
  CMV.addEventListener('click', e => { if (e.target === CMV || e.target.closest('[data-x]')) CMV.hidden = true; });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !CMV.hidden) { CMV.hidden = true; e.stopPropagation(); } }, true);
  async function openComments(type, id) {
    CMV.hidden = false; const list = CMV.querySelector('.cl'), foot = CMV.querySelector('footer');
    list.innerHTML = '<p class="empty">Loading…</p>'; foot.innerHTML = '';
    let rows = await rest(`comments?select=id,body,created_at,user_id,profiles(username,display_name,avatar_key)&target_type=eq.${type}&target_id=eq.${encodeURIComponent(id)}&status=eq.visible&order=created_at.asc&limit=500`);
    const me = C.user ? C.user.id : null, admin = C.prof && C.prof.role === 'admin';
    rows = rows.filter(r => !BLK.has(r.user_id));
    list.innerHTML = rows.length ? rows.map(r => { const n = r.profiles ? (r.profiles.display_name || r.profiles.username) : 'Someone'; return `<div class="cm" data-id="${r.id}"><button class="cmav" data-uid="${r.user_id}" aria-label="${esc(n)}">${avatar(r.profiles || { display_name: n }, 32)}</button><div class="cmb"><div><button class="cmn" data-uid="${r.user_id}">${esc(n)}</button> <small>${ago(r.created_at)}</small></div><p>${esc(r.body)}</p><div class="cma">${r.user_id === me || admin ? '<button data-del>Delete</button>' : ''}${r.user_id !== me ? `<button data-rep>Report</button><button data-blk="${r.user_id}">Block</button>` : ''}</div></div></div>`; }).join('') : '<p class="empty">No comments yet. Know something about this spot? Start the conversation.</p>';
    list.querySelectorAll('[data-uid]').forEach(el => el.onclick = () => { CMV.hidden = true; openProfile(el.dataset.uid); });
    if (!C.user && !hasSession()) { foot.innerHTML = `<button type="button" class="cfoot-login">Log in to comment</button>`; foot.querySelector('button').onclick = () => { CMV.hidden = true; remember('cmt'); openAuth('comment'); }; }
    else {
      foot.innerHTML = `<div class="cin"><textarea rows="1" maxlength="1000" placeholder="Add a comment…" aria-label="Add a comment"></textarea><button type="button" disabled>Post</button></div>`;
      const ta = foot.querySelector('textarea'), btn = foot.querySelector('button');
      ta.oninput = () => { btn.disabled = !ta.value.trim(); ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight, 120) + 'px'; };
      btn.onclick = async () => {
        await loadSB(); if (!C.user) { CMV.hidden = true; remember('cmt'); openAuth('Log in to join the conversation.'); return; }
        btn.disabled = true;
        const { data: cmr, error } = await C.sb.from('comments').insert({ user_id: C.user.id, target_type: type, target_id: String(id), body: ta.value.trim() }).select('status').maybeSingle();
        if (error) { toast(/Slow down/.test(error.message) ? 'Slow down a little' : 'Couldn’t post that'); btn.disabled = false; return; }
        if (cmr && cmr.status === 'hidden') toast('Your comment is waiting for a quick review');
        openComments(type, id); CCOUNT.delete(type + id);
      };
    }
    list.onclick = async e => {
      const row = e.target.closest('.cm'); if (!row) return;
      if (e.target.closest('[data-del]')) { if (!await confirmDel()) return; await loadSB(); const { error } = await C.sb.from('comments').delete().eq('id', row.dataset.id); if (error && admin) await C.sb.from('comments').update({ status: 'hidden' }).eq('id', row.dataset.id); row.remove(); CCOUNT.delete(type + id); }
      if (e.target.closest('[data-rep]')) report('comment', row.dataset.id);
      const bk = e.target.closest('[data-blk]'); if (bk && await ask({ title: 'Block this person?', message: 'You won\u2019t see their comments or photos anymore.', ok: 'Block', danger: true })) { BLK.add(bk.dataset.blk); openComments(type, id); if (C.layer) drawPosts(); toast('Blocked'); }
    };
  }
  function confirmDel() { return ask({ title: 'Delete this comment?', ok: 'Delete', danger: true }); }
  const CCOUNT = new Map();
  async function commentCount(type, id) {
    const k = type + id; if (CCOUNT.has(k)) return CCOUNT.get(k);
    const r = await fetch(`${SB}/rest/v1/comments?select=id&target_type=eq.${type}&target_id=eq.${encodeURIComponent(id)}&status=eq.visible`, { method: 'HEAD', headers: { apikey: KEY, Prefer: 'count=exact' } });
    const n = parseInt((r.headers.get('content-range') || '/0').split('/')[1], 10) || 0; CCOUNT.set(k, n); return n;
  }
  // like count for a photo
  window.PP_likeCount = async u => {
    // likes are private: only the total comes back, never who liked it
    const r = await fetch(`${SB}/rest/v1/rpc/like_count`, { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ t: 'archive', id: u }) }).catch(() => null);
    if (r && r.ok) return +(await r.json()) || 0;
    const h = await fetch(`${SB}/rest/v1/reactions?select=user_id&kind=eq.like&target_type=eq.archive&target_id=eq.${encodeURIComponent(u)}`, { method: 'HEAD', headers: { apikey: KEY, Prefer: 'count=exact' } }).catch(() => null);
    if (!h || !h.ok) return null; return parseInt((h.headers.get('content-range') || '/0').split('/')[1], 10) || 0;
  };
  // add a Comment button next to Like / Save / Share on every photo
  if (typeof actsHTML === 'function') {
    const _acts = actsHTML;
    actsHTML = function (it, dark) {
      const ty = it.cm ? 'post' : 'archive', id = it.cm ? it.cm.id : it.u;
      const h = _acts(it, dark), key = ty + id, n = CCOUNT.get(key);
      if (!CCOUNT.has(key)) commentCount(ty, id).then(c => { if (c) document.querySelectorAll('[data-cmt]').forEach(b => { if (b.dataset.cmt === it.u) b.querySelector('span').textContent = c; }); });
      return h.replace(/<\/div>$/, `<button class="act ic" data-cmt="${esc(it.u)}" aria-label="Comments" title="Comments">${ICC}<span class="lc">${n || ''}</span></button></div>`);
    };
  }
  if (typeof doAct === 'function') {
    const _do = doAct;
    doAct = function (btn, it, ll) {
      if (btn.dataset.cmt !== undefined) { if (it.cm) openComments('post', it.cm.id); else openComments('archive', it.u); return; }
      if (btn.dataset.share !== undefined && it.cm) { const url = location.href.split('#')[0] + '#post=' + it.cm.id; if (navigator.share) navigator.share({ title: it.t, url }).catch(() => {}); else { try { navigator.clipboard.writeText(url); toast('Link copied'); } catch (e) {} } return; }
      if (!signedIn() && (btn.dataset.like !== undefined || btn.dataset.save !== undefined)) { const a = btn.dataset.like !== undefined ? 'like' : 'save'; remember(a, { it, ll }); openAuth(a); return; }
      return _do(btn, it, ll);
    };
  }

  // ---------- keep everything in sync with the account (website and phone apps) ----------
  // Likes and saves live in the reactions table. Addresses, recently viewed and blocked users live in user_prefs.
  // Each device remembers what it last synced, so a removal on one device is removed everywhere.
  const SYNC = { ready: false };
  const SKEY = k => 'nycmap.synced.' + (C.user ? C.user.id : '') + '.' + k;
  const sget = k => { try { const v = localStorage.getItem(SKEY(k)); return v ? JSON.parse(v) : null; } catch (e) { return null; } };
  const sput = (k, v) => { try { localStorage.setItem(SKEY(k), JSON.stringify(v)); } catch (e) {} };
  const snapMeta = r => { if (!r) return null; const m = {}; for (const k of ['u', 'i', 't', 'l', 's', 'll']) if (r[k] !== undefined) m[k] = r[k]; return m; };
  async function upsertReaction(kind, u, meta) {
    let r = await C.sb.from('reactions').upsert({ user_id: C.user.id, kind, target_type: 'archive', target_id: u, meta }, { onConflict: 'user_id,kind,target_type,target_id' });
    if (r.error && /meta/.test(r.error.message)) r = await C.sb.from('reactions').upsert({ user_id: C.user.id, kind, target_type: 'archive', target_id: u }, { onConflict: 'user_id,kind,target_type,target_id' });
  }
  const delReaction = (kind, u) => C.sb.from('reactions').delete().match({ user_id: C.user.id, kind, target_type: 'archive', target_id: u });
  async function syncDown() {
    if (!C.user || SYNC.ready) return;
    SYNC.ready = 'busy';
    let r = await C.sb.from('reactions').select('kind,target_id,meta').eq('user_id', C.user.id).eq('target_type', 'archive');
    if (r.error && /meta/.test(r.error.message)) r = await C.sb.from('reactions').select('kind,target_id').eq('user_id', C.user.id).eq('target_type', 'archive');
    if (r.error) { SYNC.ready = false; return; }
    const server = r.data || [], local = { like: LIKES, save: SAVES };
    const onServer = { like: new Set(), save: new Set() };
    for (const x of server) if (onServer[x.kind]) onServer[x.kind].add(x.target_id);
    let changed = false;
    for (const kind of ['like', 'save']) {
      const prev = sget(kind) ? new Set(sget(kind)) : null, o = local[kind];
      for (const u of Object.keys(o)) {
        if (onServer[kind].has(u)) continue;
        if (prev && prev.has(u)) { delete o[u]; changed = true; }      // removed on another device
        else upsertReaction(kind, u, snapMeta(o[u]));                 // new on this device
      }
      for (const x of server) if (x.kind === kind && !o[x.target_id]) {
        if (x.meta && x.meta.u) { o[x.target_id] = x.meta; changed = true; }
        else if (prev && prev.has(x.target_id)) delReaction(kind, x.target_id); // removed here while offline
      }
      sput(kind, Object.keys(o));
    }
    SYNC.last = { like: new Set(Object.keys(LIKES)), save: new Set(Object.keys(SAVES)) };
    SYNC.ready = true;
    if (changed) { _set('likes', LIKES); _set('saves', SAVES); if (dpanel.hidden) buildNav(); }
    syncPrefs();
  }
  // Addresses, recently viewed, blocked users: whichever device changed them last wins.
  const PREF = { t: 0 };
  const prefData = () => ({ places: PLACES, recent: RECENT.slice(0, 40), blocked: BLK.get() });
  function localPrefTime() { try { return +localStorage.getItem(SKEY('prefs_t')) || 0; } catch (e) { return 0; } }
  function touchPrefs() { try { localStorage.setItem(SKEY('prefs_t'), String(Date.now())); } catch (e) {} pushPrefs(); }
  async function syncPrefs() {
    if (!C.user) return;
    const { data, error } = await C.sb.from('user_prefs').select('data,updated_at').eq('user_id', C.user.id).maybeSingle();
    if (error) return;
    const st = data ? Date.parse(data.updated_at) : 0, lt = localPrefTime();
    if (data && (st >= lt || !lt)) {
      const d = data.data || {};
      if (!lt) { // first sync on this device: keep anything saved here before signing in
        const key = p => p.name + '|' + (p.ll || []).join(',');
        const seen = new Set((d.places || []).map(key));
        d.places = [...(d.places || []), ...PLACES.filter(p => !seen.has(key(p)))];
        const ru = new Set(); d.recent = [...RECENT, ...(d.recent || [])].filter(x => x && x.u && !ru.has(x.u) && ru.add(x.u)).slice(0, 40);
        d.blocked = [...new Set([...(d.blocked || []), ...BLK.get()])];
      }
      PLACES = d.places || []; RECENT = d.recent || [];
      _set('places', PLACES); _set('recent', RECENT);
      try { localStorage.setItem('cblocked', JSON.stringify(d.blocked || [])); } catch (e) {}
      try { localStorage.setItem(SKEY('prefs_t'), String(Math.max(st, Date.now()))); } catch (e) {}
      if (!lt) pushPrefs(true);
      if (dpanel.hidden) buildNav();
      if (C.layer) drawPosts();
    } else pushPrefs(true);
  }
  function pushPrefs(now) {
    if (SYNC.ready !== true || !C.user) return;
    clearTimeout(PREF.t);
    PREF.t = setTimeout(() => C.sb.from('user_prefs').upsert({ user_id: C.user.id, data: prefData(), updated_at: new Date().toISOString() }), now ? 0 : 1200);
  }
  const _set = store.set.bind(store);
  store.set = function (k, v) {
    _set(k, v);
    if (SYNC.ready !== true || !C.user) return;
    if (k === 'places' || k === 'recent') { touchPrefs(); return; }
    if (k !== 'likes' && k !== 'saves') return;
    const kind = k === 'likes' ? 'like' : 'save', now = new Set(Object.keys(v)), prev = SYNC.last[kind];
    for (const u of now) if (!prev.has(u)) upsertReaction(kind, u, snapMeta(v[u]));
    for (const u of prev) if (!now.has(u)) delReaction(kind, u);
    SYNC.last[kind] = now; sput(kind, [...now]);
  };
  // Pick up changes made on another device when coming back to this tab or app
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && C.user && SYNC.ready === true) { SYNC.ready = false; syncDown(); } });


  // ---------- public profiles ----------
  const PRV = document.createElement('div'); PRV.id = 'cprof'; PRV.hidden = true; PRV.setAttribute('role', 'dialog'); PRV.setAttribute('aria-modal', 'true'); PRV.setAttribute('aria-label', 'Profile');
  PRV.innerHTML = `<div class="sh"><header><button type="button" class="pback" data-pback aria-label="Back" hidden><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 6l-6 6 6 6"/></svg></button><span>Profile</span><button type="button" data-x aria-label="Close"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button></header><div class="pb"></div></div>`;
  document.body.appendChild(PRV);
  PRV.addEventListener('click', e => { if (e.target === PRV || e.target.closest('[data-x]')) PRV.hidden = true; });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !PRV.hidden) { PRV.hidden = true; e.stopPropagation(); } }, true);
  const PROF = { stack: [] };
  function profHead(label, back) {
    const dc = PRV.querySelector('.dmc'); if (dc) dc.remove();
    PRV.querySelector('header span').textContent = label;
    const bb = PRV.querySelector('[data-pback]'); bb.hidden = !back; bb.onclick = back || null;
  }
  // counts come from the Content-Range header, so no rows are downloaded
  const countOf = q => fetch(SB + '/rest/v1/' + q, { method: 'HEAD', headers: { apikey: KEY, Prefer: 'count=exact' } }).then(r => r.ok ? +((r.headers.get('content-range') || '').split('/')[1] || 0) : null).catch(() => null);
  async function me() { if (!C.user && hasSession()) { try { await loadSB(); } catch (e) {} } return C.user; }
  async function isFollowing(uid) { const u = await me(); if (!u || u.id === uid) return false; const r = await rest(`follows?select=followee_id&follower_id=eq.${u.id}&followee_id=eq.${uid}`); return r.length > 0; }
  async function follow(uid, on) {
    const u = await me();
    if (!u) { PRV.hidden = true; openAuth('follow'); return null; }
    const q = C.sb.from('follows');
    const { error } = on ? await q.insert({ follower_id: u.id, followee_id: uid }) : await q.delete().eq('follower_id', u.id).eq('followee_id', uid);
    if (error && error.code !== '23505') { toast('Couldn’t update. Try again.'); return null; }
    return on;
  }
  function followBtn(el, uid, name, on, onChange, size) {
    const paint = () => { el.textContent = on ? 'Following' : 'Follow'; el.className = 'btn ' + (size || 'fbtn') + (on ? ' ghost' : ''); el.setAttribute('aria-pressed', on); };
    paint();
    el.onclick = async e => {
      e.stopPropagation();
      if (on && !await ask({ title: 'Unfollow @' + name + '?', message: 'You can follow them again any time.', ok: 'Unfollow', danger: true })) return;
      el.disabled = true; const r = await follow(uid, !on); el.disabled = false;
      if (r === null) return; on = r; paint(); if (onChange) onChange(on);
    };
  }
  async function openProfile(uid) {
    if (!uid) return;
    PRV.hidden = false; profHead('Profile'); const b = PRV.querySelector('.pb'); b.innerHTML = '<p class="empty">Loading…</p>';
    const [pr, ps, nFollowers, nFollowing, amFollowing, u] = await Promise.all([
      rest(`profiles?select=username,display_name,bio,neighborhood,created_at,avatar_key&id=eq.${uid}`),
      rest(`posts?select=id,title,thumb_key,image_key,lat,lon,year_taken&user_id=eq.${uid}&status=eq.approved&order=created_at.desc&limit=300`),
      countOf(`follows?followee_id=eq.${uid}`), countOf(`follows?follower_id=eq.${uid}`), isFollowing(uid), me()]);
    const p = pr[0]; if (!p) { b.innerHTML = '<p class="empty">This profile isn’t available.</p>'; return; }
    const name = p.display_name || p.username, mine = u && u.id === uid, fol = nFollowers !== null;
    let nf = nFollowers || 0;
    const stat = (n, one, many, k) => `<button type="button" class="pstat" ${k ? `data-list="${k}"` : 'disabled'}><b>${(n || 0).toLocaleString()}</b><span>${n === 1 ? one : many}</span></button>`;
    const TI = { posts: '<svg viewBox="0 0 24 24"><rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/></svg>', saved: '<svg viewBox="0 0 24 24"><path d="M6 4h12v16l-6-4-6 4z"/></svg>', liked: '<svg viewBox="0 0 24 24"><path d="M12 20s-7-4.4-9.2-8.6C1.3 8.4 3.2 5 6.6 5c2 0 3.4 1.1 5.4 3 2-1.9 3.4-3 5.4-3 3.4 0 5.3 3.4 3.8 6.4C19 15.6 12 20 12 20z"/></svg>' };
    const tb = (k, label, n, on) => `<button role="tab" data-tab="${k}" class="${on ? 'on' : ''}" aria-selected="${on}" aria-label="${label}">${TI[k]}<span>${label}</span>${n ? `<small>${n}</small>` : ''}</button>`;
    b.innerHTML = `<div class="phx">${avatar(p, 84)}<div class="pstats">${stat(ps.length, 'post', 'posts', '')}${stat(nf, 'follower', 'followers', fol ? 'followers' : '')}${stat(nFollowing || 0, 'following', 'following', fol ? 'following' : '')}</div></div>
      <div class="pnm">${esc(name)}</div>
      <div class="phd">@${esc(p.username)}${p.neighborhood ? ' · ' + esc(p.neighborhood) : ''}</div>
      ${p.bio ? `<p class="pbio">${esc(p.bio)}</p>` : ''}
      <p class="pst"><svg viewBox="0 0 24 24"><rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/></svg>Joined ${new Date(p.created_at).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</p>
      <div class="pacts">${mine ? `<button type="button" class="btn ghost fbtn" data-edit>Edit profile</button>${C.dm === false ? '' : `<button type="button" class="btn ghost fbtn" data-inbox>Messages${C.unread ? ` <span class="nb">${C.unread}</span>` : ''}</button>`}` : `${fol ? '<button type="button" class="btn fbtn" data-follow></button>' : ''}${C.dm !== false ? '<button type="button" class="btn ghost fbtn" data-msg>Message</button>' : ''}`}<button type="button" class="pshare" data-pshare aria-label="Share profile" title="Share profile"><svg viewBox="0 0 24 24"><path d="M12 15V4M8 8l4-4 4 4M5 13v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"/></svg></button></div>
      <div class="ptabs" role="tablist">${tb('posts', 'Posts', ps.length, true)}${mine ? tb('saved', 'Saved', Object.keys(SAVES).length, false) + tb('liked', 'Liked', Object.keys(LIKES).length, false) : ''}</div>
      <div class="pcont"></div>
      ${mine ? '' : '<p class="pfoot"><button data-rep>Report this profile</button> · <button data-blk>Block</button></p>'}`;
    const back = () => openProfile(uid);
    // Posts for everyone; your own Saved and Liked only show on your profile (they stay private)
    const pc = b.querySelector('.pcont');
    const tab = k => {
      b.querySelectorAll('[data-tab]').forEach(t => { t.classList.toggle('on', t.dataset.tab === k); t.setAttribute('aria-selected', t.dataset.tab === k); });
      if (k === 'posts') { pc.innerHTML = ps.length ? `<div class="pgrid">${ps.map(x => `<button data-go="${x.id}" aria-label="${esc(x.title)}"><img src="${PUB + esc(x.thumb_key || x.image_key)}" alt="${esc(x.title)}" loading="lazy"></button>`).join('')}</div>` : `<p class="empty">${mine ? 'Photos you post show up here once they\u2019re approved.' : 'No posts yet.'}</p>`; }
      else { const v = Object.values(k === 'saved' ? SAVES : LIKES).reverse();
        pc.innerHTML = v.length ? `<div class="pgrid">${v.map(r => `<button data-shot="${esc(r.u)}" data-ll="${r.ll}" aria-label="${esc(r.t || '')}">${r.i ? `<img src="${esc(imgUrl(r.i, 420))}" alt="${esc(r.t || '')}" loading="lazy" onerror="this.remove()">` : ''}</button>`).join('')}</div><p class="pnote">Only you can see this.</p>`
          : `<p class="empty">${k === 'saved' ? 'Nothing saved yet. Tap Save on any photo to keep it here.' : 'Nothing liked yet. Tap Like on any photo to find it here.'}</p>`; }
    };
    tab('posts');
    b.querySelectorAll('[data-tab]').forEach(t => t.onclick = () => tab(t.dataset.tab));
    pc.addEventListener('click', e => { const sh = e.target.closest('[data-shot]'); if (sh) { PRV.hidden = true; openShot(sh.dataset.shot, sh.dataset.ll.split(',').map(Number)); } });
    b.querySelectorAll('[data-list]').forEach(el => el.onclick = () => followList(uid, p.username, el.dataset.list, back));
    const fb = b.querySelector('[data-follow]');
    if (fb) followBtn(fb, uid, p.username, amFollowing, on => { nf += on ? 1 : -1; const s0 = b.querySelector('[data-list=followers]'); s0.innerHTML = `<b>${nf.toLocaleString()}</b><span>${nf === 1 ? 'follower' : 'followers'}</span>`; });
    const mb = b.querySelector('[data-msg]'); if (mb) mb.onclick = () => openThread(uid, back);
    const ib = b.querySelector('[data-inbox]'); if (ib) ib.onclick = () => openInbox();
    const ed = b.querySelector('[data-edit]'); if (ed) ed.onclick = () => { PRV.hidden = true; openDrawer(); openPanel('account'); };
    const sh = b.querySelector('[data-pshare]'); if (sh) sh.onclick = () => { const url = location.href.split('#')[0] + '#user=' + encodeURIComponent(p.username); if (navigator.share) navigator.share({ title: name + ' on PastPost', url }).catch(() => {}); else { try { navigator.clipboard.writeText(url); toast('Link copied'); } catch (e) {} } };
    pc.addEventListener('click', e => { const el = e.target.closest('[data-go]'); if (!el) return; const x = ps.find(q => q.id === el.dataset.go); PRV.hidden = true; if (C.mode === 'archive') setMode('both'); map.setView([x.lat, x.lon], 18); });
    if (!b.querySelector('[data-rep]')) return;
    b.querySelector('[data-rep]').onclick = () => report('profile', uid);
    b.querySelector('[data-blk]').onclick = async () => {
      if (!await ask({ title: 'Block this person?', message: 'You won’t see their comments or photos anymore, and you’ll stop following each other.', ok: 'Block', danger: true })) return;
      BLK.add(uid); PRV.hidden = true; if (C.layer) drawPosts(); toast('Blocked');
      const u2 = await me(); if (u2) { await C.sb.from('follows').delete().eq('follower_id', u2.id).eq('followee_id', uid); await C.sb.from('follows').delete().eq('follower_id', uid).eq('followee_id', u2.id); }
    };
  }
  // Followers or Following for a person. On your own lists you can unfollow, or remove a follower.
  async function followList(uid, uname, kind, back) {
    profHead(kind === 'followers' ? 'Followers' : 'Following', back);
    const b = PRV.querySelector('.pb'); b.innerHTML = '<p class="empty">Loading…</p>';
    const fk = kind === 'followers' ? 'follower_id' : 'followee_id', by = kind === 'followers' ? 'followee_id' : 'follower_id';
    const [rows, u] = await Promise.all([rest(`follows?select=created_at,p:profiles!follows_${fk}_fkey(id,username,display_name,avatar_key)&${by}=eq.${uid}&order=created_at.desc&limit=1000`), me()]);
    const mine = u && u.id === uid, people = rows.map(r => r.p).filter(x => x && !BLK.has(x.id));
    let myFollowing = new Set();
    if (u && people.length) { const f = await rest(`follows?select=followee_id&follower_id=eq.${u.id}&followee_id=in.(${people.map(x => x.id).join(',')})`); myFollowing = new Set(f.map(x => x.followee_id)); }
    if (!people.length) { b.innerHTML = `<p class="empty">${mine ? (kind === 'followers' ? 'No followers yet. When people follow you, they’ll show up here.' : 'You’re not following anyone yet. Open someone’s profile and tap Follow.') : (kind === 'followers' ? 'No followers yet.' : '@' + esc(uname) + ' isn’t following anyone yet.')}</p>`; return; }
    b.innerHTML = `<div class="flist">${people.map(x => `<div class="frow" data-uid="${x.id}">${avatar(x, 44)}<div class="fn"><b>${esc(x.display_name || x.username)}</b><span>@${esc(x.username)}</span></div>${u && x.id === u.id ? '' : mine && kind === 'followers' ? `<button type="button" class="btn ghost sm" data-remove="${x.id}">Remove</button>` : u ? `<button type="button" class="btn sm" data-f="${x.id}"></button>` : ''}</div>`).join('')}</div>`;
    const self = () => followList(uid, uname, kind, back);
    b.querySelectorAll('.frow').forEach(r => r.onclick = () => openProfile(r.dataset.uid));
    b.querySelectorAll('[data-f]').forEach(el => { const x = people.find(q => q.id === el.dataset.f); followBtn(el, x.id, x.username, myFollowing.has(x.id), null, 'sm'); });
    b.querySelectorAll('[data-remove]').forEach(el => el.onclick = async e => {
      e.stopPropagation(); const x = people.find(q => q.id === el.dataset.remove);
      if (!await ask({ title: 'Remove @' + x.username + '?', message: 'They won’t be told. They can follow you again later unless you block them.', ok: 'Remove', danger: true })) return;
      const { error } = await C.sb.from('follows').delete().eq('follower_id', x.id).eq('followee_id', u.id);
      if (error) { toast('Couldn’t remove. Try again.'); return; }
      el.closest('.frow').remove(); toast('Removed'); if (!b.querySelector('.frow')) self();
    });
  }

  // ---------- direct messages ----------
  // Only the two people in a conversation can read it. Unread messages show as a badge on the menu.
  async function unreadCount() {
    if (!C.user || !C.sb) { C.unread = 0; return 0; }
    const r = await C.sb.from('messages').select('id', { count: 'exact', head: true }).eq('recipient_id', C.user.id).is('read_at', null);
    const was = C.unread || 0;
    if (r.error || (r.status && r.status >= 400)) { C.dm = false; C.unread = 0; } else { C.dm = true; C.unread = r.count || 0; }
    if (C.unread !== was) paintBadges();
    return C.unread;
  }
  // things waiting for Pete: photos to review, flagged posts and comments, open reports, removal requests
  async function adminCount() {
    if (!C.prof || C.prof.role !== 'admin') { C.adminN = 0; return; }
    const n = q => q.then(r => (r.error ? 0 : r.count || 0)).catch(() => 0), h = { count: 'exact', head: true };
    const [a, b, c, d, e] = await Promise.all([
      n(C.sb.from('posts').select('id', h).eq('status', 'pending')),
      n(C.sb.from('posts').select('id', h).eq('flagged', true).neq('status', 'pending').neq('status', 'removed').neq('status', 'rejected')),
      n(C.sb.from('comments').select('id', h).eq('flagged', true)),
      n(C.sb.from('reports').select('id', h).eq('status', 'open')),
      n(C.sb.from('takedown_requests').select('id', h).in('status', ['new', 'in_progress']))]);
    C.adminN = a + b + c + d + e; paintBadges();
  }
  function paintBadges() { const mb = document.getElementById('menuBtn'); if (mb) mb.classList.toggle('hasn', !!(C.unread || C.adminN)); refreshNav(); }
  setInterval(() => { if (C.user && document.visibilityState === 'visible') { unreadCount(); if (C.prof && C.prof.role === 'admin') adminCount(); } }, 60000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && C.user) unreadCount(); });

  const dmName = p => p ? (p.display_name || '@' + p.username) : 'Deleted account';
  const dmSoon = '<p class="empty">Messages are almost ready. Check back soon.</p>';
  function dmClear() { const c = PRV.querySelector('.dmc'); if (c) c.remove(); C.thr = (C.thr || 0) + 1; }
  async function openInbox() {
    const u = await me(); if (!u) { openAuth('Log in to see your messages.'); return; }
    dmClear(); PRV.hidden = false; profHead('Messages'); const b = PRV.querySelector('.pb');
    b.innerHTML = '<div class="dmload"><span class="spin"></span></div>';
    const { data, error } = await C.sb.from('messages').select('id,sender_id,recipient_id,body,created_at,read_at').or(`sender_id.eq.${u.id},recipient_id.eq.${u.id}`).order('created_at', { ascending: false }).limit(1000);
    if (error) { b.innerHTML = dmSoon; return; }
    const conv = new Map();
    for (const m of data) {
      const o = m.sender_id === u.id ? m.recipient_id : m.sender_id; if (BLK.has(o)) continue;
      if (!conv.has(o)) conv.set(o, { last: m, unread: 0 });
      if (m.recipient_id === u.id && !m.read_at) conv.get(o).unread++;
    }
    if (!conv.size) { b.innerHTML = `<div class="dmempty">${ICM}<b>No messages yet</b><p>Open someone’s profile and tap Message to start a conversation.</p></div>`; return; }
    const ids = [...conv.keys()];
    const pr = await rest(`profiles?select=id,username,display_name,avatar_key&id=in.(${ids.join(',')})`), P = Object.fromEntries(pr.map(x => [x.id, x]));
    b.innerHTML = `<div class="dml">${ids.map(id => { const c = conv.get(id), p = P[id]; return `<button type="button" class="dmr${c.unread ? ' un' : ''}" data-uid="${id}">${avatar(p || { username: '?' }, 52)}<span class="fn"><b>${esc(dmName(p))}</b><span><em>${c.last.sender_id === u.id ? 'You: ' : ''}${esc(c.last.body.replace(/\s+/g, ' ').slice(0, 90))}</em><small>· ${ago(c.last.created_at)}</small></span></span>${c.unread ? '<i class="udot" aria-label="Unread"></i>' : ''}</button>`; }).join('')}</div>`;
    b.querySelectorAll('[data-uid]').forEach(el => el.onclick = () => openThread(el.dataset.uid, openInbox));
  }
  async function openThread(uid, back) {
    const u = await me(); if (!u) { PRV.hidden = true; openAuth('Log in to send a message.'); return; }
    if (!uid || uid === u.id) return;
    dmClear(); PRV.hidden = false; profHead('Message', back || openInbox);
    const b = PRV.querySelector('.pb'); b.innerHTML = '<div class="dmload"><span class="spin"></span></div>';
    const tok = C.thr, pr = (await rest(`profiles?select=id,username,display_name,avatar_key&id=eq.${uid}`))[0];
    if (tok !== C.thr) return;
    if (!pr) { b.innerHTML = '<p class="empty">This account isn’t available.</p>'; return; }
    profHead(dmName(pr), back || openInbox);
    b.innerHTML = `<div class="dmt"><button type="button" class="dmwho" data-prof>${avatar(pr, 64)}<b>${esc(dmName(pr))}</b><span>@${esc(pr.username)} · View profile</span></button><div class="dmm" aria-live="polite"></div></div>`;
    b.querySelector('[data-prof]').onclick = () => { dmClear(); openProfile(uid); };
    const box = b.querySelector('.dmm');
    if (BLK.has(uid)) { box.innerHTML = '<p class="dmnote">You blocked this person. Unblock them from their profile to message them.</p>'; return; }
    const comp = document.createElement('div'); comp.className = 'dmc';
    comp.innerHTML = `<textarea rows="1" maxlength="2000" placeholder="Message…" aria-label="Write a message"></textarea><button type="button" disabled aria-label="Send">${ICSEND}</button>`;
    PRV.querySelector('.sh').appendChild(comp);
    const ta = comp.querySelector('textarea'), send = comp.querySelector('button');
    let msgs = [];
    const draw = () => {
      if (!msgs.length) { box.innerHTML = `<p class="dmnote">Say hi to ${esc(dmName(pr))}. Be kind, and keep it about the photos and the city.</p>`; return; }
      let last = 0, h = '';
      msgs.forEach((m, i) => {
        const t = new Date(m.created_at).getTime();
        if (t - last > 3600e3) h += `<div class="dmday">${new Date(m.created_at).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</div>`;
        last = t; const mine = m.sender_id === u.id, nx = msgs[i + 1], end = !nx || nx.sender_id !== m.sender_id;
        h += `<div class="bub${mine ? ' me' : ''}${end ? ' end' : ''}${m.tmp ? ' tmp' : ''}" data-id="${m.id}" tabindex="0">${esc(m.body)}</div>`;
      });
      const lm = msgs[msgs.length - 1]; if (lm.sender_id === u.id && lm.read_at) h += '<div class="dmseen">Seen</div>';
      const atEnd = b.scrollHeight - b.scrollTop - b.clientHeight < 80;
      box.innerHTML = h; if (atEnd || !draw.done) b.scrollTop = b.scrollHeight; draw.done = true;
    };
    const load = async () => {
      const { data, error } = await C.sb.from('messages').select('id,sender_id,recipient_id,body,created_at,read_at')
        .or(`and(sender_id.eq.${u.id},recipient_id.eq.${uid}),and(sender_id.eq.${uid},recipient_id.eq.${u.id})`).order('created_at').limit(500);
      if (tok !== C.thr) return;
      if (error) { box.innerHTML = dmSoon; comp.remove(); return; }
      const before = msgs.length; msgs = data; if (msgs.length !== before || !draw.done) draw();
      if (msgs.some(m => m.recipient_id === u.id && !m.read_at)) { await C.sb.rpc('mark_read', { other: uid }); unreadCount(); }
    };
    await load();
    const poll = setInterval(() => { if (tok !== C.thr || PRV.hidden) { clearInterval(poll); return; } if (document.visibilityState === 'visible') load(); }, 12000);
    ta.oninput = () => { send.disabled = !ta.value.trim(); ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight, 120) + 'px'; };
    ta.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && !('ontouchstart' in window)) { e.preventDefault(); if (!send.disabled) send.click(); } };
    send.onclick = async () => {
      const body = ta.value.trim(); if (!body) return;
      send.disabled = true; ta.value = ''; ta.oninput();
      const tmp = { id: 'tmp' + Date.now(), sender_id: u.id, recipient_id: uid, body, created_at: new Date().toISOString(), tmp: true };
      msgs.push(tmp); draw.done = false; draw();
      const { data, error } = await C.sb.from('messages').insert({ sender_id: u.id, recipient_id: uid, body }).select().single();
      if (error) { msgs = msgs.filter(m => m !== tmp); draw(); ta.value = body; ta.oninput(); toast(/banned|security/i.test(error.message) ? 'You can’t send messages right now' : 'Couldn’t send. Try again.'); return; }
      msgs[msgs.indexOf(tmp)] = data; draw();
    };
    box.onclick = async e => {
      const el = e.target.closest('.bub'); if (!el || el.classList.contains('tmp')) return;
      const m = msgs.find(x => x.id === el.dataset.id); if (!m) return;
      const mine = m.sender_id === u.id;
      const a = await ask({ title: mine ? 'Your message' : 'Message from ' + dmName(pr), options: (mine ? [['copy', 'Copy'], ['unsend', 'Unsend']] : [['copy', 'Copy'], ['report', 'Report'], ['block', 'Block ' + dmName(pr)]]).map(([value, label]) => ({ value, label })) });
      if (a === 'copy') { try { await navigator.clipboard.writeText(m.body); toast('Copied'); } catch (err) {} }
      if (a === 'unsend') { const { error } = await C.sb.from('messages').delete().eq('id', m.id); if (error) return toast('Couldn’t unsend'); msgs = msgs.filter(x => x.id !== m.id); draw(); }
      if (a === 'report') report('message', m.id, m.body);
      if (a === 'block' && await ask({ title: 'Block ' + dmName(pr) + '?', message: 'You won’t see their messages, comments or photos anymore.', ok: 'Block', danger: true })) { BLK.add(uid); openInbox(); }
    };
    if (!('ontouchstart' in window)) ta.focus();
  }

  // ---------- tell uploaders when a photo goes live or is declined ----------
  async function notifyStatus() {
    if (!C.user) return;
    const key = 'cseen_' + C.user.id; let seen = {};
    try { seen = JSON.parse(localStorage.getItem(key) || '{}'); } catch (e) {}
    const { data } = await C.sb.from('posts').select('id,title,status,lat,lon').eq('user_id', C.user.id).in('status', ['approved', 'rejected']);
    const fresh = (data || []).filter(p => seen[p.id] !== p.status);
    const first = !Object.keys(seen).length && !localStorage.getItem(key);
    (data || []).forEach(p => seen[p.id] = p.status);
    try { localStorage.setItem(key, JSON.stringify(seen)); } catch (e) {}
    if (first || !fresh.length) return;
    const live = fresh.filter(p => p.status === 'approved'), no = fresh.filter(p => p.status === 'rejected');
    setTimeout(() => {
      if (live.length) notice(true, live.length === 1 ? 'Your photo is live' : `${live.length} of your photos are live`, live.length === 1 ? `\u201c${live[0].title}\u201d is now on the map.` : 'They\u2019re now on the map.', live.length === 1 ? 'See it' : 'See posts',
        () => { if (live.length === 1 && live[0].lat) { if (C.mode === 'archive') setMode('both'); map.setView([live[0].lat, live[0].lon], 18); } else openProfile(C.user.id); });
      else notice(false, no.length === 1 ? 'Your photo wasn\u2019t approved' : `${no.length} photos weren\u2019t approved`, 'See why under Your account.', 'View', () => { openDrawer(); openPanel('account'); });
    }, 1200);
  }
  function notice(good, title, text, label, go) {
    const old = document.getElementById('cnotice'); if (old) old.remove();
    const n = document.createElement('div'); n.id = 'cnotice'; n.setAttribute('role', 'status'); if (!good) n.className = 'bad';
    n.innerHTML = `<span class="ni"><svg viewBox="0 0 24 24">${good ? '<path d="M5 12.5l4.5 4.5L19 7.5"/>' : '<path d="M12 8v5M12 16.5h.01"/><circle cx="12" cy="12" r="9"/>'}</svg></span><div class="nt"><b>${esc(title)}</b>${esc(text)}</div><button class="btn">${esc(label)}</button><button class="nx" aria-label="Dismiss"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>`;
    n.querySelector('.btn').onclick = () => { n.remove(); go(); };
    n.querySelector('.nx').onclick = () => n.remove();
    document.body.appendChild(n); setTimeout(() => { if (n.isConnected) n.remove(); }, 15000);
  }

  // ---------- phone app: finish sign in when Google or the email link sends people back ----------
  if (NATIVE && window.Capacitor.Plugins.App) {
    window.Capacitor.Plugins.App.addListener('appUrlOpen', async ({ url }) => {
      if (!url || !url.startsWith(APP_CB)) return;
      try { window.Capacitor.Plugins.Browser.close(); } catch (e) {}
      await loadSB();
      const frag = new URLSearchParams(url.split('#')[1] || ''), q = new URLSearchParams((url.split('?')[1] || '').split('#')[0]);
      let r = {};
      if (frag.get('access_token')) r = await C.sb.auth.setSession({ access_token: frag.get('access_token'), refresh_token: frag.get('refresh_token') });
      else if (q.get('code')) r = await C.sb.auth.exchangeCodeForSession(q.get('code'));
      if (r.error) toast('Couldn\u2019t finish logging in'); else { closeAuth(); toast('You\u2019re logged in'); }
    });
  }

  if (NATIVE && window.Capacitor.getPlatform && window.Capacitor.getPlatform() === 'ios') document.head.insertAdjacentHTML('beforeend', '<style>a[href*="support/"]{display:none!important}</style>');

  // ---------- start ----------
  if (/access_token|error_description/.test(location.hash)) loadSB();
  else {
    let lsHas = false; try { lsHas = Object.keys(localStorage).some(k => k.startsWith('sb-') && k.endsWith('-auth-token')); } catch (e) {}
    if (lsHas) (window.requestIdleCallback || setTimeout)(() => loadSB());
  }
})();
