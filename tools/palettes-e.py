"""变体 E 的配色套装（3 套 × 日间 / 夜间）。
运行：python3 tools/palettes-e.py → 校验 WCAG AA 并输出 css/palettes-e.css
选择器：html[data-palette="…"][data-theme="light|dark"]（data-theme 由模式 自动/日间/夜间 计算得出）"""
import re, sys, pathlib
ROOT = pathlib.Path(__file__).resolve().parent.parent

def P(**kw): return kw

TEAL_DAY = P(bezel="#b4c8c3", bg="#dce6e2", grid="rgba(46,100,104,.10)", panel="#f3f6ef", card="#fbf8ec", inset="#d0ddd9", bar="#e8efe9",
  fg="#22333a", muted="#46595f", link="#1f5f63", line="#2e6468", **{"fg-on-line":"#fbf8ec"}, hi="#ffffff", lo="#b5c9c3",
  accent="#24706c", **{"accent-fg":"#ffffff","accent-hi":"#3d9a94","accent-lo":"#164c49","accent-text":"#1f6662"},
  accent2="#f5d46e", **{"accent2-fg":"#22333a","accent2-hi":"#fbe7a6","accent2-lo":"#cfa93a"},
  sel="#2c3e94", focus="#2c3e94", divider="#8fb0aa", hatch="rgba(46,100,104,.06)", label="#f6e6a3", **{"label-fg":"#22333a","hit-ring":"#e9b93a","hit-card":"#fff6d3",
  "chip-teal":"#74d1cb","chip-yellow":"#f5d46e","chip-fg":"#1d2e33",
  "b-link":"#74d1cb","b-link-fg":"#1d2e33","b-bili":"#f3b29a","b-bili-fg":"#1d2e33","b-promo":"#f5d46e","b-promo-fg":"#1d2e33","b-friend":"#9fdcb8","b-friend-fg":"#1d2e33",
  "backdrop":"rgba(34,51,58,.3)","backdrop-solid":"rgba(34,51,58,.25)"}, scan="rgba(46,100,104,.12)", drop="4px 4px 0 0 rgba(46,100,104,.18)",
  **{"c-teal":"#74d1cb","c-yellow":"#f5d46e","c-mint":"#9fdcb8","c-sky":"#9ccbe8","c-coral":"#f3b29a","c-grape":"#c3b4ec",
  "icon-ink":"#22333a","icon-hi":"#ffffff","icon-main":"#fffbea"})
TEAL_NIGHT = P(bezel="#081012", bg="#132120", grid="rgba(62,214,181,.07)", panel="#1a2b2c", card="#1e3233", inset="#0e1919", bar="#172726",
  fg="#e4efeb", muted="#a8c0ba", link="#7fe6cf", line="#4a9a93", **{"fg-on-line":"#0b1414"}, hi="#2b4848", lo="#0e1919",
  accent="#3ed6b5", **{"accent-fg":"#0b1f1a","accent-hi":"#8ef0da","accent-lo":"#1f9c82","accent-text":"#5fe0c3"},
  accent2="#f2d36b", **{"accent2-fg":"#22201a","accent2-hi":"#f8e6a6","accent2-lo":"#b8962e"},
  sel="#f2d36b", focus="#f2d36b", divider="#3f6662", hatch="rgba(62,214,181,.06)", label="#f2d36b", **{"label-fg":"#22201a","hit-ring":"#f2d36b","hit-card":"#2a3626",
  "chip-teal":"#3ed6b5","chip-yellow":"#f2d36b","chip-fg":"#0f1d1b",
  "b-link":"#3ed6b5","b-link-fg":"#0f1d1b","b-bili":"#f3a88e","b-bili-fg":"#0f1d1b","b-promo":"#f2d36b","b-promo-fg":"#0f1d1b","b-friend":"#8fdcb4","b-friend-fg":"#0f1d1b",
  "backdrop":"rgba(0,0,0,.5)","backdrop-solid":"rgba(0,0,0,.4)"}, scan="rgba(62,214,181,.10)", drop="4px 4px 0 0 rgba(0,0,0,.45)",
  **{"c-teal":"#3ed6b5","c-yellow":"#f2d36b","c-mint":"#8fdcb4","c-sky":"#7fbfe6","c-coral":"#f3a88e","c-grape":"#b3a2ee",
  "icon-ink":"#0b1414","icon-hi":"#ffffff","icon-main":"#fffbea"})

