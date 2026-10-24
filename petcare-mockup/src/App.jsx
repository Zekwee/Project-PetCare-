// Subject: PetCare+ shared household pet care mockup (mobile-first, centered on desktop). Palette: cream #FDFBF7, terracotta #F97316, sage #10B981, butter yellow. Font: Nunito. Signature: paw mascot + streak card.
import { useState } from "react";
import { Home, CalendarDays, ScanLine, Stethoscope, User, Bell, Plus, ChevronRight, ChevronDown, Flame, PawPrint, X, Send, Check, Trophy, Syringe, Pill, Scissors, Utensils, Camera, Users, Settings, Award, Star, ArrowLeft, ArrowRight, Heart, Droplets, FileText, Sparkles } from "lucide-react";

const O = "#F97316", G = "#10B981", Y = "#FEF3C7", INK = "#2B2623", MUTE = "#6F6760";
const card = "bg-white rounded-3xl shadow-[0_6px_22px_rgba(120,90,50,0.10)]";
const pets = [
  { n: "Browny", b: "Golden Retriever", a: "3 yrs", t: "Dogs", e: "🐶", bg: "#FDE7C8", s: "Fed", f: "Last fed 8:15 AM by Mom", ok: true },
  { n: "Mochi", b: "Persian Cat", a: "2 yrs", t: "Cats", e: "🐱", bg: "#E4ECFB", s: "Needs feeding", f: "Last fed 5:40 AM", ok: false },
  { n: "Luna", b: "Shih Tzu", a: "1 yr", t: "Dogs", e: "🐕", bg: "#F6E1EA", s: "Care task due", f: "Last fed 8:30 AM by Dad", ok: false },
  { n: "Oreo", b: "Domestic Shorthair", a: "4 yrs", t: "Cats", e: "🐈‍⬛", bg: "#DDF1E8", s: "Fed", f: "Last fed 8:05 AM by Mia", ok: true },
];

const Chip = ({ on, children, ...p }) => (
  <button {...p} className={`px-4 py-2 rounded-full text-[14px] font-bold whitespace-nowrap transition ${on ? "text-white" : "bg-white text-[#6b625b]"}`} style={on ? { background: O } : {}}>{children}</button>
);
const Title = ({ children, right }) => (
  <div className="flex items-center justify-between mb-3"><h2 className="text-[18px] font-extrabold">{children}</h2>{right}</div>
);

function Streak({ onOpen }) {
  const d = ["M", "T", "W", "T", "F", "S", "S"];
  return (
    <button onClick={onOpen} className={`${card} w-full text-left p-4`} style={{ background: `linear-gradient(135deg,${Y},#fff 80%)` }}>
      <div className="flex items-center gap-3">
        <div className="w-12 h-12 rounded-2xl flex items-center justify-center" style={{ background: O }}><Flame className="text-white" fill="white" size={26} /></div>
        <div className="flex-1"><div className="text-[13px] font-bold" style={{ color: MUTE }}>Daily Care Streak</div><div className="text-[18px] font-extrabold">7-Day Care Streak</div></div>
        <div className="text-[30px] font-black leading-none" style={{ color: O }}>7<span className="text-[13px] font-bold ml-0.5">days</span></div>
      </div>
      <div className="flex justify-between mt-4">
        {d.map((x, i) => (
          <div key={i} className="flex flex-col items-center gap-1.5">
            <div className="w-9 h-9 rounded-full flex items-center justify-center" style={{ background: G }}><Check size={18} color="#fff" strokeWidth={3} /></div>
            <span className="text-[13px] font-bold" style={{ color: MUTE }}>{["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"][i]}</span>
          </div>
        ))}
      </div>
      <p className="text-[14px] mt-3 font-semibold" style={{ color: "#6b625b" }}>Amazing! Your household is building a healthy care routine.</p>
    </button>
  );
}
const Xp = ({ onOpen }) => (
  <button onClick={onOpen} className={`${card} w-full text-left p-4`}>
    <div className="flex items-center justify-between"><div className="flex items-center gap-2"><Star size={20} fill={O} color={O} /><span className="font-extrabold text-[16px]">Level 3 · Caring Companion</span></div><span className="text-[14px] font-bold" style={{ color: MUTE }}>240 / 300 XP</span></div>
    <div className="h-3 rounded-full bg-[#F3EEE6] mt-3 overflow-hidden"><div className="h-full rounded-full" style={{ width: "80%", background: `linear-gradient(90deg,${O},#FBBF24)` }} /></div>
    <p className="text-[14px] mt-2" style={{ color: MUTE }}>60 XP to Level 4. Keep up the daily care!</p>
  </button>
);

