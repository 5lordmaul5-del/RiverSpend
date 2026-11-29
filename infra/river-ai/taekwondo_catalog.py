"""RC438 Taekwondo learning catalog, multilingual terminology and safe lesson contracts."""
LEVELS=("beginner","intermediate","advanced","instructor")
STYLES=("WT_Kukkiwon","ITF","ATA")
# Official names/transliterations for a starter vocabulary and forms catalog.
POOMSAE=[
 {"name":"Taegeuk Il Jang","korean":"태극 1장","level":"beginner","style":"WT_Kukkiwon"},
 {"name":"Taegeuk Yi Jang","korean":"태극 2장","level":"beginner","style":"WT_Kukkiwon"},
 {"name":"Taegeuk Sam Jang","korean":"태극 3장","level":"beginner","style":"WT_Kukkiwon"},
 {"name":"Taegeuk Sa Jang","korean":"태극 4장","level":"beginner","style":"WT_Kukkiwon"},
 {"name":"Taegeuk Oh Jang","korean":"태극 5장","level":"intermediate","style":"WT_Kukkiwon"},
 {"name":"Taegeuk Yuk Jang","korean":"태극 6장","level":"intermediate","style":"WT_Kukkiwon"},
 {"name":"Taegeuk Chil Jang","korean":"태극 7장","level":"intermediate","style":"WT_Kukkiwon"},
 {"name":"Taegeuk Pal Jang","korean":"태극 8장","level":"intermediate","style":"WT_Kukkiwon"},
 {"name":"Koryo","korean":"고려","level":"advanced","style":"WT_Kukkiwon"},
 {"name":"Keumgang","korean":"금강","level":"advanced","style":"WT_Kukkiwon"},
 {"name":"Taebaek","korean":"태백","level":"advanced","style":"WT_Kukkiwon"},
 {"name":"Pyongwon","korean":"평원","level":"advanced","style":"WT_Kukkiwon"},
 {"name":"Sipjin","korean":"십진","level":"advanced","style":"WT_Kukkiwon"},
 {"name":"Jitae","korean":"지태","level":"advanced","style":"WT_Kukkiwon"},
 {"name":"Cheonkwon","korean":"천권","level":"advanced","style":"WT_Kukkiwon"},
 {"name":"Hansoo","korean":"한수","level":"advanced","style":"WT_Kukkiwon"},
 {"name":"Ilyeo","korean":"일여","level":"advanced","style":"WT_Kukkiwon"},
]
ITF_PATTERNS=[
 ("Chon-Ji","천지"),("Dan-Gun","단군"),("Do-San","도산"),("Won-Hyo","원효"),
 ("Yul-Gok","율곡"),("Joong-Gun","중근"),("Toi-Gye","퇴계"),("Hwa-Rang","화랑"),
 ("Choong-Moo","충무"),("Kwang-Gae","광개"),("Po-Eun","포은"),("Ge-Baek","계백"),
 ("Eui-Am","의암"),("Choong-Jang","충장"),("Juche","주체"),("Sam-Il","삼일"),
 ("Yoo-Sin","유신"),("Choi-Yong","최용"),("Yon-Gae","연개"),("Ul-Ji","을지"),
 ("Moon-Moo","문무"),("So-San","서산"),("Se-Jong","세종"),("Tong-Il","통일")]
ITF=[{"name":n,"korean":k,"level":"beginner" if i<3 else "advanced","style":"ITF"} for i,(n,k) in enumerate(ITF_PATTERNS)]
TERMS={
 "ready_stance":{"korean":"준비","romanized":"Junbi","translation":"ready stance"},
 "bow":{"korean":"경례","romanized":"Gyeongnye","translation":"bow / salute"},
 "attention":{"korean":"차렷","romanized":"Charyeot","translation":"attention"},
 "front_kick":{"korean":"앞차기","romanized":"Ap-chagi","translation":"front kick"},
 "roundhouse_kick":{"korean":"돌려차기","romanized":"Dollyeo-chagi","translation":"roundhouse kick"},
 "side_kick":{"korean":"옆차기","romanized":"Yeop-chagi","translation":"side kick"},
 "back_kick":{"korean":"뒤차기","romanized":"Dwi-chagi","translation":"back kick"},
 "axe_kick":{"korean":"내려차기","romanized":"Naeryeo-chagi","translation":"axe / downward kick"},
 "low_block":{"korean":"아래막기","romanized":"Arae-makgi","translation":"low block"},
 "middle_block":{"korean":"몸통막기","romanized":"Momtong-makgi","translation":"middle block"},
 "high_block":{"korean":"올려막기","romanized":"Oll eo-makgi","translation":"high block"},
 "punch":{"korean":"지르기","romanized":"Jireugi","translation":"punch"},
 "kihap":{"korean":"기합","romanized":"Kihap","translation":"focused shout"},
 "stance":{"korean":"서기","romanized":"Seogi","translation":"stance"},
}
def catalog(style=None):
 entries=POOMSAE+ITF
 return [dict(x) for x in entries if style is None or x["style"]==style]
def lesson(form,language="en",media="video_and_avatar",safety=True):
 found=[x for x in POOMSAE+ITF if x["name"].lower()==str(form).lower()]
 if not found: raise ValueError("form not in starter catalog")
 return {"form":found[0],"language":language,"media":media,
 "lesson_parts":["overview","pronunciation","movement_sequence","technique_cues","common_errors","practice_drill","recap"],
 "instructor":{"avatar":"NovaRiver","voice":True,"animated_demo":True,"camera_angles":["front","side","rear"],"slow_motion":True},
 "safety":{"practice_space_clear":True,"warmup_required":True,"stop_for_pain":True,"sparring_supervision_required":True} if safety else {}}
def glossary(language="en"):
 return {"language":language,"terms":TERMS,"translation_strategy":"localized explanations; preserve Korean term and romanization"}