INDIGO_DAY = P(bezel="#c6c2e6", bg="#e4e2f4", grid="rgba(74,62,160,.10)", panel="#f5f4fc", card="#fbfaff", inset="#d6d3ee", bar="#ecebf8",
  fg="#1e1a40", muted="#4a4580", link="#4a36c4", line="#4a3fa0", **{"fg-on-line":"#fbfaff"}, hi="#ffffff", lo="#c3bee6",
  accent="#5b47d6", **{"accent-fg":"#ffffff","accent-hi":"#8b7bf0","accent-lo":"#3a2a9e","accent-text":"#4a36c4"},
  accent2="#ffd166", **{"accent2-fg":"#1e1a40","accent2-hi":"#ffe4a3","accent2-lo":"#d4a531"},
  sel="#c2410c", focus="#c2410c", divider="#a49ed6", hatch="rgba(91,71,214,.06)", label="#ffe08a", **{"label-fg":"#1e1a40","hit-ring":"#f0b429","hit-card":"#fff6dc",
  "chip-teal":"#8fdcef","chip-yellow":"#ffd166","chip-fg":"#1e1a40",
  "b-link":"#8fdcef","b-link-fg":"#1e1a40","b-bili":"#f7a8c0","b-bili-fg":"#1e1a40","b-promo":"#ffd166","b-promo-fg":"#1e1a40","b-friend":"#a8e6c4","b-friend-fg":"#1e1a40",
  "backdrop":"rgba(30,26,64,.3)","backdrop-solid":"rgba(30,26,64,.25)"}, scan="rgba(91,71,214,.12)", drop="4px 4px 0 0 rgba(74,63,160,.18)",
  **{"c-teal":"#8fdcef","c-yellow":"#ffd166","c-mint":"#a8e6c4","c-sky":"#a9c2f5","c-coral":"#f7a8c0","c-grape":"#b9aaff",
  "icon-ink":"#1e1a40","icon-hi":"#ffffff","icon-main":"#fffbea"})
INDIGO_NIGHT = P(bezel="#07061a", bg="#13122a", grid="rgba(165,150,255,.07)", panel="#1f1d42", card="#232050", inset="#0d0c20", bar="#1a1838",
  fg="#eeedff", muted="#b8b4e6", link="#9ee7f5", line="#7b6be6", **{"fg-on-line":"#0d0c20"}, hi="#36327a", lo="#0d0c20",
  accent="#a596ff", **{"accent-fg":"#130d38","accent-hi":"#d2caff","accent-lo":"#6c5ad6","accent-text":"#b9adff"},
  accent2="#ffd166", **{"accent2-fg":"#2a1d00","accent2-hi":"#ffe4a3","accent2-lo":"#d4a531"},
  sel="#ffd166", focus="#ffd166", divider="#4a4590", hatch="rgba(165,150,255,.07)", label="#ffd166", **{"label-fg":"#2a1d00","hit-ring":"#ffd166","hit-card":"#2e2a52",
  "chip-teal":"#2dc2dc","chip-yellow":"#ffd166","chip-fg":"#130d38",
  "b-link":"#2dc2dc","b-link-fg":"#130d38","b-bili":"#ff8fb1","b-bili-fg":"#130d38","b-promo":"#ffd166","b-promo-fg":"#130d38","b-friend":"#6fdca8","b-friend-fg":"#130d38",
  "backdrop":"rgba(5,4,20,.6)","backdrop-solid":"rgba(5,4,20,.5)"}, scan="rgba(165,150,255,.12)", drop="4px 4px 0 0 rgba(5,4,20,.6)",
  **{"c-teal":"#2dc2dc","c-yellow":"#ffd166","c-mint":"#6fdca8","c-sky":"#7fa8f0","c-coral":"#ff8fb1","c-grape":"#a596ff",
  "icon-ink":"#07061a","icon-hi":"#ffffff","icon-main":"#fffbea"})