function HomeScreen({ go, openPet, setAdd, setHouse }) {
  const [f, setF] = useState("All Pets");
  const list = pets.filter((p) => f === "All Pets" || p.t === f);
  const quick = [["Schedule", CalendarDays, "#DDF1E8", "#0F8A63", "schedule"], ["Scan", ScanLine, "#E4ECFB", "#3B66C4", "scan"], ["AI Vet", Stethoscope, "#FBE9D6", O, "vet"], ["Rewards", Trophy, "#FDF0B8", "#B7791F", "rewards"], ["More", Plus, "#EFEAE2", "#6F6760", "profile"]];
  return (
    <div className="px-5 pt-6 pb-4 space-y-5" style={{ background: "linear-gradient(#FBF1E7,#FDFBF7 260px)" }}>
      <div className="flex items-start justify-between">
        <div>
          <div className="text-[15px] font-semibold" style={{ color: MUTE }}>Good Morning,</div>
          <h1 className="text-[30px] font-black leading-tight">Coca 👋</h1>
          <button onClick={() => setHouse(true)} className="flex items-center gap-1 text-[14px] font-bold" style={{ color: MUTE }}>🏡 Happy Paws Home <ChevronDown size={16} /></button>
        </div>
        <div className="flex flex-col items-end gap-2"><div className="flex items-center gap-1.5"><span className="relative w-8 h-8 rounded-xl flex items-center justify-center" style={{ background: O }}><PawPrint size={17} color="#fff" fill="#fff" /><Heart size={10} fill="#fff" color="#fff" className="absolute -top-1 -right-1 rounded-full p-px" style={{ background: "#EF4444" }} /></span><span className="text-[17px] font-black">PetCare<span style={{ color: O }}>+</span></span></div><div className="flex gap-2"><button onClick={() => setAdd(true)} className="h-10 px-3.5 rounded-full text-white text-[14px] font-extrabold flex items-center gap-1" style={{ background: O }}><Plus size={16} strokeWidth={3} />Add Pet</button><button className="relative w-10 h-10 bg-white rounded-full shadow flex items-center justify-center"><Bell size={20} /><span className="absolute top-2 right-2.5 w-2.5 h-2.5 rounded-full border-2 border-white" style={{ background: "#EF4444" }} /></button></div></div>
      </div>
      <div className="relative rounded-[28px] p-5 overflow-hidden h-[190px]" style={{ background: "linear-gradient(135deg,#F3E3D0,#E8CDB0)" }}>
        <div className="flex items-center gap-1.5 text-[14px] font-extrabold" style={{ color: O }}><PawPrint size={16} fill={O} />PetCare+</div>
        <h2 className="text-[26px] font-black leading-[1.1] mt-2 w-[58%]">Care together, every day</h2>
        <button onClick={() => go("schedule")} className="mt-4 h-10 px-4 rounded-full text-white text-[14px] font-extrabold flex items-center gap-1.5" style={{ background: O }}>Today's tasks <ArrowRight size={16} /></button>
        <div className="absolute right-1 bottom-0 text-[96px] leading-none">🐶</div><div className="absolute right-[88px] bottom-0 text-[52px] leading-none">🐱</div>
      </div>
      <div className="flex justify-between">
        {quick.map(([l, I, bg, c, t]) => <button key={l} onClick={() => go(t)} className="flex flex-col items-center gap-1.5"><span className="w-14 h-14 rounded-full flex items-center justify-center" style={{ background: bg }}><I size={24} color={c} /></span><span className="text-[13px] font-bold">{l}</span></button>)}
      </div>
      <div>
        <Title right={<span className="text-[14px] font-extrabold" style={{ color: "#C2410C" }}>View All</span>}>Upcoming Care</Title>
        <div className={`${card} p-3 flex items-center gap-3`}>
          <div className="w-12 h-12 rounded-2xl flex items-center justify-center" style={{ background: "#F3E3D0" }}><Syringe size={22} color={O} /></div>
          <div className="flex-1"><div className="text-[16px] font-extrabold">Booster shot due · Browny</div><div className="text-[13px]" style={{ color: MUTE }}>Recorded vet visit · Oct 15, 2026</div></div>
          <ChevronRight size={20} color={MUTE} />
        </div>
      </div>
      <div className="grid grid-cols-3 gap-3">
        {[["Total Pets", "4", "🐾", "#FBE9D6"], ["Care Tasks Today", "6", "✅", "#DDF1E8"], ["Upcoming Care", "1", "🔔", Y]].map(([l, v, i, c]) => (
          <div key={l} className="rounded-3xl p-3" style={{ background: c }}><div className="text-[18px]">{i}</div><div className="text-[26px] font-black leading-none mt-1">{v}</div><div className="text-[13px] font-bold mt-1" style={{ color: "#6b625b" }}>{l}</div></div>
        ))}
      </div>
      <Title>My Pets</Title>
      <div className="flex gap-2 overflow-x-auto -mx-5 px-5 no-sb -mt-2">{["All Pets", "Dogs", "Cats", "Others"].map((x) => <Chip key={x} on={f === x} onClick={() => setF(x)}>{x}</Chip>)}</div>
      <div className="grid grid-cols-2 gap-3">
        {list.map((p) => (
          <button key={p.n} onClick={() => openPet(p)} className={`${card} p-2.5 text-left flex flex-col justify-start`}>
            <div className="h-28 rounded-2xl flex items-center justify-center text-[56px] relative" style={{ background: p.bg }}>{p.e}<ChevronRight size={20} className="absolute right-2 bottom-2 bg-white/80 rounded-full p-0.5" /></div>
            <div className="px-1.5 pt-2.5 pb-1">
              <div className="text-[17px] font-extrabold">{p.n}</div>
              <div className="text-[13px]" style={{ color: MUTE }}>{p.b} · {p.a}</div>
              <span className="inline-block mt-2 text-[13px] font-extrabold px-2.5 py-0.5 rounded-full" style={{ background: p.ok ? "#D1FAE5" : "#FFEDD5", color: p.ok ? "#047857" : "#912c00" }}>{p.s}</span>
              <div className="text-[13px] mt-1.5 leading-snug" style={{ color: MUTE }}>{p.f}</div>
            </div>
          </button>
        ))}
        {!list.length && <div className="col-span-2 text-center py-8 text-[15px]" style={{ color: MUTE }}>No other pets yet. Add a rabbit, bird or hamster with Add Pet 🐰</div>}
      </div>
      <Streak onOpen={() => go("rewards")} />
      <Xp onOpen={() => go("rewards")} />
    </div>
  );
}

