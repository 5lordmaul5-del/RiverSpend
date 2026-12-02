'use client';

import { useEffect, useState } from 'react';

function italyDateKey() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit'
  }).formatToParts(new Date());
  const get = (type) => parts.find((part) => part.type === type)?.value || '00';
  return get('year') + '-' + get('month') + '-' + get('day');
}

const SNOWFLAKES = Array.from({ length: 24 }, (_, index) => ({
  left: (index * 37) % 100,
  delay: -((index * 7) % 18),
  duration: 12 + ((index * 5) % 12),
  size: 8 + ((index * 3) % 10),
  opacity: 0.35 + ((index * 11) % 55) / 100
}));

export default function RiverSpendSeasonal({ showResilienceBanner = false }) {
  const [dateKey, setDateKey] = useState('');
  useEffect(() => {
    const update = () => setDateKey(italyDateKey());
    update();
    const timer = window.setInterval(update, 60000);
    return () => window.clearInterval(timer);
  }, []);

  const [, month, day] = dateKey.split('-').map(Number);
  const christmas = (month === 12 && day >= 7) || (month === 1 && day <= 7);
  const resilience = dateKey.endsWith('-12-03');

  return (
    <>
      {showResilienceBanner && resilience && (
        <a href="/rs-event-ddays#resilience-day" className="rs-resilience-home-banner">
          <span aria-hidden="true">🛟</span>
          <span><strong>3 DICEMBRE · RESILIENCE DAY</strong><small>La forza delle comunità è nella solidarietà. Scopri la giornata D-Days.</small></span>
          <span className="rs-resilience-arrow" aria-hidden="true">→</span>
        </a>
      )}
      {christmas && (
        <div className="rs-christmas-layer" aria-label="Atmosfera natalizia RiverSpend">
          <div className="rs-christmas-lights" aria-hidden="true">{Array.from({ length: 34 }, (_, i) => <i key={i} />)}</div>
          <div className="rs-christmas-santa" aria-hidden="true">🎅🏻🛷</div>
          <div className="rs-christmas-snow" aria-hidden="true">
            {SNOWFLAKES.map((flake, i) => <i key={i} style={{ left: flake.left + '%', animationDelay: flake.delay + 's', animationDuration: flake.duration + 's', fontSize: flake.size + 'px', opacity: flake.opacity }}>❄</i>)}
          </div>
        </div>
      )}
      <style jsx global>{`
        .rs-resilience-home-banner{display:flex;align-items:center;gap:12px;padding:12px 16px;background:linear-gradient(100deg,#7c2d12,#c2410c,#7f1d1d);color:#fff;text-decoration:none;border-bottom:1px solid #fdba74;position:relative;z-index:25}
        .rs-resilience-home-banner>span:first-child{font-size:30px}
        .rs-resilience-home-banner strong,.rs-resilience-home-banner small{display:block}
        .rs-resilience-home-banner strong{font-size:12px;letter-spacing:.08em}
        .rs-resilience-home-banner small{font-size:12px;opacity:.94;margin-top:2px}
        .rs-resilience-arrow{margin-left:auto;font-size:24px}
        .rs-christmas-layer{position:fixed;inset:0;z-index:24;pointer-events:none;overflow:hidden}
        .rs-christmas-lights{position:absolute;top:0;left:0;width:100%;height:22px;display:flex;justify-content:space-around;align-items:flex-start;padding:0 3px;background:linear-gradient(180deg,rgba(8,47,45,.55),transparent)}
        .rs-christmas-lights:before{content:"";position:absolute;left:0;right:0;top:3px;height:2px;background:#244b38}
        .rs-christmas-lights i{position:relative;margin-top:5px;width:7px;height:11px;border-radius:50% 50% 45% 45%;background:#facc15;box-shadow:0 0 8px 3px #facc1588;animation:rs-light-twinkle 1.4s ease-in-out infinite alternate}
        .rs-christmas-lights i:nth-child(3n){background:#fb7185;box-shadow:0 0 8px 3px #fb718588;animation-delay:.4s}
        .rs-christmas-lights i:nth-child(3n + 1){background:#67e8f9;box-shadow:0 0 8px 3px #67e8f988;animation-delay:.8s}
        .rs-christmas-santa{position:absolute;top:28px;left:-120px;font-size:36px;white-space:nowrap;filter:drop-shadow(0 2px 3px #1118);animation:rs-santa-traverse 24s ease-in-out infinite alternate}
        .rs-christmas-snow{position:absolute;inset:0}
        .rs-christmas-snow i{position:absolute;top:-24px;color:#dff7ff;text-shadow:0 0 5px #fff;animation-name:rs-snow-fall;animation-timing-function:linear;animation-iteration-count:infinite}
        @keyframes rs-light-twinkle{from{filter:brightness(.7)}to{filter:brightness(1.7)}}
        @keyframes rs-santa-traverse{from{transform:translateX(0)}to{transform:translateX(calc(100vw + 150px))}}
        @keyframes rs-snow-fall{from{transform:translate3d(0,-25px,0) rotate(0)}to{transform:translate3d(35px,110vh,0) rotate(360deg)}}
        @media(prefers-reduced-motion:reduce){.rs-christmas-lights i,.rs-christmas-santa,.rs-christmas-snow i{animation:none!important}.rs-christmas-snow{display:none}}
      `}</style>
    </>
  );
}
