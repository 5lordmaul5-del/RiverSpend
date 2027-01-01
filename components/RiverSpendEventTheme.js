import { useEffect, useState } from 'react';

const ROME_DATE = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit'
});

export function getRiverSpendTheme(date = new Date()) {
  const parts = Object.fromEntries(ROME_DATE.formatToParts(date).map((part) => [part.type, part.value]));
  const key = `${parts.month}-${parts.day}`;
  if (key >= '12-24' && key <= '12-26') return 'christmas';
  if (key === '12-31' || key === '01-01') return 'new-year';
  if (key >= '12-01' || key <= '03-20') return 'winter';
  return 'normal';
}

const THEME_COPY = {
  christmas: { label: 'Buon Natale', icon: '🎄', message: 'Buon Natale da RiverSpend' },
  'new-year': { label: 'Buon anno', icon: '🎆', message: `🎉🎉 ${new Date().getFullYear()} 🎉🎉` },
  winter: { label: 'Atmosfera invernale', icon: '❄️', message: 'RiverSpend · Atmosfera d’inverno' }
};

export default function RiverSpendEventTheme() {
  const [theme, setTheme] = useState('normal');

  useEffect(() => {
    let timer;
    const update = () => {
      setTheme(getRiverSpendTheme(new Date()));
      const now = new Date();
      const nextMinute = 60000 - (now.getTime() % 60000);
      timer = window.setTimeout(update, nextMinute + 50);
    };
    update();
    const onVisibility = () => { if (!document.hidden) { window.clearTimeout(timer); update(); } };
    window.addEventListener('focus', onVisibility);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('focus', onVisibility);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  if (theme === 'normal') return null;
  const copy = THEME_COPY[theme];
  const winter = theme === 'winter' || theme === 'christmas';
  return (
    <div className={`rs-event-theme rs-event-theme--${theme}`} aria-label={copy.message} role="status">
      <div className="rs-event-theme__banner"><span>{copy.icon}</span><strong>{copy.message}</strong><span>{copy.icon}</span></div>
      {winter && <div className="rs-event-theme__snow" aria-hidden="true">{Array.from({ length: 18 }, (_, i) => <span key={i} style={{ left: `${(i * 37 + 5) % 100}%`, animationDelay: `-${(i % 9) * 1.7}s`, animationDuration: `${9 + (i % 7)}s` }}>❄</span>)}</div>}
      {theme === 'new-year' && <div className="rs-event-theme__fireworks" aria-hidden="true"><i /><i /><i /></div>}
      <style jsx>{`
        .rs-event-theme{position:relative;z-index:25;pointer-events:none;overflow:hidden}
        .rs-event-theme__banner{display:flex;align-items:center;justify-content:center;gap:12px;min-height:36px;padding:7px 12px;text-align:center;font-size:clamp(12px,2.7vw,15px);font-weight:800;letter-spacing:.02em}
        .rs-event-theme--winter .rs-event-theme__banner{color:#e0f7ff;background:linear-gradient(90deg,#123b62,#176b91,#123b62);border-block:1px solid #8bdcff55}
        .rs-event-theme--christmas .rs-event-theme__banner{color:#fff7d6;background:linear-gradient(90deg,#0d542f,#a51f2b,#0d542f);border-block:1px solid #e8c66c88}
        .rs-event-theme--new-year .rs-event-theme__banner{color:#fff4bf;background:linear-gradient(90deg,#111b49,#6b287f,#102d58);border-block:1px solid #f6d36599}
        .rs-event-theme__snow{position:absolute;inset:0;overflow:hidden;pointer-events:none}
        .rs-event-theme__snow span{position:absolute;top:-18px;color:#d9f5ffb8;font-size:13px;animation:rs-snow-fall linear infinite}
        .rs-event-theme--christmas .rs-event-theme__snow span{color:#fff}
        .rs-event-theme__fireworks{position:absolute;inset:0;overflow:hidden;pointer-events:none}
        .rs-event-theme__fireworks i{position:absolute;top:50%;left:20%;width:7px;height:7px;border-radius:50%;background:#ffe58a;box-shadow:0 0 0 8px #ffe58a22,0 0 0 18px #ffe58a12;animation:rs-firework 2.8s ease-out infinite}
        .rs-event-theme__fireworks i:nth-child(2){left:50%;animation-delay:.9s;background:#8eeaff;box-shadow:0 0 0 8px #8eeaff22,0 0 0 18px #8eeaff12}
        .rs-event-theme__fireworks i:nth-child(3){left:80%;animation-delay:1.8s;background:#ff9bd1;box-shadow:0 0 0 8px #ff9bd122,0 0 0 18px #ff9bd112}
        @keyframes rs-snow-fall{to{transform:translate3d(22px,110px,0) rotate(180deg)}}
        @keyframes rs-firework{0%,100%{opacity:0;transform:scale(.3)}35%{opacity:1;transform:scale(1.7)}70%{opacity:.5;transform:scale(.8)}}
        @media(prefers-reduced-motion:reduce){.rs-event-theme__snow span,.rs-event-theme__fireworks i{animation:none}}
      `}</style>
    </div>
  );
}