CANDY_DAY = P(bezel="#ffc4d3", bg="#fff4dc", grid="rgba(255,93,143,.10)", panel="#fff9ec", card="#fffdf6", inset="#ffeac2", bar="#ffe58a",
  fg="#2a1840", muted="#5a4870", link="#6a2fd6", line="#4a2a7a", **{"fg-on-line":"#fff4dc"}, hi="#ffffff", lo="#f3d79c",
  accent="#ff5d8f", **{"accent-fg":"#2a1840","accent-hi":"#ffa9c3","accent-lo":"#d93b6d","accent-text":"#a8174a"},
  accent2="#36b6ff", **{"accent2-fg":"#2a1840","accent2-hi":"#a6e0ff","accent2-lo":"#1a86cc"},
  sel="#7b3fe4", focus="#7b3fe4", divider="#d9a441", hatch="rgba(255,93,143,.10)", label="#ffd23f", **{"label-fg":"#2a1840","hit-ring":"#ff5d8f","hit-card":"#fff0f5",
  "chip-teal":"#6cc8ff","chip-yellow":"#ffd23f","chip-fg":"#2a1840",
  "b-link":"#a6e0ff","b-link-fg":"#2a1840","b-bili":"#ffa9c8","b-bili-fg":"#2a1840","b-promo":"#ffd23f","b-promo-fg":"#2a1840","b-friend":"#74e6a9","b-friend-fg":"#2a1840",
  "backdrop":"rgba(42,24,64,.3)","backdrop-solid":"rgba(42,24,64,.25)"}, scan="rgba(255,93,143,.14)", drop="4px 4px 0 0 rgba(42,24,64,.14)",
  **{"c-teal":"#4cc9f0","c-yellow":"#ffd23f","c-mint":"#5ee39b","c-sky":"#8fb8ff","c-coral":"#ff6f91","c-grape":"#b48cff",
  "icon-ink":"#2a1840","icon-hi":"#ffffff","icon-main":"#fffbea"})
CANDY_NIGHT = P(bezel="#0c0620", bg="#1f1442", grid="rgba(255,210,63,.06)", panel="#2c1d5c", card="#30205f", inset="#170f33", bar="#261850",
  fg="#fff4dc", muted="#d2c5ec", link="#a6e0ff", line="#ff6b98", **{"fg-on-line":"#2a1840"}, hi="#47318f", lo="#170f33",
  accent="#ff6b98", **{"accent-fg":"#2a1840","accent-hi":"#ffb0c8","accent-lo":"#c93263","accent-text":"#ff9dbb"},
  accent2="#45bcff", **{"accent2-fg":"#2a1840","accent2-hi":"#a6e0ff","accent2-lo":"#1a86cc"},
  sel="#ffd23f", focus="#ffd23f", divider="#6a58ad", hatch="rgba(255,210,63,.08)", label="#ffd23f", **{"label-fg":"#2a1840","hit-ring":"#ffd23f","hit-card":"#3a2470",
  "chip-teal":"#45bcff","chip-yellow":"#ffd23f","chip-fg":"#2a1840",
  "b-link":"#a6e0ff","b-link-fg":"#2a1840","b-bili":"#ffa9c8","b-bili-fg":"#2a1840","b-promo":"#ffd23f","b-promo-fg":"#2a1840","b-friend":"#74e6a9","b-friend-fg":"#2a1840",
  "backdrop":"rgba(12,6,32,.55)","backdrop-solid":"rgba(12,6,32,.45)"}, scan="rgba(255,210,63,.12)", drop="4px 4px 0 0 rgba(12,6,32,.6)",
  **{"c-teal":"#45bcff","c-yellow":"#ffd23f","c-mint":"#5ee39b","c-sky":"#8fb8ff","c-coral":"#ff6b98","c-grape":"#b48cff",
  "icon-ink":"#0c0620","icon-hi":"#ffffff","icon-main":"#fffbea"})