const Header = ({ t, sub, right }) => (
  <div className="px-5 pt-6 pb-3 flex items-end justify-between"><div><h1 className="text-[28px] font-black leading-tight">{t}</h1><p className="text-[15px]" style={{ color: MUTE }}>{sub}</p></div>{right}</div>
);

function Schedule() {
  const [day, setDay] = useState(6);
  const [done, setDone] = useState({ 0: 1, 1: 1 });
  const tasks = [
    ["7:30 AM", "Feed Browny", "Fed by Mom", Utensils, "#FDE7C8"],
    ["8:30 AM", "Refill Mochi's water", "Done by Dad", Droplets, "#E4ECFB"],
    ["12:00 PM", "Give Oreo's medication", "Assigned to Mia", Pill, "#F6E1EA"],
    ["3:00 PM", "Groom Luna at home", "Brush & bath", Scissors, "#DDF1E8"],
    ["5:00 PM", "Review vaccination records", "Browny's card", FileText, Y],
    ["6:30 PM", "Clean the pets' living area", "Assigned to Dad", Sparkles, "#EDE4FA"],
  ];
  return (
    <>
      <Header t="Schedule" sub="Sunday, Oct 11 · 6 tasks" right={<button className="h-10 px-3.5 rounded-full text-white text-[14px] font-extrabold flex items-center gap-1" style={{ background: O }}><Plus size={17} strokeWidth={3} />Task</button>} />
      <div className="px-5 flex justify-between">
        {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => (
          <button key={i} onClick={() => setDay(i)} className={`w-11 py-2 rounded-2xl flex flex-col items-center ${i === day ? "text-white" : "bg-white"}`} style={i === day ? { background: O } : {}}><span className="text-[13px] font-bold opacity-80">{d}</span><span className="text-[17px] font-black">{5 + i}</span></button>
        ))}
      </div>
      <div className="px-5 mt-6 relative">
        <div className="absolute left-[82px] top-2 bottom-2 w-0.5 bg-[#EAE3D8]" />
        {tasks.map(([t, n, sub, I, c], i) => {
          const d = done[i], next = !d && Object.keys(done).length === i;
          return (
            <div key={n} className="flex gap-3 mb-4 relative">
              <div className="w-[62px] shrink-0 whitespace-nowrap text-[13px] font-bold pt-3" style={{ color: MUTE }}>{t}</div>
              <button onClick={() => setDone({ ...done, [i]: !d })} className="w-5 h-5 mt-3 shrink-0 rounded-full z-10 flex items-center justify-center border-2 border-[#FDFBF7]" style={{ background: d ? G : next ? O : "#D6CEC2" }}>{d && <Check size={12} color="#fff" strokeWidth={4} />}</button>
              <div className={`${card} flex-1 p-3 flex items-center gap-3`} style={{ opacity: d ? 0.7 : 1 }}>
                <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0" style={{ background: c }}><I size={20} /></div>
                <div className="flex-1"><div className="text-[15px] font-extrabold leading-tight">{n}</div><div className="text-[13px]" style={{ color: MUTE }}>{sub}</div></div>
                <span className="text-[13px] font-bold px-2 py-0.5 rounded-full" style={{ background: d ? "#D1FAE5" : next ? "#FFEDD5" : "#F3EEE6", color: d ? "#047857" : next ? "#912c00" : MUTE }}>{d ? "Done" : next ? "Next" : "Later"}</span>
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}

function Scan() {
  const [st, setSt] = useState(0);
  return (
    <>
      <Header t="Medical Scanner" sub="Keep every record in one place" />
      <div className="px-5 space-y-4">
        <div className="rounded-3xl p-5 text-center relative overflow-hidden" style={{ background: "#FBF1E7", border: `2px dashed ${O}` }}>
          <div className="mx-auto w-44 h-52 bg-white rounded-xl shadow-md p-3 text-left relative text-[13px]">
            <div className="font-extrabold text-[14px]">🐾 Vaccination Card</div>
            {["Pet: Browny", "Rabies: Mar 12, 2026", "DHPP: Mar 12, 2026", "Next: Mar 12, 2027"].map((l) => <div key={l} className="mt-2 pb-1 border-b border-dashed border-[#E5DDD0]">{l}</div>)}
            <div className="mt-3 flex gap-1">{[0, 1, 2].map((i) => <span key={i} className="h-5 flex-1 rounded bg-[#F3EEE6]" />)}</div>
            {st === 1 && <div className="absolute left-0 right-0 h-1 top-1/2" style={{ background: G, boxShadow: `0 0 14px ${G}` }} />}
            {[["top-1 left-1", "border-t-4 border-l-4"], ["top-1 right-1", "border-t-4 border-r-4"], ["bottom-1 left-1", "border-b-4 border-l-4"], ["bottom-1 right-1", "border-b-4 border-r-4"]].map(([p, b]) => <span key={p} className={`absolute w-5 h-5 ${p} ${b} rounded-sm`} style={{ borderColor: O }} />)}
          </div>
          <p className="text-[14px] mt-3" style={{ color: MUTE }}>Scan vaccination cards and health papers. PetCare+ files them under each pet.</p>
          <button onClick={() => setSt(st === 0 ? 1 : st === 1 ? 2 : 0)} className="mt-3 h-11 px-6 rounded-full text-white font-extrabold text-[15px] inline-flex items-center gap-2" style={{ background: st === 2 ? G : O }}>{st === 2 ? <><Check size={18} />Saved to Browny</> : <><ScanLine size={18} />{st === 1 ? "Scanning..." : "Scan Document"}</>}</button>
        </div>
        <Title>Browny's records</Title>
        <div className={`${card} divide-y divide-[#F3EEE6]`}>
          {[["Vaccination Card", "Mar 12, 2026", Syringe, "#E4ECFB"], ["Health Summary", "Jan 8, 2026", FileText, "#DDF1E8"], ["Medication Notes", "Nov 2, 2025", Pill, "#F6E1EA"]].map(([n, d, I, c]) => <div key={n} className="p-3 flex items-center gap-3"><div className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ background: c }}><I size={19} /></div><div className="flex-1"><div className="text-[15px] font-extrabold leading-tight">{n}</div><div className="text-[13px]" style={{ color: MUTE }}>{d}</div></div><ChevronRight size={18} color={MUTE} /></div>)}
        </div>
      </div>
    </>
  );
}

function Vet() {
  const qa = {
    "Preparing for vaccination?": ["What should I prepare for my pet's vaccination?", "Have your pet's vaccination card and recent health notes ready, and write down any questions. Your veterinarian can advise on the specifics."],
    "Regular feeding routine?": ["How can I maintain a regular feeding routine?", "Set fixed meal times in your Schedule and mark each feeding as done so everyone at home can see it."],
    "What to keep in records?": ["What information should I keep in my pet's medical record?", "Vaccination dates, medications, weight, allergies and notes from vet visits. Scan them in the Scan tab."],
    "Organize care schedule?": ["How do I organize my pet's care schedule?", "Add feeding, water, medication and grooming tasks to the Schedule and assign each one to a household member."],
  };
  const [msgs, setMsgs] = useState([["a", "Hi! I'm Paw 🐾 I can share general pet-care tips and help you stay organized."], ["u", "How can I maintain a regular feeding routine?"], ["a", "Set fixed meal times in your Schedule and mark each feeding as done so everyone at home can see it."]]);
  return (
    <>
      <div className="px-5 pt-6 pb-3 flex items-center gap-3"><div className="w-12 h-12 rounded-full flex items-center justify-center" style={{ background: G }}><PawPrint color="#fff" fill="#fff" /></div><div><h1 className="text-[22px] font-black leading-tight">Paw, AI Vet</h1><p className="text-[14px] font-semibold" style={{ color: "#047857" }}>● Sample conversation</p></div></div>
      <div className="px-5 space-y-3">
        {msgs.map(([w, t], i) => w === "a" ? <div key={i} className="max-w-[85%] bg-white rounded-3xl rounded-tl-md p-3.5 text-[15px] shadow">{t}</div> : <div key={i} className="max-w-[85%] ml-auto rounded-3xl rounded-tr-md p-3.5 text-[15px] text-white" style={{ background: "#C2410C" }}>{t}</div>)}
        <div className="flex gap-2 overflow-x-auto no-sb -mx-5 px-5 pt-1">{Object.keys(qa).map((c) => <button key={c} onClick={() => setMsgs([...msgs, ["u", qa[c][0]], ["a", qa[c][1]]])} className="px-3.5 py-2 rounded-full bg-white text-[14px] font-bold border border-[#EAE3D8] whitespace-nowrap">{c}</button>)}</div>
        <div className="flex items-center gap-2 bg-white rounded-full pl-4 pr-1.5 py-1.5 shadow"><span className="flex-1 text-[15px]" style={{ color: MUTE }}>Ask Paw anything...</span><div className="w-10 h-10 rounded-full flex items-center justify-center" style={{ background: O }}><Send size={18} color="#fff" /></div></div>
        <p className="text-[13px] text-center" style={{ color: MUTE }}>General tips only. Not a substitute for your veterinarian.</p>
      </div>
    </>
  );
}

function Profile({ go, setHouse }) {
  const m = [["Mom", "Owner", "👩"], ["Dad", "Caregiver", "👨"], ["Mia", "Pet helper", "👧"]];
  const [tg, setTg] = useState([1, 1, 0]);
  return (
    <>
      <Header t="Profile" sub="Household & preferences" />
      <div className="px-5 space-y-4">
        <div className={`${card} p-4 flex items-center gap-3`} style={{ background: "linear-gradient(135deg,#FFEDD5,#fff)" }}>
          <div className="w-14 h-14 rounded-2xl bg-white flex items-center justify-center text-[28px] shadow">🏡</div>
          <div className="flex-1"><div className="text-[18px] font-extrabold">Happy Paws Home</div><div className="text-[14px]" style={{ color: MUTE }}>3 members · 4 pets</div></div>
          <button onClick={() => setHouse(true)} className="text-[14px] font-extrabold" style={{ color: "#C2410C" }}>Switch</button>
        </div>
        <Title>Members</Title>
        <div className={`${card} divide-y divide-[#F3EEE6]`}>
          {m.map(([n, r, e]) => <div key={n} className="p-3.5 flex items-center gap-3"><div className="w-10 h-10 rounded-full bg-[#FDE7C8] flex items-center justify-center text-[20px]">{e}</div><div className="flex-1 font-extrabold text-[16px]">{n}</div><span className="text-[13px] font-bold px-2.5 py-1 rounded-full bg-[#F8F6F0]" style={{ color: MUTE }}>{r}</span></div>)}
        </div>
        <button onClick={() => go("rewards")} className="w-full rounded-3xl p-4 flex items-center gap-3 text-left text-white" style={{ background: "#C2410C" }}><Trophy /><span className="flex-1 font-extrabold text-[16px]">Rewards & Achievements</span><ChevronRight /></button>
        <Title>Notifications</Title>
        <div className={`${card} divide-y divide-[#F3EEE6]`}>
          {["Feeding reminders", "Medication reminders", "Weekly summary"].map((n, i) => <div key={n} className="p-3.5 flex items-center gap-3 text-[15px] font-bold"><span className="flex-1">{n}</span><button onClick={() => setTg(tg.map((v, j) => j === i ? 1 - v : v))} className="w-11 h-6 rounded-full relative transition" style={{ background: tg[i] ? G : "#D6CEC2" }}><span className="absolute top-0.5 w-5 h-5 rounded-full bg-white transition-all" style={{ left: tg[i] ? 22 : 2 }} /></button></div>)}
        </div>
        <div className={`${card} divide-y divide-[#F3EEE6]`}>
          {["Language · English", "Units · kg", "Privacy"].map((s) => <div key={s} className="p-3.5 flex items-center gap-3 text-[15px] font-bold"><Settings size={18} color={MUTE} /><span className="flex-1">{s}</span><ChevronRight size={18} color={MUTE} /></div>)}
        </div>
      </div>
    </>
  );
}

function Rewards({ back }) {
  const b = [["First Steps", "Added your first pet", "🐾", 1], ["7-Day Care Champion", "7 days in a row", "🏅", 1], ["Feeding Champion", "50 meals logged", "🥣", 1], ["Health Record Keeper", "5 records scanned", "📋", 1], ["Grooming Guru", "3 of 5 grooms", "✂️", 0], ["Consistent Care Team", "Everyone pitched in", "🤝", 0]];
  const goals = [["Complete daily care tasks", 5, 7], ["Review a pet's health records", 1, 2], ["Update vaccination info", 1, 1], ["Keep a steady routine", 6, 7]];
  return (
    <div className="pb-4">
      <div className="px-5 pt-5 flex items-center gap-2"><button onClick={back} className="w-10 h-10 bg-white rounded-full shadow flex items-center justify-center"><ArrowLeft size={20} /></button><h1 className="text-[24px] font-black">Rewards</h1></div>
      <div className="px-5 mt-4 space-y-4">
        <div className="rounded-3xl p-5 text-white" style={{ background: "linear-gradient(135deg,#EA580C,#FB923C)" }}>
          <div className="flex justify-between items-center"><div><div className="text-[14px] font-bold">Level 3</div><div className="text-[24px] font-black">Caring Companion</div></div><Trophy size={36} /></div>
          <div className="h-3.5 rounded-full bg-white/30 mt-4 overflow-hidden"><div className="h-full bg-white rounded-full" style={{ width: "80%" }} /></div>
          <div className="text-[14px] font-bold mt-2">240 / 300 XP · nearly Level 4!</div>
        </div>
        <div className={`${card} p-4`}>
          <div className="flex items-center justify-between"><div className="flex items-center gap-2 font-extrabold text-[16px]"><Flame size={20} fill={O} color={O} />Care streak</div><span className="font-black text-[18px]" style={{ color: "#C2410C" }}>7 days</span></div>
          <div className="flex justify-between mt-3">{["M", "T", "W", "T", "F", "S", "S"].map((d, i) => <div key={i} className="flex flex-col items-center gap-1"><span className="w-9 h-9 rounded-full flex items-center justify-center" style={{ background: G }}><Check size={16} color="#fff" strokeWidth={3} /></span><span className="text-[13px] font-bold" style={{ color: MUTE }}>{d}</span></div>)}</div>
        </div>
        <Title>Achievements</Title>
        <div className="grid grid-cols-2 gap-3">
          {b.map(([n, d, e, on]) => (
            <div key={n} className={`${card} p-3 flex items-center gap-2.5`} style={{ opacity: on ? 1 : 0.65 }}>
              <div className="w-12 h-12 shrink-0 rounded-full flex items-center justify-center text-[22px]" style={{ background: on ? Y : "#EEE9E1", boxShadow: on ? `0 0 0 3px ${O}` : "none" }}>{e}</div>
              <div><div className="text-[14px] font-extrabold leading-tight">{n}</div><div className="text-[13px] leading-tight mt-0.5" style={{ color: MUTE }}>{d}</div></div>
            </div>
          ))}
        </div>
        <Title>Weekly goals</Title>
        <div className={`${card} p-4 space-y-4`}>
          {goals.map(([n, a, t]) => <div key={n}><div className="flex justify-between text-[15px] font-bold"><span>{n}</span><span style={{ color: MUTE }}>{a}/{t}</span></div><div className="h-2.5 rounded-full bg-[#F3EEE6] mt-1.5"><div className="h-full rounded-full" style={{ width: `${(a / t) * 100}%`, background: G }} /></div></div>)}
        </div>
        <Title>Household teamwork</Title>
        <div className={`${card} p-4`}>
          <div className="flex items-center justify-between"><div className="flex -space-x-2">{["👩", "👨", "👧"].map((e) => <span key={e} className="w-10 h-10 rounded-full bg-[#FDE7C8] border-2 border-white flex items-center justify-center text-[20px]">{e}</span>)}</div><span className="text-[14px] font-extrabold" style={{ color: "#047857" }}>28 of 34 tasks done</span></div>
          <div className="h-3 rounded-full bg-[#F3EEE6] mt-3 overflow-hidden"><div className="h-full rounded-full" style={{ width: "82%", background: G }} /></div>
          <p className="text-[14px] mt-2" style={{ color: MUTE }}>Great teamwork! Everyone at Happy Paws Home is helping out.</p>
        </div>
      </div>
    </div>
  );
}

function PetDetail({ p, close }) {
  const [tab, setTab] = useState("Overview");
  const tiles = [[Heart, "Good Health", "#DDF1E8", "#0F8A63"], [Syringe, "Vaccines Up to Date", "#E4ECFB", "#3B66C4"], [Utensils, "Healthy Weight", "#FBE9D6", O], [Flame, "Active & Happy", "#EDE4FA", "#6D4BC4"]];
  const due = [[Utensils, "Next meal", "Dinner at 6:00 PM", "Today", "#FDE7C8"], [Scissors, "Home grooming", "Brush & bath", "Oct 28", "#DDF1E8"], [Syringe, "Booster shot", "Recorded vet visit", "Oct 15", "#E4ECFB"]];
  const act = [[Utensils, p.f], [Pill, "Medication given · yesterday"], [FileText, "Vaccination card scanned · Mar 12"]];
  return (
    <div className="pb-4 px-5 pt-5 space-y-4" style={{ background: "linear-gradient(#FBF1E7,#FDFBF7 260px)" }}>
      <div className="flex items-center justify-between"><button onClick={close} className="w-10 h-10 bg-white rounded-full shadow flex items-center justify-center"><ArrowLeft size={20} /></button><h1 className="text-[20px] font-black">{p.n}</h1><button className="h-10 px-4 bg-white rounded-full shadow text-[14px] font-extrabold">Edit</button></div>
      <div className="rounded-[28px] overflow-hidden flex items-end relative h-[170px]" style={{ background: p.bg }}>
        <div className="text-[84px] leading-none pl-4 pb-3 shrink-0">{p.e}</div>
        <div className="pb-4 pr-4 flex-1"><h2 className="text-[26px] font-black leading-none">{p.n}</h2><p className="text-[14px] font-semibold" style={{ color: "#504942" }}>{p.b}</p>
          <div className="flex gap-1.5 mt-2 flex-wrap">{[p.a, "28 kg"].map((c) => <span key={c} className="bg-white/85 rounded-full px-2.5 py-1 text-[13px] font-bold">{c}</span>)}<span className="rounded-full px-2.5 py-1 text-[13px] font-extrabold" style={{ background: p.ok ? "#D1FAE5" : "#FFEDD5", color: p.ok ? "#047857" : "#912c00" }}>{p.s}</span></div></div>
      </div>
      <div className="flex justify-between border-b border-[#EAE3D8]">{["Overview", "Health", "Routine", "Gallery"].map((t) => <button key={t} onClick={() => setTab(t)} className="pb-2.5 text-[15px] font-extrabold" style={{ color: tab === t ? "#C2410C" : MUTE, borderBottom: tab === t ? "3px solid #C2410C" : "3px solid transparent" }}>{t}</button>)}</div>
      {tab === "Overview" && <>
      <div className="grid grid-cols-4 gap-2">{tiles.map(([I, t, bg, c]) => <div key={t} className="rounded-2xl p-2 text-center" style={{ background: bg }}><I size={22} color={c} className="mx-auto" /><div className="text-[13px] font-bold mt-1.5 leading-tight">{t}</div></div>)}</div>
      <Title>Upcoming care</Title>
      <div className={`${card} divide-y divide-[#F3EEE6]`}>{due.map(([I, n, d, dt, bg]) => <div key={n} className="p-3 flex items-center gap-3"><div className="w-11 h-11 rounded-xl flex items-center justify-center" style={{ background: bg }}><I size={20} /></div><div className="flex-1"><div className="text-[16px] font-extrabold leading-tight">{n}</div><div className="text-[13px]" style={{ color: MUTE }}>{d}</div></div><span className="text-[14px] font-extrabold">{dt}</span></div>)}</div>
      <Title>Medical record summary</Title>
      <div className={`${card} p-4 text-[14px] space-y-1.5`}>{[["Rabies", "Mar 12, 2026"], ["DHPP", "Mar 12, 2026"], ["Allergies", "None recorded"]].map(([a, b]) => <div key={a} className="flex justify-between"><span style={{ color: MUTE }}>{a}</span><b>{b}</b></div>)}</div>
      <Title>Recent activity</Title>
      <div className={`${card} divide-y divide-[#F3EEE6]`}>{act.map(([I, t]) => <div key={t} className="p-3.5 flex gap-3 items-center text-[14px] font-bold"><I size={18} color={O} />{t}</div>)}</div>
      </>}
      {tab === "Health" && <>
        <Title>Health records</Title>
        <div className={`${card} divide-y divide-[#F3EEE6]`}>{[[Syringe, "Rabies vaccine", "Mar 12, 2026", "#E4ECFB"], [Syringe, "DHPP vaccine", "Mar 12, 2026", "#E4ECFB"], [FileText, "Annual health summary", "Jan 8, 2026", "#DDF1E8"], [Pill, "Flea & tick medication", "Monthly", "#F6E1EA"]].map(([I, n, d, c]) => <div key={n} className="p-3 flex items-center gap-3"><div className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ background: c }}><I size={19} /></div><div className="flex-1"><div className="text-[15px] font-extrabold leading-tight">{n}</div><div className="text-[13px]" style={{ color: MUTE }}>{d}</div></div><Check size={18} color={G} strokeWidth={3} /></div>)}</div>
      </>}
      {tab === "Routine" && <>
        <Title>Daily routine</Title>
        <div className={`${card} divide-y divide-[#F3EEE6]`}>{[["7:30 AM", "Breakfast", 1], ["12:00 PM", "Water refill", 1], ["6:00 PM", "Dinner", 0], ["8:00 PM", "Evening walk", 0]].map(([t, n, d]) => <div key={n} className="p-3.5 flex items-center gap-3 text-[15px] font-bold"><span className="w-[72px] text-[13px]" style={{ color: MUTE }}>{t}</span><span className="flex-1">{n}</span><span className="w-6 h-6 rounded-full flex items-center justify-center" style={{ background: d ? G : "#E5DDD0" }}>{d ? <Check size={14} color="#fff" strokeWidth={4} /> : null}</span></div>)}</div>
      </>}
      {tab === "Gallery" && <>
        <Title>Gallery</Title>
        <div className="grid grid-cols-3 gap-2">{["#FDE7C8", "#E4ECFB", "#DDF1E8", "#F6E1EA", Y, "#EDE4FA"].map((c, i) => <div key={i} className="aspect-square rounded-2xl flex items-center justify-center text-[36px]" style={{ background: c }}>{i % 2 ? "🦴" : p.e}</div>)}</div>
      </>}
    </div>
  );
}

