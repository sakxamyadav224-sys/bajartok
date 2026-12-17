#!/usr/bin/env python3
"""Make the Android index.html from the Claude prototype's index.html.
Usage:  python3 tools/sync-from-prototype.py path/to/prototype/index.html
It rewires the page to the Firebase bridge (src/main.js) and adds the login box.
"""
import re, sys
src = sys.argv[1] if len(sys.argv) > 1 else "prototype/index.html"
s = open(src, encoding="utf-8").read()

def R(a, b):
    global s
    if a not in s:
        sys.exit("Could not find:\n" + a[:120] + "\nThe prototype changed; update this script.")
    s = s.replace(a, b, 1)

R('<link rel="preconnect" href="https://fonts.googleapis.com">', '''<script>
/* Bajar-Tok Android: the page talks to Firebase through window.claude.use(), provided by src/main.js */
(function(){var res;var ready=new Promise(function(r){res=r});window.__btResolve=res;
window.claude={use:function(n){return ready.then(function(p){return p?p.use(n):null})}};
window.BT_BLOB=function(id){return window.__btBlob?window.__btBlob(id):""};
window.BT_SHARE_BASE="https://play.google.com/store/apps/details?id=np.bajartok.app";
setTimeout(function(){res(null)},20000);})();
</script>
<script type="module" src="/src/main.js"></script>
<link rel="manifest" href="/manifest.webmanifest">
<meta name="theme-color" content="#c8102e">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="icon" href="/icon-192.png">
<link rel="preconnect" href="https://fonts.googleapis.com">''')
R('<meta name="viewport" content="width=device-width, initial-scale=1">', '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">')
s = re.sub(r'"/_blob/"\+encodeURIComponent\(', 'BT_BLOB(', s)
if '/_blob/' in s: sys.exit("A /_blob/ link was not converted.")
R('const SHARE="https://claude.ai/artifact/7AMzb3NvkrMzKayrwuhdnz";', 'const SHARE=window.BT_SHARE_BASE||"";')
R('if(!db||!uid){shopsReady=true;return}', 'if(!db){shopsReady=true;return}')
R('if(!mineDoc&&localProf&&localProf.shop){', 'if(uid&&!mineDoc&&localProf&&localProf.shop){')
R('if(!mineDoc&&!localProf){db.doc("data/users/"+uid', 'if(uid&&!mineDoc&&!localProf){db.doc("data/users/"+uid')
R('db.doc("verify/"+uid).get().then(', 'if(uid)db.doc("verify/"+uid).get().then(')
R('if(pfDoc&&assets)docAsset=(await assets.upload(pfDoc)).id;', 'if(pfDoc&&assets)docAsset=(await assets.upload(pfDoc,{private:true})).id;')
R('''${v.docAsset?` · <a href="${esc(blobUrl(v.docAsset))}" target="_blank" rel="noopener">${T("open_doc")}</a>`:""}''',
  '''${v.docAsset?` · <a href="#" data-private="${esc(v.docAsset)}">${T("open_doc")}</a>`:""}''')
R('const blob=await (await fetch(blobUrl(front.assetId))).blob();', 'const blob={__path:front.assetId};')
R('<section id="vSell" class="view"><div class="page">', '<section id="vSell" class="view"><div class="page">\n  <div class="authBox"></div>')
R('<section id="vProfile" class="view"><div class="page">', '<section id="vProfile" class="view"><div class="page">\n  <div class="authBox"></div>')
R('#toast{position:absolute;left:50%;bottom:80px;', '''body.noauth #profForm,body.noauth #profCard,body.noauth #proofBox,body.noauth #qaBox,body.noauth #mineBox,body.noauth #sellForm,body.noauth #needProf,body.noauth #asBar,body.noauth #editBar{display:none!important}
.authcard{background:var(--blue);color:#fff;border-radius:16px;padding:16px;display:grid;gap:10px;margin-bottom:16px}
.authcard b{font-size:20px;line-height:1.2}
.authcard .hint{color:#d8e2ff}
.authcard input{height:48px;border-radius:10px;border:0;padding:0 12px;font-size:18px;width:100%;color:#111;background:#fff}
.authcard button{height:50px;border:0;border-radius:12px;background:var(--gold);color:#1d0d10;font-weight:800;font-size:17px}
.authline{display:flex;gap:8px;align-items:center;justify-content:space-between;font-size:14px;color:var(--mute);margin-bottom:10px}
.authline button{border:1px solid var(--line);background:var(--card);border-radius:10px;height:36px;padding:0 12px;font-weight:700}
#app{padding-top:env(safe-area-inset-top)}
#toast{position:absolute;left:50%;bottom:80px;''')
R('@media(min-width:900px){body{background:var(--red) radial-gradient(circle at 20% 30%,#e0263f 0,transparent 40%)}#side{display:block}}', '@media(min-width:900px){body{background:var(--red)}}')
R('''    el.textContent=(SY&&hiV().length?T("ne_voice_hi"):T("ne_voice_none"))+" "+T("ne_voice_tip");return}''',
  '''    el.textContent=(SY&&hiV().length?T("ne_voice_hi"):T("ne_voice_none"))+" "+T("ne_voice_tip");
    if(window.BT_INSTALL_VOICE){const b=document.createElement("button");b.type="button";b.className="trbtn";b.textContent=lang==="ne"?"नेपाली आवाज इन्स्टल गर्नुहोस्":"Install Nepali voice";b.onclick=()=>window.BT_INSTALL_VOICE();el.append(" ",b)}return}''')
open("index.html", "w", encoding="utf-8").write(s)
print("index.html updated from", src)