# 2026-11-15 V2 视觉（站长看成品图点头）：整页底色降饱和、改浅。
# 只动 bg / grid / panel 三个，bezel / accent / label 等身份色一律不动；
# .px-frame 的 hero 深底不吃这三个变量，所以不会被一起洗白。
MUSTARD_DAY = P(bezel="#d9a417", bg="#f6e4ac", grid="rgba(22,19,10,.06)", panel="#fffaf0", card="#fffdf4", inset="#e5bd52", bar="#fbe08a",
  fg="#16130a", muted="#4d3f10", link="#7a4e00", line="#16130a", **{"fg-on-line":"#fff6da"}, hi="#ffffff", lo="#dcae1e",
  accent="#f0bd1f", **{"accent-fg":"#16130a","accent-hi":"#ffd94d","accent-lo":"#c99a12","accent-text":"#7a4e00"},
  accent2="#3ea6ff", **{"accent2-fg":"#10233a","accent2-hi":"#9ed3ff","accent2-lo":"#1d78c8"},
  sel="#16130a", focus="#16130a", divider="#b8901a", hatch="rgba(22,19,10,.10)", label="#f0bd1f", **{"label-fg":"#16130a","hit-ring":"#e0552b","hit-card":"#fff3c4",
  "chip-teal":"#6fd6cc","chip-yellow":"#f5c518","chip-fg":"#16130a",
  "b-link":"#74d1cb","b-link-fg":"#16130a","b-bili":"#f3b29a","b-bili-fg":"#16130a","b-promo":"#f5c518","b-promo-fg":"#16130a","b-friend":"#9fdcb8","b-friend-fg":"#16130a",
  "backdrop":"rgba(22,19,10,.35)","backdrop-solid":"rgba(22,19,10,.28)"}, scan="rgba(22,19,10,.10)", drop="4px 4px 0 0 rgba(22,19,10,.85)",
  **{"c-teal":"#74d1cb","c-yellow":"#f5c518","c-mint":"#9fdcb8","c-sky":"#9ccbe8","c-coral":"#f3b29a","c-grape":"#c3b4ec",
  "icon-ink":"#16130a","icon-hi":"#ffffff","icon-main":"#fffbea"})
MUSTARD_NIGHT = P(bezel="#0a0805", bg="#16130c", grid="rgba(255,210,70,.06)", panel="#221d12", card="#2a2417", inset="#100e08", bar="#1d1810",
  fg="#ffe07a", muted="#bfae7e", link="#ffd24d", line="#ffcf3f", **{"fg-on-line":"#16130c"}, hi="#3b3421", lo="#100e08",
  accent="#ffd24d", **{"accent-fg":"#16130c","accent-hi":"#ffe98a","accent-lo":"#c99a12","accent-text":"#ffd24d"},
  accent2="#6fc4ff", **{"accent2-fg":"#12213a","accent2-hi":"#a8dcff","accent2-lo":"#1d78c8"},
  sel="#ffd24d", focus="#ffd24d", divider="#5a4d28", hatch="rgba(255,210,70,.06)", label="#ffd24d", **{"label-fg":"#16130c","hit-ring":"#ffd24d","hit-card":"#332b18",
  "chip-teal":"#5ad6c8","chip-yellow":"#ffd24d","chip-fg":"#16130c",
  "b-link":"#5ad6c8","b-link-fg":"#16130c","b-bili":"#ff9db8","b-bili-fg":"#16130c","b-promo":"#ffd24d","b-promo-fg":"#16130c","b-friend":"#7fdca8","b-friend-fg":"#16130c",
  "backdrop":"rgba(0,0,0,.6)","backdrop-solid":"rgba(0,0,0,.5)"}, scan="rgba(255,210,77,.10)", drop="4px 4px 0 0 rgba(0,0,0,.85)",
  **{"c-teal":"#5ad6c8","c-yellow":"#ffd24d","c-mint":"#7fdca8","c-sky":"#7fbfe6","c-coral":"#ff9db8","c-grape":"#a99cf5",
  "icon-ink":"#16130c","icon-hi":"#ffffff","icon-main":"#fffbea"})