const Sheet = ({ children, close }) => (
  <div className="absolute inset-0 z-40 flex items-end bg-black/35" onClick={close}>
    <div onClick={(e) => e.stopPropagation()} className="w-full bg-[#FDFBF7] rounded-t-[32px] p-5 pb-8 relative">
      <div className="w-10 h-1.5 rounded-full bg-[#DDD5C8] mx-auto mb-4" />
      <button onClick={close} className="absolute top-5 right-5"><X size={22} color={MUTE} /></button>{children}
    </div>
  </div>
);

export default function App() {
  const [tab, setTab] = useState("home");
  const [pet, setPet] = useState(null);
  const [ai, setAi] = useState(false);
  const [add, setAdd] = useState(false);
  const [house, setHouse] = useState(false);
  const [hs, setHs] = useState(0);
  const nav = [["home", "Home", Home], ["schedule", "Schedule", CalendarDays], ["scan", "Scan", ScanLine], ["vet", "AI Vet", Stethoscope], ["profile", "Profile", User]];
  const go = (t) => { setPet(null); setTab(t); };
  const active = tab === "rewards" ? "profile" : tab;
  return (
    <div className="min-h-screen flex items-center justify-center p-0 sm:p-6" style={{ background: "#EFE8DC", fontFamily: "Nunito, sans-serif", color: INK }}>
      <link href="https://fonts.googleapis.com/css2?family=Nunito:wght@500;700;800;900&display=swap" rel="stylesheet" />
      <style>{`.no-sb::-webkit-scrollbar{display:none}.no-sb{scrollbar-width:none}`}</style>
      <div className="relative w-full sm:w-[390px] h-screen sm:h-[800px] sm:rounded-[44px] sm:shadow-[0_30px_80px_rgba(90,60,20,0.25)] sm:border-[8px] border-[#2B2623] overflow-hidden flex flex-col" style={{ background: "#FDFBF7" }}>
        <div className="flex-1 overflow-y-auto no-sb">
          {pet ? <PetDetail p={pet} close={() => setPet(null)} /> : tab === "home" ? <HomeScreen go={go} openPet={setPet} setAdd={setAdd} setHouse={setHouse} /> : tab === "schedule" ? <Schedule /> : tab === "scan" ? <Scan /> : tab === "vet" ? <Vet /> : tab === "rewards" ? <Rewards back={() => go("home")} /> : <Profile go={go} setHouse={setHouse} />}
          <div className="h-16" />
        </div>
        <button onClick={() => setAi(true)} aria-label="AI assistant" className="absolute right-3 bottom-[88px] w-12 h-12 rounded-full flex items-center justify-center shadow-[0_8px_20px_rgba(249,115,22,0.45)] z-30" style={{ background: O }}><PawPrint size={24} color="#fff" fill="#fff" /></button>
        <nav className="flex justify-around bg-white pt-2 pb-4 border-t border-[#F0EADF] shadow-[0_-4px_16px_rgba(120,90,50,0.06)]">
          {nav.map(([k, l, I]) => <button key={k} onClick={() => go(k)} className="flex flex-col items-center gap-0.5 w-16 py-1 rounded-2xl" style={{ color: active === k ? "#C2410C" : "#70685F" }}><I size={22} strokeWidth={active === k ? 2.8 : 2} /><span className="text-[13px] font-extrabold">{l}</span></button>)}
        </nav>
        {ai && <Sheet close={() => setAi(false)}>
          <div className="flex items-center gap-3"><div className="w-12 h-12 rounded-full flex items-center justify-center" style={{ background: O }}><PawPrint color="#fff" fill="#fff" /></div><div><div className="text-[18px] font-black">Hi, I'm Paw!</div><div className="text-[14px]" style={{ color: MUTE }}>How can I help today?</div></div></div>
          <div className="mt-4 space-y-2">{[["Log a feeding", Utensils], ["Scan a vaccine card", ScanLine], ["Ask the AI Vet", Stethoscope]].map(([t, I]) => <button key={t} onClick={() => { setAi(false); go(t[0] === "S" ? "scan" : t[0] === "A" ? "vet" : "home"); }} className="w-full bg-white rounded-2xl p-3.5 flex items-center gap-3 shadow-sm text-[15px] font-extrabold"><I size={20} color={O} /><span className="flex-1 text-left">{t}</span><ChevronRight size={18} color={MUTE} /></button>)}</div>
        </Sheet>}
        {add && <Sheet close={() => setAdd(false)}>
          <h2 className="text-[22px] font-black mb-4">Add a pet</h2>
          <div className="flex gap-2 mb-3">{["🐶 Dog", "🐱 Cat", "🐰 Other"].map((t, i) => <div key={t} className={`flex-1 text-center py-3 rounded-2xl text-[15px] font-extrabold ${i ? "bg-white" : "text-white"}`} style={i ? {} : { background: O }}>{t}</div>)}</div>
          {["Pet name", "Breed", "Birthday"].map((x) => <div key={x} className="bg-white rounded-2xl p-3.5 mb-2 text-[15px] shadow-sm" style={{ color: MUTE }}>{x}</div>)}
          <button onClick={() => setAdd(false)} className="w-full h-12 rounded-full text-white font-extrabold text-[16px] mt-2" style={{ background: O }}>Save pet</button>
        </Sheet>}
        {house && <Sheet close={() => setHouse(false)}>
          <h2 className="text-[22px] font-black mb-3">Switch household</h2>
          {[["🏡", "Happy Paws Home", "3 members"], ["🌴", "Beach House", "2 members"]].map(([e, n, m], i) => <button key={n} onClick={() => { setHs(i); setHouse(false); }} className="w-full bg-white rounded-2xl p-3.5 mb-2 flex items-center gap-3 shadow-sm text-left"><span className="text-[26px]">{e}</span><div className="flex-1"><div className="font-extrabold text-[16px]">{n}</div><div className="text-[14px]" style={{ color: MUTE }}>{m}</div></div>{hs === i && <Check color={G} strokeWidth={3} />}</button>)}
        </Sheet>}
      </div>
    </div>
  );
}