PALETTES = [  # (id, 中文名, 日间, 夜间)
  ("teal", "青绿经典", TEAL_DAY, TEAL_NIGHT),
  ("indigo", "SP 靛紫", INDIGO_DAY, INDIGO_NIGHT),
  ("candy", "糖果", CANDY_DAY, CANDY_NIGHT),
  ("mustard", "芥末黄", MUSTARD_DAY, MUSTARD_NIGHT),
]

PAIRS = [("fg","bg"),("fg","card"),("fg","panel"),("fg","bar"),("fg","inset"),("fg","hit-card"),("muted","card"),("muted","bar"),("muted","panel"),("muted","inset"),
  ("accent-fg","accent"),("accent2-fg","accent2"),("accent-text","bar"),("accent-text","card"),("link","bar"),("link","card"),("label-fg","label"),
  ("chip-fg","chip-teal"),("chip-fg","chip-yellow"),("b-link-fg","b-link"),("b-bili-fg","b-bili"),("b-promo-fg","b-promo"),("b-friend-fg","b-friend"),
  ("sel","card"),("sel","bar"),("focus","bar"),("focus","bg"),("line","bg"),("line","card"),("icon-ink","c-teal"),("icon-ink","c-grape")]
NONTEXT = {"sel","focus","line","icon-ink"}
# 站点卡首字占位：--icon-ink 文字压在图标底座色上，按正文标准 4.5:1 校验
TEXT_ON_ORB = [("icon-ink", c) for c in ("c-teal","c-yellow","c-mint","c-sky","c-coral","c-grape")]

def lum(h):
    h=h.lstrip('#'); r,g,b=[int(h[i:i+2],16)/255 for i in (0,2,4)]
    f=lambda c: c/12.92 if c<=0.03928 else ((c+0.055)/1.055)**2.4
    return 0.2126*f(r)+0.7152*f(g)+0.0722*f(b)
def cr(a,b):
    la,lb=sorted([lum(a),lum(b)],reverse=True); return (la+0.05)/(lb+0.05)

def check():
    keys=list(TEAL_DAY); bad=[]; table={}
    for pid,_,day,night in PALETTES:
        for mode,v in (("day",day),("night",night)):
            assert list(v)==keys, (pid,mode,set(keys)^set(v))
            for a,b in PAIRS:
                r=cr(v[a],v[b]); table[(pid,mode,a,b)]=r
                if r < (3 if a in NONTEXT else 4.5): bad.append((pid,mode,a,b,round(r,2)))
            for a,b in TEXT_ON_ORB:
                r=cr(v[a],v[b]); table[(pid,mode,a+"(文字)",b)]=r
                if r < 4.5: bad.append((pid,mode,a,b,round(r,2)))
    return bad, table

def block(sel, v): return sel+" {\n"+"".join(f"  --{k}: {val};\n" for k,val in v.items())+"}\n"

if __name__=="__main__":
    bad,_=check()
    if bad:
        print("AA 不通过：", bad); sys.exit(1)
    css=[f"/* 由 tools/palettes-e.py 生成，勿手改。{len(PALETTES)} 套配色 × 日间(light) / 夜间(dark)。 */\n"]
    for i,(pid,name,day,night) in enumerate(PALETTES):
        dsel=f'html[data-palette="{pid}"][data-theme="light"]'
        nsel=f'html[data-palette="{pid}"][data-theme="dark"]'
        if i==0:  # 默认套装：无 data-palette 时也生效
            dsel=':root, html[data-theme="light"], '+dsel
            nsel='html[data-theme="dark"], '+nsel
        css.append(f"/* {name} · 日间 */\n"+block(dsel,day)+f"/* {name} · 夜间 */\n"+block(nsel,night))
    # 2026-11-11：Windows 下 write_text 默认把 \n 写成 CRLF，项目其它 CSS/模板都是 LF。
    # 这里强制 LF，保证重新生成时 diff 只有真正的颜色改动。
    (ROOT/'src'/'css'/'palettes.css').write_text("\n".join(css), encoding='utf-8', newline='\n')
    print("src/css/palettes.css ok · 全部 AA 通过 ·", len(PAIRS)+len(TEXT_ON_ORB), "组 ×", len(PALETTES)*2)
